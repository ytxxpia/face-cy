/* 窗口标题栏装饰按钮：本应用为多页面结构，最小化 / 最大化不适用，给出提示即可 */
(function(){
  'use strict';
  var MSG = '这是多页面版应用，窗口已在桌面任务栏中；最小化 / 最大化不适用。';

  function tip(){
    var n = document.getElementById('notice') || document.getElementById('libNotice');
    if (n){ n.textContent = MSG; n.classList.add('show'); }
  }
  ['winMin', 'winMax'].forEach(function(id){
    var b = document.getElementById(id);
    if (b) b.addEventListener('click', tip);
  });
})();
