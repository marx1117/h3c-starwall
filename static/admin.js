/* H3C 存储年会 · 主持人后台 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var enabled = true;
  var sc = new URLSearchParams(window.location.search).get('sharecode');
  if (sc) {
    document.querySelectorAll('.links a').forEach(function (a) {
      a.href += (a.href.indexOf('?') >= 0 ? '&' : '?') + 'sharecode=' + encodeURIComponent(sc);
    });
  }
  var departments = H3C.DEPARTMENTS.slice();
  H3C.get('/api/state').then(function (s) {
    if (s && s.info && s.info.departments && s.info.departments.length) {
      departments = s.info.departments;
      refreshContacts();
    }
  }).catch(function () {});

  function refreshContacts() {
    H3C.get('/api/contacts').then(function (res) {
      if (!res || !res.ok) return;
      $('contactCount').textContent = '共 ' + res.total + ' 人';
      var tb = $('rosterRows'); tb.textContent = '';
      $('rosterEmpty').style.display = res.total ? 'none' : 'block';
      (res.items || []).forEach(function (c, i) {
        var tr = document.createElement('tr');
        function cell(text) {
          var td = document.createElement('td'); td.textContent = text; return td;
        }
        tr.appendChild(cell(String(i + 1)));
        tr.appendChild(cell(c.name));
        var deptTd = document.createElement('td');
        var sel = document.createElement('select');
        departments.forEach(function (d) {
          var o = document.createElement('option'); o.value = d; o.textContent = d;
          if (d === c.dept) o.selected = true;
          sel.appendChild(o);
        });
        if (departments.indexOf(c.dept) < 0) {
          var o2 = document.createElement('option'); o2.value = c.dept; o2.textContent = c.dept; o2.selected = true;
          sel.appendChild(o2);
        }
        sel.addEventListener('change', function () {
          H3C.post('/api/admin/contact_update', { name: c.name, dept: sel.value }).then(function (r) {
            $('importMsg').textContent = r.data && r.data.ok
              ? c.name + ' 已调整到 ' + r.data.dept : '部门修改失败';
          });
        });
        deptTd.appendChild(sel);
        tr.appendChild(deptTd);
        var opTd = document.createElement('td');
        var del = document.createElement('button');
        del.type = 'button'; del.className = 'link-del'; del.textContent = '删除';
        del.addEventListener('click', function () {
          H3C.post('/api/admin/contact_delete', { name: c.name }).then(function () { refreshContacts(); });
        });
        opTd.appendChild(del); tr.appendChild(opTd);
        tb.appendChild(tr);
      });
    }).catch(function () {});
  }
  refreshContacts();

  function render(snap) {
    if (!snap) return;
    var count = snap.count || 0, goal = snap.goal || 600;
    $('statCount').textContent = count;
    $('statCalls').textContent = (snap.total_calls || 0).toLocaleString('en-US');
    $('statBar').style.width = Math.min(100, count / goal * 100) + '%';
    $('goalNote').textContent = '目标 ' + goal + ' 人 · ' + Math.round(count / goal * 100) + '%';
    var dc = snap.dept_counts || {};
    var SHORT = {
      '存储测试部': '测试', '存储软件开发部': '软开', '存储维护部': '维护',
      '存储系统部': '系统', '存储硬件与OEM产品开发部': '硬件OEM', '存储产品线': '产品线'
    };
    $('deptNote').textContent = H3C.DEPARTMENTS.map(function (d) {
      return (SHORT[d] || d.replace(/^存储/, '').replace(/部$/, '')) + ' ' + (dc[d] || 0);
    }).join(' / ');
    if (typeof snap.interaction_enabled === 'boolean') {
      enabled = snap.interaction_enabled;
      $('switchBtn').classList.toggle('on', enabled);
      $('switchText').textContent = enabled ? '开启中' : '已暂停';
    }
    var tb = $('rows'); tb.textContent = '';
    (snap.recent || []).forEach(function (r) {
      var tr = document.createElement('tr');
      function cell(text, cls) {
        var td = document.createElement('td');
        if (cls) td.className = cls;
        td.textContent = text;
        return td;
      }
      tr.appendChild(cell('NO.' + String(r.seq).padStart(4, '0')));
      tr.appendChild(cell(r.name));
      tr.appendChild(cell(r.dept));
      tr.appendChild(cell(r.msg, 'msg-cell'));
      tr.appendChild(cell(H3C.fmtTime(r.ts)));
      var srcTd = document.createElement('td');
      var tag = document.createElement('span');
      tag.className = 'tag' + (r.source === 'demo' ? ' demo' : '');
      tag.textContent = r.source === 'demo' ? '演示' : '真人';
      srcTd.appendChild(tag);
      tr.appendChild(srcTd);
      tb.appendChild(tr);
    });
  }

  function refresh() {
    H3C.get('/api/state').then(render).catch(function () {});
  }
  refresh();
  setInterval(refresh, 3000);

  // SSE 实时同步
  try {
    var es = new EventSource('/api/events');
    ['sync', 'reset', 'checkin', 'starcall', 'firework', 'quake', 'danmaku'].forEach(function (t) {
      es.addEventListener(t, function () { refresh(); });
    });
  } catch (e) {}

  $('switchBtn').addEventListener('click', function () {
    var next = !enabled;
    H3C.post('/api/admin/interaction_toggle', { enabled: next }).then(function (res) {
      if (res.data && res.data.ok) {
        enabled = next;
        $('switchBtn').classList.toggle('on', enabled);
        $('switchText').textContent = enabled ? '开启中' : '已暂停';
        $('switchNote').textContent = enabled ? '观众互动已恢复' : '观众互动已暂停（主持人彩排可用）';
      }
    });
  });

  $('importBtn').addEventListener('click', function () {
    var text = $('importText').value.trim();
    if (!text) { $('importMsg').textContent = '请先粘贴名单或选择文件'; return; }
    H3C.post('/api/admin/import_text', {
      text: text,
      replace: $('replaceCheck').checked
    }).then(function (res) {
      var d = res.data || {};
      $('importMsg').textContent = d.ok
        ? '导入完成：新增 ' + d.added + ' 人，更新 ' + d.updated + ' 人，跳过无部门行 ' + d.skipped + ' 行；总表共 ' + d.total + ' 人'
        : (d.message || '导入失败');
      refreshContacts();
    }).catch(function () { $('importMsg').textContent = '网络异常，导入失败'; });
  });

  $('importFile').addEventListener('change', function () {
    var f = this.files && this.files[0];
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      $('importText').value = String(reader.result || '').replace(/\r\n/g, '\n');
      $('importMsg').textContent = '已载入文件 ' + f.name + '，确认后点「导入名单」';
    };
    reader.readAsText(f, 'utf-8');
    this.value = '';
  });

  $('clearContactsBtn').addEventListener('click', function () {
    if (!window.confirm('确定清空姓名联想名单？不影响已产生的签到记录。')) return;
    H3C.post('/api/admin/clear_contacts', {}).then(function (res) {
      var d = res.data || {};
      $('importMsg').textContent = d.ok ? '已清空 ' + d.removed + ' 条联想联系人' : '清空失败';
      refreshContacts();
    });
  });

  document.querySelectorAll('[data-sim]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var n = parseInt(btn.getAttribute('data-sim'), 10) || 5;
      H3C.post('/api/admin/simulate', { n: n, effect: n >= 20 ? 'firework' : '' }).then(function (res) {
        $('toolMsg').textContent = res.data && res.data.ok
          ? '已模拟签到 ' + n + ' 人，当前总计 ' + res.data.count + ' 人'
          : '模拟失败';
      });
    });
  });

  document.querySelectorAll('[data-effect]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var type = btn.getAttribute('data-effect');
      H3C.post('/api/action', {
        type: type, client_id: 'admin-console', name: '主持人', power: type === 'firework' ? 3 : 1
      }).then(function (res) {
        $('toolMsg').textContent = res.data && res.data.ok
          ? (type === 'firework' ? '已进入大屏烟花雨' : '已触发大屏星穹震荡')
          : ('触发失败：' + (res.data && res.data.message || '冷却中'));
      });
    });
  });

  $('clearDemoBtn').addEventListener('click', function () {
    H3C.post('/api/admin/clear_demo', {}).then(function (res) {
      var d = res.data || {};
      $('toolMsg').textContent = d.ok
        ? '已清除 ' + d.removed + ' 条演示签到，真人签到保留 ' + d.count + ' 人'
        : '清除失败';
    });
  });

  $('resetBtn').addEventListener('click', function () {
    if (!window.confirm('确定全量重置？将清空所有签到与打 Call 记录，且不可恢复。')) return;
    H3C.post('/api/admin/reset', { confirm: 'RESET' }).then(function (res) {
      $('toolMsg').textContent = res.data && res.data.ok ? '已全量重置，大屏星光重散' : '重置失败';
    });
  });
})();
