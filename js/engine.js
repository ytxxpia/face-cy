/* 推理引擎：后端选择、模型加载、单帧推理、画面标注。所有计算均在浏览器内存中完成。 */
(function(){
  'use strict';

  var NETS = [
    { key: 'tiny_face_detector_model', prop: 'tinyFaceDetector',  label: '人脸检测' },
    { key: 'face_landmark_68_model',   prop: 'faceLandmark68Net', label: '关键点' },
    { key: 'face_recognition_model',   prop: 'faceRecognitionNet',label: '特征提取' },
    { key: 'face_expression_model',    prop: 'faceExpressionNet', label: '表情模型' },
    { key: 'age_gender_model',         prop: 'ageGenderNet',      label: '属性模型' }
  ];
  var MONO = 'models';

  function fmt(n, d){
    return (typeof n === 'number' && isFinite(n)) ? n.toFixed(d === undefined ? 0 : d) : '—';
  }
  function esc(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){
      return ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c];
    });
  }
  var EXPR = { neutral:'平静', happy:'开心', sad:'悲伤', angry:'愤怒', fearful:'恐惧', disgusted:'厌恶', surprised:'惊讶' };
  function exprName(k){ return EXPR[k] || k; }
  function roundRect(ctx, x, y, w, h, r){
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y); ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr); ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr); ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  var engine = {
    NETS: NETS,
    ready: false,
    backend: '—',
    people: [],
    matcher: null,
    settings: { inputSize: 416, score: 0.45, threshold: 0.55, landmarks: true, profiles: true, identity: true },

    /* 加载后端与全部模型；onStatus(text) 回报进度 */
    init: async function(onStatus){
      var say = onStatus || function(){};
      say('正在初始化推理引擎');
      if (faceapi.tf && faceapi.tf.setBackend){
        var picked = 'cpu';
        try { await faceapi.tf.setBackend('webgl'); picked = 'webgl'; }
        catch(e1){ try { await faceapi.tf.setBackend('cpu'); } catch(e2){} }
        try { await faceapi.tf.ready(); } catch(e3){}
        this.backend = (faceapi.tf.getBackend && faceapi.tf.getBackend()) || picked;
      } else {
        this.backend = '默认';
      }
      for (var i = 0; i < NETS.length; i++){
        say('正在加载' + NETS[i].label + '模型（' + (i + 1) + '/' + NETS.length + '）');
        await faceapi.nets[NETS[i].prop].loadFromUri(MONO);
      }
      this.ready = true;
      say('推理引擎就绪');
      return true;
    },

    setPeople: function(list){ this.people = list || []; this.matcher = null; },

    rebuildMatcher: function(){
      var labels = this.people.map(function(p){
        return new faceapi.LabeledFaceDescriptors(p.name, p.descriptors);
      });
      this.matcher = labels.length ? new faceapi.FaceMatcher(labels, this.settings.threshold) : null;
      return this.matcher;
    },

    matchDescriptor: function(desc){
      if (!this.people.length) return null;
      if (!this.matcher) this.rebuildMatcher();
      var mm = this.matcher, hit = null;
      try {
        if (!mm) return null;
        if (typeof mm.findBestMatch === 'function') hit = mm.findBestMatch(desc);
        else if (typeof mm.match === 'function') hit = mm.match(desc);
        else if (typeof mm.matchDescriptor === 'function'){
          hit = mm.matchDescriptor(desc);
          if (hit && hit.distance > this.settings.threshold) hit = { label: 'unknown', distance: hit.distance };
        }
      } catch(e){ return null; }
      if (hit && hit.label) return { label: hit.label, distance: hit.distance, known: hit.label !== 'unknown' };
      return null;
    },

    options: function(){
      return new faceapi.TinyFaceDetectorOptions({ inputSize: this.settings.inputSize, scoreThreshold: this.settings.score });
    },

    /* 对一帧画面推理，返回 { faces, ms } */
    detect: async function(sourceNode){
      var self = this;
      var t0 = performance.now();
      var task = faceapi.detectAllFaces(sourceNode, this.options()).withFaceLandmarks();
      if (this.settings.profiles) task = task.withFaceExpressions().withAgeAndGender();
      var raw = await task.withFaceDescriptors();
      var ms = performance.now() - t0;
      var out = raw.map(function(r, i){
        var desc = r.descriptor || null;
        var match = (desc && self.settings.identity) ? self.matchDescriptor(desc) : null;
        var expr = null;
        if (r.expressions){
          var best = null;
          for (var k in r.expressions){
            var v = r.expressions[k];
            if (!best || v > best.p) best = { name: k, p: v };
          }
          expr = best;
        }
        return {
          i: i,
          box: r.detection.box,
          score: r.detection.score,
          landmarks: (self.settings.landmarks && r.landmarks) ? r.landmarks.positions : null,
          descriptor: desc,
          match: match,
          age: (r.age !== undefined ? r.age : null),
          gender: (r.gender || null),
          genderProbability: (r.genderProbability !== undefined ? r.genderProbability : null),
          expression: expr
        };
      });
      return { faces: out, ms: ms };
    },

    /* 在画布上画出人脸框、序号、身份与关键点 */
    drawOverlay: function(canvas, faces){
      var ctx = canvas.getContext('2d');
      var s = Math.max(1, canvas.width / 960);
      var fs = Math.round(15 * s), pad = Math.round(8 * s);
      faces.forEach(function(f){
        var b = f.box, known = f.match && f.match.known;
        var col = known ? '#3aa15f' : '#3f7fd0';
        ctx.save();
        ctx.lineWidth = Math.max(2, 2.4 * s);
        ctx.strokeStyle = col;
        roundRect(ctx, b.x, b.y, b.width, b.height, 8 * s);
        ctx.stroke();
        var lines = [];
        lines.push(known ? (f.match.label + ' · ' + fmt(f.match.distance, 2))
                         : (f.match ? '未匹配 · ' + fmt(f.match.distance, 2) : '未注册'));
        var attrs = [];
        if (f.age !== undefined && f.age !== null) attrs.push(Math.round(f.age) + ' 岁');
        if (f.gender) attrs.push((f.gender === 'male' ? '男' : '女') + (f.genderProbability !== null ? ' ' + fmt(f.genderProbability * 100, 1) + '%' : ''));
        if (attrs.length) lines.push(attrs.join(' / '));
        ctx.font = '600 ' + fs + 'px "Microsoft YaHei","PingFang SC",sans-serif';
        var tw = 0;
        lines.forEach(function(l){ tw = Math.max(tw, ctx.measureText(l).width); });
        var bh = lines.length * (fs + 6 * s) + pad;
        var bx = b.x, by = Math.max(2, b.y - bh - 6 * s);
        ctx.fillStyle = 'rgba(20,24,30,.82)';
        roundRect(ctx, bx, by, tw + pad * 2, bh, 7 * s); ctx.fill();
        ctx.fillStyle = '#fff';
        lines.forEach(function(l, li){
          ctx.fillText(l, bx + pad, by + pad * 0.6 + (li + 0.78) * (fs + 6 * s));
        });
        ctx.fillStyle = col;
        roundRect(ctx, b.x, b.y, 26 * s, 24 * s, 6 * s); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = '700 ' + Math.round(14 * s) + 'px "Consolas","SF Mono",monospace';
        ctx.fillText(String(f.i + 1), b.x + 8 * s, b.y + 17 * s);
        if (f.landmarks){
          ctx.fillStyle = 'rgba(255,255,255,.94)';
          f.landmarks.forEach(function(p){
            ctx.beginPath(); ctx.arc(p.x, p.y, 1.9 * s, 0, Math.PI * 2); ctx.fill();
          });
        }
        ctx.restore();
      });
    },

    fmt: fmt,
    esc: esc,
    exprName: exprName
  };

  window.FaceEngine = engine;
})();
