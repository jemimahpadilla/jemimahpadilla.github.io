/* GomGomie 3D pouch: a drag-to-turn pouch built from the front and back packaging photos.
   Plain WebGL, no libraries. The pouch shape comes from the front photo's outline: both faces
   puff out from the sealed edge, so the halves meet like a real heat-sealed pouch. */
(function () {
  'use strict';
  var boxes = document.querySelectorAll('.p3d');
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

  var VS = 'attribute vec3 p;attribute vec3 n;attribute vec2 uv;uniform mat4 M,P;varying vec3 vn,vp;varying vec2 vu;' +
    'void main(){vec4 w=M*vec4(p,1.);vp=w.xyz;vn=mat3(M)*n;vu=uv;gl_Position=P*w;}';
  var FS = 'precision mediump float;uniform sampler2D T;varying vec3 vn,vp;varying vec2 vu;' +
    'void main(){vec4 c=texture2D(T,vu);if(c.a<.5)discard;vec3 N=normalize(vn);if(!gl_FrontFacing)N=-N;' +
    'vec3 V=normalize(-vp);vec3 L=normalize(vec3(-.45,.55,.9));vec3 L2=normalize(vec3(.7,.1,.5));' +
    'float d=max(dot(N,L),0.),d2=max(dot(N,L2),0.);vec3 H=normalize(L+V);float s=pow(max(dot(N,H),0.),46.)*.32;' +
    'float rim=pow(1.-max(dot(N,V),0.),3.)*.12;' +
    'vec3 col=c.rgb*(.76+.24*d+.08*d2)+vec3(s+rim);gl_FragColor=vec4(col,1.);}';

  function sh(gl, type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }

  /* build the puffed surface for one face from the outline mask */
  function buildFace(mask, NX, NY, w, h, depth, side) {
    var pos = [], uv = [], idx = [], nrm;
    var z = new Float32Array((NX + 1) * (NY + 1));
    for (var j = 0; j <= NY; j++) for (var i = 0; i <= NX; i++) {
      var k = j * (NX + 1) + i, d = mask[k];
      var u = i / NX, v = j / NY;
      /* a flat heat-sealed rim around the edge, then a rounded pillow: steep near the seal, flat across the middle */
      var t = Math.min(Math.max(d - 0.03, 0) / 0.19, 1), puff = Math.sqrt(1 - (1 - t) * (1 - t));
      /* the top heat seal stays flat; the bottom gusset is a little fuller */
      var seal = Math.min(Math.max((v - 0.045) / 0.07, 0), 1); seal = seal * seal * (3 - 2 * seal);
      var full = 0.9 + 0.2 * v;
      z[k] = side * depth * puff * seal * full;
      pos.push((u - 0.5) * w, (0.5 - v) * h, z[k]);
      uv.push(side > 0 ? u : 1 - u, v);
    }
    for (j = 0; j < NY; j++) for (i = 0; i < NX; i++) {
      var a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, e = c + 1;
      /* skip squares that are fully outside the pouch */
      if (mask[a] <= 0 && mask[b] <= 0 && mask[c] <= 0 && mask[e] <= 0) continue;
      idx.push(a, c, b, b, c, e);
    }
    /* normals from the height field */
    nrm = [];
    var dx = w / NX, dy = h / NY;
    for (j = 0; j <= NY; j++) for (i = 0; i <= NX; i++) {
      var zl = z[j * (NX + 1) + Math.max(i - 1, 0)], zr = z[j * (NX + 1) + Math.min(i + 1, NX)];
      var zu = z[Math.max(j - 1, 0) * (NX + 1) + i], zd = z[Math.min(j + 1, NY) * (NX + 1) + i];
      var nx = -(zr - zl) / (2 * dx), ny = (zd - zu) / (2 * dy), nz = 1;
      var L = Math.sqrt(nx * nx + ny * ny + 1);
      nrm.push(nx / L * side, ny / L * side, nz / L * side);
    }
    return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), uv: new Float32Array(uv), idx: new Uint16Array(idx) };
  }

  /* distance (as a share of the pouch width) from each grid point to the outline */
  function outlineMask(img, NX, NY) {
    var cv = document.createElement('canvas'); cv.width = NX + 1; cv.height = NY + 1;
    var cx = cv.getContext('2d'); cx.drawImage(img, 0, 0, NX + 1, NY + 1);
    var a = cx.getImageData(0, 0, NX + 1, NY + 1).data, W = NX + 1, Hh = NY + 1, INF = 1e9;
    var D = new Float32Array(W * Hh), i, j, k;
    for (k = 0; k < W * Hh; k++) D[k] = a[k * 4 + 3] > 127 ? INF : 0;
    var ar = (img.naturalHeight / img.naturalWidth) * (NX / NY);  // cell height in cell widths
    var dg = Math.sqrt(1 + ar * ar);
    for (j = 0; j < Hh; j++) for (i = 0; i < W; i++) {
      k = j * W + i; if (!D[k]) continue;
      var m = (i ? D[k - 1] : 0) + 1, t;
      t = (j ? D[k - W] : 0) + ar; if (t < m) m = t;
      t = (i && j ? D[k - W - 1] : 0) + dg; if (t < m) m = t;
      t = (i < W - 1 && j ? D[k - W + 1] : 0) + dg; if (t < m) m = t;
      if (m < D[k]) D[k] = m;
    }
    for (j = Hh - 1; j >= 0; j--) for (i = W - 1; i >= 0; i--) {
      k = j * W + i; if (!D[k]) continue;
      var m2 = D[k], t2;
      t2 = (i < W - 1 ? D[k + 1] : 0) + 1; if (t2 < m2) m2 = t2;
      t2 = (j < Hh - 1 ? D[k + W] : 0) + ar; if (t2 < m2) m2 = t2;
      t2 = (i < W - 1 && j < Hh - 1 ? D[k + W + 1] : 0) + dg; if (t2 < m2) m2 = t2;
      t2 = (i && j < Hh - 1 ? D[k + W - 1] : 0) + dg; if (t2 < m2) m2 = t2;
      D[k] = m2;
    }
    for (k = 0; k < W * Hh; k++) D[k] = D[k] / NX;
    return D;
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
      var NX = 80, NY = Math.round(80 * front.naturalHeight / front.naturalWidth);
      var mask = outlineMask(front, NX, NY);
      var w = 1, h = front.naturalHeight / front.naturalWidth, depth = 0.075;
      var faces = [buildFace(mask, NX, NY, w, h, depth, 1), buildFace(mask, NX, NY, w, h, depth, -1)];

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
      var parts = faces.map(function (f, i) {
        return { p: buf(f.pos), n: buf(f.nrm), u: buf(f.uv), i: buf(f.idx, gl.ELEMENT_ARRAY_BUFFER), c: f.idx.length, t: tex(i ? back : front) };
      });
      gl.enable(gl.DEPTH_TEST);

      /* ---------- state: turn, tilt, zoom ---------- */
      var ry = -0.5, rx = 0.06, vy = 0, auto = true, zoom = 1, zoomT = 1, dragging = false, last = 0, lx = 0, ly = 0;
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
          rx += (0.06 - rx) * Math.min(dt * 2.5, 1);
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
        ry += dx * k; rx = Math.max(-0.45, Math.min(0.45, rx + dy * k * 0.6));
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

      box.classList.add('ready');
      draw(); start();
    }).catch(function () { /* photos missing: keep the still image */ });
  }
  boxes.forEach(setup);
})();
