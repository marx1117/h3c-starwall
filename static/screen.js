/* H3C 存储年会 · 大屏主视觉 */
(function () {
  'use strict';
  var W = 1920, H = 1080, CX = 960, CY = 560;
  var $ = function (id) { return document.getElementById(id); };
  var stage = $('stage'), bgCanvas = $('bgCanvas'), mainCanvas = $('mainCanvas');
  var bg = bgCanvas.getContext('2d'), ctx = mainCanvas.getContext('2d');
  var dmLayer = $('danmakuLayer'), feedEl = $('feed'), deptEl = $('deptChart');

  function fitStage() {
    var s = Math.min(window.innerWidth / W, window.innerHeight / H);
    var left = (window.innerWidth - W * s) / 2;
    var top = (window.innerHeight - H * s) / 2;
    stage.style.transform = 'translate(' + left + 'px,' + top + 'px) scale(' + s + ')';
  }
  window.addEventListener('resize', fitStage);
  fitStage();

  /* ---- 背景星点 ---- */
  var bgStars = [];
  for (var i = 0; i < 260; i++) {
    bgStars.push({
      x: Math.random() * W, y: Math.random() * H,
      r: Math.random() * 1.6 + 0.4,
      a: Math.random() * 0.6 + 0.2,
      p: Math.random() * Math.PI * 2,
      s: Math.random() * 0.02 + 0.006,
      gold: Math.random() < 0.3
    });
  }
  function drawBg(t) {
    bg.clearRect(0, 0, W, H);
    // 星轨
    bg.save();
    bg.strokeStyle = 'rgba(89,212,255,0.055)';
    bg.lineWidth = 1;
    for (var k = 0; k < 4; k++) {
      bg.beginPath();
      bg.ellipse(CX, CY, 420 + k * 145, 190 + k * 78, -0.18 + k * 0.09, 0, Math.PI * 2);
      bg.stroke();
    }
    bg.restore();
    for (var i = 0; i < bgStars.length; i++) {
      var st = bgStars[i];
      var alpha = st.a * (0.68 + 0.32 * Math.sin(t * st.s * 60 + st.p));
      bg.fillStyle = st.gold ? 'rgba(247,213,140,' + alpha + ')' : 'rgba(182,224,255,' + alpha + ')';
      bg.beginPath();
      bg.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      bg.fill();
    }
  }

  /* ---- 光晕贴图 ---- */
  function glowSprite(color) {
    var c = document.createElement('canvas'); c.width = 32; c.height = 32;
    var g = c.getContext('2d');
    var grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grd.addColorStop(0, color);
    grd.addColorStop(0.35, color.replace('1)', '0.35)'));
    grd.addColorStop(1, color.replace('1)', '0)'));
    g.fillStyle = grd; g.fillRect(0, 0, 32, 32);
    return c;
  }
  var goldGlow = glowSprite('rgba(247,213,140,1)');
  var blueGlow = glowSprite('rgba(89,212,255,1)');

  /* ---- 星字粒子 ---- */
  var particles = [];
  function buildParticles() {
    var oc = document.createElement('canvas'); oc.width = 1400; oc.height = 400;
    var c = oc.getContext('2d');
    c.fillStyle = '#fff';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '900 215px "PingFang SC","Microsoft YaHei",sans-serif';
    c.fillText('H3C存储', 700, 200);
    var img = c.getImageData(0, 0, 1400, 400).data;
    var pts = [], step = 5;
    for (var s = 4; s <= 10; s++) {
      pts = [];
      for (var y = 0; y < 400; y += s) {
        for (var x = 0; x < 1400; x += s) {
          if (img[(y * 1400 + x) * 4 + 3] > 128) pts.push([x, y]);
        }
      }
      if (pts.length <= 5400) { step = s; break; }
    }
    for (var i = pts.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = pts[i]; pts[i] = pts[j]; pts[j] = tmp;
    }
    if (pts.length > 5400) pts.length = 5400;
    particles = pts.map(function (p) {
      var hx = CX + (p[0] - 700), hy = CY + (p[1] - 200);
      var gold = Math.random() < 0.66;
      var sx = Math.random() < 0.5 ? Math.random() * W : CX + (Math.random() - 0.5) * 900;
      var sy = Math.random() < 0.5 ? Math.random() * H : CY + (Math.random() - 0.5) * 500;
      return {
        hx: hx, hy: hy, x: sx, y: sy, vx: 0, vy: 0,
        size: Math.random() * 1.7 + 1.1,
        gold: gold,
        phase: Math.random() * Math.PI * 2,
        glow: Math.random() < 0.075,
        spark: 0
      };
    });
  }
  buildParticles();

  /* ---- 待机星尘流：沿背景星轨缓慢环绕，衬托星字不抢主体 ---- */
  var ambientDust = [];
  for (var di = 0; di < 120; di++) {
    var orbit = di % 4;
    ambientDust.push({
      orbit: orbit,
      angle: Math.random() * Math.PI * 2,
      speed: (orbit % 2 === 0 ? 1 : -1) * (0.055 + Math.random() * 0.075),
      size: Math.random() * 1.6 + 0.8,
      gold: Math.random() < 0.55,
      phase: Math.random() * Math.PI * 2,
      trail: Math.random() < 0.32
    });
  }
  function drawAmbientDust(t) {
    for (var i = 0; i < ambientDust.length; i++) {
      var d = ambientDust[i];
      var a = d.angle + t * d.speed;
      var rx = 420 + d.orbit * 145, ry = 190 + d.orbit * 78;
      var rot = -0.18 + d.orbit * 0.09;
      var cr = Math.cos(rot), sr = Math.sin(rot);
      var lx = Math.cos(a) * rx, ly = Math.sin(a) * ry;
      var x = CX + lx * cr - ly * sr;
      var y = CY + lx * sr + ly * cr;
      var tw = 0.55 + 0.45 * Math.sin(t * 1.8 + d.phase);
      var alpha = tw * (d.orbit === 0 ? 0.28 : 0.62);
      if (d.trail) {
        var a2 = a - d.speed * 0.22;
        var lx2 = Math.cos(a2) * rx, ly2 = Math.sin(a2) * ry;
        var x2 = CX + lx2 * cr - ly2 * sr;
        var y2 = CY + lx2 * sr + ly2 * cr;
        ctx.strokeStyle = 'rgba(' + (d.gold ? '247,213,140,' : '89,212,255,') + (alpha * 0.38) + ')';
        ctx.lineWidth = d.size * 0.8;
        ctx.beginPath(); ctx.moveTo(x2, y2); ctx.lineTo(x, y); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(' + (d.gold ? '247,213,140,' : '89,212,255,') + alpha + ')';
      ctx.beginPath(); ctx.arc(x, y, d.size, 0, Math.PI * 2); ctx.fill();
      if (d.size > 1.9 && alpha > 0.45) {
        ctx.globalAlpha = alpha * 0.35;
        ctx.drawImage(d.gold ? goldGlow : blueGlow, x - 9, y - 9, 18, 18);
        ctx.globalAlpha = 1;
      }
    }
  }

  /* ---- 互动特效容器 ---- */
  var meteors = [], bursts = [], rings = [], floaters = [], shells = [], fwParts = [];
  var heat = 0, callsTotal = 0, flash = 0, shake = 0, lastSpark = 0;

  function launchMeteor(name) {
    var fromLeft = Math.random() < 0.5;
    var tx = CX + (Math.random() - 0.5) * 760;
    var ty = CY + (Math.random() - 0.5) * 150;
    meteors.push({
      sx: fromLeft ? -60 : W + 60,
      sy: 90 + Math.random() * 110,
      cx: fromLeft ? 480 + Math.random() * 240 : W - 480 - Math.random() * 240,
      cy: 80 + Math.random() * 140,
      tx: tx, ty: ty, t: 0, dur: 0.82 + Math.random() * 0.18,
      name: name, hit: false
    });
  }

  function impact(x, y, name) {
    for (var i = 0; i < 130; i++) {
      var a = Math.random() * Math.PI * 2, sp = Math.random() * 9 + 1.5;
      bursts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 1, decay: 0.012 + Math.random() * 0.014, size: Math.random() * 2.6 + 1.2,
        gold: Math.random() < 0.78 });
    }
    rings.push({ x: x, y: y, r: 12, max: 250, life: 1 });
    while (rings.length > 8) rings.shift();
    floaters.push({ x: Math.min(1500, Math.max(420, x + (Math.random() - 0.5) * 180)), y: y - 70, text: name + '  点亮星光', life: 1 });
    while (floaters.length > 3) floaters.shift();
    // 附近星粒被撞开
    for (var p = 0; p < particles.length; p++) {
      var pt = particles[p], dx = pt.x - x, dy = pt.y - y;
      var d2 = dx * dx + dy * dy;
      if (d2 < 26000) {
        var d = Math.sqrt(d2) || 1;
        pt.vx += dx / d * (9 - d / 60);
        pt.vy += dy / d * (9 - d / 60);
        pt.spark = 1;
      }
    }
    banner('✦ 欢迎 ' + name + ' 点亮年会星光 ✦');
  }

  var bannerTimer = null;
  function banner(text) {
    var el = $('welcomeBanner');
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(function () { el.classList.remove('show'); }, 3000);
  }

  var FW_COLORS = ['#f7d58c', '#59d4ff', '#ff6fa5', '#5ef2b0', '#fff3cf'];
  function launchFirework(power, names) {
    var n = Math.min(16, 4 + power * 2);
    for (var i = 0; i < n; i++) {
      shells.push({
        x: 180 + Math.random() * 1560, y: H + 20,
        tx: 220 + Math.random() * 1480, ty: 140 + Math.random() * 420,
        t: 0, dur: 0.7 + Math.random() * 0.45,
        color: FW_COLORS[i % FW_COLORS.length],
        count: 46 + Math.floor(Math.random() * 36)
      });
    }
    flash = Math.max(flash, 0.35);
    if (names && names.length) {
      banner('✦ ' + names.slice(0, 3).join('、') + ' 的许愿烟花 ✦');
    }
  }

  function explode(shell) {
    for (var i = 0; i < shell.count; i++) {
      var a = Math.random() * Math.PI * 2, sp = Math.random() * 7.5 + 1.2;
      fwParts.push({
        x: shell.tx, y: shell.ty,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 1, decay: 0.008 + Math.random() * 0.011,
        color: shell.color, size: Math.random() * 2.4 + 1.2
      });
    }
    rings.push({ x: shell.tx, y: shell.ty, r: 8, max: 170, life: 0.8 });
  }

  function doQuake(by) {
    shake = 1;
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i], dx = p.x - CX, dy = p.y - CY;
      var d = Math.sqrt(dx * dx + dy * dy) || 1;
      var force = 17 + Math.random() * 14;
      p.vx += (dx / d) * force + (Math.random() - 0.5) * 8;
      p.vy += (dy / d) * force + (Math.random() - 0.5) * 8;
      p.spark = 1;
    }
    if (by) banner('✦ ' + by + ' 引发星穹震荡 ✦');
  }

  function scatterParticles() {
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      p.x = Math.random() * W; p.y = Math.random() * H;
      p.vx = (Math.random() - 0.5) * 6; p.vy = (Math.random() - 0.5) * 6;
    }
  }

  /* ---- 弹幕轨道 ---- */
  var TRACKS = [318, 368, 752, 802];
  var trackBusy = [0, 0, 0, 0];
  function addDanmaku(text, name) {
    var track = 0, best = Infinity;
    for (var i = 0; i < 4; i++) {
      if (trackBusy[i] < best) { best = trackBusy[i]; track = i; }
    }
    var el = document.createElement('div');
    el.className = 'dm';
    var nameSpan = document.createElement('span');
    nameSpan.className = 'dm-name';
    nameSpan.textContent = name ? name + ' ·' : '';
    var txtSpan = document.createElement('span');
    txtSpan.textContent = text;
    el.appendChild(nameSpan); el.appendChild(txtSpan);
    el.style.top = TRACKS[track] + 'px';
    el.style.transform = 'translateX(' + W + 'px)';
    dmLayer.appendChild(el);
    var speed = 2.4 + Math.random() * 1.2;
    var obj = { el: el, x: W + 40, speed: speed, track: track };
    trackBusy[track] += 1;
    danmakuItems.push(obj);
  }
  var danmakuItems = [];

  /* ---- 主渲染循环 ---- */
  var lastCount = 0, targetCount = 0, shownCount = 0, goal = 600;
  var lastTime = performance.now();
  function loop(now) {
    var dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    var t = now / 1000;

    drawBg(t);
    ctx.clearRect(0, 0, W, H);

    if (shake > 0.01) {
      ctx.save();
      ctx.translate((Math.random() - 0.5) * shake * 14, (Math.random() - 0.5) * shake * 10);
      shake *= 0.9;
    } else {
      shake = 0;
      ctx.save();
    }

    heat *= Math.pow(0.986, dt * 60);
    var heatBoost = Math.min(1, heat / 900);
    var breathSpeed = 1.6 + heatBoost * 4.5;
    var glowGain = 1 + heatBoost * 0.9;
    if (flash > 0.01) {
      ctx.fillStyle = 'rgba(247,213,140,' + (flash * 0.16) + ')';
      ctx.fillRect(0, 0, W, H);
      flash *= 0.88;
    }

    // 星字底层柔光
    var halo = ctx.createRadialGradient(CX, CY, 60, CX, CY, 620);
    halo.addColorStop(0, 'rgba(89,212,255,' + (0.10 + heatBoost * 0.08) + ')');
    halo.addColorStop(0.55, 'rgba(212,175,55,' + (0.045 + heatBoost * 0.045) + ')');
    halo.addColorStop(1, 'rgba(4,11,28,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(240, 200, 1440, 720);

    // 待机星尘沿星轨环绕
    drawAmbientDust(t);

    // 周期性扫过字形的柔光带（约 8 秒一轮）
    var sweepX = 180 + ((t * 200) % 1560);

    // 星粒
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      var bx = Math.sin(t * breathSpeed + p.phase) * (1.6 + heatBoost * 2.4)
        + Math.sin(t * 0.55 + p.phase * 1.7) * 1.4;
      var by = Math.cos(t * breathSpeed * 0.85 + p.phase) * (1.6 + heatBoost * 2.4)
        + Math.sin(t * 0.8 + p.phase * 2.3) * 1.2;
      var tx = p.hx + bx, ty = p.hy + by;
      p.vx += (tx - p.x) * 0.032;
      p.vy += (ty - p.y) * 0.032;
      p.vx *= 0.86; p.vy *= 0.86;
      p.x += p.vx; p.y += p.vy;
      if (p.spark > 0) p.spark *= 0.94;
      var sw = Math.abs(tx - sweepX);
      var wave = sw < 110 ? Math.pow(1 - sw / 110, 2) : 0;
      var twinkle = 0.78 + 0.22 * Math.sin(t * 2.6 + p.phase);
      var alpha = Math.min(1, twinkle * glowGain + p.spark * 0.5 + wave * 0.42);
      ctx.fillStyle = p.gold
        ? 'rgba(247,213,140,' + alpha + ')'
        : 'rgba(89,212,255,' + alpha + ')';
      var sz = p.size * (1 + p.spark * 0.9 + heatBoost * 0.15 + wave * 0.12);
      ctx.fillRect(p.x - sz / 2, p.y - sz / 2, sz, sz);
      if (p.glow || p.spark > 0.35) {
        ctx.globalAlpha = Math.min(0.6, 0.22 * glowGain + p.spark * 0.4);
        ctx.drawImage(p.gold ? goldGlow : blueGlow, p.x - 15, p.y - 15, 30, 30);
        ctx.globalAlpha = 1;
      }
    }
    // 随机高亮迸发：无人签到时低频点缀，有热度时高频响应
    var sparkInterval = heatBoost > 0.15 ? 120 : 700 + Math.random() * 1300;
    if (now - lastSpark > sparkInterval) {
      lastSpark = now;
      var rp = particles[Math.floor(Math.random() * particles.length)];
      if (rp) rp.spark = 1;
      if (heatBoost <= 0.15 && rp && Math.random() < 0.35) {
        for (var sb = 0; sb < 3; sb++) {
          bursts.push({
            x: rp.x, y: rp.y,
            vx: (Math.random() - 0.5) * 2.2, vy: -Math.random() * 2 - 0.4,
            life: 0.6, decay: 0.022, size: 1.4, gold: Math.random() < 0.7
          });
        }
      }
    }

    // 流星
    for (var m = meteors.length - 1; m >= 0; m--) {
      var mt = meteors[m];
      mt.t += dt;
      var u = Math.min(1, mt.t / mt.dur);
      var e = 1 - Math.pow(1 - u, 2.2);
      var inv = 1 - e;
      var mx = inv * inv * mt.sx + 2 * inv * e * mt.cx + e * e * mt.tx;
      var my = inv * inv * mt.sy + 2 * inv * e * mt.cy + e * e * mt.ty;
      var pu = Math.max(0, u - 0.09);
      var pe = 1 - Math.pow(1 - pu, 2.2);
      var pui = 1 - pe;
      var px0 = pui * pui * mt.sx + 2 * pui * pe * mt.cx + pe * pe * mt.tx;
      var py0 = pui * pui * mt.sy + 2 * pui * pe * mt.cy + pe * pe * mt.ty;
      var grd = ctx.createLinearGradient(px0, py0, mx, my);
      grd.addColorStop(0, 'rgba(247,213,140,0)');
      grd.addColorStop(0.7, 'rgba(247,213,140,0.55)');
      grd.addColorStop(1, 'rgba(255,250,224,1)');
      ctx.strokeStyle = grd; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(px0, py0); ctx.lineTo(mx, my); ctx.stroke();
      ctx.globalAlpha = 0.85;
      ctx.drawImage(goldGlow, mx - 36, my - 36, 72, 72);
      ctx.globalAlpha = 1;
      if (u >= 1 && !mt.hit) {
        mt.hit = true;
        impact(mt.tx, mt.ty, mt.name);
        meteors.splice(m, 1);
      }
    }

    // 撞击迸发粒子
    for (var bi = bursts.length - 1; bi >= 0; bi--) {
      var b = bursts[bi];
      b.x += b.vx; b.y += b.vy; b.vx *= 0.96; b.vy = b.vy * 0.96 + 0.08;
      b.life -= b.decay;
      if (b.life <= 0) { bursts.splice(bi, 1); continue; }
      ctx.fillStyle = b.gold ? 'rgba(247,213,140,' + b.life + ')' : 'rgba(89,212,255,' + b.life + ')';
      ctx.fillRect(b.x, b.y, b.size, b.size);
    }

    // 扩散光环
    for (var ri = rings.length - 1; ri >= 0; ri--) {
      var rg = rings[ri];
      rg.r += (rg.max - rg.r) * 0.08 + 3;
      rg.life -= 0.024;
      if (rg.life <= 0 || rg.r >= rg.max) { rings.splice(ri, 1); continue; }
      ctx.strokeStyle = 'rgba(247,213,140,' + (rg.life * 0.75) + ')';
      ctx.lineWidth = 2 + rg.life * 3;
      ctx.beginPath(); ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2); ctx.stroke();
    }

    // 撞击浮字
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (var fi = floaters.length - 1; fi >= 0; fi--) {
      var fl = floaters[fi];
      fl.y -= 0.9; fl.life -= 0.011;
      if (fl.life <= 0) { floaters.splice(fi, 1); continue; }
      ctx.font = '700 32px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.shadowColor = 'rgba(247,213,140,0.9)'; ctx.shadowBlur = 18;
      ctx.fillStyle = 'rgba(255,240,196,' + fl.life + ')';
      ctx.fillText(fl.text, fl.x, fl.y);
      ctx.shadowBlur = 0;
    }

    // 烟花升空
    for (var si = shells.length - 1; si >= 0; si--) {
      var sh = shells[si];
      sh.t += dt;
      var su = Math.min(1, sh.t / sh.dur);
      var sx = sh.x + (sh.tx - sh.x) * su;
      var sy = sh.y + (sh.ty - sh.y) * (2 * su - su * su);
      ctx.strokeStyle = 'rgba(255,245,210,0.7)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(sx - (sh.tx - sh.x) * 0.03, sy + 14); ctx.lineTo(sx, sy); ctx.stroke();
      ctx.fillStyle = sh.color; ctx.beginPath(); ctx.arc(sx, sy, 3.5, 0, Math.PI * 2); ctx.fill();
      if (su >= 1) { explode(sh); shells.splice(si, 1); }
    }
    for (var wi = fwParts.length - 1; wi >= 0; wi--) {
      var fp = fwParts[wi];
      fp.x += fp.vx; fp.y += fp.vy;
      fp.vx *= 0.982; fp.vy = fp.vy * 0.982 + 0.05;
      fp.life -= fp.decay;
      if (fp.life <= 0) { fwParts.splice(wi, 1); continue; }
      ctx.globalAlpha = Math.max(0, fp.life);
      ctx.fillStyle = fp.color;
      ctx.beginPath(); ctx.arc(fp.x, fp.y, fp.size, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    // 弹幕
    for (var di = danmakuItems.length - 1; di >= 0; di--) {
      var dm = danmakuItems[di];
      dm.x -= dm.speed * (dt * 60);
      dm.el.style.transform = 'translateX(' + dm.x.toFixed(1) + 'px)';
      if (dm.x < -1500) {
        dm.el.remove(); trackBusy[dm.track] = Math.max(0, trackBusy[dm.track] - 1);
        danmakuItems.splice(di, 1);
      }
    }

    // 数字滚动
    shownCount += (targetCount - shownCount) * Math.min(1, dt * 7);
    if (Math.abs(targetCount - shownCount) < 0.5) shownCount = targetCount;
    $('countNum').textContent = Math.round(shownCount);
    $('energyNum').textContent = Math.round(heat).toLocaleString('en-US');
    $('energyFill').style.width = Math.min(100, heat / 12) + '%';
    $('energyCard').classList.toggle('hot', heat > 260);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  /* ---- 面板数据渲染 ---- */
  var recentList = [];
  function renderFeed() {
    feedEl.textContent = '';
    recentList.slice(0, 6).forEach(function (r, idx) {
      var item = document.createElement('div');
      item.className = 'feed-item' + (idx === 0 ? ' fresh' : '');
      var badge = document.createElement('div'); badge.className = 'badge';
      badge.textContent = (r.name || '星').charAt(0);
      var body = document.createElement('div'); body.className = 'feed-body';
      var top = document.createElement('div'); top.className = 'feed-top';
      var name = document.createElement('span'); name.className = 'feed-name'; name.textContent = r.name;
      var dept = document.createElement('span'); dept.className = 'feed-dept'; dept.textContent = r.dept;
      top.appendChild(name); top.appendChild(dept);
      var msg = document.createElement('div'); msg.className = 'feed-msg'; msg.textContent = r.msg;
      body.appendChild(top); body.appendChild(msg);
      item.appendChild(badge); item.appendChild(body);
      feedEl.appendChild(item);
    });
  }

  function renderDept(deptCounts) {
    var entries = Object.keys(deptCounts).map(function (k) {
      return { dept: k, n: deptCounts[k] || 0 };
    }).sort(function (a, b) { return b.n - a.n; });
    var max = Math.max(1, entries.length ? entries[0].n : 1);
    deptEl.textContent = '';
    entries.forEach(function (e) {
      var row = document.createElement('div'); row.className = 'dept-row';
      var head = document.createElement('div'); head.className = 'dept-head';
      var label = document.createElement('span'); label.textContent = e.dept;
      var val = document.createElement('b');
      val.textContent = e.n + ' 人';
      head.appendChild(label); head.appendChild(val);
      var track = document.createElement('div'); track.className = 'dept-track';
      var bar = document.createElement('div'); bar.className = 'dept-bar';
      bar.style.width = (e.n / max * 100) + '%';
      track.appendChild(bar);
      row.appendChild(head); row.appendChild(track);
      deptEl.appendChild(row);
    });
  }

  var blessingIdx = 0;
  function rotateBlessing() {
    var pool = H3C.BLESSINGS;
    blessingIdx = (blessingIdx + 1 + Math.floor(Math.random() * 3)) % pool.length;
    var el = $('blessingText');
    el.style.opacity = '0.25';
    setTimeout(function () {
      el.textContent = '「' + pool[blessingIdx] + '」';
      $('blessingFrom').textContent = '— H3C 存储产品线 · 全体伙伴';
      el.style.opacity = '1';
    }, 200);
  }
  $('blessingText').textContent = '「' + H3C.BLESSINGS[blessingIdx] + '」';
  $('blessingFrom').textContent = '— H3C 存储产品线 · 全体伙伴';
  setInterval(rotateBlessing, 6500);

  /* ---- 二维码（前端按 origin 计算，保留平台分享码以便手机 5G 扫码直达） ---- */
  var shareCode = new URLSearchParams(window.location.search).get('sharecode');
  var qrUrl = window.location.origin + '/' + (shareCode ? '?sharecode=' + encodeURIComponent(shareCode) : '');
  try {
    QRCode.draw($('qrCanvas'), qrUrl, { quiet: 2, scale: 6, foreground: '#0a1730', background: '#ffffff' });
  } catch (err) {
    console.error('QR render failed', err);
  }

  /* ---- 事件流 ---- */
  var lastSeq = 0;
  function applySnapshot(snap, isReset) {
    if (!snap) return;
    goal = snap.goal || 600;
    targetCount = snap.count || 0;
    $('goalText').textContent = '/ ' + goal;
    $('progressFill').style.width = Math.min(100, (targetCount / goal) * 100) + '%';
    callsTotal = snap.total_calls || 0;
    $('callsText').textContent = callsTotal.toLocaleString('en-US') + ' 次';
    recentList = snap.recent || [];
    renderFeed();
    renderDept(snap.dept_counts || {});
    if (isReset) {
      lastSeq = 0; shownCount = 0; heat = 0;
      scatterParticles();
      dmLayer.textContent = ''; danmakuItems = []; trackBusy = [0, 0, 0, 0];
    }
  }

  function onEvent(type, data) {
    if (!data) return;
    if (type === 'sync') {
      applySnapshot(data, false);
      return;
    }
    if (type === 'reset') {
      applySnapshot(data, true);
      return;
    }
    if (type === 'checkin') {
      var rec = data.record;
      if (rec && rec.seq > lastSeq) {
        lastSeq = rec.seq;
        recentList.unshift(rec);
        recentList = recentList.slice(0, 20);
        renderFeed();
        targetCount = data.count;
        $('progressFill').style.width = Math.min(100, (data.count / (goal || 600)) * 100) + '%';
        renderDept(data.dept_counts || {});
        launchMeteor(rec.name);
      }
      return;
    }
    if (type === 'starcall') {
      heat = Math.min(99999, heat + (data.delta || 1) * 26);
      callsTotal = data.total_calls || callsTotal;
      $('callsText').textContent = callsTotal.toLocaleString('en-US') + ' 次';
      return;
    }
    if (type === 'firework') {
      launchFirework(data.power || 1, data.names || []);
      return;
    }
    if (type === 'quake') {
      doQuake(data.by);
      return;
    }
    if (type === 'danmaku') {
      addDanmaku(data.text || '', data.name || '');
      return;
    }
  }

  function connectSSE() {
    var es = new EventSource('/api/events');
    ['sync', 'reset', 'checkin', 'starcall', 'firework', 'quake', 'danmaku'].forEach(function (type) {
      es.addEventListener(type, function (ev) {
        try { onEvent(type, JSON.parse(ev.data)); } catch (e) { console.error(e); }
      });
    });
    return es;
  }
  var es = connectSSE();
  setInterval(function () {
    if (!es || es.readyState !== EventSource.OPEN) {
      H3C.get('/api/state').then(function (s) { if (s && s.ok) applySnapshot(s, false); }).catch(function () {});
    }
  }, 3000);

  /* ---- 隐藏快捷键 ---- */
  document.addEventListener('keydown', function (e) {
    var k = (e.key || '').toLowerCase();
    if (k === 'f') {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
      } else {
        document.exitFullscreen && document.exitFullscreen();
      }
    } else if (k === 'q') {
      document.body.classList.toggle('qr-hidden');
    } else if (k === 'h') {
      document.body.classList.toggle('photo-mode');
    }
  });

  /* ---- 录屏自动灌数据 ---- */
  if (location.search.indexOf('demo=1') >= 0) {
    var demoTick = 0;
    setInterval(function () {
      demoTick++;
      var effect = demoTick % 3 === 0 ? 'firework' : (demoTick % 7 === 0 ? 'quake' : '');
      H3C.post('/api/admin/simulate', { n: 1, effect: effect }).catch(function () {});
    }, 1700);
  }
})();
