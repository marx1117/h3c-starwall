/* 自包含离线 QR 生成器（字节模式 / EC-M / 版本 1~10，无外部依赖） */
(function (global) {
  'use strict';

  var EXP = new Uint8Array(512);
  var LOG = new Uint8Array(256);
  (function () {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j++) EXP[j] = EXP[j - 255];
  })();

  function gfMul(a, b) {
    return (a === 0 || b === 0) ? 0 : EXP[LOG[a] + LOG[b]];
  }

  function rsGenPoly(deg) {
    var poly = [1];
    for (var i = 0; i < deg; i++) {
      var next = new Array(poly.length + 1);
      for (var k = 0; k < next.length; k++) next[k] = 0;
      for (var j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], EXP[i]);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecLen) {
    var gen = rsGenPoly(ecLen);
    var res = new Uint8Array(ecLen);
    for (var i = 0; i < data.length; i++) {
      var factor = data[i] ^ res[0];
      for (var j = 0; j < ecLen - 1; j++) res[j] = res[j + 1];
      res[ecLen - 1] = 0;
      for (var k = 0; k < ecLen; k++) res[k] ^= gfMul(gen[k + 1], factor);
    }
    return res;
  }

  // [组数, 总码字数, 数据码字数] — EC Level M
  var RS_M = [
    null,
    [[1, 26, 16]],
    [[1, 44, 28]],
    [[1, 70, 44]],
    [[2, 50, 32]],
    [[2, 67, 43]],
    [[4, 43, 27]],
    [[4, 49, 31]],
    [[2, 60, 38], [2, 61, 39]],
    [[3, 58, 36], [2, 59, 37]],
    [[4, 69, 43], [1, 70, 44]]
  ];
  var ALIGN = [
    null, [], [6, 18], [6, 22], [6, 26], [6, 30],
    [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]
  ];

  function utf8Bytes(str) {
    var out = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) {
        out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      } else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
        var c2 = str.charCodeAt(++i);
        var cp = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00);
        out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
      } else {
        out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }
    return out;
  }

  function make(text) {
    var bytes = utf8Bytes(String(text));
    var version = 0, dataCap = 0, groups = null;
    for (var v = 1; v <= 10; v++) {
      var g = RS_M[v];
      var cap = 0;
      for (var gi = 0; gi < g.length; gi++) cap += g[gi][0] * g[gi][2];
      var countBits = v < 10 ? 8 : 16;
      if (4 + countBits + bytes.length * 8 <= cap * 8) {
        version = v; dataCap = cap; groups = g; break;
      }
    }
    if (!version) throw new Error('QR data too long');

    var bits = [];
    function put(val, len) {
      for (var i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    }
    put(4, 4);
    put(bytes.length, version < 10 ? 8 : 16);
    for (var bi = 0; bi < bytes.length; bi++) put(bytes[bi], 8);
    put(0, Math.min(4, dataCap * 8 - bits.length));
    while (bits.length % 8) put(0, 1);
    var dataBytes = [];
    for (var p = 0; p < bits.length; p += 8) {
      var b = 0;
      for (var q = 0; q < 8; q++) b = (b << 1) | bits[p + q];
      dataBytes.push(b);
    }
    var pad = [0xec, 0x11], pi = 0;
    while (dataBytes.length < dataCap) dataBytes.push(pad[pi++ % 2]);

    var dataBlocks = [], ecBlocks = [], offset = 0;
    for (var gIdx = 0; gIdx < groups.length; gIdx++) {
      var grp = groups[gIdx];
      for (var k = 0; k < grp[0]; k++) {
        var d = dataBytes.slice(offset, offset + grp[2]);
        offset += grp[2];
        dataBlocks.push(d);
        ecBlocks.push(rsEncode(d, grp[1] - grp[2]));
      }
    }
    var codewords = [];
    var maxData = 0, maxEc = 0;
    for (var m = 0; m < dataBlocks.length; m++) {
      if (dataBlocks[m].length > maxData) maxData = dataBlocks[m].length;
      if (ecBlocks[m].length > maxEc) maxEc = ecBlocks[m].length;
    }
    for (var c = 0; c < maxData; c++) {
      for (var db = 0; db < dataBlocks.length; db++) {
        if (c < dataBlocks[db].length) codewords.push(dataBlocks[db][c]);
      }
    }
    for (var e = 0; e < maxEc; e++) {
      for (var eb = 0; eb < ecBlocks.length; eb++) {
        if (e < ecBlocks[eb].length) codewords.push(ecBlocks[eb][e]);
      }
    }

    var size = version * 4 + 17;
    var mat = [], res = [];
    for (var y = 0; y < size; y++) {
      mat.push(new Uint8Array(size));
      res.push(new Uint8Array(size));
    }
    function setFunc(x, y, val) {
      if (x < 0 || y < 0 || x >= size || y >= size) return;
      mat[y][x] = val;
      res[y][x] = 1;
    }
    function finder(cx, cy) {
      for (var dy = -4; dy <= 4; dy++) {
        for (var dx = -4; dx <= 4; dx++) {
          var d = Math.max(Math.abs(dx), Math.abs(dy));
          setFunc(cx + dx, cy + dy, (d === 3 || d <= 1) ? 1 : 0);
        }
      }
    }
    finder(3, 3);
    finder(size - 4, 3);
    finder(3, size - 4);

    for (var t = 8; t < size - 8; t++) {
      setFunc(t, 6, t % 2 === 0 ? 1 : 0);
      setFunc(6, t, t % 2 === 0 ? 1 : 0);
    }

    var centers = ALIGN[version];
    for (var ai = 0; ai < centers.length; ai++) {
      for (var aj = 0; aj < centers.length; aj++) {
        var cx = centers[ai], cy = centers[aj];
        if ((cx === 6 && cy === 6) || (cx === 6 && cy === size - 7) || (cx === size - 7 && cy === 6)) continue;
        for (var dy2 = -2; dy2 <= 2; dy2++) {
          for (var dx2 = -2; dx2 <= 2; dx2++) {
            setFunc(cx + dx2, cy + dy2, Math.max(Math.abs(dx2), Math.abs(dy2)) === 1 ? 0 : 1);
          }
        }
      }
    }

    // 预留格式信息区
    for (var i = 0; i < 9; i++) {
      if (!res[8][i]) setFunc(i, 8, 0);
      if (!res[i][8]) setFunc(8, i, 0);
    }
    for (var j = 0; j < 8; j++) {
      if (!res[8][size - 1 - j]) setFunc(size - 1 - j, 8, 0);
      if (!res[size - 1 - j][8]) setFunc(8, size - 1 - j, 0);
    }
    setFunc(8, size - 8, 1);

    function drawFormat(mask) {
      var data = mask; // EC level M = 00
      var rem = data;
      for (var b = 0; b < 10; b++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      var bits15 = ((data << 10) | rem) ^ 0x5412;
      function bit(n) { return (bits15 >>> n) & 1; }
      for (var i = 0; i <= 5; i++) setFunc(8, i, bit(i));
      setFunc(8, 7, bit(6));
      setFunc(8, 8, bit(7));
      setFunc(7, 8, bit(8));
      for (var i2 = 9; i2 <= 14; i2++) setFunc(14 - i2, 8, bit(i2));
      for (var j = 0; j <= 7; j++) setFunc(size - 1 - j, 8, bit(j));
      for (var k = 8; k <= 14; k++) setFunc(8, size - 15 + k, bit(k));
      setFunc(8, size - 8, 1);
    }

    if (version >= 7) {
      var vrem = version;
      for (var q2 = 0; q2 < 12; q2++) vrem = (vrem << 1) ^ ((vrem >>> 11) * 0x1f25);
      var vbits = (version << 12) | vrem;
      for (var vi = 0; vi < 18; vi++) {
        var vbit = (vbits >>> vi) & 1;
        setFunc((vi % 3) + size - 11, Math.floor(vi / 3), vbit);
        setFunc(Math.floor(vi / 3), (vi % 3) + size - 11, vbit);
      }
    }

    var totalBits = codewords.length * 8;
    var bitIndex = 0;
    var upward = true;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++) {
        var yy = upward ? (size - 1 - vert) : vert;
        for (var col = 0; col < 2; col++) {
          var xx = right - col;
          if (!res[yy][xx]) {
            var val = bitIndex < totalBits
              ? (codewords[bitIndex >> 3] >>> (7 - (bitIndex & 7))) & 1
              : 0;
            mat[yy][xx] = val;
            bitIndex++;
          }
        }
      }
      upward = !upward;
    }

    function maskFn(m, x, y) {
      switch (m) {
        case 0: return (x + y) % 2 === 0;
        case 1: return y % 2 === 0;
        case 2: return x % 3 === 0;
        case 3: return (x + y) % 3 === 0;
        case 4: return (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0;
        case 5: return ((x * y) % 2) + ((x * y) % 3) === 0;
        case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
        case 7: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
      }
      return false;
    }

    function penalty(m) {
      function cell(x, y) {
        return mat[y][x] ^ (res[y][x] ? 0 : (maskFn(m, x, y) ? 1 : 0));
      }
      var score = 0, dark = 0;
      for (var y = 0; y < size; y++) {
        var run = 1;
        for (var x = 0; x < size; x++) {
          var v = cell(x, y);
          if (v) dark++;
          if (x > 0) {
            if (v === cell(x - 1, y)) run++;
            else { if (run >= 5) score += 3 + run - 5; run = 1; }
          }
        }
        if (run >= 5) score += 3 + run - 5;
      }
      for (var x2 = 0; x2 < size; x2++) {
        var run2 = 1;
        for (var y2 = 0; y2 < size; y2++) {
          var v2 = cell(x2, y2);
          if (y2 > 0) {
            if (v2 === cell(x2, y2 - 1)) run2++;
            else { if (run2 >= 5) score += 3 + run2 - 5; run2 = 1; }
          }
        }
        if (run2 >= 5) score += 3 + run2 - 5;
      }
      for (var y3 = 0; y3 < size - 1; y3++) {
        for (var x3 = 0; x3 < size - 1; x3++) {
          var a = cell(x3, y3), b = cell(x3 + 1, y3);
          var c = cell(x3, y3 + 1), d2 = cell(x3 + 1, y3 + 1);
          if (a === b && a === c && a === d2) score += 3;
        }
      }
      var ratio = Math.abs(dark * 100 / (size * size) - 50);
      score += Math.floor(ratio / 5) * 10;
      return score;
    }

    var bestMask = 0, bestScore = Infinity;
    for (var mm = 0; mm < 8; mm++) {
      var s = penalty(mm);
      if (s < bestScore) { bestScore = s; bestMask = mm; }
    }
    for (var my = 0; my < size; my++) {
      for (var mx = 0; mx < size; mx++) {
        if (!res[my][mx] && maskFn(bestMask, mx, my)) mat[my][mx] ^= 1;
      }
    }
    drawFormat(bestMask);
    return { size: size, modules: mat, version: version };
  }

  function draw(canvas, text, opts) {
    opts = opts || {};
    var qr = make(text);
    var quiet = opts.quiet == null ? 4 : opts.quiet;
    var total = qr.size + quiet * 2;
    var scale = opts.scale || 6;
    canvas.width = total * scale;
    canvas.height = total * scale;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = opts.background || '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = opts.foreground || '#0a1730';
    for (var y = 0; y < qr.size; y++) {
      for (var x = 0; x < qr.size; x++) {
        if (qr.modules[y][x]) {
          ctx.fillRect((x + quiet) * scale, (y + quiet) * scale, scale, scale);
        }
      }
    }
    return qr;
  }

  global.QRCode = { make: make, draw: draw };
})(window);
