/* H3C 存储年会 · 手机签到与互动 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var CID = H3C.clientId();
  var ME_KEY = 'h3c_starwall_me';
  var me = null;
  try { me = JSON.parse(localStorage.getItem(ME_KEY) || 'null'); } catch (e) { me = null; }

  var deptSelect = $('deptSelect'), nameInput = $('nameInput');
  var msgInput = $('msgInput'), suggestBox = $('suggestBox'), errorBar = $('errorBar');

  function fillDepartments(list) {
    var depts = (list && list.length) ? list : H3C.DEPARTMENTS;
    deptSelect.textContent = '';
    depts.forEach(function (d) {
      var o = document.createElement('option');
      o.value = d; o.textContent = d;
      deptSelect.appendChild(o);
    });
  }
  fillDepartments(H3C.DEPARTMENTS);
  H3C.get('/api/state').then(function (s) {
    if (s && s.info && s.info.departments) fillDepartments(s.info.departments);
  }).catch(function () {});

  function renderTags() {
    var box = $('blessingTags');
    box.textContent = '';
    H3C.shufflePick(H3C.BLESSINGS, 5).forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'tag'; b.textContent = t;
      b.addEventListener('click', function () {
        msgInput.value = t;
        H3C.vibrate(10);
      });
      box.appendChild(b);
    });
  }
  renderTags();
  $('refreshTags').addEventListener('click', renderTags);

  function showError(msg) {
    errorBar.textContent = msg;
    errorBar.style.display = 'block';
  }
  function hideError() {
    errorBar.style.display = 'none';
    errorBar.textContent = '';
  }

  /* ---- 姓名联想（内嵌流，不遮挡后续字段） ---- */
  var suggestTimer = null;
  function hideSuggest() { suggestBox.classList.add('hidden'); suggestBox.textContent = ''; }
  nameInput.addEventListener('input', function () {
    hideError();
    var q = nameInput.value.trim();
    clearTimeout(suggestTimer);
    if (!q) { hideSuggest(); return; }
    suggestTimer = setTimeout(function () {
      H3C.get('/api/contacts/suggest?q=' + encodeURIComponent(q)).then(function (res) {
        if (!res || !res.ok || nameInput.value.trim() !== q) return;
        var items = res.items || [];
        if (!items.length) { hideSuggest(); return; }
        var exact = items.find(function (it) { return it.name === q; });
        if (exact) deptSelect.value = exact.dept;
        suggestBox.textContent = '';
        items.forEach(function (it) {
          var row = document.createElement('div');
          row.className = 'suggest-item';
          var b = document.createElement('b'); b.textContent = it.name;
          var s = document.createElement('span'); s.textContent = it.dept;
          row.appendChild(b); row.appendChild(s);
          row.addEventListener('click', function () {
            nameInput.value = it.name;
            deptSelect.value = it.dept;
            hideSuggest();
            H3C.vibrate(10);
          });
          suggestBox.appendChild(row);
        });
        suggestBox.classList.remove('hidden');
      }).catch(function () { hideSuggest(); });
    }, 120);
  });
  nameInput.addEventListener('blur', function () { setTimeout(hideSuggest, 180); });

  /* ---- 签到提交 ---- */
  var submitting = false;
  $('submitBtn').addEventListener('click', function () {
    if (submitting) return;
    var name = nameInput.value.trim();
    if (!name) { showError('请先填写姓名'); nameInput.focus(); return; }
    if (name.length > 20) { showError('姓名不能超过 20 个字'); return; }
    hideError();
    submitting = true;
    $('submitBtn').disabled = true;
    H3C.post('/api/checkin', {
      name: name,
      dept: deptSelect.value,
      msg: msgInput.value.trim(),
      client_id: CID
    }).then(function (res) {
      submitting = false;
      $('submitBtn').disabled = false;
      var d = res.data || {};
      if (d.ok && d.record) {
        me = d.record;
        try { localStorage.setItem(ME_KEY, JSON.stringify(me)); } catch (e) {}
        $('starBox').classList.add('lit');
        setTimeout(showDone, 660);
        H3C.vibrate([18, 40, 28]);
      } else {
        showError(d.message || '签到失败，请稍后再试');
      }
    }).catch(function () {
      submitting = false;
      $('submitBtn').disabled = false;
      showError('网络不太稳，请再试一次');
    });
  });

  /* ---- 已签到状态与互动 ---- */
  var cooldowns = { firework: 0, quake: 0, danmaku: 0 };
  var toastTimer = null;
  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.style.display = 'none'; }, 3200);
  }
  function setCooldown(type, ms) {
    cooldowns[type] = Date.now() + ms;
    updateCooldowns();
  }
  function updateCooldowns() {
    var now = Date.now();
    ['firework', 'quake', 'danmaku'].forEach(function (k) {
      var remain = Math.max(0, cooldowns[k] - now);
      var btn = k === 'firework' ? $('fireworkBtn') : (k === 'quake' ? $('quakeBtn') : $('dmSendBtn'));
      btn.disabled = remain > 0;
      if (k === 'firework') $('fireworkSub').textContent = remain > 0 ? '冷却 ' + Math.ceil(remain / 1000) + 's' : '点亮夜空';
      if (k === 'quake') $('quakeSub').textContent = remain > 0 ? '冷却 ' + Math.ceil(remain / 1000) + 's' : '全场震荡';
    });
  }
  setInterval(updateCooldowns, 120);

  function handleActionError(res) {
    var d = res.data || {};
    if (res.status === 429 && d.code === 'COOLDOWN') {
      var sec = Math.max(1, Math.ceil((d.remain_ms || 1000) / 1000));
      toast('冷却中，请 ' + sec + ' 秒后再试');
      return sec * 1000;
    }
    toast(d.message || '互动失败，请稍后再试');
    return 0;
  }

  function doAction(type, extra) {
    var body = Object.assign({ type: type, client_id: CID, name: me ? me.name : '星友' }, extra || {});
    return H3C.post('/api/action', body);
  }

  // 打 Call：本地 0.5s 节流合并 delta
  var pendingCall = 0, callTimer = null;
  $('callBtn').addEventListener('click', function () {
    if (!me) return;
    pendingCall += 1;
    H3C.vibrate(12);
    var btn = $('callBtn');
    btn.classList.remove('pulse');
    void btn.offsetWidth;
    btn.classList.add('pulse');
    if (callTimer) return;
    callTimer = setTimeout(function () {
      var delta = pendingCall;
      pendingCall = 0;
      callTimer = null;
      doAction('starcall', { delta: delta }).catch(function () {});
    }, 500);
  });

  $('fireworkBtn').addEventListener('click', function () {
    if (!me) return;
    H3C.vibrate(20);
    doAction('firework', { power: 2 }).then(function (res) {
      if (res.data && res.data.ok) { setCooldown('firework', 15000); toast('许愿烟花已升空'); }
      else handleActionError(res);
    }).catch(function () { toast('网络不太稳，请再试一次'); });
  });

  $('quakeBtn').addEventListener('click', function () {
    if (!me) return;
    H3C.vibrate([18, 30, 18]);
    doAction('quake').then(function (res) {
      if (res.data && res.data.ok) { setCooldown('quake', 45000); toast('星穹震荡已触发'); }
      else handleActionError(res);
    }).catch(function () { toast('网络不太稳，请再试一次'); });
  });

  $('dmInput').addEventListener('input', function () {
    $('dmHint').textContent = $('dmInput').value.length + ' / 36 字';
  });
  $('dmSendBtn').addEventListener('click', function () {
    if (!me) return;
    var text = $('dmInput').value.trim();
    if (!text) { toast('先写点祝福再发送'); return; }
    if (text.length > 36) { toast('弹幕最多 36 字'); return; }
    H3C.vibrate(12);
    doAction('danmaku', { text: text }).then(function (res) {
      if (res.data && res.data.ok) {
        $('dmInput').value = '';
        $('dmHint').textContent = '0 / 36 字';
        setCooldown('danmaku', 8000);
        toast('弹幕已飞上大屏');
      } else {
        var ms = handleActionError(res);
        if (ms) setCooldown('danmaku', ms);
      }
    }).catch(function () { toast('网络不太稳，请再试一次'); });
  });

  function refreshLiveCount() {
    H3C.get('/api/state').then(function (s) {
      if (s && typeof s.count === 'number') $('liveCount').textContent = s.count;
    }).catch(function () {});
  }

  function showDone() {
    if (!me) return;
    $('formView').classList.add('hidden');
    $('doneView').classList.remove('hidden');
    $('doneName').textContent = me.name || '星友';
    $('doneDept').textContent = me.dept || 'H3C 存储';
    $('doneMsg').textContent = '「' + (me.msg || H3C.BLESSINGS[0]) + '」';
    refreshLiveCount();
  }

  if (me && me.name) showDone();
  setInterval(function () { if (me) refreshLiveCount(); }, 4000);
})();
