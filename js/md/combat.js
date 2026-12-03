// Panneau MD : suivi de combat (initiative, PV, compteurs, fin et PX) et sa projection pour les joueurs.
import { store, op } from '../store.js';
import {
  etatPV, ETATS, ETATS_RESUMES, fhMaxDe, fhUtiliseRounds, fmtMod, fpEquivalent, fpTxt, fpVal, ligneEchelle, pxDeFp,
  race, statsDe, urlContenu,
} from '../data.js';
import {
  actions, barrePV, changeActions, clone, esc, imgRace, modales, modifierPV, monstre, patchRes, render, retourChat, S,
  toast, uid,
} from '../ui.js';
import { choixGroupe, groupeActif } from './groupe.js';
import { donnerObjet, mdBloc, pxRencontre } from './preparation.js';

// ── Initiative lancée par les joueurs depuis leur téléphone ──
// Le MD publie un appel (combatPublic/initiative) ; chaque joueur écrit son résultat dans initiatives/{catId}.
function ouvrirAppelInit(M) {
  const catIds = M.l.filter((k) => k.type === 'chat').map((k) => k.catId);
  store.setDocument('combatPublic', 'initiative', { ouvert: true, id: M.id, catIds, t: Date.now() }).catch((e) => console.warn(e));
  S.initUnsub?.();
  S.initUnsub = store.watchCol('initiatives', null, (docs) => recevoirInits(M, docs), (e) => console.warn(e));
}
function fermerAppelInit(M) {
  S.initUnsub?.(); S.initUnsub = null;
  if (!M) return;
  store.setDocument('combatPublic', 'initiative', { ouvert: false, id: M.id, t: Date.now() }).catch((e) => console.warn(e));
  for (const k of M.l.filter((x) => x.type === 'chat')) store.removeDocument('initiatives', k.catId).catch(() => {});
}
// Résultat reçu : il remplit la case (sauf si le MD y a déjà tapé autre chose), sans redessiner la fenêtre
function recevoirInits(M, docs) {
  if (S.initModal !== M) return;
  for (const d of docs) {
    if (d.combat !== M.id) continue; // résultat d'un appel précédent
    const k = M.l.find((x) => x.type === 'chat' && x.catId === d.id);
    if (!k) continue;
    if (M.v[k.k] != null && M.joueur[k.k] == null) continue;
    M.v[k.k] = Number(d.v); M.joueur[k.k] = Number(d.v);
    const ligne = document.querySelector(`[data-init-k="${CSS.escape(k.k)}"]`);
    if (!ligne) continue;
    const champ = ligne.querySelector('input');
    if (champ && (document.activeElement !== champ || champ.value === '')) champ.value = d.v; // pas pendant que le MD tape
    ligne.querySelector('.init-src')?.removeAttribute('hidden');
  }
}

export function modaleInit() {
  const M = S.initModal;
  const chats = M.l.filter((k) => k.type === 'chat');
  const monstres = M.l.filter((k) => k.type === 'monstre');
  return `
    <div class="backdrop" data-act="initAnnule"></div>
    <div class="bsheet" role="dialog" aria-label="Initiative">
      <h3 class="mt-0">🎲 Initiative des Gardiens</h3>
      <p class="muted small m-0-6">Les joueurs peuvent lancer depuis leur téléphone : leur résultat arrive ici tout seul. Sinon, saisis-le ou lance pour eux. Un champ vide sera lancé automatiquement.</p>
      ${chats.map((k) => `<div class="inv-row" data-init-k="${k.k}"><span class="grow"><b>${esc(k.nom)}</b><br><span class="muted small">bonus ${fmtMod(k.initBonus)}${k.jet2 != null ? ' · avantage' : ''}</span> <span class="badge ok init-src" ${M.joueur?.[k.k] != null ? '' : 'hidden'}>✓ lancé par le joueur</span></span>
        <input type="number" inputmode="numeric" class="num-in w-64" value="${M.v[k.k] ?? ''}" data-act-change="initSet" data-k="${k.k}" placeholder="—">
        <button class="btn sm ghost" data-act="initJet" data-k="${k.k}" title="Lancer d20 ${fmtMod(k.initBonus)}">🎲</button></div>`).join('') || '<p class="muted small">Aucun Gardien.</p>'}
      ${monstres.length ? `<p class="muted small m-6-0">Adversaires (lancés automatiquement) : ${monstres.map((k) => `${esc(k.nom)} ${k.init}`).join(' · ')}</p>` : ''}
      <div class="row end mt-8 gap-4"><button class="btn ghost sm" data-act="initAnnule">Annuler</button><button class="btn sm" data-act="initTous">🎲 Lancer les vides</button><button class="btn gold sm" data-act="initValide">Commencer le combat</button></div>
    </div>`;
}

