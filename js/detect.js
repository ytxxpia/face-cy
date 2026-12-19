/* 人脸检测工作台：画面源管理、参数联动、结果与人脸库渲染 */
(function(){
  'use strict';
  var E = window.FaceEngine;
  var S = window.FaceStore;

  var el = {
    engStatus: document.getElementById('engStatus'),
    engBackend: document.getElementById('engBackend'),
    stage: document.getElementById('stage'),
    stageBox: document.getElementById('stageBox'),
    stageEmpty: document.getElementById('stageEmpty'),
    video: document.getElementById('video'),
    file: document.getElementById('file'),
    btnCam: document.getElementById('btnCam'),
    btnUpload: document.getElementById('btnUpload'),
    btnDemo: document.getElementById('btnDemo'),
    btnReset: document.getElementById('btnReset'),
    notice: document.getElementById('notice'),
    srcInfo: document.getElementById('srcInfo'),
    rngSize: document.getElementById('rngSize'),
    rngScore: document.getElementById('rngScore'),
    rngThr: document.getElementById('rngThr'),
    vSize: document.getElementById('vSize'),
    vScore: document.getElementById('vScore'),
    vThr: document.getElementById('vThr'),
    presets: document.getElementById('sizePresets'),
    swLand: document.getElementById('swLand'),
    swProf: document.getElementById('swProf'),
    swIdent: document.getElementById('swIdent'),
    regHint: document.getElementById('regHint'),
    kMs: document.getElementById('kMs'),
    kFps: document.getElementById('kFps'),
    kFaces: document.getElementById('kFaces'),
    kPeople: document.getElementById('kPeople'),
    resTip: document.getElementById('resTip'),
    faces: document.getElementById('faces'),
    facesEmpty: document.getElementById('facesEmpty'),
    roster: document.getElementById('roster'),
    rosterEmpty: document.getElementById('rosterEmpty')
  };

  var state = {
    phase: 'boot', mode: 'idle', source: null, sourceLabel: '未加载',
    faces: [], lastMs: null, fpsTicks: [], loopToken: 0, timer: null
  };

  var svgCam = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M15 10.5 20 7v10l-5-3.5"/><rect x="3" y="6" width="12" height="12" rx="2.5"/></svg>';
  var fmt = E.fmt, esc = E.esc;

  function say(msg){
    if (!msg){ el.notice.classList.remove('show'); el.notice.textContent = ''; return; }
    el.notice.textContent = msg; el.notice.classList.add('show');
  }
  function setPhase(phase, text){
    state.phase = phase;
    el.engStatus.textContent = text;
  }

  /* ---------- 画面 ---------- */
  function fitCanvas(w, h){
    el.stage.width = Math.max(2, Math.round(w));
    el.stage.height = Math.max(2, Math.round(h));
    el.srcInfo.innerHTML = '当前画面源：<b>' + esc(state.sourceLabel) + '</b> · 画布尺寸 <b class="mono">' + el.stage.width + ' × ' + el.stage.height + '</b>';
  }
  function paintFrame(){
    if (!state.source) return;
    var ctx = el.stage.getContext('2d');
    ctx.clearRect(0, 0, el.stage.width, el.stage.height);
    try { ctx.drawImage(state.source, 0, 0, el.stage.width, el.stage.height); } catch(e){}
  }
  function clearStage(){
    el.stage.getContext('2d').clearRect(0, 0, el.stage.width, el.stage.height);
  }
  function scaleSource(img, maxW){
    var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    if (w <= maxW) return { node: img, w: w, h: h };
    var c = document.createElement('canvas');
    c.width = maxW; c.height = Math.round(h * maxW / w);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return { node: c, w: c.width, h: c.height };
  }
  function fpsNow(){
    var t = state.fpsTicks;
    if (t.length < 2) return null;
    var span = (t[t.length - 1] - t[0]) / 1000;
    return span > 0 ? (t.length - 1) / span : null;
  }

  /* ---------- 推理 ---------- */
  async function infer(sourceNode){
    var r = await E.detect(sourceNode);
    var now = Date.now();
    state.fpsTicks.push(now);
    while (state.fpsTicks.length > 12) state.fpsTicks.shift();
    return r;
  }

  /* ---------- 引擎 ---------- */
  async function boot(){
    setPhase('boot', '正在初始化推理引擎');
    try {
      await E.init(function(text){ setPhase('boot', text); });
      el.engBackend.textContent = E.backend;
      setPhase('ready', '推理引擎就绪');
      enableControls(true);
      if (!state.source) setTimeout(function(){ if (state.mode === 'idle' && state.phase === 'ready') useDemo(); }, 420);
    } catch(err){
      setPhase('error', '模型加载失败');
      say('内置模型解码失败：' + ((err && err.message) || err) + '。请刷新页面重试。');
    }
  }
  function enableControls(on){
    [el.btnCam, el.btnUpload, el.btnDemo, el.btnReset, el.rngSize, el.rngScore, el.rngThr, el.swLand, el.swProf, el.swIdent]
      .forEach(function(n){ if (n) n.disabled = !on; });
  }

  /* ---------- 渲染 ---------- */
  function render(){
    var f = state.faces;
    el.kFaces.textContent = String(f.length);
    el.kPeople.textContent = String(S.count());
    var fps = fpsNow();
    el.kFps.innerHTML = (fps ? fmt(fps, 1) : '—') + '<span class="u">fps</span>';
    el.kMs.innerHTML = (state.lastMs ? fmt(state.lastMs, 0) : '—') + '<span class="u">ms</span>';

    var busy = state.mode === 'camera';
    el.btnCam.innerHTML = svgCam + (busy ? '关闭摄像头' : '开启摄像头');
    el.btnCam.className = 'btn ' + (busy ? 'btn-danger' : 'btn-primary');

    el.srcInfo.innerHTML = '当前画面源：<b>' + esc(state.sourceLabel) + '</b> · 画布尺寸 <b class="mono">' + el.stage.width + ' × ' + el.stage.height + '</b>';
    el.stageEmpty.style.display = state.source ? 'none' : 'flex';
    el.resTip.textContent = state.faces.length
      ? ('检测到 ' + state.faces.length + ' 张人脸 · ' + state.sourceLabel)
      : (state.source ? '尚未检测到人脸' : '尚未检测');

    renderFaces();
    renderRoster();
    [el.rngSize, el.rngScore, el.rngThr].forEach(function(r){ if (r) r.disabled = state.phase !== 'ready'; });
    el.regHint.textContent = S.count()
      ? ('已注册 ' + S.count() + ' 位成员，新成员可在结果卡直接加入。')
      : '检测到人脸后，在下方结果卡里填写姓名即可注册。';
  }
  function renderFaces(){
    if (!state.faces.length){
      el.faces.innerHTML = '';
      el.facesEmpty.style.display = 'block';
      return;
    }
    el.facesEmpty.style.display = 'none';
    var defName = '成员 ' + String(S.count() + 1).padStart(2, '0');
    el.faces.innerHTML = state.faces.map(function(f){
      var known = f.match && f.match.known;
      var idRow = known
        ? ('<div class="who">' + esc(f.match.label) + '<small>特征距离 ' + fmt(f.match.distance, 2) + '</small></div>')
        : '<div class="who">' + (f.match ? '未匹配' : '未注册') + '<small>' + (f.match ? '最近距离 ' + fmt(f.match.distance, 2) : '等待加入人脸库') + '</small></div>';
      var mets = ['置信度 <b>' + fmt(f.score * 100, 0) + '%</b>'];
      if (f.age !== null) mets.push('年龄 <b>' + Math.round(f.age) + '</b>');
      if (f.gender) mets.push((f.gender === 'male' ? '男性' : '女性') + (f.genderProbability !== null ? ' <b>' + fmt(f.genderProbability * 100, 1) + '%</b>' : ''));
      if (f.expression) mets.push('表情 <b>' + E.exprName(f.expression.name) + ' ' + fmt(f.expression.p * 100, 0) + '%</b>');
      if (f.descriptor) mets.push('特征向量 <b>128 维</b>');
      return '<div class="face' + (known ? ' known' : '') + '" data-i="' + f.i + '">' +
        '<div class="face-head"><span class="badge">' + (f.i + 1) + '</span>' + idRow + '</div>' +
        '<div class="metrics">' + mets.map(function(m){ return '<span>' + m + '</span>'; }).join('') + '</div>' +
        '<div class="regrow"><input type="text" value="' + esc(defName) + '" aria-label="成员姓名" />' +
        '<button class="btn btn-primary" data-act="reg">加入人脸库</button></div>' +
      '</div>';
    }).join('');
  }
  function renderRoster(){
    var list = S.list();
    if (!list.length){ el.roster.innerHTML = ''; el.rosterEmpty.style.display = 'block'; return; }
    el.rosterEmpty.style.display = 'none';
    el.roster.innerHTML = list.map(function(p, i){
      return '<div class="mem"><span class="nm">' + esc(p.name) + '</span><span class="ct">' + (p.descriptors || []).length + ' 张特征</span>' +
        '<button data-act="del" data-p="' + i + '" title="移除">×</button></div>';
    }).join('');
  }
  function refreshPeople(){ E.setPeople(S.all()); render(); }

  /* ---------- 画面源 ---------- */
  function sourceMeta(node, label, w, h){
    state.source = node; state.sourceLabel = label;
    fitCanvas(w, h);
    render();
  }
  async function runStill(node, label, w, h){
    state.loopToken++;
    state.mode = 'image';
    sourceMeta(node, label, w, h);
    paintFrame();
    try {
      var r = await infer(el.stage);
      state.faces = r.faces; state.lastMs = r.ms;
      paintFrame(); E.drawOverlay(el.stage, state.faces);
    } catch(err){ say('推理失败：' + ((err && err.message) || err)); }
    render();
  }
  function useDemo(){
    if (state.phase !== 'ready') return;
    var data = window.__FACE_ASSETS__.demo;
    if (!data){ say('演示照片资源缺失。'); return; }
    var img = new Image();
    img.onload = function(){ var s = scaleSource(img, 1024); runStill(s.node, '内置演示照片', s.w, s.h); };
    img.onerror = function(){ say('演示照片解码失败。'); };
    img.src = 'data:image/jpeg;base64,' + data;
  }
  function useFile(file){
    if (!file || !file.type || !file.type.match(/^image\//)){ say('请选择图片文件。'); return; }
    var fr = new FileReader();
    fr.onload = function(){
      var img = new Image();
      img.onload = function(){ var s = scaleSource(img, 1280); runStill(s.node, file.name, s.w, s.h); };
      img.onerror = function(){ say('该图片无法解码。'); };
      img.src = fr.result;
    };
    fr.onerror = function(){ say('读取文件失败。'); };
    fr.readAsDataURL(file);
  }
  async function startCamera(){
    if (state.stream){ stopCamera(); return; }
    say('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){
      say('当前浏览器不支持摄像头采集，请改用上传照片或演示照片。'); return;
    }
    try {
      var stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 960 }, height: { ideal: 720 } }, audio: false });
      state.stream = stream;
      el.video.srcObject = stream;
      await el.video.play();
      state.loopToken++;
      state.mode = 'camera';
      sourceMeta(el.video, '摄像头实时画面', el.video.videoWidth || 960, el.video.videoHeight || 540);
      paintFrame(); render(); loop();
    } catch(err){
      say('无法开启摄像头（' + ((err && (err.name || err.message)) || '') + '）。可直接用上传照片或载入演示照片识别。');
      render();
    }
  }
  function stopCamera(){
    state.loopToken++;
    if (state.stream){
      state.stream.getTracks().forEach(function(t){ try { t.stop(); } catch(e){} });
      state.stream = null;
    }
    el.video.srcObject = null;
    state.mode = 'idle';
    if (!state.faces.length){ state.source = null; state.sourceLabel = '未加载'; clearStage(); }
    render();
  }
  async function loop(){
    if (state.mode !== 'camera') return;
    var token = state.loopToken;
    var vw = el.video.videoWidth || el.stage.width, vh = el.video.videoHeight || el.stage.height;
    if (vw && (el.stage.width !== vw || el.stage.height !== vh)) fitCanvas(vw, vh);
    paintFrame();
    var r = null;
    try { r = await infer(el.stage); }
    catch(err){ say('实时推理失败：' + ((err && err.message) || err)); }
    if (token !== state.loopToken || state.mode !== 'camera') return;
    if (r){ state.faces = r.faces; state.lastMs = r.ms; }
    paintFrame(); E.drawOverlay(el.stage, state.faces); render();
    if (state.mode === 'camera') requestAnimationFrame(function(){ loop(); });
  }
  function resetAll(){
    state.loopToken++;
    stopCamera();
    state.faces = []; state.lastMs = null; state.fpsTicks = [];
    state.source = null; state.sourceLabel = '未加载'; state.mode = 'idle';
    clearStage(); say(''); render();
  }
  function scheduleStillRedo(){
    if (state.mode !== 'image' || !state.source) return;
    if (state.timer) clearTimeout(state.timer);
    state.timer = setTimeout(function(){
      state.timer = null;
      if (state.mode === 'image' && state.source) runStill(state.source, state.sourceLabel, el.stage.width, el.stage.height);
    }, 260);
  }

  /* ---------- 事件 ---------- */
  el.btnCam.addEventListener('click', function(){ startCamera(); });
  el.btnUpload.addEventListener('click', function(){ say(''); el.file.click(); });
  el.btnDemo.addEventListener('click', function(){ say(''); useDemo(); });
  el.btnReset.addEventListener('click', function(){ resetAll(); });
  el.file.addEventListener('change', function(){ if (el.file.files && el.file.files[0]) useFile(el.file.files[0]); el.file.value = ''; });

  el.faces.addEventListener('click', function(e){
    var b = e.target.closest ? e.target.closest('[data-act="reg"]') : null;
    if (!b) return;
    var card = b.closest('.face');
    var idx = parseInt(card.getAttribute('data-i'), 10);
    var input = card.querySelector('input[type=text]');
    var name = (input && input.value || '').trim() || ('成员 ' + (S.count() + 1));
    var f = state.faces[idx];
    if (!f || !f.descriptor){ say('这张人脸的特征向量尚未就绪，请重新检测后再注册。'); return; }
    S.add(name, f.descriptor);
    E.matcher = null;
    say(''); refreshPeople();
    if (state.mode === 'image') scheduleStillRedo();
  });
  el.roster.addEventListener('click', function(e){
    var b = e.target.closest ? e.target.closest('[data-act="del"]') : null;
    if (!b) return;
    S.remove(parseInt(b.getAttribute('data-p'), 10));
    E.matcher = null;
    render();
    if (state.mode === 'image') scheduleStillRedo();
  });

  el.rngSize.addEventListener('input', function(){
    E.settings.inputSize = parseInt(el.rngSize.value, 10) || 416;
    el.vSize.textContent = String(E.settings.inputSize);
    syncPresets(); scheduleStillRedo();
  });
  el.rngScore.addEventListener('input', function(){
    E.settings.score = parseFloat(el.rngScore.value) || 0.45;
    el.vScore.textContent = fmt(E.settings.score, 2);
    scheduleStillRedo();
  });
  el.rngThr.addEventListener('input', function(){
    E.settings.threshold = parseFloat(el.rngThr.value) || 0.55;
    el.vThr.textContent = fmt(E.settings.threshold, 2);
    E.matcher = null;
    if (state.mode === 'image'){ render(); scheduleStillRedo(); }
  });
  el.presets.addEventListener('click', function(e){
    var b = e.target.closest ? e.target.closest('[data-size]') : null;
    if (!b) return;
    var v = parseInt(b.getAttribute('data-size'), 10);
    E.settings.inputSize = v; el.rngSize.value = String(v); el.vSize.textContent = String(v);
    syncPresets(); scheduleStillRedo();
  });
  function syncPresets(){
    Array.prototype.forEach.call(el.presets.querySelectorAll('[data-size]'), function(b){
      b.setAttribute('aria-pressed', (parseInt(b.getAttribute('data-size'), 10) === E.settings.inputSize) ? 'true' : 'false');
    });
  }
  el.swLand.addEventListener('change', function(){
    E.settings.landmarks = el.swLand.checked;
    if (state.mode === 'image' && state.source){ paintFrame(); E.drawOverlay(el.stage, state.faces); }
  });
  el.swProf.addEventListener('change', function(){ E.settings.profiles = el.swProf.checked; scheduleStillRedo(); });
  el.swIdent.addEventListener('change', function(){ E.settings.identity = el.swIdent.checked; scheduleStillRedo(); });

  ['dragenter', 'dragover'].forEach(function(t){
    el.stageBox.addEventListener(t, function(e){ e.preventDefault(); el.stageBox.style.outline = '2px solid #33689c'; });
  });
  ['dragleave', 'drop'].forEach(function(t){
    el.stageBox.addEventListener(t, function(e){ e.preventDefault(); el.stageBox.style.outline = 'none'; });
  });
  el.stageBox.addEventListener('drop', function(e){
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) useFile(e.dataTransfer.files[0]);
  });

  /* 启动 */
  E.setPeople(S.all());
  enableControls(false);
  render();
  boot();
})();
