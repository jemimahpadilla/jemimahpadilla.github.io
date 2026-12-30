/* GomGomie 3D pouch: a drag-to-turn pouch built from the front and back packaging photos.
   Plain WebGL, no libraries. The pouch shape comes from the front photo's outline: both faces
   puff out from the sealed edge, so the halves meet like a real heat-sealed pouch. */
(function () {
  'use strict';
  var boxes = document.querySelectorAll('.p3d:not(.gum)');
  if (!boxes.length) return;

  /* ---------- tiny matrix helpers (column-major, like WebGL) ---------- */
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

  var VS = 'attribute vec3 p;attribute vec3 n;attribute vec2 uv;uniform mat4 M,P;varying vec3 vn;varying vec2 vu;' +
    'void main(){vec4 w=M*vec4(p,1.);vn=mat3(M)*n;vu=uv;gl_Position=P*w;}';
  /* matte paper: soft diffuse light only (no gloss, no glare). Facing the viewer it shows the artwork as printed. */
  var FS = 'precision mediump float;uniform sampler2D T;varying vec3 vn;varying vec2 vu;' +
    'void main(){vec4 c=texture2D(T,vu);vec3 N=normalize(vn);if(!gl_FrontFacing)N=-N;' +
    'float d=max(dot(N,normalize(vec3(-.28,.32,.9))),0.);float f=.66+.36*d;' +
    'gl_FragColor=vec4(c.rgb*min(f,1.),1.);}';

  function sh(gl, type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }

  /* left/right edge of the pouch on each row of the front photo */
  function rowEdges(img, rows) {
    var W = 400, H = Math.round(400 * img.naturalHeight / img.naturalWidth);
    var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var cx = cv.getContext('2d'); cx.drawImage(img, 0, 0, W, H);
    var a = cx.getImageData(0, 0, W, H).data, top = H, bot = 0, L = [], R = [], y, x;
    for (y = 0; y < H; y++) {
      var l = -1, r = -1;
      for (x = 0; x < W; x++) if (a[(y * W + x) * 4 + 3] > 127) { if (l < 0) l = x; r = x; }
      L.push(l); R.push(r);
      if (l >= 0 && r - l > W * 0.2) { if (y < top) top = y; bot = y; }
    }
    var out = [];
    for (var j = 0; j <= rows; j++) {
      var v = (top + (bot - top) * j / rows), yy = Math.round(v), sl = 0, sr = 0, k = 0;
      for (var q = -2; q <= 2; q++) { var t = Math.min(bot, Math.max(top, yy + q)); if (L[t] >= 0) { sl += L[t]; sr += R[t] + 1; k++; } }
      out.push({ v: v / H, l: (sl / k) / W, r: (sr / k) / W });
    }
    return out;
  }

  /* stand-up pouch: thin heat seal at the top, filling out towards the bottom, a flat oval base to stand on */
  function buildPouch(img, w, h) {
    var NX = 48, NY = 120, rows = rowEdges(img, NY), TMAX = 0.46 * w;
    var faces = [], side, i, j;
    function thick(v) {           // full front-to-back depth at height v (0 top, 1 bottom)
      var a = Math.min(Math.max((v - 0.06) / 0.36, 0), 1);
      var body = 1 - Math.pow(1 - a, 2.6);                       // tapers only near the top seal
      var b = Math.min(Math.max((v - 0.8) / 0.2, 0), 1);
      var foot = 1 - 0.18 * b * b;                               // rounds in a little into the base
      return TMAX * body * foot * (0.82 + 0.18 * v);             // fullest low down, like a filled pouch
    }
    var v0 = rows[0].v, v1 = rows[NY].v;
    for (side = 1; side >= -1; side -= 2) {
      var pos = [], uv = [], idx = [];
      for (j = 0; j <= NY; j++) {
        var R = rows[j], t = (R.v - v0) / (v1 - v0), T = thick(t), y = (0.5 - R.v) * h;
        var vv = Math.min(Math.max(R.v, v0 + 0.003), v1 - 0.004);
        for (i = 0; i <= NX; i++) {
          var s = i / NX, x = R.l + (R.r - R.l) * s, e = 2 * s - 1;
          var z = side * T / 2 * Math.sqrt(Math.max(1 - e * e, 0));
          pos.push((x - 0.5) * w, y, z);
          var u = R.l + 0.004 + (R.r - R.l - 0.008) * s;
          uv.push(side > 0 ? u : 1 - u, vv);
        }
      }
      for (j = 0; j < NY; j++) for (i = 0; i < NX; i++) {
        var A = j * (NX + 1) + i, B = A + 1, C = A + NX + 1, D = C + 1;
        if (side > 0) idx.push(A, C, B, B, C, D); else idx.push(A, B, C, B, D, C);
      }
      faces.push({ pos: pos, uv: uv, idx: idx });
    }
    /* the base: joins the bottom rows of the front and back, coloured from the bottom of each panel */
    var base = { pos: [], uv: [], idx: [] }, last = NY * (NX + 1);
    for (side = 0; side < 2; side++) for (i = 0; i <= NX; i++) {
      var k = (last + i) * 3, f = faces[side];
      base.pos.push(f.pos[k], f.pos[k + 1], f.pos[k + 2]);
      base.uv.push(f.uv[(last + i) * 2], f.uv[(last + i) * 2 + 1] - 0.006);
    }
    for (i = 0; i < NX; i++) { var a1 = i, a2 = i + 1, b1 = NX + 1 + i, b2 = b1 + 1; base.idx.push(a1, a2, b1, a2, b2, b1); }
    faces.push(base);
    return faces.map(function (f, n) { return pack(f, n === 1 ? 1 : 0); });
  }
  function pack(f, tex) {
    var P = f.pos, I = f.idx, N = new Float32Array(P.length), k;
    for (k = 0; k < I.length; k += 3) {      // smooth normals from the triangles
      var a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3;
      var ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
      var vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      [a, b, c].forEach(function (o) { N[o] += nx; N[o + 1] += ny; N[o + 2] += nz; });
    }
    for (k = 0; k < N.length; k += 3) { var L = Math.hypot(N[k], N[k + 1], N[k + 2]) || 1; N[k] /= L; N[k + 1] /= L; N[k + 2] /= L; }
    return { pos: new Float32Array(P), nrm: N, uv: new Float32Array(f.uv), idx: new Uint16Array(I), tex: tex };
  }

  function load(src) {
    return new Promise(function (ok, no) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = no; im.src = src; });
  }

  function setup(box) {
    var cv = box.querySelector('canvas');
    var gl = cv.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false });
    if (!gl) return;   // no WebGL: the still photo stays
    Promise.all([load(box.dataset.front), load(box.dataset.back)]).then(function (ims) {
      var front = ims[0], back = ims[1];
      var w = 1, h = front.naturalHeight / front.naturalWidth;
      var faces = buildPouch(front, w, h);

      var pr = gl.createProgram();
      gl.attachShader(pr, sh(gl, gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl, gl.FRAGMENT_SHADER, FS));
      gl.linkProgram(pr); gl.useProgram(pr);
      var aP = gl.getAttribLocation(pr, 'p'), aN = gl.getAttribLocation(pr, 'n'), aU = gl.getAttribLocation(pr, 'uv');
      var uM = gl.getUniformLocation(pr, 'M'), uP = gl.getUniformLocation(pr, 'P');
      function buf(data, target) { var b = gl.createBuffer(); gl.bindBuffer(target || gl.ARRAY_BUFFER, b); gl.bufferData(target || gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; }
      function tex(im) {
        var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return t;
      }
      var frontT = tex(front), backT = tex(back);
      var parts = faces.map(function (f) {
        return { p: buf(f.pos), n: buf(f.nrm), u: buf(f.uv), i: buf(f.idx, gl.ELEMENT_ARRAY_BUFFER), c: f.idx.length, t: f.tex ? backT : frontT };
      });
      gl.enable(gl.DEPTH_TEST);

      /* ---------- state: turn, tilt, zoom ---------- */
      var hold = false, ry = -0.6, rx = 0.1, vy = 0, auto = true, zoom = 1, zoomT = 1, dragging = false, last = 0, lx = 0, ly = 0;
      var playBtn = box.querySelector('[data-p3d=play]');
      function size() {
        var r = cv.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2);
        var W = Math.max(1, Math.round(r.width * d)), H = Math.max(1, Math.round(r.height * d));
        if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      }
      function draw() {
        size();
        gl.viewport(0, 0, cv.width, cv.height);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        var asp = cv.width / cv.height;
        /* keep the whole pouch in view at any box shape */
        var fit = Math.max(h * 1.42, 1.9 / asp) * (cv.clientHeight < 500 ? 1.12 : 1);
        var dist = fit / (2 * Math.tan(0.35)) / zoom;
        var P = persp(0.7, asp, 0.05, 20);
        var M = mul(trans(0, -fit * 0.035, -dist), mul(rotX(rx), rotY(ry)));   // sit a touch low, clear of the buttons
        gl.uniformMatrix4fv(uP, false, new Float32Array(P));
        gl.uniformMatrix4fv(uM, false, new Float32Array(M));
        parts.forEach(function (o) {
          gl.bindBuffer(gl.ARRAY_BUFFER, o.p); gl.enableVertexAttribArray(aP); gl.vertexAttribPointer(aP, 3, gl.FLOAT, false, 0, 0);
          gl.bindBuffer(gl.ARRAY_BUFFER, o.n); gl.enableVertexAttribArray(aN); gl.vertexAttribPointer(aN, 3, gl.FLOAT, false, 0, 0);
          gl.bindBuffer(gl.ARRAY_BUFFER, o.u); gl.enableVertexAttribArray(aU); gl.vertexAttribPointer(aU, 2, gl.FLOAT, false, 0, 0);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, o.i);
          gl.bindTexture(gl.TEXTURE_2D, o.t);
          gl.drawElements(gl.TRIANGLES, o.c, gl.UNSIGNED_SHORT, 0);
        });
      }

      /* only animate while the 3D slide is on screen */
      var visible = false, raf = 0, prev = 0;
      function tick(t) {
        raf = 0;
        var dt = prev ? Math.min((t - prev) / 1000, 0.05) : 0; prev = t;
        if (!dragging) {
          if (auto) ry += dt * 0.55;
          ry += vy * dt; vy *= Math.pow(0.04, dt);
          if (!hold) rx += (0.1 - rx) * Math.min(dt * 2.5, 1);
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

      /* drag to turn (mouse, pen and touch); vertical swipes still scroll the page */
      cv.addEventListener('pointerdown', function (e) {
        if (document.body.classList.contains('ge-on')) return;
        dragging = true; lx = e.clientX; ly = e.clientY; last = performance.now(); vy = 0;
        try { cv.setPointerCapture(e.pointerId); } catch (x) {}
        box.classList.add('turning'); e.stopPropagation();
      });
      cv.addEventListener('pointermove', function (e) {
        if (!dragging) return;
        var now = performance.now(), dx = e.clientX - lx, dy = e.clientY - ly, k = 6.5 / Math.max(cv.clientWidth, 200);
        ry += dx * k; rx = Math.max(-0.95, Math.min(0.95, rx + dy * k * 0.6));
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
        b.addEventListener('click', function () { zoomT = Math.max(0.75, Math.min(1.7, zoomT * (b.dataset.p3d === 'in' ? 1.18 : 1 / 1.18))); start(); });
      });
      window.addEventListener('resize', function () { if (!raf) draw(); });

      box.p3dView = function (a, b) { ry = a; rx = b; vy = 0; auto = false; hold = true; if (playBtn) playBtn.textContent = 'Play'; draw(); };   // set an exact angle
      box.classList.add('ready');
      draw(); start();
    }).catch(function () { /* photos missing: keep the still image */ });
  }
  boxes.forEach(setup);
})();