export function modaleFin() {
  const F = S.finModal; const cb = S.combat;
  const monstres = (cb?.combattants || []).filter((k) => k.type === 'monstre');
  const chats = [...new Set((cb?.combattants || []).filter((k) => k.type === 'chat').map((k) => k.catId))].map((id) => S.cats.find((c) => c.id === id)).filter(Boolean);
  const total = monstres.filter((k) => F.vaincus[k.k]).reduce((a, k) => a + (k.px || 0), 0) + (Number(F.bonus) || 0);
  const part = chats.length ? (F.mode === 'partage' ? Math.floor(total / chats.length) : total) : 0;
  const r = S.rencontres.find((x) => x.id === cb?.rencontreId);
  return `
    <div class="backdrop" data-act="finAnnule"></div>
    <div class="bsheet fin-sheet" role="dialog" aria-label="Fin du combat">
      <h3 class="mt-0">🏁 Fin du combat</h3>
      <div class="section-title mt-4"><h3>✨ Expérience</h3></div>
      <p class="muted small m-0-4">Coche les adversaires vaincus ou mis en fuite (réussite partielle : décoche les autres).</p>
      ${monstres.map((k) => `<label class="row small pointeur gap-5 my-2"><input type="checkbox" ${F.vaincus[k.k] ? 'checked' : ''} data-act-change="finVaincu" data-k="${k.k}"> <span class="grow">${esc(k.nom)}${k.pv <= 0 ? ' <span class="muted">(à terre)</span>' : ''}</span><span class="muted">${k.px || 0} PX</span></label>`).join('') || '<p class="muted small">Aucun adversaire.</p>'}
      <div class="row gap-5 mt-5 nowrap">
        <label class="small grow col-lab"><span class="muted">Bonus PX (objectif, ±)</span><input type="number" class="num-in" value="${F.bonus || 0}" data-act-change="finBonus"></label>
        <label class="small grow col-lab"><span class="muted">Répartition</span><select data-act-change="finMode"><option value="partage" ${F.mode === 'partage' ? 'selected' : ''}>Partagé</option><option value="chacun" ${F.mode === 'chacun' ? 'selected' : ''}>À chacun</option></select></label>
      </div>
      <p class="small m-5-0"><b>${total} PX</b> au total → <b class="gold">${part} XP</b> par Gardien (${chats.map((c) => esc(c.nom || '?')).join(', ') || 'aucun'})</p>
      ${F.objets.length ? `<div class="section-title"><h3>💰 Butin${r ? ` · ${esc(r.nom || 'Rencontre')}` : ''}</h3><button class="btn sm ghost" data-act="finHasard">🎲 Re-répartir</button></div>
      <p class="muted small m-0-4">Réparti au hasard : change le destinataire ou décoche ce qui n'est pas obtenu.</p>
      ${F.objets.map((o, i) => `<div class="row small" style="gap:.5rem;margin:.25rem 0;flex-wrap:nowrap"><input type="checkbox" ${o.ok ? 'checked' : ''} data-act-change="finObjOk" data-i="${i}"><span class="grow">${o.x.cat === 'lettre' ? '📜 ' : o.x.cat === 'quete' ? '🗝 ' : ''}${esc(o.x.nom)}${(o.x.qte || 1) > 1 ? ` ×${o.x.qte}` : ''}</span>
        <select class="mini-select" data-act-change="finObjA" data-i="${i}">${chats.map((c) => `<option value="${c.id}" ${o.a === c.id ? 'selected' : ''}>${esc(c.nom || '?')}</option>`).join('')}</select></div>`).join('')}` : ''}
      <div class="row end mt-9 gap-4"><button class="btn ghost sm" data-act="finAnnule">Retour au combat</button><button class="btn sm" data-act="finSansRien">Terminer sans rien donner</button><button class="btn gold sm" data-act="finValide">Valider et terminer</button></div>
    </div>`;
}

// Fiche d'un monstre pendant le combat, sans quitter le panneau
export function modaleFicheMonstre() {
  const k = (S.combat?.combattants || []).find((x) => x.k === S.ficheK);
  const m = k && monstre(k.mid);
  if (!k) { S.ficheK = null; return ''; }
  const mult = k.mult && k.mult !== 1 ? `<p class="small m-4-0">⚖ Mis à l'échelle (FP ${esc(k.fp)}) : PV, CA, attaque et DD ci-dessus ; <b>dégâts de la fiche ×${String(k.mult).replace('.', ',')}</b>.</p>` : '';
  return `
    <div class="backdrop" data-act="ficheFerme"></div>
    <div class="bsheet fiche-sheet" role="dialog" aria-label="Fiche du monstre">
      <div class="row" style="flex-wrap:nowrap;gap:.6rem;align-items:center">
        ${imgCombat(k) ? `<img class="fiche-img" src="${esc(imgCombat(k))}" alt="">` : ''}
        <h3 class="grow m-0">${esc(k.nom)} <span class="badge muted">FP ${esc(k.fp || '?')}</span></h3>
        <button class="btn ghost sm" data-act="ficheFerme" aria-label="Fermer">✕</button>
      </div>
      <div class="kpis kpis-3 mt-6">
        <div class="kpi"><div class="l">PV</div><div class="n">${k.pv}/${k.pvMax}${k.pvTemp ? ` <span class="gold">+${k.pvTemp}</span>` : ''}</div></div>
        <div class="kpi"><div class="l">CA</div><div class="n">${k.ca}</div></div>
        <div class="kpi"><div class="l">Att. · DD</div><div class="n">${k.atk == null ? '—' : fmtMod(k.atk)} · ${k.dd ?? '—'}</div></div>
      </div>
      ${(k.etats || []).length ? `<p class="small m-4-0">États : ${k.etats.map(esc).join(', ')}</p>` : ''}
      ${mult}
      ${m ? `<div class="fiche-bloc">${mdBloc(m.bloc || '')}</div>
        ${m.auJeu ? `<details class="acc"><summary>Au jeu</summary><div>${mdBloc(m.auJeu)}</div></details>` : ''}
        ${m.lien && !/aidedd/i.test(m.bloc || '') ? `<p class="small m-6-0"><a href="${esc(m.lien)}" target="_blank" rel="noopener">Fiche complète AideDD (actions) ↗</a></p>` : ''}`
      : '<p class="muted small">Ce monstre n\'est plus dans le bestiaire.</p>'}
    </div>`;
}

