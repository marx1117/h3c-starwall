/* 全局共享：祝福池、部门、工具 */
(function (global) {
  'use strict';
  var BLESSINGS = [
    '每一比特都算数，每一份努力都闪光！',
    '存得下星辰大海，载得起万家灯火！',
    'RAID 护体数据稳，容灾双活岁岁安！',
    '快照留住好时光，备份守住全年旺！',
    '烦恼重删掉，快乐装满仓！',
    '时延一路走低，幸福一路飙升！',
    '集群稳如泰山，扩容一键到位！',
    'EC 冗余护周全，团队协作大团圆！',
    '告警零新增，系统不抖动，安稳过大年！',
    '7×24 小时不停摆，365 天好运常在！',
    '全闪加速启新程，好运永远不“掉线”！',
    '羊帆起航正当时，福气满仓新征程！'
  ];
  var DEPARTMENTS = ['存储测试部', '存储软件开发部', '存储维护部', '存储系统部', '存储硬件与OEM产品开发部', '存储产品线'];

  function clientId() {
    var k = 'h3c_starwall_client_id';
    var v = null;
    try { v = localStorage.getItem(k); } catch (e) {}
    if (!v) {
      v = 'c_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
      try { localStorage.setItem(k, v); } catch (e) {}
    }
    return v;
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function fmtTime(ts) {
    try {
      var d = new Date(ts);
      if (isNaN(d.getTime())) return '';
      var p = function (n) { return n < 10 ? '0' + n : '' + n; };
      return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
    } catch (e) { return ''; }
  }

  function shufflePick(arr, n) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a.slice(0, n);
  }

  function post(url, body) {
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {})
    }).then(function (r) {
      return r.json().then(function (j) { return { status: r.status, data: j }; });
    });
  }

  function get(url) {
    return fetch(url, { cache: 'no-store' }).then(function (r) { return r.json(); });
  }

  function vibrate(ms) {
    try {
      if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) {
        navigator.vibrate(ms || 18);
      }
    } catch (e) {}
  }

  global.H3C = {
    BLESSINGS: BLESSINGS,
    DEPARTMENTS: DEPARTMENTS,
    clientId: clientId,
    esc: esc,
    fmtTime: fmtTime,
    shufflePick: shufflePick,
    post: post,
    get: get,
    vibrate: vibrate
  };
})(window);
