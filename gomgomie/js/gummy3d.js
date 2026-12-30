/* GomGomie 3D gummy: a drag-to-turn gummy made from the gummy photo.
   The top face is the photo seen straight on, with the bear design raised from its own grooves;
   the edge and the underside come from the same photo. Plain WebGL, no libraries. */
(function () {
  'use strict';
  var boxes = document.querySelectorAll('.p3d.gum');
  if (!boxes.length) return;

  function persp(fov, asp, n, f) {
    var t = 1 / Math.tan(fov / 2), r = 1 / (n - f);
    return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (n + f) * r, -1, 0, 0, 2 * n * f * r, 0];
  }
  function mul(a, b) {
    var o = new Array(16);
    for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  }
  function rotY(t) { var c = Math.cos(t), s = Math.sin(t); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]; }
  function rotX(t) { var c = Math.cos(t), s = Math.sin(t); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]; }
  function trans(x, y, z) { return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]; }

  var VS = 'attribute vec3 p;attribute vec3 n;attribute vec2 uv;uniform mat4 M,P;varying vec3 vn,vp;varying vec2 vu;' +
    'void main(){vec4 w=M*vec4(p,1.);vp=w.xyz;vn=mat3(M)*n;vu=uv;gl_Position=P*w;}';
  /* glossy gel: the photo's own colours, soft light, crisp highlights that move as it turns,
     and the bear design lifted from the height map (top face only) */
  var FS = 'precision mediump float;uniform sampler2D T,Hm;uniform float bump;uniform mat3 R;varying vec3 vn,vp;varying vec2 vu;' +
    'void main(){vec4 c=texture2D(T,vu);vec3 N=normalize(vn);' +
    'if(bump>0.){float e=1./1024.;float hx=texture2D(Hm,vu+vec2(e,0.)).r-texture2D(Hm,vu-vec2(e,0.)).r;' +
    'float hz=texture2D(Hm,vu+vec2(0.,e)).r-texture2D(Hm,vu-vec2(0.,e)).r;' +
    'N=normalize(N+R*vec3(-hx,0.,-hz)*bump);}' +
    'if(!gl_FrontFacing)N=-N;vec3 V=normalize(-vp);' +
    'vec3 L=normalize(vec3(-.35,.75,.55)),L2=normalize(vec3(.6,.35,.7));' +
    'float d=max(dot(N,L),0.);vec3 H=normalize(L+V),H2=normalize(L2+V);' +
    'float s=pow(max(dot(N,H),0.),70.)*.55+pow(max(dot(N,H2),0.),28.)*.16;' +
    'float fr=pow(1.-max(dot(N,V),0.),3.);' +
    'vec3 col=c.rgb*(.78+.24*d)+vec3(1.,.96,.82)*s+vec3(1.,.9,.55)*fr*.16;' +
    'gl_FragColor=vec4(min(col,vec3(1.)),1.);}';

  function sh(gl, type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }

  /* the gummy: radius 1, rounded top and bottom edges */
  var H = 0.62, RR = 0.2, SEG = 128;
  function lathe(profile, texFn) {
    var pos = [], uv = [], idx = [], NR = profile.length - 1, i, j;
    for (j = 0; j <= NR; j++) {
      var pr = profile[j];
      for (i = 0; i <= SEG; i++) {
        var th = i / SEG * Math.PI * 2, x = Math.cos(th) * pr.r, z = Math.sin(th) * pr.r;
        pos.push(x, pr.y, z);
        var t = texFn(x, z, th, pr, j);
        uv.push(t[0], t[1]);
      }
    }
    for (j = 0; j < NR; j++) for (i = 0; i < SEG; i++) {
      var a = j * (SEG + 1) + i, b = a + 1, c = a + SEG + 1, e = c + 1;
      idx.push(a, c, b, b, c, e);
    }
    return pack(pos, uv, idx);
  }
  function pack(P, uv, I) {
    var N = new Float32Array(P.length), k;
    for (k = 0; k < I.length; k += 3) {
      var a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3;
      var ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
      var vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (nx * nx + ny * ny + nz * nz < 1e-14) continue;
      [a, b, c].forEach(function (o) { N[o] += nx; N[o + 1] += ny; N[o + 2] += nz; });
    }
    for (k = 0; k < N.length; k += 3) { var L = Math.hypot(N[k], N[k + 1], N[k + 2]) || 1; N[k] /= L; N[k + 1] /= L; N[k + 2] /= L; }
    return { pos: new Float32Array(P), nrm: N, uv: new Float32Array(uv), idx: new Uint16Array(I) };
  }
  function build() {
    var top = [], side = [], bot = [], k;
    /* top face, then its rounded edge (same photo texture, so the rim stays continuous) */
    for (k = 0; k <= 40; k++) top.push({ r: (1 - RR) * k / 40, y: H / 2 });
    for (k = 1; k <= 12; k++) { var a = k / 12 * Math.PI / 2; top.push({ r: 1 - RR + RR * Math.sin(a), y: H / 2 - RR + RR * Math.cos(a) }); }
    /* the straight edge, then the rounded bottom edge */
    side.push({ r: 1, y: H / 2 - RR });
    for (k = 1; k <= 8; k++) side.push({ r: 1, y: H / 2 - RR - (H - 2 * RR) * k / 8 });
    for (k = 1; k <= 12; k++) { var b = k / 12 * Math.PI / 2; side.push({ r: 1 - RR + RR * Math.cos(b), y: -H / 2 + RR - RR * Math.sin(b) }); }
    for (k = 0; k <= 30; k++) bot.push({ r: (1 - RR) * (1 - k / 30), y: -H / 2 });
    /* top texture: bear's head towards the back (-z), chin towards the viewer (+z) */
    var topM = lathe(top, function (x, z) { return [0.5 + 0.485 * x, 0.5 + 0.485 * z]; });
    var sideM = lathe(side, function (x, z, th, pr, j) { return [th / (Math.PI * 2) * 2, Math.min(0.02 + j / (side.length - 1) * 0.96, 0.98)]; });
    var botM = lathe(bot, function (x, z) { return [0.5 + 0.485 * x, 0.5 - 0.485 * z]; });
    return [{ m: topM, t: 'top', bump: 2.6 }, { m: sideM, t: 'side', bump: 0 }, { m: botM, t: 'bottom', bump: 0 }];
  }

  function load(src) {
    return new Promise(function (ok, no) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = no; im.src = src; });
  }

  function setup(box) {
    var cv = box.querySelector('canvas');
    var gl = cv.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false });
    if (!gl) return;
    var d = box.dataset;
    Promise.all([load(d.top), load(d.side), load(d.bottom), load(d.height)]).then(function (ims) {
      var pr = gl.createProgram();
      gl.attachShader(pr, sh(gl, gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl, gl.FRAGMENT_SHADER, FS));
      gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.warn('gummy3d:', gl.getProgramInfoLog(pr)); return; }
      gl.useProgram(pr);
      var aP = gl.getAttribLocation(pr, 'p'), aN = gl.getAttribLocation(pr, 'n'), aU = gl.getAttribLocation(pr, 'uv');
      var uR = gl.getUniformLocation(pr, 'R'), uM = gl.getUniformLocation(pr, 'M'), uP = gl.getUniformLocation(pr, 'P'), uB = gl.getUniformLocation(pr, 'bump');
      gl.uniform1i(gl.getUniformLocation(pr, 'T'), 0); gl.uniform1i(gl.getUniformLocation(pr, 'Hm'), 1);
      function buf(data, target) { var b = gl.createBuffer(); gl.bindBuffer(target || gl.ARRAY_BUFFER, b); gl.bufferData(target || gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; }
      function tex(im, wrap) {
        var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
        var pot = (im.width & (im.width - 1)) === 0 && (im.height & (im.height - 1)) === 0;
        if (pot) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
        else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap && pot ? gl.REPEAT : gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return t;
      }
      var T = { top: tex(ims[0]), side: tex(ims[1], true), bottom: tex(ims[2]) }, Hm = tex(ims[3]);
      var parts = build().map(function (o) {
        return { p: buf(o.m.pos), n: buf(o.m.nrm), u: buf(o.m.uv), i: buf(o.m.idx, gl.ELEMENT_ARRAY_BUFFER), c: o.m.idx.length, t: T[o.t], bump: o.bump };
      });
      gl.enable(gl.DEPTH_TEST);

      var TILT = 0.74;   // the photo's view: looking down onto the bear
      var hold = false, ry = 0, rx = TILT, vy = 0, auto = true, zoom = 1, zoomT = 1, dragging = false, last = 0, lx = 0, ly = 0;
      var playBtn = box.querySelector('[data-p3d=play]');
      function size() {
        var r = cv.getBoundingClientRect(), dp = Math.min(window.devicePixelRatio || 1, 2);
        var W = Math.max(1, Math.round(r.width * dp)), Hh = Math.max(1, Math.round(r.height * dp));
        if (cv.width !== W || cv.height !== Hh) { cv.width = W; cv.height = Hh; }
      }
      function draw() {
        size();
        gl.viewport(0, 0, cv.width, cv.height);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        var asp = cv.width / cv.height;
        var fit = Math.max(3.3 / asp, 2.9) * (cv.clientHeight < 500 ? 1.08 : 1);
        var dist = fit / (2 * Math.tan(0.35)) / zoom;
        var M = mul(trans(0, -fit * 0.02, -dist), mul(rotX(rx), rotY(ry)));
        gl.uniformMatrix4fv(uP, false, new Float32Array(persp(0.7, asp, 0.05, 30)));
        gl.uniformMatrix4fv(uM, false, new Float32Array(M));
        gl.uniformMatrix3fv(uR, false, new Float32Array([M[0], M[1], M[2], M[4], M[5], M[6], M[8], M[9], M[10]]));
        parts.forEach(function (o) {
          gl.bindBuffer(gl.ARRAY_BUFFER, o.p); gl.enableVertexAttribArray(aP); gl.vertexAttribPointer(aP, 3, gl.FLOAT, false, 0, 0);
          gl.bindBuffer(gl.ARRAY_BUFFER, o.n); gl.enableVertexAttribArray(aN); gl.vertexAttribPointer(aN, 3, gl.FLOAT, false, 0, 0);
          gl.bindBuffer(gl.ARRAY_BUFFER, o.u); gl.enableVertexAttribArray(aU); gl.vertexAttribPointer(aU, 2, gl.FLOAT, false, 0, 0);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, o.i);
          gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, Hm);
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, o.t);
          gl.uniform1f(uB, o.bump);
          gl.drawElements(gl.TRIANGLES, o.c, gl.UNSIGNED_SHORT, 0);
        });
      }

      var visible = false, raf = 0, prev = 0;
      function tick(t) {
        raf = 0;
        var dt = prev ? Math.min((t - prev) / 1000, 0.05) : 0; prev = t;
        if (!dragging) {
          if (auto) ry += dt * 0.5;
          ry += vy * dt; vy *= Math.pow(0.04, dt);
          if (!hold) rx += (TILT - rx) * Math.min(dt * 2.2, 1);
        }
        zoom += (zoomT - zoom) * Math.min(dt * 10, 1);
        draw();
        if (visible) raf = requestAnimationFrame(tick);
      }
      function start() { if (!raf && visible) { prev = 0; raf = requestAnimationFrame(tick); } }
      var gs = box.closest('.gs') || box;
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (es) { visible = es[0].intersectionRatio > 0.35; start(); }, { threshold: [0, 0.35, 0.7] }).observe(gs);
      } else { visible = true; start(); }
      document.addEventListener('visibilitychange', function () { if (document.hidden) visible = false; else { visible = true; start(); } });

      /* drag sideways to spin it, up and down to tip it over and see the underside */
      cv.addEventListener('pointerdown', function (e) {
        if (document.body.classList.contains('ge-on')) return;
        dragging = true; hold = false; lx = e.clientX; ly = e.clientY; last = performance.now(); vy = 0;
        try { cv.setPointerCapture(e.pointerId); } catch (x) {}
        box.classList.add('turning'); e.stopPropagation();
      });
      cv.addEventListener('pointermove', function (e) {
        if (!dragging) return;
        var now = performance.now(), dx = e.clientX - lx, dy = e.clientY - ly, k = 6.5 / Math.max(cv.clientWidth, 200);
        ry += dx * k; rx = Math.max(-1.3, Math.min(1.55, rx + dy * k * 0.8));
        vy = dx * k / Math.max((now - last) / 1000, 0.008);
        lx = e.clientX; ly = e.clientY; last = now; e.stopPropagation(); e.preventDefault();
        if (!raf) draw();
      });
      function up() { if (!dragging) return; dragging = false; box.classList.remove('turning'); if (performance.now() - last > 90) vy = 0; vy = Math.max(-9, Math.min(9, vy)); start(); }
      cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
      cv.addEventListener('click', function (e) { e.stopPropagation(); });

      if (playBtn) playBtn.addEventListener('click', function () {
        auto = !auto; playBtn.textContent = auto ? 'Pause' : 'Play'; playBtn.setAttribute('aria-pressed', auto ? 'false' : 'true'); start();
      });
      box.querySelectorAll('[data-p3d=in],[data-p3d=out]').forEach(function (b) {
        b.addEventListener('click', function () { zoomT = Math.max(0.75, Math.min(1.8, zoomT * (b.dataset.p3d === 'in' ? 1.18 : 1 / 1.18))); start(); });
      });
      window.addEventListener('resize', function () { if (!raf) draw(); });

      box.p3dView = function (a, b) { ry = a; rx = b; vy = 0; auto = false; hold = true; if (playBtn) playBtn.textContent = 'Play'; draw(); };
      box.classList.add('ready');
      draw(); start();
    }).catch(function () {});
  }
  boxes.forEach(setup);
})();