export const d20 = () => 1 + Math.floor(Math.random() * 20);

export function pvCombattant(k) {
  if (k.type === 'chat') { const c = S.cats.find((x) => x.id === k.catId); if (!c) return { pv: 0, max: 1, temp: 0 }; const e = etatPV(c); return { pv: e.pv, max: e.max, temp: e.temp }; }
  return { pv: k.pv, max: k.pvMax, temp: k.pvTemp || 0 };
}

export async function saveCombat(cb) {
  const cur = clone(S.combat || {});
  cb(cur);
  S.combat = cur;
  render();
  try { await store.setDocument('combat', 'actuel', cur); publierCombat(); } catch (e) { console.error(e); toast("Échec de l'enregistrement du combat"); }
}

export function panelCombat() {
  const cb = S.combat;
  if (!cb?.actif) {
    const g = groupeActif();
    return `
      ${choixGroupe()}
      <div class="card mt-10">
        <h3>Nouveau combat</h3>
        <label class="small" style="display:block;margin-top:.6rem"><span class="muted">Rencontre</span>
          <select id="combatRen"><option value="">— Aucune (Gardiens seuls, ajoute les adversaires ensuite) —</option>${S.rencontres.map((r) => `<option value="${r.id}" ${S.combatRen === r.id ? 'selected' : ''}>${esc(r.nom || 'Rencontre')} · FP éq. ${fpTxt(fpEquivalent(pxRencontre(r)))}</option>`).join('')}</select></label>
        <p class="muted small my-6">Gardiens : ${g.cats.map((c) => esc(c.nom || '?')).join(', ') || 'aucun (choisis le groupe au-dessus)'}</p>
        <button class="btn gold block" data-act="combatStart">🎲 Lancer l'initiative</button>
      </div>`;
  }
  const ordre = cb.combattants || [];
  const pxVaincus = ordre.filter((k) => k.type === 'monstre' && k.pv <= 0).reduce((a, k) => a + (k.px || 0), 0);
  const nbChats = ordre.filter((k) => k.type === 'chat').length || 1;
  return `
    <div class="combat-head card">
      <div><span class="muted small">Round</span><div class="round">${cb.round}</div></div>
      <div class="grow"><span class="muted small">Au tour de</span><div class="tour-de">${esc(ordre[cb.tour]?.nom || '—')}</div></div>
      <div class="row gap-4 nowrap">
        <button class="btn sm" data-act="combatPrev">◀</button>
        <button class="btn gold" data-act="combatNext">Tour suivant ▶</button>
      </div>
    </div>
    ${blocCompteurs(cb)}
    <div class="row mt-6 gap-4"><span class="muted small grow">Les joueurs suivent le combat dans l'onglet ⚔ Combat (visible seulement pendant un combat).</span>
      <a class="btn sm ghost" href="#/combat">📱 Vue joueurs</a>
      <button class="btn sm ghost" data-act="combatToutVis" data-v="vrai">👁 Tout révéler</button><button class="btn sm ghost" data-act="combatToutVis" data-v="masque">🙈 Tout masquer</button></div>
    <div class="stack mt-8">${ordre.map((k, i) => {
      const { pv, max, temp } = pvCombattant(k);
      const c = k.type === 'chat' ? S.cats.find((x) => x.id === k.catId) : null;
      const st = c ? statsDe(c) : null;
      const ko = pv <= 0;
      return `<div class="card combattant ${i === cb.tour ? 'actif' : ''} ${ko ? 'ko' : ''} ${k.type}">
        <div class="row nowrap gap-6">
          <div class="ordre-btns"><button data-act="combatOrdre" data-k="${k.k}" data-v="-1" ${i === 0 ? 'disabled' : ''} title="Passer avant">▲</button><button data-act="combatOrdre" data-k="${k.k}" data-v="1" ${i === ordre.length - 1 ? 'disabled' : ''} title="Passer après">▼</button></div>
          <input type="number" class="init-in" inputmode="numeric" value="${k.init}" data-act-change="combatInit" data-k="${k.k}" title="Initiative ${k.jet ? `(d20 ${k.jet}${k.jet2 ? ` / ${k.jet2}` : ''} ${fmtMod(k.initBonus)})` : ''}">
          <img loading="lazy" decoding="async" class="mini-img" src="${k.type === 'chat' ? imgRace(race(c?.race)) : (imgCombat(k) || 'assets/inconnu.svg')}" alt="">
          <span class="grow">${k.type === 'monstre' ? `<button class="mini-fiche" data-act="ficheMonstre" data-k="${k.k}" title="Fiche du monstre">📖</button> ` : ''}<b>${esc(k.nom)}</b> ${k.type === 'chat' ? `<span class="muted small">${esc(c?.joueur || '')}${c?.ressources?.forme === 'humain' ? ' · 🧍' : ' · 🐈'}</span>` : `<span class="badge muted">FP ${esc(k.fp || '?')}</span>`}<br>
            <span class="muted small">CA ${c ? st.ca : k.ca}${k.type === 'monstre' && k.atk != null ? ` · att. ${fmtMod(k.atk)}${k.dd != null ? ` · DD ${k.dd}` : ''} · ×${String(k.mult).replace('.', ',')}` : ''}${c ? ` · Perc. ${st.perc}` : ''}</span></span>
          ${S.confirm === `cbdel-${k.k}` ? `<button class="btn sm danger" data-act="combatRetirer" data-k="${k.k}">Retirer</button>` : `<button class="mini-edit" data-act="combatAskRetirer" data-k="${k.k}" title="Retirer">✕</button>`}
        </div>
        <div class="row mt-5 nowrap">
          <div class="counter compact"><button data-act="combatPv" data-k="${k.k}" data-v="-5">−5</button><button data-act="combatPv" data-k="${k.k}" data-v="-1">−</button>
            <div class="val">${pv}<small>/${max}</small></div>
            <button data-act="combatPv" data-k="${k.k}" data-v="1">＋</button><button data-act="combatPv" data-k="${k.k}" data-v="5">+5</button></div>
          <div class="counter compact tmp" title="PV temporaires (absorbent les dégâts en premier)"><button data-act="combatPvt" data-k="${k.k}" data-v="-1">−</button><div class="val gold">${temp}<small> temp</small></div><button data-act="combatPvt" data-k="${k.k}" data-v="1">＋</button></div>
          <span class="grow"></span>
          <select class="mini-select etat-add" data-act-change="combatEtat" data-k="${k.k}"><option value="">＋ état</option>${ETATS.map((x) => `<option>${x}</option>`).join('')}</select>
        </div>
        ${barrePV(max, Math.max(0, pv), temp)}
        ${(k.etats || []).length ? `<div class="chips mt-5">${k.etats.map((x) => `<button class="chip on" data-act="combatEtatDel" data-k="${k.k}" data-v="${esc(x)}" title="${esc(ETATS_RESUMES[x] || '')}">${esc(x)} ✕</button>`).join('')}</div>` : ''}
        ${k.type === 'monstre' ? visibilite(k) : ''}
      </div>`;
    }).join('')}</div>
    <div class="card mt-10">
      <h3>Ajouter un combattant</h3>
      <div class="row nowrap mt-5">
        <select id="ajMonstre" class="grow"><option value="">PNJ libre…</option>${[...S.bestiaire].sort((a, b) => a.nom.localeCompare(b.nom)).map((m) => `<option value="${m.id}">${esc(m.nom)} (FP ${esc(m.fp)})</option>`).join('')}</select>
        <input type="text" id="ajFp" placeholder="FP" class="w-70">
      </div>
      <div class="row nowrap mt-5">
        <input type="text" id="ajNom" class="grow" placeholder="Nom (PNJ libre)">
        <input type="number" id="ajPv" placeholder="PV" class="w-70"><input type="number" id="ajCa" placeholder="CA" class="w-70"><input type="number" id="ajInit" placeholder="Init" class="w-70">
      </div>
      <button class="btn sm block mt-6" data-act="combatAjout">＋ Ajouter et lancer son initiative</button>
    </div>
    <div class="card mt-10">
      <p class="small m-0-6">Vaincus : ${ordre.filter((k) => k.type === 'monstre' && k.pv <= 0).length} · PX ${pxVaincus} (${Math.floor(pxVaincus / nbChats)} par Gardien)</p>
      ${S.confirm === 'combatFin' ? '<button class="btn danger block" data-act="combatFin">Confirmer la fin du combat</button>' : '<button class="btn block" data-act="combatAskFin">🏁 Fin du combat</button>'}
    </div>`;
}

