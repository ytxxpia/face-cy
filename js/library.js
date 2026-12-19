/* 人脸库管理：读取本地存储、删除与清空 */
(function(){
  'use strict';
  var S = window.FaceStore;

  var el = {
    tableWrap: document.getElementById('libTableWrap'),
    table: document.getElementById('libTable'),
    empty: document.getElementById('libEmpty'),
    summary: document.getElementById('libSummary'),
    status: document.getElementById('libStatus'),
    clear: document.getElementById('libClear'),
    notice: document.getElementById('libNotice')
  };

  function esc(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){
      return ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c];
    });
  }
  function say(msg){
    if (!msg){ el.notice.classList.remove('show'); el.notice.textContent = ''; return; }
    el.notice.textContent = msg; el.notice.classList.add('show');
  }
  function totalFeatures(list){
    return list.reduce(function(n, p){ return n + ((p.descriptors || []).length); }, 0);
  }

  function render(){
    var list = S.list();
    el.summary.textContent = '共 ' + list.length + ' 位成员';
    el.status.textContent = list.length
      ? (list.length + ' 位成员 · ' + totalFeatures(list) + ' 张特征')
      : '人脸库为空';

    if (!list.length){
      el.tableWrap.style.display = 'none';
      el.empty.style.display = 'block';
      return;
    }
    el.tableWrap.style.display = 'block';
    el.empty.style.display = 'none';
    el.table.innerHTML = list.map(function(p, i){
      var n = (p.descriptors || []).length;
      return '<tr>' +
        '<td class="mono">' + String(i + 1).padStart(2, '0') + '</td>' +
        '<td>' + esc(p.name) + '</td>' +
        '<td class="mono">' + n + ' 张</td>' +
        '<td><button class="btn btn-danger" data-del="' + i + '" style="padding:5px 10px;font-size:12.5px">移除</button></td>' +
      '</tr>';
    }).join('');
  }

  el.table.addEventListener('click', function(e){
    var b = e.target.closest ? e.target.closest('[data-del]') : null;
    if (!b) return;
    var i = parseInt(b.getAttribute('data-del'), 10);
    var list = S.list();
    var name = list[i] ? list[i].name : '';
    S.remove(i);
    render();
    say('已移除成员「' + name + '」。');
  });

  el.clear.addEventListener('click', function(){
    if (!S.count()){ say('人脸库已经是空的。'); return; }
    if (window.confirm('确定清空人脸库？此操作无法撤销。')){
      S.clear();
      render();
      say('人脸库已清空。');
    }
  });

  render();
})();
