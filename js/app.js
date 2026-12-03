// Point d'entrée : aiguillage des pages, événements globaux, démarrage.
// Le panneau du MD (js/md/) n'est chargé que pour le MD : les joueurs ne le téléchargent jamais.
import { store } from './store.js';
import {
  S, $app, esc, route, shell, softRender, toast, ficheVerrouillee, monTour,
  actions, changeActions, inputActions, modales, definirRendu,
} from './ui.js';
import { viewSheet } from './fiche.js';
import { ETAPES, viewWizard, viewNiveau, etapeValide, bindValue } from './creation.js';
import { viewLogin, viewList, viewCompte, viewCombatJoueur } from './accueil.js';
import { viewGlossaire } from './glossaire.js';
import { annoncer, avantRendu, apresRendu, echap, surveiller } from './a11y.js';
import { BASE, chargerDonnees, donneesChargees } from './data.js';

// ───────────── Panneau du MD, chargé à la demande ─────────────
let MD = null; // module chargé
let chargementMD = null;
function chargerMD() {
  chargementMD ??= import('./md/panneau.js').then((m) => { MD = m; return m; });
  return chargementMD;
}

function vuePanneau(id) {
  if (!S.user.isMD) {
    return shell({ title: 'Panneau du MD', body: `
      <div class="card empty"><div class="big">🔒</div><p>Ce panneau est réservé au MD.</p>
      <p class="muted small">Connecté avec ${esc(S.user.email || S.user.name)}. Pour devenir MD, ajoute cette adresse dans <code>MD_EMAILS</code> (js/config.js), puis redéploie.</p>
      <a class="btn" href="#/chats">Retour à mes chats</a></div>` });
  }
  if (MD) return MD.viewPanel(id);
  chargerMD().then(render, (e) => { console.error(e); toast('Le panneau du MD n\'a pas pu être chargé.'); });
  return shell({ title: 'Panneau du MD', body: '<p class="empty">Chargement…</p>', wide: 'full' });
}

// ───────────── Re-rendu sans « saut » ─────────────
// Toute la page est redessinée à chaque changement (y compris ceux des autres joueurs, en direct).
// Sur la même page, on garde donc ce que le navigateur perdrait : les accordéons que l'utilisateur a
// ouverts ou fermés lui-même, et le défilement des zones internes (tiroir MD, fenêtres, onglets).
const cleElement = (el) => `${el.tagName}.${[...el.classList].sort().join('.')}`;
const cleDetails = (d, vus) => { const t = d.querySelector(':scope > summary')?.textContent.trim() || ''; vus[t] = (vus[t] || 0) + 1; return `${t}|${vus[t]}`; };
function photographier() {
  const details = {}; const vusD = {};
  for (const d of $app.querySelectorAll('details')) {
    const k = cleDetails(d, vusD);
    if (d.open !== (d.dataset.defaut === '1')) details[k] = d.open; // seulement les choix de l'utilisateur
  }
  const scrolls = new Map(); const vus = {};
  for (const el of $app.querySelectorAll('*')) {
    const k = cleElement(el); vus[k] = (vus[k] || 0) + 1;
    if (el.scrollTop || el.scrollLeft) scrolls.set(`${k}#${vus[k]}`, [el.scrollTop, el.scrollLeft]);
  }
  return { details, scrolls };
}
function restaurer(p, memeVue) {
  const vusD = {};
  for (const d of $app.querySelectorAll('details')) {
    const k = cleDetails(d, vusD);
    d.dataset.defaut = d.open ? '1' : '0';
    if (memeVue && p && k in p.details) d.open = p.details[k];
  }
  if (!p?.scrolls.size) return;
  const vus = {};
  for (const el of $app.querySelectorAll('*')) {
    const k = cleElement(el); vus[k] = (vus[k] || 0) + 1;
    const s = p.scrolls.get(`${k}#${vus[k]}`);
    if (s) { el.scrollTop = s[0]; el.scrollLeft = s[1]; }
  }
}
let pagePrecedente = ''; let vuePrecedente = '';