// Ce que voient les joueurs d'un adversaire : vrai nom, ???, ou faux nom ; vraie image ou tache inconnue
export function visibilite(k) {
  const v = k.vis || { nom: 'vrai', img: 'vraie' };
  return `<div class="vis-row">
    <span class="muted small">Joueurs :</span>
    <div class="seg">${[['vrai', 'Nom'], ['masque', '???'], ['faux', 'Faux nom']].map(([x, l]) => `<button class="${v.nom === x ? 'on' : ''}" data-act="combatVis" data-k="${k.k}" data-f="nom" data-v="${x}">${l}</button>`).join('')}</div>
    ${v.nom === 'faux' ? `<input type="text" class="faux-in" value="${esc(v.faux)}" placeholder="ex. Silhouette trempée" data-act-change="combatFaux" data-k="${k.k}">` : ''}
    <div class="seg">${[['vraie', 'Image'], ['masque', '?']].map(([x, l]) => `<button class="${v.img === x ? 'on' : ''}" data-act="combatVis" data-k="${k.k}" data-f="img" data-v="${x}" ${x === 'vraie' && !imgCombat(k) ? 'disabled title="Pas d\'image"' : ''}>${l}</button>`).join('')}</div>
    <span class="vis-apercu"><img loading="lazy" decoding="async" src="${v.img !== 'masque' && imgCombat(k) ? imgCombat(k) : 'assets/inconnu.svg'}" alt=""> ${esc(nomPublic(k))}</span>
  </div>`;
}

export const nomPublic = (k) => {
  if (k.type !== 'monstre') return k.nom;
  const v = k.vis || {};
  if (v.nom === 'masque') return '???';
  if (v.nom === 'faux') return v.faux || '???';
  return k.nom;
};

export const etatPublic = (pv, max) => (pv <= 0 ? 'Hors de combat' : pv >= max ? 'Indemne' : pv > max / 2 ? 'Blessé' : 'En sang');

