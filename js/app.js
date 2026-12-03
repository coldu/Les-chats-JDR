// Point d'entrée : aiguillage des pages, événements globaux, démarrage.
// Le panneau du MD (js/md/) n'est chargé que pour le MD : les joueurs ne le téléchargent jamais.
import { store } from './store.js';
import {
  S, $app, esc, route, shell, softRender, toast, ficheVerrouillee,
  actions, changeActions, inputActions, modales, definirRendu,
} from './ui.js';
import { viewSheet } from './fiche.js';
import { ETAPES, viewWizard, viewNiveau, etapeValide, bindValue } from './creation.js';
import { viewLogin, viewList, viewCompte, viewCombatJoueur } from './accueil.js';
import { viewGlossaire } from './glossaire.js';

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

// ───────────── Rendu principal ─────────────
function render() {
  S.pendingRender = false;
  if (!S.user) { $app.innerHTML = viewLogin(); return; }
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
  $app.innerHTML = html + modales.map((f) => f()).join('');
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

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  if (e.target.id === 'demoName') actions.demoLogin();
  if (e.target.id === 'loginEmail') actions.emailLogin();
  if (e.target.id === 'confirmEmail') actions.confirmEmail();
});

window.addEventListener('hashchange', () => {
  Object.assign(S, { confirm: null, editNote: null, editItem: null, editRes: null, editArme: null, editArmure: null, editResist: null, ajEdit: null, sortPick: null });
  render();
});

// ───────────── Démarrage ─────────────
(async function boot() {
  try { await store.load(); }
  catch (e) {
    console.error(e);
    $app.innerHTML = `<div class="login"><div class="sigil">⚠</div><h1>Connexion impossible</h1><p class="sous">Firebase n'a pas pu être chargé. Vérifie ta connexion et la configuration.</p></div>`;
    return;
  }
  store.onAuth((u) => {
    S.unsub?.(); S.unsub = null; S.cats = []; S.loaded = false;
    S.unsubs.forEach((f) => f?.()); S.unsubs = []; S.seances = []; S.rencontres = []; S.bestiaire = []; S.combat = null; S.combatPub = null;
    S.user = u;
    if (u) {
      const err = (e) => console.warn(e);
      if (u.isMD) {
        // Séances, rencontres, Mondes, bestiaire et combat : abonnements lancés par le module MD
        chargerMD().then((m) => { if (S.user === u) { m.initMD(); softRender(); } }, (e) => console.error(e));
      } else {
        S.unsubs.push(store.watchCol('seances', ['joueurs', 'array-contains', u.uid], (l) => { S.seances = l; softRender(); }, err));
      }
      S.unsubs.push(store.watchDocument('combatPublic', 'actuel', (d) => { S.combatPub = d; softRender(); }, err));
      S.unsub = store.watchCats(u, (cats) => {
        S.cats = cats; S.loaded = true;
        if (u.isMD) MD?.surFiches();
        const r = route().name;
        if (r === 'creer' || r === 'modifier') { if (!S.draft) render(); return; }
        softRender();
      }, (e) => { console.error(e); toast('Accès aux fiches refusé (règles Firestore ?)'); });
    }
    render();
  });
}());
