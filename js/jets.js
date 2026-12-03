// Lanceur de dés intégré à la fiche : un clic sur un bonus lance le jet, le résultat s'affiche
// (avantage / désavantage ajoutent le second d20) et part dans le journal que le MD suit en direct.
import { store } from './store.js';
import { fmtMod, statsDe } from './data.js';
import { S, actions, esc, modales, render, toast, uid } from './ui.js';
import { de, lancerDes, resultatD20 } from './outils.js';

// ── Boutons ──
// Bonus de d20 : ok = droit de lancer (propriétaire de la fiche ou MD) ; sinon simple affichage
export function boutonJet(c, libelle, bonus, ok, { avantage = false, classe = 'jet-b', texte = fmtMod(bonus) } = {}) {
  if (!ok) return `<b>${texte}</b>`;
  return `<button class="${classe}" data-act="jet" data-id="${c.id}" data-l="${esc(libelle)}" data-b="${bonus}"${avantage ? ' data-av="1"' : ''} aria-label="Lancer : ${esc(libelle)} (${fmtMod(bonus)}${avantage ? ', avantage' : ''})" title="Lancer le d20">${texte}</button>`;
}
// Formule de dés (dégâts…)
export function boutonDes(c, libelle, expr, ok) {
  if (!ok) return `<span class="muted small">${esc(expr)}</span>`;
  return `<button class="jet-b des" data-act="jetDes" data-id="${c.id}" data-l="${esc(libelle)}" data-x="${esc(expr)}" aria-label="Lancer : ${esc(libelle)} (${esc(expr)})">🎲 ${esc(expr)}</button>`;
}
// Jet libre (« 2d6+3 »)
export const champJetLibre = (c) => `<div class="row jet-libre gap-4 nowrap">
  <input type="text" id="jetLibre-${c.id}" placeholder="Jet libre : 2d6+3, 1d20+5…" autocomplete="off" aria-label="Formule de dés">
  <button class="btn sm" data-act="jetLibre" data-id="${c.id}">🎲 Lancer</button></div>`;

// ── Calcul et enregistrement ──
function completer(J) {
  if (J.type !== 'd20') return;
  const r = resultatD20(J.d, J.bonus, J.mode);
  Object.assign(J, { total: r.total, garde: r.garde, critique: r.critique, echec: r.echec });
  const mode = J.mode === 'avantage' ? ' avantage' : J.mode === 'desavantage' ? ' désavantage' : '';
  J.detail = `d20 [${J.d.join(', ')}]${mode} ${fmtMod(J.bonus)}`;
}
function enregistrer(J) {
  const { id, ...data } = J;
  store.setDocument('jets', id, data).catch((e) => { console.warn(e); toast("Jet non enregistré dans le journal du MD (connexion ?)"); });
  // Réponse à l'appel d'initiative du MD : le résultat remplit sa fenêtre
  if (J.initId) {
    store.setDocument('initiatives', J.catId, { v: J.total, combat: J.initId, ownerUid: J.ownerUid, t: Date.now() })
      .catch((e) => { console.warn(e); toast("Initiative non transmise au MD : annonce-la à voix haute."); });
  }
}

export function lancerJet({ catId, libelle, type, bonus = 0, avantage = false, expr = '', initId = null }) {
  const c = S.cats.find((x) => x.id === catId);
  if (!c) return;
  const J = {
    id: uid() + uid(), catId: c.id, ownerUid: c.ownerUid, chat: c.nom || 'Chat', joueur: c.joueur || '',
    libelle, type, t: Date.now(), parMD: !!S.user.isMD && c.ownerUid !== S.user.uid,
    ...(initId ? { initId } : {}),
  };
  if (type === 'd20') {
    Object.assign(J, { bonus, d: [de(20)], mode: 'normal' });
    if (avantage) { J.d.push(de(20)); J.mode = 'avantage'; }
  } else {
    const r = lancerDes(expr);
    if (!r) return toast('Formule de dés invalide (ex. 2d6+3).');
    Object.assign(J, { expr, detail: r.texte, total: r.total });
  }
  completer(J);
  S.jet = J;
  render();
  enregistrer(J);
}

// ── Fenêtre du résultat ──
function modaleJet() {
  const J = S.jet;
  const mode = (m, l) => `<button class="chip ${J.mode === m ? 'on' : ''}" data-act="jetMode" data-v="${m}" aria-pressed="${J.mode === m}">${l}</button>`;
  return `
    <div class="backdrop" data-act="jetFerme"></div>
    <div class="bsheet jet-sheet" role="dialog" aria-label="Résultat du jet">
      <p class="muted small m-0">${esc(J.chat)} · ${esc(J.libelle)}</p>
      <div class="jet-total ${J.critique ? 'crit' : J.echec ? 'rate' : ''}" aria-live="polite">${J.total}</div>
      <p class="small centre m-0">${esc(J.detail)}${J.critique ? ' · <b class="gold">20 naturel !</b>' : J.echec ? ' · <b style="color:var(--bad)">1 naturel</b>' : ''}</p>
      ${J.type === 'd20' ? `<div class="row" style="justify-content:center;gap:.4rem;margin-top:.7rem">${mode('avantage', 'Avantage')}${mode('desavantage', 'Désavantage')}</div>` : ''}
      <div class="row end mt-9 gap-4"><button class="btn ghost sm" data-act="jetRelancer">🎲 Relancer</button><button class="btn primary sm" data-act="jetFerme">OK</button></div>
    </div>`;
}
modales.push(() => (S.jet ? modaleJet() : ''));

Object.assign(actions, {
  jet(t) { lancerJet({ catId: t.dataset.id, libelle: t.dataset.l, type: 'd20', bonus: Number(t.dataset.b) || 0, avantage: t.dataset.av === '1' }); },
  jetDes(t) { lancerJet({ catId: t.dataset.id, libelle: t.dataset.l, type: 'des', expr: t.dataset.x }); },
  jetLibre(t) {
    const x = document.getElementById(`jetLibre-${t.dataset.id}`)?.value.trim();
    if (!lancerDes(x)) return toast('Écris une formule comme 2d6+3.');
    lancerJet({ catId: t.dataset.id, libelle: `Jet libre (${x})`, type: 'des', expr: x });
  },
  // Avantage / désavantage : ajoute le second d20 ; un second clic revient au jet simple
  jetMode(t) {
    const J = S.jet;
    if (J?.type !== 'd20') return;
    J.mode = J.mode === t.dataset.v ? 'normal' : t.dataset.v;
    if (J.mode !== 'normal' && J.d.length < 2) J.d.push(de(20));
    completer(J);
    render();
    enregistrer(J);
  },
  jetRelancer() {
    const J = S.jet;
    if (J) lancerJet({ catId: J.catId, libelle: J.libelle, type: J.type, bonus: J.bonus, avantage: J.mode === 'avantage', expr: J.expr, initId: J.initId });
  },
  // Appel d'initiative du MD : jet avec le bonus de la fiche (et l'avantage du Chat de gouttière)
  initJoueur(t) {
    const c = S.cats.find((x) => x.id === t.dataset.id);
    if (!c || !S.initPub?.ouvert) return;
    const st = statsDe(c);
    S.initEnvoyes = { ...(S.initEnvoyes || {}), [c.id]: S.initPub.id };
    lancerJet({ catId: c.id, libelle: 'Initiative', type: 'd20', bonus: st.init, avantage: st.initAv, initId: S.initPub.id });
  },
  jetFerme() { S.jet = null; render(); },
});
