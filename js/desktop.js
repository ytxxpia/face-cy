/* 桌面：开始菜单开关与时钟 */
(function(){
  'use strict';

  var startBtn = document.getElementById('startBtn');
  var startMenu = document.getElementById('startMenu');
  var clock = document.getElementById('clock');

  function setMenu(open){
    startMenu.classList.toggle('open', open);
    startBtn.classList.toggle('open', open);
    startBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  startBtn.addEventListener('click', function(e){
    e.stopPropagation();
    setMenu(!startMenu.classList.contains('open'));
  });
  document.addEventListener('click', function(e){
    if (!startMenu.contains(e.target) && e.target !== startBtn) setMenu(false);
  });
  document.addEventListener('keydown', function(e){
    if (e.key === 'Escape') setMenu(false);
  });

  var WD = ['周日','周一','周二','周三','周四','周五','周六'];
  function tick(){
    var d = new Date();
    var p = function(n){ return (n < 10 ? '0' : '') + n; };
    clock.innerHTML = p(d.getHours()) + ':' + p(d.getMinutes()) + '<br />' +
      (d.getMonth() + 1) + '/' + d.getDate() + ' ' + WD[d.getDay()];
  }
  tick();
  setInterval(tick, 10000);
})();
