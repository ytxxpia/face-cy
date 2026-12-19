/* 离线资源通道：内置库与模型全部从内存取，外部请求原样放行 */
(function(){
  window.__FACE_ASSETS__ = window.__FACE_ASSETS__ || { json:{}, bin:{} };
  var cache = {};
  function toBuf(b64){
    var s = atob(b64), n = s.length, out = new Uint8Array(n);
    for (var i = 0; i < n; i++) out[i] = s.charCodeAt(i);
    return out.buffer;
  }
  var orig = (typeof window.fetch === 'function') ? window.fetch.bind(window) : null;
  window.fetch = function(input, init){
    var url = '';
    if (typeof input === 'string') url = input;
    else if (input && input.url) url = input.url;
    var name = url.split('?')[0].split('#')[0].split('/').filter(Boolean).pop() || '';
    var assets = window.__FACE_ASSETS__;
    if (assets.json[name]) {
      return Promise.resolve(new Response(assets.json[name], { status:200, headers:{ 'Content-Type':'application/json' } }));
    }
    if (assets.bin[name]) {
      if (!cache[name]) cache[name] = toBuf(assets.bin[name]);
      return Promise.resolve(new Response(cache[name], { status:200, headers:{ 'Content-Type':'application/octet-stream' } }));
    }
    if (orig) return orig(input, init);
    return Promise.reject(new Error('offline-asset-missing: ' + url));
  };
})();