// ───────────── Contenu sous licence ─────────────
// Données de jeu et images sont publiées sous un chemin secret (contenu/<clé>/, voir outils/contenu.py),
// enregistré dans Firestore (config/contenu) et lisible seulement une fois connecté.
function vueContenu() {
  const cadre = (sigil, titre, corps) => `<div class="login"><div class="sigil">${sigil}</div><h1>${titre}</h1>${corps}</div>`;
  if (S.contenu === 'erreur') {
    return cadre('⚠', 'Contenu indisponible', `<p class="sous">Les données de jeu n'ont pas pu être chargées. Vérifie ta connexion.</p>
      <button class="btn primary block" data-act="recharger">Réessayer</button>`);
  }
  if (S.contenu !== 'absent') return cadre('🐈‍⬛', '', '<p class="sous">Chargement…</p>');
  if (!S.user.isMD) {
    return cadre('🔒', 'Bientôt prêt', `<p class="sous">Le MD n'a pas encore ouvert l'accès aux données de jeu. Réessaie un peu plus tard.</p>
      <button class="btn block" data-act="recharger">Réessayer</button> <button class="btn ghost block mt-6" data-act="logout">Se déconnecter</button>`);
  }
  return cadre('🔑', 'Clé du contenu', `<p class="sous">Les données de jeu et les images sont publiées sous un chemin secret, lisible seulement une fois connecté.
    Colle ici la clé affichée par <code>firebase deploy</code> (étape <code>outils/contenu.py</code>), une seule fois.</p>
    <div class="card"><label class="field"><span>Clé</span><input type="text" id="cleContenu" autocomplete="off" spellcheck="false" placeholder="32 caractères"></label>
    <button class="btn primary block" data-act="cleContenu">Enregistrer</button></div>`);
}

// Lit le chemin du contenu puis charge les données (une seule fois, sauf changement de clé)
async function preparerContenu() {
  const chemin = await store.cheminContenu();
  if (chemin == null) return 'absent';
  if (!donneesChargees() || BASE !== chemin) await chargerDonnees(chemin);
  return 'pret';
}

Object.assign(actions, {
  recharger() { location.reload(); },
  async cleContenu() {
    const cle = document.getElementById('cleContenu')?.value.trim().replace(/^contenu\//, '').replace(/\/$/, '');
    if (!/^[0-9a-f]{32}$/i.test(cle || '')) return toast('La clé fait 32 caractères (chiffres et lettres a à f).');
    const chemin = `contenu/${cle}/`;
    const essai = await fetch(`${chemin}data/races.json`, { cache: 'no-store' }).catch(() => null);
    if (!essai?.ok) return toast("Aucun contenu à cette adresse : vérifie la clé, ou relance « firebase deploy ».");
    try { await store.definirCheminContenu(chemin); } catch (e) { console.error(e); return toast("Échec de l'enregistrement (règles Firestore déployées ?)"); }
    toast('Clé enregistrée.');
    location.reload();
  },
});

// ───────────── Rendu principal ─────────────
function render() {
  S.pendingRender = false;
  if (!S.user) { $app.innerHTML = viewLogin(); pagePrecedente = vuePrecedente = ''; return; }
  if (S.contenu !== 'pret') { $app.innerHTML = vueContenu(); pagePrecedente = vuePrecedente = ''; return; }
  const { name, id } = route();
  if (!(name === 'chat' || (name === 'panel' && id)) && S.noteUnsub) { S.noteUnsub(); S.noteUnsub = null; S.noteFor = null; }
  let html;
  switch (name) {
    case 'creer': html = viewWizard(id); break;
    case 'modifier': html = ficheVerrouillee(id) ? viewNiveau(id) : viewWizard(id); break;
    case 'niveau': html = viewNiveau(id); break;
    case 'chat': html = viewSheet(id); break;
    case 'md': case 'panel': html = vuePanneau(id); break;
    case 'compte': html = viewCompte(); break;
    case 'glossaire': html = viewGlossaire(); break;
    case 'combat': html = viewCombatJoueur(); break;
    default: html = viewList();
  }
  // Même adresse : on garde le défilement. Même onglet aussi : on garde les accordéons.
  const page = location.hash;
  const vue = [page, S.panelTab, S.sheetTab, S.step, S.gloTab].join('|');
  const photo = page === pagePrecedente ? photographier() : null;
  const etatA11y = avantRendu($app);
  $app.innerHTML = html + modales.map((f) => f()).join('');
  restaurer(photo, vue === vuePrecedente);
  apresRendu($app, etatA11y, page === pagePrecedente);
  pagePrecedente = page; vuePrecedente = vue;
}
definirRendu(render);

// ───────────── Événements ─────────────
// Évite d'écraser une saisie en cours lors d'une mise à jour temps réel (voir softRender)
document.addEventListener('focusout', () => setTimeout(() => { if (S.pendingRender) softRender(); }, 50));

document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-act]');
  if (!t || t.disabled) return;
  const fn = actions[t.dataset.act];
  if (fn) { e.preventDefault(); fn(t); }
});