// Version du combat que voient les joueurs (sans PV ni stats des adversaires)
export function projectionCombat() {
  const cb = S.combat;
  if (!cb?.actif) return { actif: false };
  return {
    actif: true, round: cb.round, tour: cb.tour,
    compteurs: (cb.compteurs || []).filter((x) => x.visible).map((x) => ({ nom: x.nom, val: x.val, max: x.max })),
    combattants: cb.combattants.map((k) => {
      if (k.type === 'chat') {
        const c = S.cats.find((x) => x.id === k.catId);
        const e = c ? etatPV(c) : { pv: 0, max: 1, temp: 0, humain: false };
        return { k: k.k, type: 'chat', catId: k.catId, nom: c?.nom || k.nom, img: c ? imgRace(race(c.race)) : '', pv: e.pv, max: e.max, temp: e.temp, humain: e.humain, etats: k.etats || [] };
      }
      const v = k.vis || {};
      return { k: k.k, type: 'monstre', nom: nomPublic(k), img: v.img !== 'masque' && imgCombat(k) ? imgCombat(k) : 'assets/inconnu.svg', etat: etatPublic(k.pv, k.pvMax), etats: k.etats || [] };
    }),
  };
}

export let dernierePub = '';

// Image d'un adversaire : celle du combat, sinon celle du bestiaire (images ajoutées après le début du combat)
export const imgCombat = (k) => urlContenu(k.img || (k.mid ? monstre(k.mid)?.img : null), true) || null;

// Compteurs de combat (rituel, horloge…) : jet automatique au tour du combattant lié
export function jetCompteur(id) {
  const x = (S.combat?.compteurs || []).find((y) => y.id === id); if (!x || x.val >= x.max) return;
  const jet = 1 + Math.floor(Math.random() * 100); const ok = !x.chance || jet <= x.chance;
  saveCombat((cb) => { const y = (cb.compteurs || []).find((z) => z.id === id); if (y && ok) y.val = Math.min(y.max, y.val + 1); y.dernier = `${jet}${x.chance ? ` / ${x.chance}` : ''} ${ok ? '✓' : '✗'}`; });
  const v = ok ? Math.min(x.max, x.val + 1) : x.val;
  toast(`${x.nom} : ${x.chance ? `d100 = ${jet} → ` : ''}${ok ? `réussite (${v}/${x.max})` : 'échec'}${ok && v >= x.max ? ' — ⚠ COMPTEUR ATTEINT !' : ''}`);
}

export function lancerCompteurs(k) {
  if (!k) return;
  (S.combat?.compteurs || []).filter((x) => x.lieK === k && x.chance && x.val < x.max).forEach((x) => { jetCompteur(x.id); });
}

export function blocCompteurs(cb) {
  const l = cb.compteurs || [];
  const nomK = (k) => cb.combattants.find((y) => y.k === k)?.nom;
  return `<div class="card compteurs mt-6">
    <div class="row between"><b class="small">⏳ Compteurs</b>${S.cptForm ? '' : '<button class="btn sm ghost" data-act="cptForm" data-v="1">＋ Compteur</button>'}</div>
    ${l.map((x) => `<div class="cpt ${x.val >= x.max ? 'plein' : ''}">
      <span class="grow"><b>${esc(x.nom)}</b> <span class="muted small">${x.chance ? `${x.chance} %` : 'manuel'}${x.lieK ? ` au tour de ${esc(nomK(x.lieK) || '?')}` : ''}${x.dernier ? ` · dernier jet ${esc(x.dernier)}` : ''}</span>
        <div class="cpt-cases">${Array.from({ length: x.max }, (_, i) => `<span class="${i < x.val ? 'on' : ''}"></span>`).join('')}</div></span>
      <div class="counter compact"><button data-act="cptStep" data-id="${x.id}" data-v="-1" ${x.val <= 0 ? 'disabled' : ''}>−</button><div class="val">${x.val}<small>/${x.max}</small></div><button data-act="cptStep" data-id="${x.id}" data-v="1" ${x.val >= x.max ? 'disabled' : ''}>＋</button></div>
      ${x.chance ? `<button class="btn sm ghost" data-act="cptJet" data-id="${x.id}" title="Lancer maintenant">🎲</button>` : ''}
      <button class="btn sm ghost ${x.visible ? 'on-lien' : ''}" data-act="cptVis" data-id="${x.id}" title="${x.visible ? 'Visible des joueurs' : 'Caché aux joueurs'}">${x.visible ? '👁' : '🙈'}</button>
      <button class="btn sm ghost" data-act="cptDel" data-id="${x.id}" title="Supprimer">✕</button></div>`).join('') || (S.cptForm ? '' : '<p class="muted small m-3-0">Un rituel, une horloge, une porte qui cède : un compteur qui avance tout seul (chance en %) au tour d\'un combattant, ou à la main.</p>')}
    ${S.cptForm ? `<div class="row" style="gap:.4rem;margin-top:.5rem;flex-wrap:wrap">
      <input id="cptNom" placeholder="Nom (ex. Incantations)" style="flex:2;min-width:140px">
      <label class="small"><span class="muted">Max</span><input id="cptMax" type="number" value="8" class="w-64"></label>
      <label class="small"><span class="muted">Chance %</span><input id="cptChance" type="number" value="0" class="w-72"></label>
      <label class="small" style="flex:1;min-width:140px"><span class="muted">Au tour de</span><select id="cptLie"><option value="">— à la main —</option>${cb.combattants.map((k) => `<option value="${k.k}">${esc(k.nom)}</option>`).join('')}</select></label>
      <button class="btn sm ghost" data-act="cptForm" data-v="0">Annuler</button><button class="btn sm gold" data-act="cptAjout">Ajouter</button></div>` : ''}
  </div>`;
}

