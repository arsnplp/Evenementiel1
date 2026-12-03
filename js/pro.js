/* Espace Pro : menu mobile et formulaire de contact professionnel */
(() => {
  'use strict';
  const $ = (s, c = document) => c.querySelector(s);

  /* ---------- Menu mobile ---------- */
  const menu = $('#menu');
  const menuBtn = $('.menu-btn');
  const setMenu = (open) => {
    menu.hidden = !open;
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.textContent = open ? 'Fermer' : 'Menu';
    document.body.style.overflow = open ? 'hidden' : '';
  };
  menuBtn.addEventListener('click', () => setMenu(menu.hidden));
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { setMenu(false); menuBtn.focus(); } });
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });

  /* ---------- Formulaire ---------- */
  // TODO : renseigner l'URL du service qui reçoit les demandes (le même que pour les inscriptions si vous en branchez un).
  // Tant qu'elle est vide, le formulaire reste en mode démonstration et l'envoi est désactivé.
  const ENDPOINT = '';

  const form = $('#pro-form');
  const send = $('#p-send');
  const status = $('#p-status');
  const f = {
    nom: $('#p-nom'), org: $('#p-org'), mail: $('#p-mail'), tel: $('#p-tel'),
    besoin: $('#p-besoin'), projet: $('#p-projet'), ok: $('#p-ok'),
  };

  if (!ENDPOINT) {
    send.disabled = true;
    status.className = 'pstatus is-demo';
    status.textContent = 'Formulaire de démonstration : l\'envoi sera disponible prochainement.';
  }

  const rules = [
    [f.nom, (v) => v.trim().length >= 2, 'Indiquez votre nom et votre prénom.'],
    [f.org, (v) => v.trim().length >= 2, 'Indiquez le nom de votre entreprise ou de votre structure.'],
    [f.mail, (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()), 'Vérifiez votre adresse e-mail.'],
    [f.tel, (v) => !v.trim() || /^[+\d][\d\s().-]{6,}$/.test(v.trim()), 'Vérifiez votre numéro de téléphone ou laissez ce champ vide.'],
    [f.besoin, (v) => v !== '', 'Sélectionnez l\'accompagnement dont vous avez besoin.'],
    [f.projet, (v) => v.trim().length >= 10, 'Présentez votre projet en quelques lignes.'],
    [f.ok, (v, el) => el.checked, 'Cochez cette case pour que nous puissions vous répondre.'],
  ];

  const check = (el, test, msg) => {
    const ok = test(el.value, el);
    const err = $('#' + el.id + '-err');
    el.setAttribute('aria-invalid', String(!ok));
    if (ok) el.removeAttribute('aria-invalid');
    err.textContent = ok ? '' : msg;
    return ok;
  };
  // une erreur affichée disparaît dès que le champ est corrigé
  rules.forEach(([el, test, msg]) => {
    el.addEventListener(el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input', () => {
      if (el.hasAttribute('aria-invalid')) check(el, test, msg);
    });
  });

  let sending = false;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!ENDPOINT || sending) return;
    status.className = 'pstatus';
    status.textContent = '';

    const bad = rules.filter(([el, test, msg]) => !check(el, test, msg));
    if (bad.length) {
      status.classList.add('is-bad');
      status.textContent = bad.length === 1 ? 'Un champ est à corriger avant l\'envoi.' : bad.length + ' champs sont à corriger avant l\'envoi.';
      bad[0][0].focus();
      return;
    }

    sending = true;
    send.disabled = true;
    status.textContent = 'Envoi de votre demande en cours...';
    try {
      const res = await fetch(ENDPOINT, { method: 'POST', headers: { Accept: 'application/json' }, body: new FormData(form) });
      if (!res.ok) throw new Error(String(res.status));
      form.reset();
      status.textContent = 'Merci, votre demande a bien été transmise.';
    } catch (err) {
      // les valeurs saisies sont conservées pour permettre un nouvel essai
      status.classList.add('is-bad');
      status.textContent = 'Votre demande n\'a pas pu être envoyée. Vérifiez votre connexion puis réessayez.';
    } finally {
      sending = false;
      send.disabled = false;
    }
  });
})();
