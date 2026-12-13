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
  let autoScroll = false;   // vrai pendant un défilement lancé par un lien : les arrêts ne s'appliquent pas
  let autoTimer = 0;
  const scrollToEl = (el) => {
    if (lenis) {
      autoScroll = true;
      clearTimeout(autoTimer);
      autoTimer = setTimeout(() => { autoScroll = false; }, 1900);
      lenis.scrollTo(el, { duration: 1.4 });
    } else el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  };

  /* ---------- Arrêts du scroll ----------
     makeStop(f) renvoie une fonction à appeler dans le onUpdate d'un ScrollTrigger épinglé :
     quand on franchit la fraction f en descendant, le défilement se cale sur ce point et marque une pause.
     Sur écran tactile le défilement est natif : pas de blocage, la pause vient de la distance de maintien. */
  let holding = false;
  const HOLD_MS = 350;   // durée du temps d'arrêt, en ms : après, le scroll repart si on continue
  const makeStop = (frac) => {
    let prev = null, armed = true;
    return (self) => {
      const p = self.progress;
      const crossed = prev !== null && prev < frac && p >= frac;
      // un saut (barre de défilement, clavier, lien, recherche dans la page) n'est pas retenu : seul le défilement à la molette l'est
      const jump = prev !== null && (p - prev) * (self.end - self.start) > innerHeight;
      prev = p;
      if (p < frac - 0.03) armed = true;          // on est remonté au-dessus : l'arrêt est de nouveau prêt
      if (!crossed || !armed) return;
      armed = false;                              // un seul arrêt par passage
      if (jump || !lenis || lenis.isScrolling !== 'smooth' || isTouch || autoScroll || holding) return;
      // on fige le défilement là où il est (l'élan est annulé), sans jamais revenir en arrière
      holding = true;
      lenis.stop();
      setTimeout(() => {
        holding = false;
        if (menu.hidden && !root.classList.contains('gate-on')) lenis.start();
      }, HOLD_MS);
    };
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
  let heroST = null;   // le ScrollTrigger du hero, lu par le son d'ambiance
  // la séquence d'images occupe HERO_SEQ du trajet épinglé ; le reste maintient « T'es arrivé » à l'écran
  const HERO_SEQ = 0.9;

  /* =========================================================
     SON : ambiance de salle derrière la porte.
     Étouffée et faible en haut de l'escalier, elle s'ouvre et monte à mesure qu'on descend,
     puis s'efface après le hero. Elle ne démarre qu'avec l'accord du visiteur (porte d'entrée
     ou bouton « Son » de l'en-tête), comme l'exigent les navigateurs.
     ========================================================= */
  const sound = (() => {
    const AC = window.AudioContext || window.webkitAudioContext;
    const KEY = 'riliz-son';
    // Acclamations jouées en boucle : le public d'une grande salle qui crie et applaudit quand l'artiste arrive
    // (mélange de deux enregistrements du domaine public CC0, Freesound : « Concert Crowd Cheering » de
    // FriendComIndustries et « concert crowd cheering » de fxcv). Pour en changer : dépose un autre fichier dans assets/audio/
    // et indique son chemin ici. Laissé vide, ou si le fichier ne se charge pas, une ambiance synthétique prend le relais.
    const CROWD_SRC = 'assets/audio/acclamations.m4a';
    const VOL = 0.55;                 // volume maximum de l'ambiance (0 à 1)
    const LP_MIN = 600;               // filtre au départ, en Hz : plus bas = plus étouffé (inaudible sur petits haut-parleurs sous 300)
    const btn = $('.snd');
    const gate = $('#gate');
    const ok = !!AC && animated && !!btn && !!gate;   // l'ambiance suit le scroll du hero : pas d'animation, pas d'ambiance
    const offCbs = [];
    let ctx = null, out = null, lp = null, noise = null, beatBus = null;
    let on = false, ducked = false, audible = false, nextBar = 0;

    const read = () => { try { return sessionStorage.getItem(KEY); } catch (e) { return null; } };
    const write = (v) => { try { sessionStorage.setItem(KEY, v); } catch (e) { /* stockage indisponible */ } };

    const paint = () => {
      if (!btn) return;
      const txt = on ? 'Son activé' : 'Son coupé';
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-label', txt);
      $('.snd-txt', btn).textContent = txt;
    };

    /* ----- ambiance synthétique : aucune ressource à charger ----- */
    const makeNoise = () => {
      const len = Math.floor(ctx.sampleRate * 5);
      const b = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const d = b.getChannelData(c);
        let b0 = 0, b1 = 0, b2 = 0;
        for (let i = 0; i < len; i++) {           // bruit rose
          const w = Math.random() * 2 - 1;
          b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913;
          d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
        }
      }
      return b;
    };
    const lfo = (freq, depth, target) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = freq; g.gain.value = depth;
      o.connect(g); g.connect(target); o.start();
    };
    const synth = () => {
      noise = makeNoise();
      const src = ctx.createBufferSource();
      src.buffer = noise; src.loop = true;
      const crowd = ctx.createGain();
      crowd.gain.value = 0.6;
      // la foule : le bruit passe dans plusieurs bandes « de voix », chacune avec un volume qui ondule
      [[340, 0.8, 1], [640, 1.1, 0.9], [1150, 1.3, 0.7], [1900, 1.5, 0.5], [3100, 1.8, 0.3]].forEach(([f, q, g], i) => {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
        const v = ctx.createGain();
        v.gain.value = g;
        lfo(0.11 + i * 0.07, g * 0.35, v.gain);
        lfo(2.3 + i * 0.83, g * 0.22, v.gain);
        src.connect(bp); bp.connect(v); v.connect(crowd);
      });
      // le grondement de la salle
      const rumble = ctx.createBiquadFilter();
      rumble.type = 'lowpass'; rumble.frequency.value = 140;
      const rg = ctx.createGain();
      rg.gain.value = 0.9;
      src.connect(rumble); rumble.connect(rg); rg.connect(crowd);
      crowd.connect(lp);
      src.start();
      // la sono : kick et caisse claire, programmés mesure par mesure
      beatBus = ctx.createGain();
      beatBus.gain.value = 0.7;
      beatBus.connect(lp);
    };
    const kick = (t) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(130, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.13);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(1, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
      o.connect(g); g.connect(beatBus);
      o.start(t); o.stop(t + 0.36);
    };
    const snare = (t) => {
      const n = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
      n.buffer = noise;
      bp.type = 'bandpass'; bp.frequency.value = 1700; bp.Q.value = 0.7;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.9, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      n.connect(bp); bp.connect(g); g.connect(beatBus);
      n.start(t, Math.random() * 3, 0.2);
    };
    const BEAT = 60 / 92;
    const BAR = [[0, kick], [1, snare], [1.75, kick], [2.5, kick], [3, snare]];
    const tick = () => {
      if (!beatBus || ctx.state !== 'running' || !audible) { nextBar = 0; return; }
      const now = ctx.currentTime;
      if (nextBar < now) nextBar = now + 0.06;
      while (nextBar < now + 0.5) {
        BAR.forEach(([b, hit]) => hit(nextBar + b * BEAT));
        nextBar += 4 * BEAT;
      }
    };
    /* ----- ou un vrai enregistrement, si CROWD_SRC est renseigné ----- */
    const fromFile = () => fetch(CROWD_SRC)
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then((b) => ctx.decodeAudioData(b))
      .then((buf) => {
        const src = ctx.createBufferSource();
        src.buffer = buf; src.loop = true;
        // la boucle évite les quelques millisecondes de silence que l'encodage ajoute aux extrémités
        src.loopStart = 0.06; src.loopEnd = buf.duration - 0.06;
        src.connect(lp); src.start(0, 0.06);
      })
      .catch(synth);

    const build = () => {
      ctx = new AC();
      out = ctx.createGain();
      out.gain.value = 0;
      const limiter = ctx.createDynamicsCompressor();   // garde-fou : jamais de saturation
      limiter.threshold.value = -8; limiter.ratio.value = 14; limiter.attack.value = 0.003; limiter.release.value = 0.2;
      out.connect(limiter);
      limiter.connect(ctx.destination);
      lp = ctx.createBiquadFilter();           // le filtre qui « étouffe » : fermé en haut, ouvert en bas
      lp.type = 'lowpass'; lp.frequency.value = LP_MIN; lp.Q.value = 0.5;
      lp.connect(out);
      if (CROWD_SRC) fromFile(); else synth();
      setInterval(tick, 250);
    };

    // volume et ouverture du filtre selon l'avancée dans le hero, puis fondu à la sortie
    const update = () => {
      if (!ctx) return;
      let p = 0, fade = 0;
      if (heroST) {
        p = Math.min(1, heroST.progress / HERO_SEQ);
        fade = 1 - Math.max(0, Math.min(1, (scrollY - heroST.end) / (innerHeight * 0.9)));
      }
      const v = on && !ducked ? VOL * (0.3 + 0.7 * Math.pow(p, 1.35)) * fade : 0;
      audible = v > 0.001;
      const t = ctx.currentTime;
      out.gain.setTargetAtTime(v, t, 0.15);
      lp.frequency.setTargetAtTime(LP_MIN * Math.pow(9000 / LP_MIN, Math.pow(p, 1.15)), t, 0.15);
    };

    const enable = () => {
      if (!ok) return;
      if (!ctx) build();
      if (ctx.state !== 'running') ctx.resume();
      on = true; write('on'); paint(); update();
    };
    const disable = () => {
      on = false; write('off'); paint(); update();
      offCbs.forEach((f) => f());
    };

    /* ----- porte d'entrée ----- */
    const gateBtns = gate ? $$('[data-son]', gate) : [];
    const openGate = () => {
      root.classList.add('gate-on');
      if (lenis) lenis.stop();
      if (gateBtns[0]) gateBtns[0].focus({ preventScroll: true });
    };
    const closeGate = () => {
      if (!root.classList.contains('gate-on')) return;
      gate.classList.add('is-leaving');
      setTimeout(() => {
        root.classList.remove('gate-on');
        gate.classList.remove('is-leaving');
        if (lenis && menu.hidden) lenis.start();
        if (hasGsap) ScrollTrigger.refresh();
      }, 450);
      if (document.activeElement) document.activeElement.blur();
    };

    if (ok) {
      btn.hidden = false;
      btn.addEventListener('click', () => (on ? disable() : enable()));
      gateBtns.forEach((b) => b.addEventListener('click', () => {
        if (b.dataset.son === 'on') enable(); else disable();
        closeGate();
      }));
      gate.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { disable(); closeGate(); }
        if (e.key === 'Tab') {                       // le focus reste dans la porte
          e.preventDefault();
          const i = gateBtns.indexOf(document.activeElement);
          gateBtns[(i + (e.shiftKey ? gateBtns.length - 1 : 1)) % gateBtns.length].focus();
        }
      });
      addEventListener('scroll', update, { passive: true });
      document.addEventListener('visibilitychange', () => {
        if (!ctx) return;
        if (document.hidden) ctx.suspend(); else if (on) ctx.resume();
      });

      if (root.classList.contains('gate-on')) openGate();          // première visite : on demande
      else if (read() === 'on') {
        // retour sur le site avec le son accepté : on le relance si le navigateur le permet, sinon on redemande
        build(); on = true; paint();
        Promise.race([
          ctx.resume().then(() => ctx.state === 'running'),
          new Promise((r) => setTimeout(() => r(false), 400)),
        ]).then((running) => { if (running) update(); else { on = false; paint(); openGate(); } });
      }
    } else root.classList.remove('gate-on');
    paint();

    return {
      enable, disable, update,
      duck: (b) => { ducked = b; update(); },      // l'ambiance se tait pendant qu'un morceau joue
      onOff: (f) => offCbs.push(f),
    };
  })();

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
    const SEQ = HERO_SEQ;
    const stopHere = makeStop(SEQ + 0.02);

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
      $('.hero-brand').style.display = 'none';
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
        end: '+=500%',
        pin: true,
        scrub: 0.6,
        anticipatePin: 1,
        onUpdate: (self) => {
          const p = Math.min(1, self.progress / SEQ);
          hudBar.style.transform = `scaleX(${p})`;
          let label = chapters[0][1];
          for (const [at, txt] of chapters) if (p >= at) label = txt;
          if (hudChapter.textContent !== label) hudChapter.textContent = label;
          stopHere(self);
        },
      },
    });
    heroST = tl.scrollTrigger;
    tl.to(state, {
      f: N - 1, ease: 'none', duration: SEQ,
      onUpdate: () => { render(); hudFrame.textContent = `${pad(Math.round(state.f) + 1, 3)} / ${N}`; },
    }, 0)
      .to('.hero-intro', { yPercent: -18, autoAlpha: 0, ease: 'power2.in', duration: 0.06 }, 0.005)
      .to('.hero-cue', { autoAlpha: 0, duration: 0.03 }, 0.012)
      // le nom reste au centre pendant tout l'escalier, puis s'efface quand on arrive sur la scène
      .fromTo('.hero-brand span', { scale: 1 }, { scale: 1.16, ease: 'none', duration: SEQ * 0.27 }, 0)
      .fromTo('.hero-brand', { autoAlpha: 1 }, { autoAlpha: 0, ease: 'power1.in', duration: SEQ * 0.07, immediateRender: false }, SEQ * 0.2)
      .fromTo('.hero-end', { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, ease: 'power3.out', duration: 0.08 }, SEQ - 0.08)
      .to({}, { duration: 1 - SEQ }, SEQ);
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

    /* --- morceaux : un clic sur un artiste lance son titre, un second clic le met en pause --- */
    const player = new Audio();
    player.preload = 'none';
    let playing = -1;
    const paint = () => rows.forEach((r, n) => {
      const is = n === playing && !player.paused;
      r.classList.toggle('playing', is);
      if (r.dataset.track) {
        r.setAttribute('aria-pressed', String(is));
        $('.r-play b', r).textContent = is ? 'En écoute' : 'Écouter';
      }
    });
    const stopTrack = () => { if (!player.paused) player.pause(); };
    const toggleTrack = (i) => {
      const src = rows[i].dataset.track;
      if (!src) return false;
      if (playing === i && !player.paused) { player.pause(); return true; }
      if (playing !== i) { player.src = src; playing = i; }
      sound.enable();              // le clic vaut accord pour le son
      const pr = player.play();
      if (pr) pr.catch(() => { playing = -1; paint(); });
      return true;
    };
    player.addEventListener('play', () => { sound.duck(true); paint(); });
    player.addEventListener('pause', () => { sound.duck(false); paint(); });
    player.addEventListener('ended', () => { playing = -1; sound.duck(false); paint(); });
    player.addEventListener('error', () => { playing = -1; sound.duck(false); paint(); });
    sound.onOff(stopTrack);        // couper le son du site coupe aussi le morceau
    const withTrack = rows.filter((r) => r.dataset.track);
    withTrack.forEach((r) => { r.classList.add('has-track'); r.setAttribute('aria-pressed', 'false'); });
    if (withTrack.length) {
      $('.roster-hint .on-hover').textContent = 'Clique sur un nom pour écouter';
      $('.roster-hint .on-touch').textContent = 'Touche un nom pour écouter';
      // le morceau s'arrête quand la section sort de l'écran
      new IntersectionObserver((en) => { if (!en[0].isIntersecting) stopTrack(); }).observe($('.roster'));
    }

    rows.forEach((r, i) => {
      r.addEventListener('mouseenter', () => { if (desktop() && !isTouch) show(i); });
      r.addEventListener('focus', () => { if (desktop()) show(i); });
      r.addEventListener('click', () => {
        if (desktop()) { show(i); if (!toggleTrack(i)) stopTrack(); return; }
        const open = r.classList.contains('on');
        rows.forEach((x) => x.classList.remove('on'));
        if (!open) r.classList.add('on');
        r.setAttribute('aria-expanded', String(!open));
        if (r.dataset.track) { if (open) stopTrack(); else toggleTrack(i); }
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
    // HOLD : part de trajet ajoutée après le dernier panneau (« Ce soir ») pendant laquelle rien ne bouge
    const HOLD = 0.045;
    const END = 1 / (1 + HOLD);
    const stopHere = makeStop(END + 0.004);

    // images qui glissent et pivotent selon la position de leur panneau à l'écran
    const parts = panels.map((p, n) => ({
      p, left: 0, width: 0,
      img: $('.era-cover img', p),
      year: n > 0 ? $('.era-year', p) : null,
      cards: $$('.fan-card', p).map((c) => [c, parseFloat(c.dataset.depth) || 0]),
    }));
    const measure = () => parts.forEach((o) => { o.left = o.p.offsetLeft; o.width = o.p.offsetWidth; });
    const parallax = () => {
      const x = -gsap.getProperty(track, 'x');
      const vw = innerWidth;
      parts.forEach((o) => {
        const q = Math.max(0, Math.min(1, (vw - (o.left - x)) / (vw + o.width)));
        if (o.img) gsap.set(o.img, { xPercent: -13 + 26 * q, rotate: -3.2 + 6.4 * q });
        if (o.year) gsap.set(o.year, { xPercent: 14 - 20 * q });
        o.cards.forEach(([c, d]) => gsap.set(c, { xPercent: (q - 0.5) * 90 * d, yPercent: (q - 0.5) * -24 * d }));
      });
    };

    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: section,
        start: 'top top',
        end: () => '+=' + dist() * (1 + HOLD),
        pin: true,
        scrub: 0.5,
        anticipatePin: 1,
        invalidateOnRefresh: true,
        onRefresh: () => { measure(); parallax(); },
        onUpdate: (self) => {
          const p = Math.min(1, self.progress / END);
          bar.style.transform = `scaleX(${p})`;
          now.textContent = pad(Math.round(p * (panels.length - 1)));
          stopHere(self);
        },
      },
    });
    tl.to(track, { x: () => -dist(), ease: 'none', duration: 1, onUpdate: parallax })
      .to({}, { duration: HOLD });
    measure(); parallax();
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

    // les trois règles : effet pop-up, une par une, calé sur le scroll
    const rules = $$('.manifesto-rules li');
    if (rules.length) {
      const tilt = [-7, 5, -4];
      gsap.set(rules, { autoAlpha: 0, scale: 0.55, y: 70, rotation: (i) => tilt[i % 3], transformOrigin: '50% 100%' });
      gsap.to(rules, {
        autoAlpha: 1, scale: 1, y: 0, rotation: 0, ease: 'back.out(2.2)', duration: 1, stagger: 0.8,
        scrollTrigger: { trigger: '.manifesto-rules', start: 'top 86%', end: 'top 34%', scrub: 0.5 },
      });
    }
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
    let active = false;
    // une seule vidéo joue à la fois, toujours sans le son, et seulement quand la galerie est à l'écran
    const sync = () => vids.forEach((v, k) => {
      if (k === cur && active) { v.muted = true; const pr = v.play(); if (pr) pr.catch(() => {}); }
      else v.pause();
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
