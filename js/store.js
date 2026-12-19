/* 人脸库本地存储：多页面共享同一份数据 */
(function(){
  'use strict';
  var KEY = 'faceWorkbench.people.v1';

  function read(){
    try {
      var v = JSON.parse(localStorage.getItem(KEY));
      return Array.isArray(v) ? v : [];
    } catch(e){ return []; }
  }
  function write(list){
    try { localStorage.setItem(KEY, JSON.stringify(list)); } catch(e){}
  }
  function toArray(descriptor){
    return Array.prototype.slice.call(descriptor);
  }

  window.FaceStore = {
    /* 供引擎使用：descriptors 转回 Float32Array */
    all: function(){
      return read().map(function(p){
        return {
          name: p.name,
          descriptors: (p.descriptors || []).map(function(d){ return new Float32Array(d); })
        };
      });
    },
    /* 供页面渲染使用：原始结构 */
    list: read,
    add: function(name, descriptor){
      var list = read(), arr = toArray(descriptor), hit = null;
      for (var i = 0; i < list.length; i++){ if (list[i].name === name){ hit = list[i]; break; } }
      if (hit){ hit.descriptors.push(arr); }
      else { list.push({ name: name, descriptors: [arr] }); }
      write(list);
      return list;
    },
    remove: function(index){
      var list = read();
      if (index >= 0 && index < list.length){ list.splice(index, 1); write(list); }
      return list;
    },
    clear: function(){ write([]); },
    count: function(){ return read().length; }
  };
})();