export function publierCombat() {
  if (!S.user?.isMD) return;
  const p = projectionCombat();
  const j = JSON.stringify(p);
  if (j === dernierePub) return;
  dernierePub = j;
  store.setDocument('combatPublic', 'actuel', p).catch((e) => console.warn(e));
}

export function combattantMonstre(m, fp, e, _n, num) {
  const l = ligneEchelle(m, fp, e);
  const bonus = Number(m.init) || 0;
  const jet = d20();
  return {
    k: uid(), type: 'monstre', mid: m.id, nom: num ? `${m.nom} ${num}` : m.nom, fp: l?.fp || m.fp,
    pv: l?.pv ?? m.pv ?? 10, pvMax: l?.pv ?? m.pv ?? 10, ca: l?.ca ?? m.ca ?? 10, atk: l?.atk, dd: l?.dd, mult: l?.mult ?? 1, px: l?.px ?? pxDeFp(fpVal(fp)),
    initBonus: bonus, jet, init: m.type === 'Objet' ? 0 : jet + bonus, etats: [], ...(m.type === 'Objet' ? { objet: true } : {}),
    img: m.img || null, vis: { nom: m.type === 'Objet' ? 'vrai' : 'masque', faux: '', img: m.img ? 'vraie' : 'masque' },
  };
}

export function combattantChat(c) {
  const st = statsDe(c);
  const j1 = d20(); const j2 = st.initAv ? d20() : null;
  const jet = j2 ? Math.max(j1, j2) : j1;
  return { k: uid(), type: 'chat', catId: c.id, nom: c.nom || '?', initBonus: st.init, jet: j1, jet2: j2, init: jet + st.init, etats: [] };
}

// Nouveau round : chaque chat en forme humaine perd 1 round de sa réserve
export function nouveauRound(cb) {
  [...new Set(cb.combattants.filter((k) => k.type === 'chat').map((k) => k.catId))].forEach((id) => {
    const c = S.cats.find((x) => x.id === id);
    if (c?.ressources?.forme !== 'humain') return;
    patchRes(id, (r, cc) => {
      const max = fhMaxDe(cc) * 10;
      r.fhRounds = Math.min(max, fhUtiliseRounds(r) + 1); delete r.fhUtilise;
      if (r.fhRounds >= max) { retourChat(r); toast(`${cc.nom || 'Un chat'} : réserve épuisée, retour en forme de chat.`); }
    });
  });
}

export function repartirHasard() {
  const F = S.finModal; if (!F) return;
  const ids = [...new Set((S.combat?.combattants || []).filter((k) => k.type === 'chat').map((k) => k.catId))];
  F.objets.forEach((o) => { o.a = ids.length ? ids[Math.floor(Math.random() * ids.length)] : null; });
}

export const trierInit = (l) => l.sort((a, b) => b.init - a.init || (b.initBonus || 0) - (a.initBonus || 0) || (a.type === 'chat' ? -1 : 1));

