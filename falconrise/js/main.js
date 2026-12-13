// Falcon Rise Construction — small interactions (menu, sliders, forms, filters, counters)
(function () {
  // Mobile menu
  var nav = document.getElementById('nav');
  var toggle = document.querySelector('.menu-toggle');
  if (toggle && nav) {
    toggle.addEventListener('click', function () { nav.classList.add('open'); });
    nav.addEventListener('click', function (e) {
      if (e.target.classList.contains('nav-close') || e.target.tagName === 'A') nav.classList.remove('open');
    });
  }

  // Sliders: services cards (one card per step) and testimonial pages
  document.querySelectorAll('[data-slider]').forEach(function (vp) {
    var track = vp.firstElementChild;
    var ctrl = vp.parentElement.querySelector('.slider-ctrl');
    if (!ctrl) return;
    var dotBox = ctrl.querySelector('.dots');
    var dots = [];
    var prev = ctrl.querySelector('.prev'), next = ctrl.querySelector('.next');
    var isCards = track.classList.contains('cards');
    var max = 0, i = 0;
    function step() {
      var first = track.children[0], second = track.children[1];
      return second ? second.getBoundingClientRect().left - first.getBoundingClientRect().left : vp.clientWidth;
    }
    function visible() {
      if (!isCards) return 1;
      var gap = parseFloat(getComputedStyle(track).columnGap) || 0;
      return Math.max(1, Math.round((vp.clientWidth + gap) / step()));
    }
    // One dot per position, so every card can be reached at every screen size
    function buildDots() {
      var count = Math.max(1, track.children.length - visible() + 1);
      if (count === dots.length) return;
      dotBox.innerHTML = '';
      dots = [];
      for (var k = 0; k < count; k++) {
        var d = document.createElement('button');
        d.type = 'button';
        d.setAttribute('aria-label', 'Slide ' + (k + 1));
        d.addEventListener('click', go.bind(null, k));
        dotBox.appendChild(d);
        dots.push(d);
      }
      max = count - 1;
      ctrl.style.display = count > 1 ? '' : 'none';
    }
    function go(n) {
      i = Math.max(0, Math.min(max, n));
      track.style.transform = 'translateX(' + (-i * step()) + 'px)';
      dots.forEach(function (d, k) { d.classList.toggle('on', k === i); });
      if (isCards) {
        var vis = visible();
        Array.prototype.forEach.call(track.children, function (c, k) { c.classList.toggle('off', k < i || k >= i + vis); });
      }
      prev.disabled = i === 0; next.disabled = i === max;
    }
    prev.addEventListener('click', function () { go(i - 1); });
    next.addEventListener('click', function () { go(i + 1); });
    // Swipe on touch screens
    var x0 = null;
    vp.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    vp.addEventListener('touchend', function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 40) go(i + (dx < 0 ? 1 : -1));
    });
    window.addEventListener('resize', function () { buildDots(); go(i); });
    buildDots();
    track.classList.add('no-anim'); go(0); void track.offsetWidth; track.classList.remove('no-anim');
  });

  // Select placeholder colour
  document.querySelectorAll('select.field').forEach(function (s) {
    s.addEventListener('change', function () { s.classList.add('chosen'); });
  });

  // Forms (front-end only — connect to your form handler when deploying)
  document.querySelectorAll('form[data-msg]').forEach(function (f) {
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var note = f.querySelector('.form-note');
      if (note) { note.textContent = f.dataset.msg; }
      else { var b = f.querySelector('button'); var t = b.textContent; b.textContent = 'Subscribed ✓'; setTimeout(function () { b.textContent = t; }, 2500); }
      f.reset();
      f.querySelectorAll('select.field').forEach(function (s) { s.classList.remove('chosen'); });
    });
  });

  // Count-up stats
  var counters = document.querySelectorAll('[data-count]');
  if ('IntersectionObserver' in window && counters.length) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var el = en.target, end = +el.dataset.count, suf = el.dataset.suffix || '', t0 = null;
        function tick(ts) {
          if (!t0) t0 = ts;
          var p = Math.min(1, (ts - t0) / 1200);
          el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3))) + suf;
          if (p < 1) requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
        io.unobserve(el);
      });
    }, { threshold: 0.6 });
    counters.forEach(function (c) { io.observe(c); });
  }

  // Project filters
  var filters = document.querySelectorAll('.filters button');
  filters.forEach(function (b) {
    b.addEventListener('click', function () {
      filters.forEach(function (x) { x.classList.toggle('on', x === b); });
      var cat = b.dataset.cat;
      document.querySelectorAll('.proj').forEach(function (p) {
        p.classList.toggle('hide', cat !== 'all' && p.dataset.cat !== cat);
      });
    });
  });
})();

// FAQ: smooth open/close for <details>
(function () {
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('details.faq-item').forEach(function (d) {
    var sum = d.querySelector('summary'), ans = d.querySelector('.ans');
    if (!sum || !ans) return;
    var busy = false;
    sum.addEventListener('click', function (e) {
      e.preventDefault();
      if (busy) return;
      if (reduce) { d.open = !d.open; return; }
      busy = true;
      if (!d.open) {
        d.open = true;
        var h = ans.scrollHeight;
        ans.style.height = '0px'; ans.style.opacity = '0';
        requestAnimationFrame(function () {
          ans.style.transition = 'height .4s ease, opacity .4s ease';
          ans.style.height = h + 'px'; ans.style.opacity = '1';
        });
      } else {
        ans.style.height = ans.scrollHeight + 'px';
        requestAnimationFrame(function () {
          ans.style.transition = 'height .35s ease, opacity .3s ease';
          ans.style.height = '0px'; ans.style.opacity = '0';
        });
        d.classList.add('closing');
      }
      ans.addEventListener('transitionend', function done(ev) {
        if (ev.propertyName !== 'height') return;
        ans.removeEventListener('transitionend', done);
        if (d.classList.contains('closing')) { d.open = false; d.classList.remove('closing'); }
        ans.style.transition = ''; ans.style.height = ''; ans.style.opacity = '';
        busy = false;
      });
    });
  });
})();

// What we're building: play / pause video
(function () {
  var box = document.getElementById('build-video');
  if (!box) return;
  var v = box.querySelector('video'), btn = box.querySelector('.play');
  function sync() {
    var playing = !v.paused && !v.ended;
    box.classList.toggle('playing', playing);
    btn.setAttribute('aria-label', playing ? 'Pause video' : 'Play video');
  }
  btn.addEventListener('click', function () {
    if (v.paused || v.ended) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } else { v.pause(); }
  });
  v.addEventListener('click', function () { btn.click(); });
  ['play', 'pause', 'ended'].forEach(function (ev) { v.addEventListener(ev, sync); });
})();
