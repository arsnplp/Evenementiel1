/* RILIZ : interactions et animations pilotées par le scroll
   GSAP + ScrollTrigger + Lenis (dossier /vendor) */
(() => {
  'use strict';

  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const root = document.documentElement;
  root.classList.add('js');

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isTouch = matchMedia('(hover: none)').matches;
  const hasGsap = !!(window.gsap && window.ScrollTrigger);
  const animated = hasGsap && !reduce;
  const pad = (n, l = 2) => String(n).padStart(l, '0');

  if (hasGsap) gsap.registerPlugin(ScrollTrigger);

  /* ---------- Scroll fluide ---------- */
  let lenis = null;
  if (animated && window.Lenis) {
    lenis = new Lenis({ lerp: 0.11, wheelMultiplier: 1 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  const scrollToEl = (el) => {
    if (lenis) lenis.scrollTo(el, { duration: 1.4 });
    else el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  };

  /* ---------- Menu + ancres ---------- */
  const head = $('#head');
  const menu = $('#menu');
  const menuBtn = $('.menu-btn');
  const setMenu = (open) => {
    menu.hidden = !open;
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.textContent = open ? 'Fermer' : 'Menu';
    head.classList.toggle('menu-open', open);
    if (lenis) open ? lenis.stop() : lenis.start();
  };
  menuBtn.addEventListener('click', () => setMenu(menu.hidden));
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) setMenu(false); });

  $$('a[href^="#"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const id = a.getAttribute('href');
      if (id.length < 2) return;
      const target = $(id);
      if (!target) return;
      e.preventDefault();
      if (!menu.hidden) setMenu(false);
      // présélectionne la soirée choisie dans le formulaire
      const ev = a.dataset.event;
      if (ev) {
        const sel = $('#f-event');
        const opt = [...sel.options].find((o) => o.textContent === ev);
        if (opt) sel.value = opt.value;
      }
      scrollToEl(target);
      history.replaceState(null, '', id);
    });
  });

  /* ---------- En-tête : fond plein après le hero, se cache en descendant ---------- */
  let lastY = 0;
  const onScrollHead = () => {
    const y = scrollY;
    const hero = $('.hero');
    const heroEnd = hero.parentElement.classList.contains('pin-spacer')
      ? hero.parentElement.offsetTop + hero.parentElement.offsetHeight - innerHeight
      : hero.offsetHeight - 80;
    head.classList.toggle('is-solid', y > heroEnd);
    head.classList.toggle('is-hidden', y > heroEnd + 200 && y > lastY && menu.hidden);
    lastY = y;
  };
  addEventListener('scroll', onScrollHead, { passive: true });

  /* ---------- Révélations de titres masqués ---------- */
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
    });
  }, { threshold: 0.35 });
  $$('.reveal').forEach((el) => io.observe(el));
  requestAnimationFrame(() => setTimeout(() => $('.hero-title').classList.add('is-in'), 150));

  /* =========================================================
     HERO : séquence d'images sur canvas, liée au scroll
     ========================================================= */
  (function hero() {
    const section = $('.hero');
    const canvas = $('.hero-canvas');
    const ctx = canvas.getContext('2d', { alpha: false });
    const N = 169;
    const dir = Math.min(innerWidth, innerHeight) < 700 ? 'm' : 'd';
    const src = (i) => `assets/frames/${dir}/${pad(i + 1, 4)}.webp`;
    const frames = new Array(N);
    const state = { f: 0 };
    let drawn = -1;
    let loaded = 0;

    const hudFrame = $('.hud-frame');
    const hudBar = $('.hud-bar i');
    const hudChapter = $('.hud-chapter');
    const chapters = [
      [0, "[ 01 ] L'escalier"],
      [0.27, '[ 02 ] La scène'],
      [0.45, '[ 03 ] La fosse'],
      [0.8, '[ 04 ] Le DJ'],
    ];

    const size = () => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(canvas.clientWidth * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
      drawn = -1;
      render();
    };

    const nearest = (i) => {
      if (frames[i] && frames[i].ok) return i;
      for (let d = 1; d < N; d++) {
        if (i - d >= 0 && frames[i - d] && frames[i - d].ok) return i - d;
        if (i + d < N && frames[i + d] && frames[i + d].ok) return i + d;
      }
      return -1;
    };

    function render() {
      const want = Math.round(state.f);
      const i = nearest(want);
      if (i < 0 || i === drawn) return;
      const img = frames[i];
      const cw = canvas.width, ch = canvas.height;
      // léger zoom, calé pour que la bande du bas de la vidéo (8,5 %) reste hors du cadre
      const s = Math.max(cw / img.naturalWidth, ch / img.naturalHeight) * 1.1;
      const w = img.naturalWidth * s, h = img.naturalHeight * s;
      ctx.drawImage(img, (cw - w) / 2, ch - h * 0.915, w, h);
      drawn = i;
    }

    const load = (i) => {
      if (frames[i]) return;
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => { img.ok = true; loaded++; if (Math.abs(i - state.f) < 6) { drawn = -1; render(); } };
      img.src = src(i);
      frames[i] = img;
    };

    if (!animated) {
      // sans animation : on affiche la dernière image, le titre et le bouton
      state.f = N - 1;
      load(N - 1);
      $('.hero-end').style.cssText = 'visibility:visible;opacity:1';
      $('.hero-intro').style.display = 'none';
      $('.hero-cue').style.display = 'none';
      $('.hero-hud').style.display = 'none';
      size();
      addEventListener('resize', size);
      return;
    }

    // chargement progressif : la première image, puis 1 sur 8, puis le reste
    load(0);
    const order = [];
    for (let i = 0; i < N; i += 8) order.push(i);
    for (let i = 0; i < N; i++) if (i % 8) order.push(i);
    let k = 0;
    const pump = () => {
      const end = Math.min(k + 10, order.length);
      for (; k < end; k++) load(order[k]);
      if (k < order.length) setTimeout(pump, 60);
    };
    frames[0].addEventListener('load', pump, { once: true });

    size();
    addEventListener('resize', size);

    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: section,
        start: 'top top',
        end: '+=450%',
        pin: true,
        scrub: 0.6,
        anticipatePin: 1,
        onUpdate: (self) => {
          const p = self.progress;
          hudBar.style.transform = `scaleX(${p})`;
          let label = chapters[0][1];
          for (const [at, txt] of chapters) if (p >= at) label = txt;
          if (hudChapter.textContent !== label) hudChapter.textContent = label;
        },
      },
    });
    tl.to(state, {
      f: N - 1, ease: 'none', duration: 1,
      onUpdate: () => { render(); hudFrame.textContent = `${pad(Math.round(state.f) + 1, 3)} / ${N}`; },
    }, 0)
      .to('.hero-intro', { yPercent: -18, autoAlpha: 0, ease: 'power2.in', duration: 0.07 }, 0.005)
      .to('.hero-cue', { autoAlpha: 0, duration: 0.03 }, 0.005)
      .fromTo('.hero-end', { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, ease: 'power3.out', duration: 0.08 }, 0.9);
  })();

  /* =========================================================
     ARTISTES : survol d'un nom -> le panneau se révèle
     ========================================================= */
  (function roster() {
    const rows = $$('.roster-row');
    const figs = $$('.rp');
    if (!rows.length) return;
    let cur = 0, z = 1, token = 0;
    const desktop = () => innerWidth > 900;

    const show = (i) => {
      rows.forEach((r, n) => r.classList.toggle('on', n === i));
      if (i === cur || i < 0) return;
      const prev = cur; cur = i;
      const f = figs[i];
      f.classList.remove('in');
      f.style.zIndex = ++z;
      void f.offsetWidth;            // relance la transition du clip-path
      f.classList.add('in');
      const t = ++token;
      setTimeout(() => { if (t === token) figs.forEach((g, n) => { if (n !== cur) g.classList.remove('in'); }); }, 800);
      void prev;
    };

    rows.forEach((r, i) => {
      r.addEventListener('mouseenter', () => { if (desktop() && !isTouch) show(i); });
      r.addEventListener('focus', () => { if (desktop()) show(i); });
      r.addEventListener('click', () => {
        if (desktop()) return show(i);
        const open = r.classList.contains('on');
        rows.forEach((x) => x.classList.remove('on'));
        if (!open) r.classList.add('on');
        r.setAttribute('aria-expanded', String(!open));
        if (hasGsap) setTimeout(() => ScrollTrigger.refresh(), 650);
      });
    });
    if (desktop()) rows[0].classList.add('on');
  })();

  /* =========================================================
     HISTOIRE : piste horizontale épinglée + images qui glissent et pivotent
     ========================================================= */
  (function eras() {
    const section = $('.eras');
    const track = $('.eras-track');
    const panels = $$('.era-panel');
    if (!animated) { section.classList.add('static'); return; }

    const now = $('.eras-now');
    const bar = $('.eras-bar i');
    const dist = () => track.scrollWidth - innerWidth;

    const tween = gsap.to(track, {
      x: () => -dist(),
      ease: 'none',
      scrollTrigger: {
        trigger: section,
        start: 'top top',
        end: () => '+=' + dist(),
        pin: true,
        scrub: 0.5,
        anticipatePin: 1,
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          bar.style.transform = `scaleX(${self.progress})`;
          now.textContent = pad(Math.round(self.progress * (panels.length - 1)));
        },
      },
    });

    panels.forEach((p, n) => {
      const img = $('.era-cover img', p);
      if (img) {
        gsap.fromTo(img, { xPercent: -13, rotate: -3.2 }, {
          xPercent: 13, rotate: 3.2, ease: 'none',
          scrollTrigger: { trigger: p, containerAnimation: tween, start: 'left right', end: 'right left', scrub: true },
        });
      }
      const year = $('.era-year, .era-big', p);
      if (year && n > 0) {
        gsap.fromTo(year, { xPercent: 14 }, {
          xPercent: -6, ease: 'none',
          scrollTrigger: { trigger: p, containerAnimation: tween, start: 'left right', end: 'right left', scrub: true },
        });
      }
    });
  })();

  /* =========================================================
     MANIFESTE : les mots s'allument au fil du scroll
     ========================================================= */
  (function manifesto() {
    const el = $('[data-words]');
    if (!el) return;
    const words = el.textContent.trim().split(/\s+/);
    el.setAttribute('aria-label', el.textContent.trim());
    el.innerHTML = words.map((w) => `<span class="w" aria-hidden="true">${w}</span>`).join(' ');
    const spans = $$('.w', el);
    if (!animated) { spans.forEach((s) => s.classList.add('on')); return; }
    ScrollTrigger.create({
      trigger: el, start: 'top 78%', end: 'bottom 45%', scrub: true,
      onUpdate: (self) => {
        const n = Math.round(self.progress * spans.length);
        spans.forEach((s, i) => s.classList.toggle('on', i < n));
      },
    });
  })();

  /* =========================================================
     GALERIE : scène épinglée, carte inclinée, typo en contour, index
     ========================================================= */
  (function stage() {
    const section = $('.stage');
    const inner = $('.stage-in');
    const items = $$('.stage-index li');
    if (!animated) { section.classList.add('static'); return; }

    const card = $('.stage-card');
    const title = $('.stage-title');
    const meta = $('.stage-meta');
    const curEl = $('.stage-cur');
    const ghost = $('.stage-ghost span');
    const bar = $('.stage-bar i');
    const angles = [-5, 4, -3, 6, -4];
    const n = items.length;

    const figs = items.map((li) => {
      const fig = document.createElement('figure');
      const v = document.createElement('video');
      v.muted = true; v.loop = true; v.playsInline = true;
      v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
      v.preload = 'none';
      v.poster = li.dataset.poster;
      v.src = li.dataset.video;
      fig.appendChild(v);
      card.appendChild(fig);
      return fig;
    });
    const titles = items.map((li) => {
      const s = document.createElement('span');
      s.className = 't';
      s.textContent = li.dataset.title;
      s.setAttribute('aria-hidden', 'true');
      title.appendChild(s);
      return s;
    });

    const vids = figs.map((f) => f.firstChild);
    const soundBtn = $('.stage-sound');
    let active = false, sound = false;
    // une seule vidéo joue à la fois, et seulement quand la galerie est à l'écran
    const sync = () => vids.forEach((v, k) => {
      if (k === cur && active) { v.muted = !sound; const pr = v.play(); if (pr) pr.catch(() => {}); }
      else v.pause();
    });
    soundBtn.addEventListener('click', () => {
      sound = !sound;
      soundBtn.setAttribute('aria-pressed', String(sound));
      soundBtn.textContent = sound ? 'Couper le son' : 'Activer le son';
      sync();
    });

    let cur = -1, z = 1, token = 0;
    const set = (i, dirn) => {
      if (i === cur) return;
      const down = dirn >= 0;
      cur = i;
      items.forEach((li, k) => li.classList.toggle('on', k === i));
      titles.forEach((t, k) => { t.classList.toggle('is-on', k === i); t.classList.toggle('is-prev', k < i); });
      meta.textContent = items[i].dataset.meta;
      curEl.textContent = pad(i + 1);
      sync();
      if (vids[i + 1]) vids[i + 1].preload = 'metadata';
      ghost.textContent = (items[i].dataset.title + '   ').repeat(4);

      const f = figs[i];
      f.classList.remove('in');
      f.classList.toggle('from-top', !down);
      f.style.zIndex = ++z;
      void f.offsetWidth;
      f.classList.add('in');
      const t = ++token;
      setTimeout(() => { if (t === token) figs.forEach((g, k) => { if (k !== cur) g.classList.remove('in'); }); }, 850);

      gsap.to(card, { rotate: angles[i % angles.length], duration: 1, ease: 'expo.out', overwrite: 'auto' });
    };

    ScrollTrigger.create({
      trigger: inner,
      start: 'top top',
      end: () => '+=' + innerHeight * n * 0.6,
      pin: true,
      scrub: true,
      anticipatePin: 1,
      onToggle: (self) => { active = self.isActive; sync(); },
      onUpdate: (self) => {
        const p = self.progress;
        set(Math.min(n - 1, Math.floor(p * n)), self.direction);
        bar.style.transform = `scaleX(${p})`;
        ghost.style.transform = `translate3d(${-p * 55}%,0,0)`;
        // légère respiration de la carte à l'intérieur de chaque étape
        const local = (p * n) % 1;
        gsap.set(card, { y: (0.5 - local) * 40, scale: 0.96 + Math.sin(local * Math.PI) * 0.04 });
      },
    });
    set(0, 1);
  })();

  /* ---------- Formulaire d'inscription ---------- */
  (function form() {
    const form = $('#form');
    const status = $('.form-status');
    // TODO : renseigner l'URL qui reçoit les inscriptions (Formspree, Brevo, n8n, Supabase...).
    const ENDPOINT = '';

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      status.className = 'form-status mono';
      const name = $('#f-name'), mail = $('#f-mail');
      const badName = !name.value.trim();
      const badMail = !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail.value.trim());
      name.closest('.field').classList.toggle('is-bad', badName);
      mail.closest('.field').classList.toggle('is-bad', badMail);
      if (badName || badMail) {
        status.classList.add('is-bad');
        status.textContent = badName ? 'Il manque ton prénom.' : 'Ton mail a l\'air incomplet. Vérifie-le.';
        (badName ? name : mail).focus();
        return;
      }
      if (!ENDPOINT) {
        status.textContent = 'Les inscriptions ouvrent très bientôt. Reviens vite.';
        return;
      }
      try {
        status.textContent = 'Envoi en cours...';
        const res = await fetch(ENDPOINT, { method: 'POST', headers: { Accept: 'application/json' }, body: new FormData(form) });
        if (!res.ok) throw new Error(res.status);
        form.reset();
        status.textContent = 'C\'est bon, t\'es sur la liste. Regarde tes mails.';
      } catch (err) {
        status.classList.add('is-bad');
        status.textContent = 'L\'envoi n\'est pas passé. Réessaie dans un instant.';
      }
    });
  })();

  /* ---------- Recalcule les positions quand tout est chargé ---------- */
  addEventListener('load', () => { if (hasGsap) ScrollTrigger.refresh(); onScrollHead(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (hasGsap) ScrollTrigger.refresh(); });
})();