Object.assign(actions, {
  // ── combat ──
  combatStart() {
    const g = groupeActif();
    const rid = document.getElementById('combatRen').value;
    const r = S.rencontres.find((x) => x.id === rid);
    const l = g.cats.map(combattantChat);
    (r?.monstres || []).forEach((x) => {
      const m = monstre(x.mid); if (!m) return;
      const n = Number(x.nombre) || 1;
      for (let i = 1; i <= n; i++) l.push(combattantMonstre(m, x.fp, x.e || 0, n, n > 1 ? i : 0));
    });
    if (!l.length) return toast('Personne à mettre en combat.');
    S.initModal = { l, rid: rid || null, v: {}, joueur: {}, id: uid() + uid() };
    ouvrirAppelInit(S.initModal);
    render();
  },
  initAnnule() { fermerAppelInit(S.initModal); S.initModal = null; render(); },
  initJet(t) {
    const k = S.initModal.l.find((x) => x.k === t.dataset.k); if (!k) return;
    const j1 = d20(); const j2 = k.jet2 != null ? d20() : null;
    S.initModal.v[k.k] = Math.max(j1, j2 ?? 0) + k.initBonus; render();
  },
  initTous() { S.initModal.l.filter((k) => k.type === 'chat' && S.initModal.v[k.k] == null).forEach((k) => { S.initModal.v[k.k] = d20() + k.initBonus; }); render(); },
  initValide() {
    const M = S.initModal; S.initModal = null;
    fermerAppelInit(M);
    M.l.forEach((k) => { if (k.type === 'chat') { const v = M.v[k.k]; if (v != null && v !== '') { k.init = Number(v); k.jet = null; k.jet2 = null; } } });
    trierInit(M.l);
    const ren = S.rencontres.find((x) => x.id === M.rid);
    const compteurs = (ren?.compteurs || []).map((x) => ({ id: uid(), nom: x.nom, val: 0, max: Number(x.max) || 1, chance: Number(x.chance) || 0, lieK: x.lie ? (M.l.find((k) => k.mid === x.lie)?.k || null) : null, visible: false }));
    saveCombat((cb) => Object.assign(cb, { actif: true, round: 1, tour: 0, combattants: M.l, rencontreId: M.rid, debut: Date.now(), compteurs }));
    toast('Le combat commence !');
    if (compteurs.length) setTimeout(() => lancerCompteurs(M.l[0]?.k), 300);
  },
  combatNext() {
    saveCombat((cb) => {
      const n = cb.combattants.length; if (!n) return;
      for (let s = 0; s < n; s++) {
        cb.tour += 1;
        if (cb.tour >= n) { cb.tour = 0; cb.round += 1; nouveauRound(cb); }
        const k = cb.combattants[cb.tour];
        if (!(k.type === 'monstre' && (k.pv <= 0 || k.objet))) break; // on saute les adversaires à terre et les objets (bougies…)
      }
    });
    setTimeout(() => lancerCompteurs(S.combat?.combattants?.[S.combat.tour]?.k), 50);
  },
  cptAjout() {
    const nom = document.getElementById('cptNom')?.value.trim() || 'Compteur';
    const max = Number(document.getElementById('cptMax')?.value) || 4;
    const chance = Math.max(0, Math.min(100, Number(document.getElementById('cptChance')?.value) || 0));
    const lieK = document.getElementById('cptLie')?.value || null;
    saveCombat((cb) => { cb.compteurs = [...(cb.compteurs || []), { id: uid(), nom, val: 0, max, chance, lieK, visible: false }]; });
    S.cptForm = false;
  },
  cptForm(t) { S.cptForm = t.dataset.v === '1'; render(); },
  cptStep(t) { saveCombat((cb) => { const x = (cb.compteurs || []).find((y) => y.id === t.dataset.id); if (x) x.val = Math.max(0, Math.min(x.max, x.val + Number(t.dataset.v))); }); },
  cptJet(t) { jetCompteur(t.dataset.id); },
  cptVis(t) { saveCombat((cb) => { const x = (cb.compteurs || []).find((y) => y.id === t.dataset.id); if (x) x.visible = !x.visible; }); },
  cptDel(t) { saveCombat((cb) => { cb.compteurs = (cb.compteurs || []).filter((y) => y.id !== t.dataset.id); }); },
  combatPrev() { saveCombat((cb) => { cb.tour -= 1; if (cb.tour < 0) { cb.tour = Math.max(0, cb.combattants.length - 1); cb.round = Math.max(1, cb.round - 1); } }); },
  combatPv(t) {
    const k = S.combat?.combattants?.find((x) => x.k === t.dataset.k); if (!k) return;
    const v = Number(t.dataset.v);
    if (k.type === 'chat') { patchRes(k.catId, (r, c) => modifierPV(r, c, v)); return; }
    saveCombat((cb) => {
      const x = cb.combattants.find((y) => y.k === k.k); let d = v;
      if (d < 0 && x.pvTemp) { const a = Math.min(x.pvTemp, -d); x.pvTemp -= a; d += a; }
      x.pv = Math.max(0, Math.min(x.pvMax, x.pv + d));
    });
  },
  combatPvt(t) {
    const k = S.combat?.combattants?.find((x) => x.k === t.dataset.k); if (!k) return;
    const v = Number(t.dataset.v);
    if (k.type === 'chat') { patchRes(k.catId, (r) => { r.pvTemp = Math.max(0, (r.pvTemp || 0) + v); }); return; }
    saveCombat((cb) => { const x = cb.combattants.find((y) => y.k === k.k); x.pvTemp = Math.max(0, (x.pvTemp || 0) + v); });
  },
  combatEtatDel(t) { saveCombat((cb) => { const x = cb.combattants.find((y) => y.k === t.dataset.k); x.etats = (x.etats || []).filter((e) => e !== t.dataset.v); }); },
  combatAskRetirer(t) { S.confirm = `cbdel-${t.dataset.k}`; render(); },
  combatRetirer(t) {
    S.confirm = null;
    saveCombat((cb) => { const i = cb.combattants.findIndex((y) => y.k === t.dataset.k); if (i < 0) return; cb.combattants.splice(i, 1); if (cb.tour > i) cb.tour -= 1; if (cb.tour >= cb.combattants.length) cb.tour = 0; });
  },
  combatAjout() {
    const g = (i) => document.getElementById(i);
    const mid = g('ajMonstre').value;
    let k;
    if (mid) { const m = monstre(mid); k = combattantMonstre(m, g('ajFp').value.trim() || m.fp, 0, 1, 0); }
    else {
      const nom = g('ajNom').value.trim(); if (!nom) return toast('Choisis un monstre ou nomme le PNJ.');
      const bonus = Number(g('ajInit').value) || 0; const jet = d20(); const pv = Number(g('ajPv').value) || 10;
      k = { k: uid(), type: 'monstre', nom, pv, pvMax: pv, ca: Number(g('ajCa').value) || 10, initBonus: bonus, jet, init: jet + bonus, etats: [], px: 0, img: null, vis: { nom: 'vrai', faux: '', img: 'masque' } };
    }
    saveCombat((cb) => { const actif = cb.combattants[cb.tour]?.k; const pos = cb.combattants.findIndex((y) => y.init < k.init); cb.combattants.splice(pos < 0 ? cb.combattants.length : pos, 0, k); cb.tour = Math.max(0, cb.combattants.findIndex((y) => y.k === actif)); });
    toast(`${k.nom} entre en combat (initiative ${k.init}).`);
  },
  combatVis(t) { saveCombat((cb) => { const x = cb.combattants.find((y) => y.k === t.dataset.k); x.vis = { nom: 'vrai', faux: '', img: 'vraie', ...(x.vis || {}) }; x.vis[t.dataset.f] = t.dataset.v; }); },
  combatToutVis(t) { const v = t.dataset.v; saveCombat((cb) => cb.combattants.filter((y) => y.type === 'monstre').forEach((y) => { y.vis = { ...(y.vis || {}), nom: v === 'vrai' ? 'vrai' : 'masque', img: v === 'vrai' && imgCombat(y) ? 'vraie' : 'masque' }; })); },
  ficheMonstre(t) { S.ficheK = t.dataset.k; render(); },
  ficheFerme() { S.ficheK = null; render(); },
  // Ordre de passage modifié à la main (surprise…) : l'initiative ne change pas
  combatOrdre(t) {
    saveCombat((cb) => {
      const l = cb.combattants; const i = l.findIndex((y) => y.k === t.dataset.k); const j = i + Number(t.dataset.v);
      if (i < 0 || j < 0 || j >= l.length) return;
      const actif = l[cb.tour]?.k; [l[i], l[j]] = [l[j], l[i]];
      // Tout début du combat : le tour suit la place (le nouveau premier joue) ; sinon il suit le combattant actif
      cb.tour = cb.round === 1 && cb.tour === 0 ? 0 : Math.max(0, l.findIndex((y) => y.k === actif));
    });
  },
  combatAskFin() {
    const cb = S.combat; if (!cb) return;
    const vaincus = {}; cb.combattants.filter((k) => k.type === 'monstre').forEach((k) => { vaincus[k.k] = k.pv <= 0; });
    const r = S.rencontres.find((x) => x.id === cb.rencontreId);
    S.finModal = { vaincus, mode: 'partage', bonus: 0, objets: (r?.butin || []).map((x) => ({ x, ok: true, a: null })) };
    repartirHasard(); render();
  },
  finAnnule() { S.finModal = null; render(); },
  finHasard() { repartirHasard(); render(); },
  finSansRien() { S.finModal = null; saveCombat((cb) => { cb.actif = false; cb.fin = Date.now(); }); toast('Combat terminé.'); },
  async finValide() {
    const F = S.finModal; const cb = S.combat; S.finModal = null;
    const chats = [...new Set(cb.combattants.filter((k) => k.type === 'chat').map((k) => k.catId))].map((id) => S.cats.find((c) => c.id === id)).filter(Boolean);
    const total = cb.combattants.filter((k) => k.type === 'monstre' && F.vaincus[k.k]).reduce((a, k) => a + (k.px || 0), 0) + (Number(F.bonus) || 0);
    const part = chats.length ? (F.mode === 'partage' ? Math.floor(total / chats.length) : total) : 0;
    if (part) await Promise.all(chats.map((c) => { c.xp = Math.max(0, (Number(c.xp) || 0) + part); return store.updateCat(c.id, { xp: part >= 0 ? op.inc(part) : c.xp }).catch((e) => console.error(e)); }));
    for (const o of F.objets.filter((o) => o.ok && o.a)) { donnerObjet(o.a, o.x, o.x.qte || 1); await new Promise((res) => setTimeout(res, 60)); }
    saveCombat((x) => { x.actif = false; x.fin = Date.now(); });
    toast(`Combat terminé : ${part} XP par Gardien${F.objets.some((o) => o.ok) ? ', butin distribué' : ''}.`);
  },
  combatFin() { S.confirm = null; saveCombat((cb) => { cb.actif = false; cb.fin = Date.now(); }); toast('Combat terminé.'); },
});

