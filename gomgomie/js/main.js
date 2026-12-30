/* GomGomie — interactions & animations */
(function () {
  'use strict';
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var PRICE = 16.99, DISCOUNT = 0.25;
  var money = function (n) { return '$' + n.toFixed(2); };

  /* ---------- page transitions ---------- */
  var curtainUpAt = Infinity;   // when the loading curtain has fully lifted
  requestAnimationFrame(function () { document.body.classList.add('loaded'); curtainUpAt = performance.now() + 750; });
  window.addEventListener('pageshow', function (e) { if (e.persisted) document.body.classList.remove('leaving'); });
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a');
    if (!a || a.target === '_blank' || e.metaKey || e.ctrlKey || e.shiftKey) return;
    var href = a.getAttribute('href');
    if (!href || href.charAt(0) === '#' || /^(mailto:|tel:|https?:)/.test(href)) return;
    var url = new URL(href, location.href);
    if (url.pathname === location.pathname && url.hash) return;
    e.preventDefault();
    document.body.classList.add('leaving');
    setTimeout(function () { location.href = href; }, reduce ? 0 : 420);
  });

  /* ---------- sticky nav ---------- */
  var nav = $('#nav');
  if (nav) {
    var last = 0;
    var onScroll = function () {
      var y = window.scrollY;
      if (y > 420 && !nav.classList.contains('stuck')) nav.classList.add('stuck');
      else if (y < 200 && nav.classList.contains('stuck')) nav.classList.remove('stuck');
      last = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
  }
  var burger = $('.burger');
  if (burger) burger.addEventListener('click', function () {
    var open = document.body.classList.toggle('menu-open');
    burger.setAttribute('aria-expanded', open);
    document.body.style.overflow = open ? 'hidden' : '';
  });
  $$('.mnav a').forEach(function (a) { a.addEventListener('click', function () { document.body.classList.remove('menu-open'); document.body.style.overflow = ''; }); });

  /* ---------- reveal on scroll ---------- */
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
    });
  }, { threshold: 0.18, rootMargin: '0px 0px -6% 0px' });
  $$('.rv, .rv-line, .rv-pop').forEach(function (el) { io.observe(el); });
  $$('.conn path').forEach(function (p) { var l = p.getTotalLength(); p.style.setProperty('--len', Math.ceil(l)); });
  $$('.rv-pop').forEach(function (el) { el.classList.add('vs-pop'); });

  /* ---------- Shop with Confidence: bear swipes in from the right, then plays thumbs-up / wink / head tilt ONCE per page load ---------- */
  (function () {
    var box = document.querySelector('.bear-delivery.bd-swipe');
    var img = box && box.querySelector('img[data-anim]');
    if (!box || !img) return;
    var start = img.getAttribute('data-start'), still = img.getAttribute('data-still'), anim = img.getAttribute('data-anim');
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    function mine() { var s = img.getAttribute('src'); return s === start || s === still || s === anim || /^blob:/.test(s); }
    if (reduce) { box.classList.add('go'); if (mine()) img.src = still; return; }
    var animText = null, ready = null;
    if (window.fetch) ready = fetch(anim).then(function (r) { return r.ok ? r.text() : null; }).then(function (t) {
      /* start 0.35s into the bear's animation file: the arm rises (0.3s) while the bear is still swiping in,
         and the thumbs-up, head tilt and wink start right as the swipe stops (about 0.4s) */
      animText = t && t.replace(/<(animateTransform|animateMotion|animate|set)\b(?![^>]*\bbegin=)/g, '<$1 begin="-0.35s"');
    }).catch(function () {});
    var played = false;
    function playBear() {
      if (!mine()) return;                                   // picture replaced in the editor: leave it alone
      /* a fresh image URL gives the SVG a fresh timeline, so it always starts from the beginning */
      if (animText && window.Blob && window.URL) img.src = URL.createObjectURL(new Blob([animText], { type: 'image/svg+xml' }));
      else img.src = anim + '?play=' + Date.now();
    }
    function go() {
      if (played) return; played = true;
      /* if the section is already on screen when the page (re)loads, wait for the loading curtain to lift first */
      var wait = curtainUpAt === Infinity ? 800 : curtainUpAt - performance.now();
      if (wait > 0) return setTimeout(run, wait);
      run();
    }
    function run() {
      box.classList.add('go');                              // swipe to the left...
      if (animText || !ready) playBear();                   // ...with the arm already rising during the swipe
      else ready.then(playBear, playBear);                  // (file still loading: play the moment it arrives)
    }
    if (!('IntersectionObserver' in window)) { go(); return; }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (en) { if (en.isIntersecting) { io.disconnect(); go(); } });
    }, { threshold: 0.3 });
    io.observe(box);
  })();

  /* ---------- "Ready to start your glow?" bear: arm up, pointing hand, wink + head tilt — ONCE per page load ---------- */
  $$('img.pcta-bear[data-anim], img.share-bear[data-anim]').forEach(function (img) {
    var start = img.getAttribute('data-start'), still = img.getAttribute('data-still'), anim = img.getAttribute('data-anim');
    function mine() { var s = img.getAttribute('src'); return s === start || s === still || s === anim || /^blob:/.test(s); }
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) { if (mine()) img.src = still; return; }
    var text = null, ready = window.fetch ? fetch(anim).then(function (r) { return r.ok ? r.text() : null; }).then(function (t) { text = t; }).catch(function () {}) : null;
    var face = img.closest('.pcta') && img.closest('.pcta').querySelector('.pcta-face');
    function play() {
      if (face) setTimeout(function () { face.classList.add('go'); }, 720);   // face sparkles join the point + wink
      if (!mine()) return;                                   // picture replaced in the editor: leave it alone
      if (text && window.Blob && window.URL) img.src = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }));
      else img.src = anim + '?play=' + Date.now();
    }
    /* play the moment the bear starts sliding in, so the arm rises during the slide and the
       point + head tilt + wink land right as the slide finishes — no pause in between */
    var started = false;
    function go() {
      if (started) return; started = true;
      var wait = curtainUpAt === Infinity ? 800 : Math.max(curtainUpAt - performance.now(), 0);
      if (img.classList.contains('share-bear')) wait = Math.max(wait, 820);   // share bear: finish the left-to-right swipe first, then animate
      setTimeout(function () { if (text || !ready) play(); else ready.then(play, play); }, wait);
    }
    var R = img.closest('.rv');                              // the bear itself, or the block it reveals with
    if (!R) { if ('IntersectionObserver' in window) { var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { io.disconnect(); go(); } }, { threshold: 0.35 }); io.observe(img); } else go(); return; }
    if (R.classList.contains('in')) { go(); return; }
    if (!('MutationObserver' in window)) { go(); return; }
    var mo = new MutationObserver(function () { if (R.classList.contains('in')) { mo.disconnect(); go(); } });
    mo.observe(R, { attributes: true, attributeFilter: ['class'] });
  });

  /* ---------- keep the face sparkles glued to the "Ready to start your glow?" bear, whatever its size or position ---------- */
  $$('.pcta').forEach(function (sec) {
    var img = sec.querySelector('.pcta-bear'), face = sec.querySelector('.pcta-face'); if (!img || !face) return;
    function sync() {
      var r = img.getBoundingClientRect(), s = sec.getBoundingClientRect();
      if (!r.width) return;
      face.style.left = (r.left - s.left) + 'px'; face.style.top = (r.top - s.top) + 'px';
      face.style.width = r.width + 'px'; face.style.height = r.height + 'px';
    }
    sync();
    if ('ResizeObserver' in window) new ResizeObserver(sync).observe(img);
    new MutationObserver(sync).observe(img, { attributes: true, attributeFilter: ['style', 'class'] });
    window.addEventListener('resize', sync);
    img.addEventListener('load', sync);
    (function loop(n) { sync(); if (n > 0) setTimeout(function () { loop(n - 1); }, 120); })(25);   // follows the slide-in
    document.addEventListener('pointermove', function () { if (document.documentElement.classList.contains('ge-on')) sync(); }, { passive: true });
  });

  /* ---------- image galleries with circle dots (product cards + product pages) ---------- */
  $$('.gal').forEach(function (g) {
    var track = g.querySelector('.gal-track'); if (!track) return;
    var slides = [].slice.call(track.children), dots = [].slice.call(g.querySelectorAll('.gal-dots button')),
        thumbs = [].slice.call(g.querySelectorAll('.pd-th')), cur = 0;
    function show(i, smooth) {
      cur = Math.max(0, Math.min(slides.length - 1, i));
      track.scrollTo({ left: cur * track.clientWidth, behavior: smooth === false ? 'auto' : 'smooth' });
      mark(cur);
    }
    function mark(i) {
      dots.forEach(function (d, k) { d.classList.toggle('on', k === i); d.setAttribute('aria-current', k === i ? 'true' : 'false'); });
      thumbs.forEach(function (t, k) { t.classList.toggle('on', k === i); });
    }
    var st; track.addEventListener('scroll', function () { clearTimeout(st); st = setTimeout(function () { cur = Math.round(track.scrollLeft / Math.max(1, track.clientWidth)); mark(cur); }, 60); }, { passive: true });
    dots.forEach(function (d, k) { d.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); show(k); }); });
    thumbs.forEach(function (t) { t.addEventListener('click', function () { show(+t.dataset.i); }); });
    var pv = g.querySelector('.gal-arr.prev'), nx = g.querySelector('.gal-arr.next');
    if (pv) pv.addEventListener('click', function () { show(cur === 0 ? slides.length - 1 : cur - 1); });
    if (nx) nx.addEventListener('click', function () { show(cur === slides.length - 1 ? 0 : cur + 1); });
    /* drag with the mouse; a real drag never opens the link underneath */
    var down = null, moved = false;
    track.addEventListener('pointerdown', function (e) { if (e.pointerType !== 'mouse' || e.button) return; down = { x: e.clientX, s: track.scrollLeft }; moved = false; });
    window.addEventListener('pointermove', function (e) { if (!down) return; var dx = e.clientX - down.x; if (Math.abs(dx) > 6) { moved = true; track.classList.add('dragging'); track.scrollLeft = down.s - dx; } });
    window.addEventListener('pointerup', function () { if (!down) return; var was = moved; down = null; track.classList.remove('dragging'); if (was) show(Math.round(track.scrollLeft / track.clientWidth)); });
    track.addEventListener('click', function (e) { if (moved) { e.preventDefault(); moved = false; } }, true);
    track.addEventListener('dragstart', function (e) { e.preventDefault(); });
    window.addEventListener('resize', function () { show(cur, false); });
  });

  /* ---------- product detail: zoom the picture under the mouse ---------- */
  $$('.pd-main').forEach(function (box) {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    var Z = 2.2, cur = null;
    function reset() { if (cur) { cur.style.transform = ''; cur.style.transformOrigin = ''; cur.closest('.gs').classList.remove('zoomed'); cur = null; } }
    box.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse' || document.body.classList.contains('ge-on')) return;
      if (e.target.closest('.gal-arr, .gal-dots')) { reset(); return; }
      var gs = e.target.closest('.gs'); var img = gs && !gs.classList.contains('gs-3d') && gs.querySelector('img');
      if (!img) { reset(); return; }
      if (cur !== img) { reset(); cur = img; gs.classList.add('zoomed'); }
      var ox = img.offsetLeft, oy = img.offsetTop;   // un-zoomed position inside its slide
      var br = gs.getBoundingClientRect();
      var x = Math.max(0, Math.min(1, (e.clientX - br.left - ox) / img.offsetWidth));
      var y = Math.max(0, Math.min(1, (e.clientY - br.top - oy) / img.offsetHeight));
      img.style.transformOrigin = (x * 100) + '% ' + (y * 100) + '%';
      img.style.transform = 'scale(' + Z + ')';
    });
    box.addEventListener('pointerleave', reset);
    box.addEventListener('pointerdown', reset);
    var tr = box.querySelector('.gal-track'); if (tr) tr.addEventListener('scroll', reset, { passive: true });
  });

  /* ---------- FAQ accordion ---------- */
  $$('.qitem button').forEach(function (b) {
    b.addEventListener('click', function () {
      var item = b.parentNode, open = item.classList.contains('open');
      $$('.qitem.open', item.parentNode).forEach(function (o) { o.classList.remove('open'); $('button', o).setAttribute('aria-expanded', 'false'); });
      if (!open) { item.classList.add('open'); b.setAttribute('aria-expanded', 'true'); }
    });
  });

  /* ---------- carousel ---------- */
  var track = $('#track');
  if (track) {
    var cards = $$('.tcard', track), idx = 0, per = cards.length / 2;
    var step = function () { var c = cards[0]; return c.getBoundingClientRect().width + parseFloat(getComputedStyle(track).columnGap || getComputedStyle(track).gap || 0); };
    var go = function (n, instant) {
      idx = n;
      if (instant) track.style.transition = 'none';
      track.style.transform = 'translateX(' + (-idx * step()) + 'px)';
      if (instant) { track.offsetHeight; track.style.transition = ''; }
    };
    var next = function () {
      if (idx >= per) go(0, true);
      requestAnimationFrame(function () { go(idx + 1); });
    };
    var prev = function () {
      if (idx <= 0) go(per, true);
      requestAnimationFrame(function () { go(idx - 1); });
    };
    var nb = $('.arrows .next'), pb = $('.arrows .prev');
    if (nb) nb.addEventListener('click', function () { next(); restart(); });
    if (pb) pb.addEventListener('click', function () { prev(); restart(); });
    var timer;
    var restart = function () { clearInterval(timer); if (!reduce) timer = setInterval(next, 4500); };
    restart();
    track.addEventListener('mouseenter', function () { clearInterval(timer); });
    track.addEventListener('mouseleave', restart);
    // swipe
    var sx = null, moved = false;
    track.addEventListener('pointerdown', function (e) { sx = e.clientX; moved = false; });
    window.addEventListener('pointerup', function (e) {
      if (sx === null) return;
      var dx = e.clientX - sx; sx = null;
      if (Math.abs(dx) > 40) { moved = true; dx < 0 ? next() : prev(); restart(); }
    });
    track.addEventListener('click', function (e) { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
    window.addEventListener('resize', function () { go(idx, true); });
  }

  /* ---------- video modal ---------- */
  var DATA = [
    { q: 'The flavors are amazing. I actually remember to take them every single day!', w: '@jameswood' },
    { q: 'Such a fun way to add collagen to my routine. The blueberry flavor is amazing!', w: '@annescarlet' },
    { q: 'The packaging is adorable, and the gummies taste great!', w: '@tonyblaire' },
    { q: 'I love the taste of gummies. The packaging design is so cute and adorable.', w: '@parkeomin' }
  ];
  var modal;
  function buildModal() {
    modal = document.createElement('div');
    modal.className = 'modal'; modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true'); modal.setAttribute('aria-label', 'Customer testimonial video');
    modal.innerHTML = '<button class="mnavbtn p" aria-label="Previous video"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>' +
      '<div class="player"><video playsinline muted loop></video><div class="shade"></div>' +
      '<button class="mclose" aria-label="Close">&times;</button>' +
      '<div class="cap"><q class="typed"></q><div class="who"><b></b><span>&#10003; Verified Buyer</span></div></div>' +
      '<div class="pbar"><button class="pp" aria-label="Pause"><svg viewBox="0 0 12 14"><path d="M1 0h3.5v14H1zM7.5 0H11v14H7.5z"/></svg></button><div class="bar"><i></i></div><time>0:00</time></div></div>' +
      '<button class="mnavbtn n" aria-label="Next video"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button>';
    document.body.appendChild(modal);
    var v = $('video', modal), bar = $('.bar i', modal), time = $('time', modal), pp = $('.pp', modal);
    var PAUSE = pp.innerHTML, PLAYI = '<svg viewBox="0 0 12 14"><path d="M1 0l11 7-11 7z"/></svg>';
    v.addEventListener('timeupdate', function () {
      bar.style.width = (v.currentTime / (v.duration || 1) * 100) + '%';
      var s = Math.floor(v.currentTime); time.textContent = '0:' + (s < 10 ? '0' : '') + s;
    });
    pp.addEventListener('click', function () { if (v.paused) { v.play(); pp.innerHTML = PAUSE; } else { v.pause(); pp.innerHTML = PLAYI; } });
    v.addEventListener('click', function () { pp.click(); });
    $('.bar', modal).addEventListener('click', function (e) { var r = this.getBoundingClientRect(); v.currentTime = (e.clientX - r.left) / r.width * v.duration; });
    $('.mclose', modal).addEventListener('click', closeModal);
    modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });
    $('.mnavbtn.p', modal).addEventListener('click', function () { openModal((cur + 3) % 4); });
    $('.mnavbtn.n', modal).addEventListener('click', function () { openModal((cur + 1) % 4); });
    document.addEventListener('keydown', function (e) {
      if (!modal.classList.contains('open')) return;
      if (e.key === 'Escape') closeModal();
      if (e.key === 'ArrowRight') openModal((cur + 1) % 4);
      if (e.key === 'ArrowLeft') openModal((cur + 3) % 4);
    });
  }
  var cur = 0, typer;
  function openModal(i) {
    if (!modal) buildModal();
    cur = i;
    var v = $('video', modal), d = DATA[i], q = $('q', modal);
    v.src = 'video/testimonial-' + (i + 1) + '.mp4';
    v.poster = 'img/testi-poster-' + (i + 1) + '.jpg';
    v.currentTime = 0; var p = v.play(); if (p && p.catch) p.catch(function () {});
    $('.who b', modal).textContent = d.w;
    clearInterval(typer); q.textContent = ''; q.classList.add('typed');
    var k = 0;
    typer = setInterval(function () { q.textContent = d.q.slice(0, ++k); if (k >= d.q.length) { clearInterval(typer); setTimeout(function () { q.classList.remove('typed'); }, 1200); } }, 32);
    modal.classList.add('open'); document.body.style.overflow = 'hidden';
    setTimeout(function () { $('.mclose', modal).focus(); }, 50);
  }
  function closeModal() { modal.classList.remove('open'); $('video', modal).pause(); document.body.style.overflow = ''; }
  document.addEventListener('click', function (e) {
    var c = e.target.closest('.tcard'); if (c) openModal(+c.dataset.idx % 4);
  });
  document.addEventListener('keydown', function (e) {
    var c = e.target.closest && e.target.closest('.tcard');
    if (c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openModal(+c.dataset.idx % 4); }
  });

  /* ---------- cart & order summary ---------- */
  var store = {
    get: function () { try { return JSON.parse(localStorage.getItem('gg-cart') || '{}'); } catch (e) { return {}; } },
    set: function (c) { try { localStorage.setItem('gg-cart', JSON.stringify(c)); } catch (e) {} }
  };
  function cartCount() { var c = store.get(), n = 0; for (var k in c) n += c[k]; return n; }
  function paintBadge() {
    var link = $('.nav-icons a[aria-label="Cart"]'); if (!link) return;
    var b = $('.cart-count', link);
    if (!b) { b = document.createElement('span'); b.className = 'cart-count'; link.appendChild(b); }
    var n = cartCount(); b.textContent = n; b.classList.toggle('show', n > 0);
  }
  paintBadge();
  window.GG = { store: store, paintBadge: paintBadge, money: money, PRICE: PRICE, DISCOUNT: DISCOUNT };

  function toast(msg) {
    var t = $('#toast'); if (!t) return;
    $('span', t).textContent = msg; t.classList.add('show');
    clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }
  window.GG.toast = toast;

  var prods = $('#prods');
  function readSel() { var o = {}; $$('.prod', prods).forEach(function (p) { o[p.dataset.flavor] = +$('.step input', p).value || 0; }); return o; }
  function paintSummary() {
    var sel = readSel(), n = 0; for (var k in sel) n += sel[k];
    var sub = n * PRICE, disc = Math.round(sub * DISCOUNT * 100) / 100, tot = sub - disc;
    var set = function (key, val) { $$('[data-sum="' + key + '"]').forEach(function (el) { el.textContent = val; el.classList.remove('bump'); el.offsetWidth; el.classList.add('bump'); }); };
    set('packs', n); set('sub', money(sub)); set('disc', money(disc)); set('total', money(tot));
    $$('.prod', prods).forEach(function (p) { var lt = $('[data-lt]', p); if (lt) lt.textContent = money((+$('.step input', p).value || 0) * PRICE); });
  }
  if (prods) {
    if (!document.body.classList.contains('p-buy')) prods.addEventListener('input', paintSummary);
    var addAll = function () {
      var sel = readSel(), c = store.get(), n = 0;
      for (var k in sel) { if (sel[k]) { c[k] = (c[k] || 0) + sel[k]; n += sel[k]; } }
      store.set(c); paintBadge(); return n;
    };
    $$('[data-action="cart"]').forEach(function (b) {
      b.addEventListener('click', function () {
        var n = addAll();
        toast(n ? n + ' pack' + (n > 1 ? 's' : '') + ' added to your cart!' : 'Pick at least one flavor first');
      });
    });
    $$('[data-action="buy"]').forEach(function (b) {
      b.addEventListener('click', function (e) { if (addAll() === 0) { e.preventDefault(); e.stopImmediatePropagation(); toast('Pick at least one flavor first'); } }, true);
    });
  }
})();