document.addEventListener('input', (e) => {
  const el = e.target;
  const fn = inputActions[el.dataset.actInput] || inputActions[el.id];
  if (fn) { fn(el); return; }
  if (!el.dataset.bind) return;
  bindValue(el);
  // rafraîchit juste le message d'erreur / bouton Suivant
  if (el.hasAttribute('data-live')) {
    const err = etapeValide(S.draft, S.step);
    const btn = document.querySelector('[data-act="next"]');
    if (btn) btn.disabled = !!err;
    const sub = document.querySelector('[data-act="submit"]');
    if (sub) sub.disabled = ETAPES.some((_, k) => etapeValide(S.draft, k));
    const p = document.querySelector('.foot-err');
    if (p) p.textContent = err;
  }
});

document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset.bind) { bindValue(el); if (el.hasAttribute('data-rerender')) render(); return; }
  changeActions[el.dataset.actChange]?.(el);
});

surveiller($app);
document.addEventListener('keydown', (e) => {
  if (echap(e, $app)) return;
  if (e.key !== 'Enter') return;
  if (e.target.id === 'demoName') actions.demoLogin();
  if (e.target.id === 'loginEmail') actions.emailLogin();
  if (e.target.id === 'confirmEmail') actions.confirmEmail();
});

// Impression : tous les accordéons ouverts le temps d'imprimer, puis remis comme avant
let fermesAvantImpression = [];
window.addEventListener('beforeprint', () => {
  fermesAvantImpression = [...$app.querySelectorAll('details:not([open])')];
  for (const d of fermesAvantImpression) d.open = true;
});
window.addEventListener('afterprint', () => { for (const d of fermesAvantImpression) d.open = false; fermesAvantImpression = []; });

window.addEventListener('hashchange', () => {
  Object.assign(S, { confirm: null, editNote: null, editItem: null, editRes: null, editArme: null, editArmure: null, editResist: null, ajEdit: null, sortPick: null });
  render();
});

// C'est ton tour : vibration (téléphone) et annonce, une seule fois par tour
let dernierTour = '';
function signalerTour() {
  const c = monTour();
  const cle = c ? `${S.combatPub.round}:${S.combatPub.tour}:${c.id}` : '';
  if (cle && cle !== dernierTour) {
    // Le navigateur n'autorise la vibration qu'après un premier geste sur la page
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.([180, 90, 180]);
    annoncer(`C'est ton tour, ${c.nom || 'Gardien'} !`);
  }
  dernierTour = cle;
}

// Service worker : ouverture hors ligne (https, ou localhost pour les essais)
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Service worker :', e));
}

// ───────────── Démarrage ─────────────
(async function boot() {
  try { await store.load(); }
  catch (e) {
    console.error(e);
    $app.innerHTML = `<div class="login"><div class="sigil">⚠</div><h1>Connexion impossible</h1><p class="sous">Firebase n'a pas pu être chargé. Vérifie ta connexion et la configuration.</p></div>`;
    return;
  }
  let jeton = 0; // ignore une connexion dépassée par une plus récente
  store.onAuth(async (u) => {
    const moi = ++jeton;
    S.unsub?.(); S.unsub = null; S.cats = []; S.loaded = false;
    for (const f of S.unsubs) f?.(); S.unsubs = []; S.seances = []; S.rencontres = []; S.bestiaire = []; S.combat = null; S.combatPub = null;
    S.user = u;
    S.contenu = u ? 'chargement' : null;
    if (u) {
      render();
      try { S.contenu = await preparerContenu(); }
      catch (e) { console.error(e); S.contenu = 'erreur'; }
      if (moi !== jeton) return;
    }
    if (u && S.contenu === 'pret') {
      const err = (e) => console.warn(e);
      if (u.isMD) {
        // Séances, rencontres, Mondes, bestiaire et combat : abonnements lancés par le module MD
        chargerMD().then((m) => { if (S.user === u) { m.initMD(); softRender(); } }, (e) => console.error(e));
      } else {
        S.unsubs.push(store.watchCol('seances', ['joueurs', 'array-contains', u.uid], (l) => { S.seances = l; softRender(); }, err));
      }
      S.unsubs.push(store.watchDocument('combatPublic', 'actuel', (d) => { S.combatPub = d; signalerTour(); softRender(); }, err));
      S.unsubs.push(store.watchDocument('combatPublic', 'initiative', (d) => { S.initPub = d; softRender(); }, err));
      S.unsub = store.watchCats(u, (cats) => {
        S.cats = cats; S.loaded = true;
        signalerTour();
        if (u.isMD) MD?.surFiches();
        const r = route().name;
        if (r === 'creer' || r === 'modifier') { if (!S.draft) render(); return; }
        softRender();
      }, (e) => { console.error(e); toast('Accès aux fiches refusé (règles Firestore ?)'); });
    }
    render();
  });
}());