Object.assign(changeActions, {
  initSet(el) { const v = el.value.trim(); if (v === '') delete S.initModal.v[el.dataset.k]; else S.initModal.v[el.dataset.k] = Number(v); },
  finVaincu(el) { S.finModal.vaincus[el.dataset.k] = el.checked; render(); },
  finBonus(el) { S.finModal.bonus = Number(el.value) || 0; render(); },
  finMode(el) { S.finModal.mode = el.value; render(); },
  finObjOk(el) { S.finModal.objets[Number(el.dataset.i)].ok = el.checked; },
  finObjA(el) { S.finModal.objets[Number(el.dataset.i)].a = el.value; },
  combatFaux(el) { saveCombat((cb) => { const x = cb.combattants.find((y) => y.k === el.dataset.k); x.vis = { ...(x.vis || {}), nom: 'faux', faux: el.value.trim() }; }); },
  combatInit(el) { const v = Number(el.value); saveCombat((cb) => { const actif = cb.combattants[cb.tour]?.k; const x = cb.combattants.find((y) => y.k === el.dataset.k); if (x) x.init = v; trierInit(cb.combattants); cb.tour = Math.max(0, cb.combattants.findIndex((y) => y.k === actif)); }); },
  combatEtat(el) { if (!el.value) return; const v = el.value; saveCombat((cb) => { const x = cb.combattants.find((y) => y.k === el.dataset.k); x.etats = [...new Set([...(x.etats || []), v])]; }); },
});

modales.push(
  () => (S.initModal ? modaleInit() : ''),
  () => (S.finModal ? modaleFin() : ''),
  () => (S.ficheK ? modaleFicheMonstre() : ''),
);