/* demo forms + legal TOC */
(function () {
  document.addEventListener('submit', function (e) {
    var f = e.target; if (!f.matches('form[data-demo]') || f.dataset.demo === 'checkout') return;
    e.preventDefault();
    var b = f.querySelector('button[type=submit]'); var t = b.textContent;
    b.textContent = 'Sending…'; b.disabled = true;
    setTimeout(function () { b.textContent = t; b.disabled = false; f.reset(); window.GG && GG.toast(f.dataset.demo); }, 700);
  });
  var toc = document.querySelectorAll('.toc a');
  if (toc.length) {
    var map = {}; toc.forEach(function (a) { map[a.getAttribute('href').slice(1)] = a; });
    var o = new IntersectionObserver(function (es) { es.forEach(function (en) { if (en.isIntersecting) { toc.forEach(function (a) { a.classList.remove('on'); }); map[en.target.id] && map[en.target.id].classList.add('on'); } }); }, { rootMargin: '-40% 0px -55% 0px' });
    document.querySelectorAll('.lsec').forEach(function (s) { o.observe(s); });
  }
})();

/* typeable quantity steppers (all pages) */
(function () {
  function clean(i) { var v = String(i.value).replace(/\D/g, '').slice(0, 2); i.value = v; return v === '' ? 0 : +v; }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('.step button'); if (!b) return;
    var i = b.parentNode.querySelector('input'); var v = clean(i);
    v = b.classList.contains('plus') ? Math.min(99, v + 1) : Math.max(0, v - 1);
    i.value = v; i.dispatchEvent(new Event('input', { bubbles: true }));
    var bag = b.closest('.prod') && b.closest('.prod').querySelector('.bag');
    if (bag) { bag.classList.remove('bump'); bag.offsetWidth; bag.classList.add('bump'); }
  });
  document.addEventListener('input', function (e) { if (e.target.matches('.step input') && /\D/.test(e.target.value)) clean(e.target); }, true);
  document.addEventListener('focusout', function (e) { if (e.target.matches('.step input') && e.target.value === '') { e.target.value = 0; e.target.dispatchEvent(new Event('input', { bubbles: true })); } });
  document.addEventListener('focusin', function (e) { if (e.target.matches('.step input')) e.target.select(); });

  /* play-once animations: footer bear, flavor fan */
  var once = new IntersectionObserver(function (es) {
    es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('go'); once.unobserve(en.target); } });
  }, { threshold: 0.35 });
  document.querySelectorAll('.peek, #fan, #heroFan').forEach(function (el) { once.observe(el); });
})();

/* review side-scroller arrows */
(function(){
  document.querySelectorAll('.rscroll').forEach(function(box){
    var t=box.querySelector('.rs-track'),p=box.querySelector('.rs-btn.prev'),n=box.querySelector('.rs-btn.next');
    if(!t||!p||!n)return;
    function step(){var c=t.querySelector('.rv-card');return c?c.getBoundingClientRect().width+parseFloat(getComputedStyle(t).columnGap||0):t.clientWidth;}
    function upd(){p.disabled=t.scrollLeft<4;n.disabled=t.scrollLeft+t.clientWidth>=t.scrollWidth-4;}
    p.addEventListener('click',function(){t.scrollBy({left:-step(),behavior:'smooth'});});
    n.addEventListener('click',function(){t.scrollBy({left:step(),behavior:'smooth'});});
    t.addEventListener('scroll',upd,{passive:true});window.addEventListener('resize',upd);upd();
  });
})();
