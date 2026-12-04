// Panneau MD : séances, Mondes, rencontres, bestiaire et butin.
import { store, op } from '../store.js';
import {
  catalogue, CATS_OBJETS, difficulte, estParchemin, fmtMod, fpEquivalent, fpGroupe, fpTxt, fpVal, genererButin,
  ligneEchelle, noteObjet, OBJETS, parcheminDe, pxDeFp, sortDuParchemin,
} from '../data.js';
import {
  actions, ajouterInventaire, champParchemin, changeActions, clone, esc, imgMonstre, inputActions, monstre, render,
  renderGardeFocus, S, saveInventaire, softRender, toast, uid,
} from '../ui.js';
import { CAMPS } from '../carte.js';
import { capacitesDe, brancherCapacites, reglageCapacites } from './capacites-ui.js';
import { catsDe, choixGroupe, ecrirePresents, groupeActif, lirePresents } from './groupe.js';

export async function chargerBestiaire() {
  try {
    const r = await fetch('data/bestiaire.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error(r.status);
    const d = await r.json();
    S.bestiaire = d.monstres || [];
    S.bestiaireDate = r.headers.get('last-modified');
    const rm = await fetch('data/mondes.json', { cache: 'no-cache' }).catch(() => null);
    S.mondesVault = rm?.ok ? ((await rm.json()).mondes || []) : [];
  } catch (e) { console.warn('Bestiaire indisponible', e); S.bestiaire = []; }
  softRender();
}

export const mdBloc = (md) => {
  // Petit rendu Markdown pour les fiches de monstres (titres, listes, tableaux, gras, italique)
  const inline = (t) => esc(t).replace(/\*\*\*(.+?)\*\*\*/g, '<b><i>$1</i></b>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1 ↗</a>');
  const lignes = String(md || '').split('\n');
  let html = ''; let i = 0;
  while (i < lignes.length) {
    const l = lignes[i];
    if (/^\|/.test(l)) {
      const rows = [];
      while (i < lignes.length && /^\|/.test(lignes[i])) { if (!/^\|[\s|:-]+\|$/.test(lignes[i])) rows.push(lignes[i].split('|').slice(1, -1).map((x) => x.trim())); i++; }
      html += `<div class="md-table"><table>${rows.map((r, k) => `<tr>${r.map((c) => (k === 0 ? `<th>${inline(c)}</th>` : `<td>${inline(c)}</td>`)).join('')}</tr>`).join('')}</table></div>`;
      continue;
    }
    if (/^- /.test(l)) {
      let items = '';
      while (i < lignes.length && /^- /.test(lignes[i])) { items += `<li>${inline(lignes[i].slice(2))}</li>`; i++; }
      html += `<ul>${items}</ul>`; continue;
    }
    if (/^#{2,4} /.test(l)) html += `<h4>${inline(l.replace(/^#+ /, ''))}</h4>`;
    else if (l.trim()) html += `<p>${inline(l)}</p>`;
    i++;
  }
  return `<div class="md-bloc">${html}</div>`;
};

export const NOM_CAT_BEST = { tous: 'Tous', Bestiaire: 'Ulthar (originaux)', Évidés: 'Évidés', Dragons: 'Dragons', AideDD: 'AideDD' };

export function panelSeances() {
  const ed = S.editSeance;
  const tri = [...S.seances].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const eligibles = S.cats.filter((c) => c.statut !== 'brouillon').sort((a, b) => (a.nom || '').localeCompare(b.nom || ''));
  const form = (se = {}) => {
    const parts = new Set(se.participants || []);
    const rens = new Set(se.rencontres || []);
    return `
    <div class="card inv-form seance-form">
      <input type="text" id="seTitre" value="${esc(se.titre)}" placeholder="One-shot (ex. Les Profonds)">
      <div class="row nowrap mt-5">
        <label class="grow small"><span class="muted">Monde</span><input type="text" id="seMonde" list="mondes" value="${esc(se.monde)}"></label>
        <label class="small w-150"><span class="muted">Date</span><input type="date" id="seDate" value="${esc(se.date || new Date().toISOString().slice(0, 10))}"></label>
      </div>
      <datalist id="mondes"><option>Terre des années 1920</option><option>Contrée du Rêve</option></datalist>
      <label class="small" style="display:block;margin-top:.5rem"><span class="muted">Statut</span>
        <select id="seStatut">${[['prevue', 'Prévue'], ['jouee', 'Jouée']].map(([k, l]) => `<option value="${k}" ${(se.statut || 'prevue') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <p class="muted small m-7-3">Participants</p>
      <div class="chips">${eligibles.map((c) => `<button class="chip ${parts.has(c.id) ? 'on' : ''}" data-act="seTogglePart" data-v="${c.id}">${esc(c.nom || '?')} <span class="muted">${esc(c.joueur || '')}</span></button>`).join('') || '<span class="muted small">Aucune fiche envoyée.</span>'}</div>
      ${S.rencontres.length ? `<p class="muted small m-7-3">Groupes de monstres prévus</p>
      <div class="chips">${S.rencontres.map((r) => `<button class="chip ${rens.has(r.id) ? 'on' : ''}" data-act="seToggleRen" data-v="${r.id}">${esc(`${dossierDe(r)} · ${nomGroupe(r)}`)}</button>`).join('')}</div>` : ''}
      <label class="field m-8-0"><span>Note de mission (visible par les Gardiens participants)</span><textarea id="seNote" class="hmin-140" placeholder="Objectif, contacts, Monde, consignes de Vif-Épine et d'Ester…">${esc(se.noteMission)}</textarea></label>
      <div class="row end mt-6">
        ${se.id ? (S.confirm === `se-${se.id}` ? `<button class="btn danger sm" data-act="seDel" data-e="${se.id}">Confirmer</button>` : `<button class="btn danger sm" data-act="seAskDel" data-e="${se.id}">Supprimer</button>`) : ''}
        <span class="grow"></span>
        <button class="btn ghost sm" data-act="seCancel">Annuler</button><button class="btn primary sm" data-act="seSave">Enregistrer</button>
      </div>
    </div>`;
  };
  // Suivi de participation
  const jouees = S.seances.filter((x) => x.statut === 'jouee');
  const suivi = eligibles.map((c) => {
    const l = jouees.filter((x) => (x.participants || []).includes(c.id)).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    return { c, n: l.length, der: l[0] };
  }).sort((a, b) => b.n - a.n);
  return `
    <div class="toolbar"><span class="muted small grow">Une séance = un one-shot joué ou prévu, avec ses participants et sa note de mission.</span>${ed ? '' : '<button class="btn sm primary" data-act="seNew">＋ Séance</button>'}</div>
    ${ed === 'new' ? form(S.seDraft) : ''}
    <div class="stack">${tri.map((se) => (ed === se.id ? form(S.seDraft) : `
      <div class="card">
        <div class="row between"><h3>${esc(se.titre || 'Séance')}</h3><span class="badge ${se.statut === 'jouee' ? 'ok' : 'warn'}">${se.statut === 'jouee' ? 'Jouée' : 'Prévue'}</span></div>
        <p class="muted small m-2-5">${[se.monde, se.date && new Date(`${se.date}T12:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })].filter(Boolean).map(esc).join(' · ')}</p>
        <div class="chips">${catsDe(se.participants).map((c) => `<a class="chip" href="#/panel/${c.id}">${esc(c.nom || '?')}</a>`).join('') || '<span class="muted small">Pas de participants.</span>'}</div>
        ${(se.rencontres || []).length ? `<p class="small m-5-0">⚔ ${(se.rencontres || []).map((rid) => { const r = S.rencontres.find((x) => x.id === rid); return r ? esc(nomGroupe(r)) : '?'; }).join(', ')}</p>` : ''}
        ${se.noteMission ? `<details class="acc mt-4"><summary>Note de mission</summary><div class="prewrap small">${esc(se.noteMission)}</div></details>` : ''}
        <div class="row mt-6 gap-4">
          <button class="btn sm" data-act="seSoir" data-e="${se.id}">🎲 Table de ce soir</button>
          <button class="btn sm ghost" data-act="seEdit" data-e="${se.id}">✎ Modifier</button>
        </div>
      </div>`)).join('') || (ed ? '' : '<div class="card empty"><div class="big">📅</div><p>Aucune séance.</p></div>')}</div>
    ${suivi.length ? `
    <div class="section-title"><h3>Participation</h3><span class="muted small">séances jouées</span></div>
    <div class="card">${suivi.map(({ c, n, der }) => `
      <div class="inv-row"><span class="qte">${n}</span><span class="grow"><b>${esc(c.nom || '?')}</b> <span class="muted small">${esc(c.joueur || '')} · niv. ${c.niveau || 1}</span>${der ? `<br><span class="muted small">Dernière : ${esc(der.titre || '')}${der.date ? ` (${esc(der.date)})` : ''}</span>` : ''}</span></div>`).join('')}</div>` : ''}`;
}

// PX et difficulté : seuls les ennemis comptent (pas les alliés ni les neutres)
export function pxRencontre(r) {
  return (r.monstres || []).filter((x) => !x.camp || x.camp === 'ennemi').reduce((a, x) => {
    const m = monstre(x.mid); const l = ligneEchelle(m, x.fp, x.e || 0);
    return a + (l?.px || pxDeFp(fpVal(x.fp))) * (Number(x.nombre) || 1);
  }, 0);
}

// Butin lié à une rencontre type (réutilisable : rien n'est retiré quand on le donne)
export function butinRencontre(r, eq) {
  const b = r.butin || [];
  const cibles = groupeActif().cats.length ? groupeActif().cats : S.cats.filter((c) => c.statut !== 'brouillon');
  const ed = S.renObj && S.renObj.renId === r.id ? S.renObj : null;
  const form = (x = {}) => `
    <div class="inv-form my-4">
      <select id="roCat">${[['quete', 'Objet de quête'], ['lettre', 'Lettre'], ['custom', 'Objet libre']].map(([k, n]) => `<option value="${k}" ${(x.cat || ed.cat) === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <input type="text" id="roNom" class="mt-4" value="${esc(x.nom || '')}" placeholder="Nom (ex. Lettre de la comtesse)">
      <input type="text" id="roNote" class="mt-4" value="${esc(x.note || '')}" placeholder="Note visible par le joueur (facultatif)">
      <textarea id="roTexte" rows="5" class="mt-4" placeholder="Texte de la lettre (le joueur pourra la lire)">${esc(x.texte || '')}</textarea>
      <div class="row end mt-4"><button class="btn ghost sm" data-act="renObjAnnule">Annuler</button><button class="btn primary sm" data-act="renObjSave" data-e="${r.id}" data-i="${ed.i ?? ''}">Enregistrer</button></div>
    </div>`;
  const ligne = (x, i) => (ed && ed.i === i ? form(x) : `
    <div class="inv-row">
      <span class="grow"><b>${x.cat === 'lettre' ? '📜 ' : x.cat === 'quete' ? '🗝 ' : ''}${esc(x.nom)}</b>${(x.qte || 1) > 1 ? ` ×${x.qte}` : ''} <span class="badge ${x.cat === 'quete' ? 'gold-b' : 'muted'}">${esc(CATS_OBJETS[x.cat] || (x.cat === 'pieces' ? 'Pièces' : 'Objet'))}</span>
        ${x.texte ? `<br><span class="muted small">« ${esc(x.texte.slice(0, 70))}${x.texte.length > 70 ? '…' : ''} »</span>` : x.info || x.note ? `<br><span class="muted small">${esc(x.info || x.note)}</span>` : ''}
        ${estParchemin(x) ? `<div class="mt-3">${champParchemin(`data-act-change="renParch" data-e="${r.id}" data-i="${i}"`, sortDuParchemin(x)?.nom || '')}</div>` : ''}</span>
      ${['quete', 'lettre', 'custom'].includes(x.cat) ? `<button class="mini-edit" data-act="renObjEdit" data-e="${r.id}" data-i="${i}">✎</button>` : ''}
      ${cibles.length ? `<button class="btn sm" data-act="renObjDonner" data-e="${r.id}" data-i="${i}">Donner ›</button>` : ''}
      <button class="mini-edit" data-act="renObjDel" data-e="${r.id}" data-i="${i}" title="Retirer">✕</button>
    </div>`);
  return `<details class="acc ren-butin" ${b.length || ed ? 'open' : ''}><summary>💰 Butin${b.length ? ` (${b.length})` : ''}</summary><div>
    ${b.length && cibles.length ? `<div class="row gap-4 mb-4 nowrap"><span class="muted small">Donner à</span>${choixCat(cibles, `renA-${r.id}`)}<button class="btn sm ghost" data-act="renObjTout" data-e="${r.id}">Tout donner</button></div>` : ''}
    ${ligne && b.map(ligne).join('') || '<p class="muted small m-0">Aucun butin lié.</p>'}
    ${ed && ed.i == null ? form() : ''}
    <div class="row gap-4 mt-5">
      <input type="text" list="catalogueObjets" id="roCatalogue-${r.id}" placeholder="Objet du catalogue…" class="grow" style="min-width:140px">
      <button class="btn sm" data-act="renObjCatalogue" data-e="${r.id}">＋</button>
    </div>
    <div class="row gap-4 mt-4">
      <button class="btn sm ghost" data-act="renObjNew" data-e="${r.id}" data-v="quete">🗝 Objet de quête</button>
      <button class="btn sm ghost" data-act="renObjNew" data-e="${r.id}" data-v="lettre">📜 Lettre</button>
      <button class="btn sm ghost" data-act="renObjTirer" data-e="${r.id}" data-fp="${eq ?? 1}" title="Tirage selon le FP de la rencontre">🎲 Tirer (FP ${fpTxt(eq ?? 1)})</button>
    </div>
  </div></details>`;
}

// ── Sur-groupes et groupes préparés (collection « rencontres ») ──
// Un groupe (one-shot, lieu…, champ « dossier ») réunit des combats ; chaque combat (« rencontre ») réunit autant de monstres qu'on veut.
// Il n'est qu'un champ « dossier » des groupes : il existe tant qu'il en contient un.
export const dossierDe = (r) => r.dossier || (r.oneshot && r.nom?.includes(' · ') ? r.nom.split(' · ')[0] : 'Divers');
// Anciens imports : « Titre du one-shot · Nom » → on n'affiche que le nom dans son groupe
export const nomGroupe = (r) => (r.nom?.startsWith(`${dossierDe(r)} · `) ? r.nom.slice(dossierDe(r).length + 3) : r.nom || 'Combat');
const trie = (a, b) => a.localeCompare(b, 'fr', { numeric: true });
const dossiers = () => [...new Set(S.rencontres.map(dossierDe))].sort(trie);
// Ordre choisi par le MD (champ « ordre »), puis alphabétique pour les groupes jamais déplacés
const groupesDe = (d) => S.rencontres.filter((r) => dossierDe(r) === d)
  .sort((a, b) => (a.ordre ?? Infinity) - (b.ordre ?? Infinity) || trie(nomGroupe(a), nomGroupe(b)));
const nbMonstres = (r) => (r.monstres || []).reduce((a, x) => a + (Number(x.nombre) || 1), 0);
// Montre un combat (après création, import…) : son groupe est choisi et ce combat sélectionné
export function montrerGroupe(id, dossier) { S.dossier = dossier; S.dosQ = ''; S.combatSel = id; }
// Combat sélectionné dans un groupe : le dernier choisi s'il y est encore, sinon le premier
const combatChoisi = (l) => l.find((r) => r.id === S.combatSel) || l[0] || null;
// Entrée dans le champ du nom : enregistre ; Échap : annule
document.addEventListener('keydown', (e) => {
  if (e.target.id !== 'renNom') return;
  if (e.key === 'Enter') { e.preventDefault(); actions.renNomSave({ dataset: { e: e.target.dataset.e } }); }
  else if (e.key === 'Escape') actions.renNomAnnule();
});

function ligneMonstre(r, x, i) {
  const m = monstre(x.mid); const lignes = m?.echelles?.[x.e || 0]?.lignes || [];
  const l = ligneEchelle(m, x.fp, x.e || 0);
  return `<div class="inv-row ren-ligne camp-${x.camp || 'ennemi'}">
    <span class="grow"><b>${esc(m?.nom || x.nom || '?')}</b>${m?.echelles?.length > 1 ? ` <span class="muted small">${esc(m.echelles[x.e || 0].titre)}</span>` : ''}<br>
      <span class="muted small">${l ? `PV ${l.pv} · CA ${l.ca} · att. ${l.atk == null ? '—' : fmtMod(l.atk)} · DD ${l.dd ?? '—'}` : 'Monstre absent du bestiaire'}</span></span>
    <select class="mini-select select-camp" data-act-change="renCamp" data-e="${r.id}" data-i="${i}" aria-label="Camp">${Object.entries(CAMPS).map(([c, t]) => `<option value="${c}" ${(x.camp || 'ennemi') === c ? 'selected' : ''}>${t}</option>`).join('')}</select>
    ${lignes.length ? `<select class="mini-select" data-act-change="renFp" data-e="${r.id}" data-i="${i}" aria-label="FP">${lignes.map((li) => `<option value="${esc(li.fp)}" ${fpVal(li.fp) === fpVal(x.fp) ? 'selected' : ''}>FP ${esc(li.fp)}${li.ref ? '*' : ''}</option>`).join('')}</select>` : ''}
    <div class="counter compact"><button data-act="renNb" data-e="${r.id}" data-i="${i}" data-v="-1">−</button><div class="val">${x.nombre || 1}</div><button data-act="renNb" data-e="${r.id}" data-i="${i}" data-v="1">＋</button></div>
  </div>
  <details class="acc plus-combattant"><summary>Capacités : ${esc(m?.nom || x.nom || '?')} (${capacitesDe(x).length})</summary><div>${reglageCapacites(x, `g:${r.id}:${i}`)}</div></details>`;
}

// Compteurs préparés d'un groupe, rattachables à n'importe lequel de ses monstres
function compteursGroupe(r) {
  const noms = [...new Map((r.monstres || []).map((x) => [x.mid, monstre(x.mid)?.nom || x.nom])).entries()];
  return `
    <div class="section-title"><h3>⏳ Compteurs</h3></div>
    ${(r.compteurs || []).map((c, i) => `<div class="row nowrap gap-4"><span class="grow small"><b>${esc(c.nom)}</b> <span class="muted">${c.max} cases · ${c.chance ? `${c.chance} %` : 'à la main'}${c.lie ? ` · au tour de ${esc(monstre(c.lie)?.nom || c.lie)}` : ''}${c.visible ? ' · visible des joueurs' : ''}${c.effet ? `<br>Effet : ${esc(c.effet)}` : ''}</span></span><button class="mini-edit" data-act="cptGrpSuppr" data-e="${r.id}" data-i="${i}" aria-label="Retirer ${esc(c.nom)}">✕</button></div>`).join('')}
    <div class="row gap-4 mt-5">
      <input type="text" id="cgNom-${r.id}" class="grow" placeholder="Nom (ex. Incantations)">
      <input type="number" id="cgMax-${r.id}" class="num-in w-64" value="8" min="1" aria-label="Nombre de cases" title="Nombre de cases">
      <input type="number" id="cgChance-${r.id}" class="num-in w-72" value="100" min="0" max="100" aria-label="Chance en %" title="Chance d'avancer au tour du monstre (%), 0 = à la main">
    </div>
    <div class="row gap-4 mt-4">
      <select id="cgLie-${r.id}" class="grow" aria-label="Au tour de"><option value="">— à la main —</option>${noms.map(([mid, n]) => `<option value="${mid}">Au tour de ${esc(n)}</option>`).join('')}</select>
      <label class="small"><input type="checkbox" id="cgVisible-${r.id}"> visible des joueurs</label>
    </div>
    <div class="row gap-4 mt-4"><input type="text" id="cgEffet-${r.id}" class="grow" placeholder="Effet quand il est plein (facultatif)"><button class="btn sm" data-act="cptGrpAjout" data-e="${r.id}">＋ Compteur</button></div>`;
}

// Combat choisi dans son groupe : nom (renommable), monstres, lancement, puis réglages repliés
export function ficheCombat(r, enCombat, i = 0, total = 1) {
  const fg = fpGroupe(groupeActif().cats);
  const eq = fpEquivalent(pxRencontre(r));
  const diff = difficulte(eq, fg);
  const ed = S.editRencontreNom === r.id;
  const vide = !(r.monstres || []).length;
  const n = nbMonstres(r);
  return `
    <div class="card rencontre-fiche" data-groupe="${r.id}">
      <div class="row nowrap gap-4 rencontre-tete">
        ${ed ? `<input type="text" id="renNom" value="${esc(nomGroupe(r))}" class="grow" aria-label="Nom du combat" data-e="${r.id}" autocomplete="off"><button class="btn sm primary" data-act="renNomSave" data-e="${r.id}">OK</button><button class="btn sm ghost" data-act="renNomAnnule">Annuler</button>`
    : `<span class="grow"><b class="rencontre-nom">${esc(nomGroupe(r))}</b> <button class="mini-edit" data-act="renNomEdit" data-e="${r.id}" aria-label="Renommer ${esc(nomGroupe(r))}" title="Renommer">✎</button><br><span class="muted small">${n} monstre${n > 1 ? 's' : ''} · FP éq. ${fpTxt(eq)}</span>${diff ? ` <span class="badge ${diff.cls}">${diff.nom}</span>` : ''}</span>
        <span class="row gap-0 nowrap">
          <button class="btn sm ghost" data-act="renOrdre" data-e="${r.id}" data-v="-1" ${i === 0 ? 'disabled' : ''} aria-label="Placer avant" title="Placer avant">◀</button>
          <button class="btn sm ghost" data-act="renOrdre" data-e="${r.id}" data-v="1" ${i === total - 1 ? 'disabled' : ''} aria-label="Placer après" title="Placer après">▶</button>
        </span>
        <button class="btn sm ghost" data-act="renDup" data-e="${r.id}" aria-label="Dupliquer" title="Dupliquer">⧉</button>
        ${S.confirm === `ren-${r.id}` ? `<button class="btn sm danger" data-act="renDel" data-e="${r.id}">Supprimer ?</button>` : `<button class="btn sm ghost" data-act="renAskDel" data-e="${r.id}" aria-label="Supprimer ce combat" title="Supprimer">🗑</button>`}`}
      </div>
      <div class="mt-6">${(r.monstres || []).map((x, j) => ligneMonstre(r, x, j)).join('') || '<p class="muted small">Aucun monstre pour l\'instant.</p>'}</div>
      <div class="row gap-4 mt-5 nowrap">
        <input type="text" list="listeBest" id="renAjout-${r.id}" data-renajout="${r.id}" class="grow" placeholder="Ajouter des monstres du bestiaire…" autocomplete="off">
        <input type="number" id="renAjoutNb-${r.id}" data-renajout="${r.id}" class="num-in w-64" value="1" min="1" max="50" aria-label="Nombre">
        <button class="btn sm" data-act="renMonstreAjout" data-e="${r.id}" aria-label="Ajouter">＋</button>
      </div>
      <button class="btn gold block mt-8" data-act="${enCombat ? 'combatRenfort' : 'combatStart'}" data-e="${r.id}" ${vide ? 'disabled' : ''}>${enCombat ? '＋ Faire entrer ces monstres dans le combat' : '⚔ Préparer ce combat'}</button>
      <details class="acc" data-cle="reg-${r.id}"><summary>⚙ Réglages (compteurs, butin, ajuster, ranger)</summary><div>
        <div class="row gap-4">
          <button class="btn sm" data-act="renAjuster" data-e="${r.id}" ${vide || fg == null ? 'disabled' : ''}>⚖ Ajuster aux joueurs</button>
          <label class="small grow"><span class="muted">Ranger dans le groupe</span>
            <select data-act-change="renDossier" data-e="${r.id}">${dossiers().map((d) => `<option ${d === dossierDe(r) ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select></label>
        </div>
        ${compteursGroupe(r)}
        ${butinRencontre(r, eq)}
      </div></details>
    </div>`;
}

export const NIVEAUX_FISSURES = [[1, 'Murmure', 'ok'], [3, 'Déchirure', 'chat'], [5, 'Brèche', 'warn'], [6, 'Effondrement', 'bad']];

export const niveauFissures = (f) => NIVEAUX_FISSURES.find(([max]) => f <= max);

// État d'un Monde : valeurs du vault, remplacées par le suivi enregistré dans l'appli (Firestore « mondes »)
export function mondes() {
  return (S.mondesVault || []).map((v) => {
    const e = (S.mondesEtat || []).find((x) => x.id === v.id) || {};
    return { ...v, fissuresVault: v.fissures, rumeursVault: v.rumeurs, fissures: e.fissures ?? v.fissures, rumeurs: e.rumeurs ?? v.rumeurs,
      depuis: e.depuis ?? 0, visites: e.visites ?? 0, ajoutes: e.ajoutes || [], retires: e.retires || [], notes: e.notes || '', journal: e.journal || [] };
  });
}

export const monstresDuMonde = (w, lieu = '') => {
  const base = lieu ? (w.lieux.find((l) => l.nom === lieu)?.monstres || []) : w.monstres;
  return [...new Set([...base.filter((m) => !w.retires.includes(m)), ...(lieu ? [] : w.ajoutes)])].filter((m) => monstre(m));
};

export async function majMonde(id, fn, msg) {
  const w = mondes().find((x) => x.id === id); if (!w) return;
  const d = { fissures: w.fissures, rumeurs: w.rumeurs, depuis: w.depuis, visites: w.visites, ajoutes: [...w.ajoutes], retires: [...w.retires], notes: w.notes, journal: [...w.journal] };
  fn(d);
  d.fissures = Math.max(0, Math.min(6, d.fissures)); d.rumeurs = Math.max(0, d.rumeurs);
  if (d.rumeurs >= 3) { d.rumeurs = 0; d.fissures = Math.min(6, d.fissures + 1); toast(`${w.nom} : 3 Rumeurs → +1 Fissure.`); }
  if (msg) d.journal = [{ le: new Date().toISOString().slice(0, 10), t: msg }, ...d.journal].slice(0, 30);
  S.mondesEtat ??= []; const loc = S.mondesEtat; const i = loc.findIndex((x) => x.id === id);
  if (i >= 0) loc[i] = { id, ...d }; else loc.push({ id, ...d }); render();
  try { await store.setDocument('mondes', id, d); } catch (e) { console.error(e); toast("Échec de l'enregistrement"); }
}

export function panelMondes() {
  const ws = mondes();
  if (!ws.length) return `<div class="card empty"><div class="big">🌍</div><p>Aucun Monde.</p><p class="muted small">Les Mondes viennent du vault (fiches <code>categorie: monde</code> dans <code>01 - Univers/Mondes</code>) à chaque <code>firebase deploy</code>.</p></div>`;
  const g = groupeActif(); const fg = fpGroupe(g.cats);
  const fin = S.finOneShot;
  return `
    ${choixGroupe()}
    <div class="card mt-10">
      ${fin ? `<b>🏁 Fin de one-shot</b>
        <div class="row" style="gap:.5rem;margin-top:.5rem;flex-wrap:wrap">
          <label class="small grow"><span class="muted">Monde visité</span><select id="fosMonde">${ws.map((w) => `<option value="${w.id}">${esc(w.nom)}</option>`).join('')}</select></label>
          <label class="small grow"><span class="muted">Mission</span><select id="fosRes"><option value="reussite">Réussie (−1 Fissure)</option><option value="echec">Échouée (+1 Fissure)</option><option value="aucun">Sans effet</option></select></label>
        </div>
        <p class="muted small m-4-0">Les autres Mondes avancent d'un one-shot sans visite ; à 3, leur jauge monte de 1 (les Évidés ne dorment pas).</p>
        <div class="row end gap-4 mt-5"><button class="btn ghost sm" data-act="finOneShot" data-v="0">Annuler</button><button class="btn gold sm" data-act="finOneShotOk">Valider</button></div>`
      : `<div class="row between"><span class="muted small">Jauges de Fissures (0 à 6), Rumeurs et visites. Groupe : FP ${fg == null ? '—' : fpTxt(fg)}.</span><button class="btn sm" data-act="finOneShot" data-v="1">🏁 Fin de one-shot</button></div>`}
    </div>
    <div class="mondes-grid">${ws.map((w) => carteMonde(w, fg)).join('')}</div>
    <datalist id="listeBest">${S.bestiaire.map((m) => `<option value="${esc(m.nom)}" label="${esc(m.nom)} · FP ${esc(m.fp || '?')}"></option>`).join('')}</datalist>`;
}

export function carteMonde(w, fg) {
  const [, niv, cls] = niveauFissures(w.fissures);
  const ms = monstresDuMonde(w);
  const gen = S.genMonde?.[w.id] || {};
  const ecart = w.fissures !== w.fissuresVault || w.rumeurs !== w.rumeursVault;
  return `<div class="card monde ${w.fissures >= 6 ? 'effondre' : ''}">
    <div class="row between nowrap"><h3 class="m-0">${esc(w.nom)}</h3><span class="badge ${cls}">${niv}</span></div>
    <p class="muted small m-2-6">${[w.epoque && `Époque : ${w.epoque}`, w.tolerance && `Tolérance : ${w.tolerance}`, `${w.visites} visite${w.visites > 1 ? 's' : ''}`, !w.visites && !w.depuis ? 'jamais visité' : w.depuis ? `pas visité depuis ${w.depuis} one-shot${w.depuis > 1 ? 's' : ''}` : 'visité au dernier one-shot'].filter(Boolean).map(esc).join(' · ')}</p>
    <div class="fiss-bar">${Array.from({ length: 6 }, (_, i) => `<span class="${i < w.fissures ? 'on' : ''} n${i + 1}"></span>`).join('')}</div>
    <div class="row" style="gap:.6rem;margin-top:.5rem;flex-wrap:wrap">
      <div class="res"><span class="muted small">Fissures</span><div class="counter compact"><button data-act="mondeStep" data-w="${w.id}" data-k="fissures" data-v="-1" ${w.fissures <= 0 ? 'disabled' : ''}>−</button><div class="val">${w.fissures}<small>/6</small></div><button data-act="mondeStep" data-w="${w.id}" data-k="fissures" data-v="1" ${w.fissures >= 6 ? 'disabled' : ''}>＋</button></div></div>
      <div class="res"><span class="muted small">Rumeurs</span><div class="counter compact"><button data-act="mondeStep" data-w="${w.id}" data-k="rumeurs" data-v="-1" ${w.rumeurs <= 0 ? 'disabled' : ''}>−</button><div class="val">${w.rumeurs}<small>/3</small></div><button data-act="mondeStep" data-w="${w.id}" data-k="rumeurs" data-v="1">＋</button></div></div>
    </div>
    ${ecart ? `<p class="muted small m-4-0">Vault : ${w.fissuresVault} Fissure${w.fissuresVault > 1 ? 's' : ''}, ${w.rumeursVault} Rumeur${w.rumeursVault > 1 ? 's' : ''} (à reporter dans la fiche du Monde).</p>` : ''}
    ${w.fissures >= 4 && w.fissures < 6 ? '<p class="small m-4-0">⚠ Brèche : des créatures passent (Ombres, Chiens de Tindalos) ; elles s\'ajoutent aux rencontres générées.</p>' : ''}
    ${w.fissures >= 6 ? '<p class="small" style="margin:.4rem 0 0;color:var(--bad)">💀 Monde effondré : Maléfique gagne +2 FP.</p>' : ''}
    <details class="acc"><summary>🐾 Monstres du Monde (${ms.length})</summary><div>
      <div class="chips">${ms.map((m) => `<span class="chip">${esc(monstre(m).nom)} <span class="muted">FP ${esc(monstre(m).fp || '?')}</span> <button class="mini-edit" data-act="mondeTag" data-w="${w.id}" data-m="${esc(m)}" title="Retirer">✕</button></span>`).join('') || '<span class="muted small">Aucun.</span>'}</div>
      <div class="row gap-4 mt-5 nowrap"><input type="text" list="listeBest" id="mondeAjout-${w.id}" placeholder="Ajouter un monstre du bestiaire…" class="grow" autocomplete="off"><button class="btn sm" data-act="mondeAjout" data-w="${w.id}">＋</button></div>
      <p class="muted small m-4-0">Monstres lus dans les tables de rencontres des lieux du vault, plus ceux taggés ici ou depuis le Bestiaire.</p>
    </div></details>
    <div class="gen-rencontre">
      <div class="row gap-4 nowrap">
        <select data-act-change="genSet" data-w="${w.id}" data-k="lieu" style="flex:1;min-width:0"><option value="">Tout le Monde</option>${w.lieux.map((l) => `<option ${gen.lieu === l.nom ? 'selected' : ''}>${esc(l.nom)}</option>`).join('')}</select>
        <select data-act-change="genSet" data-w="${w.id}" data-k="diff" style="width:130px;flex:none">${[['facile', 'Facile'], ['equilibree', 'Équilibrée'], ['difficile', 'Difficile'], ['mortelle', 'Mortelle']].map(([k, n]) => `<option value="${k}" ${(gen.diff || 'equilibree') === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
      </div>
      <div class="row gap-4 mt-4"><button class="btn gold sm grow" data-act="mondeGenerer" data-w="${w.id}" ${fg == null || !ms.length ? 'disabled' : ''}>🎲 Générer une rencontre</button></div>
      ${fg == null ? '<p class="muted small m-3-0">Choisis un groupe (en haut) pour calibrer la rencontre.</p>' : ''}
    </div>
    <details class="acc"><summary>📓 Notes et journal</summary><div>
      <textarea id="mondeNotes-${w.id}" rows="3" placeholder="Notes du MD sur ce Monde">${esc(w.notes)}</textarea>
      <div class="row end mt-3"><button class="btn sm" data-act="mondeNotes" data-w="${w.id}">Enregistrer</button></div>
      ${w.journal.length ? `<ul class="small muted" style="margin:.5rem 0 0;padding-left:1.1rem">${w.journal.map((j) => `<li>${esc(j.le)} : ${esc(j.t)}</li>`).join('')}</ul>` : ''}
    </div></details>
  </div>`;
}

// Génère une rencontre calibrée sur le FP du groupe avec les monstres du Monde (ou d'un lieu)
export const DECALAGE_DIFF = { facile: -2, equilibree: 0, difficile: 1, mortelle: 2 };

export function genererRencontreMonde(w, lieu, diff, fg) {
  let pool = monstresDuMonde(w, lieu);
  if (w.fissures >= 4) pool = [...new Set([...pool, ...['ombre', 'chien-dimensionnel'].filter((m) => monstre(m))])];
  if (!pool.length) return null;
  const cible = Math.max(0.125, fg + (DECALAGE_DIFF[diff] ?? 0));
  const choixFp = (m) => { const l = m.echelles?.[0]?.lignes || []; return l.length ? l[Math.floor(Math.random() * l.length)] : { fp: m.fp, px: m.px || pxDeFp(fpVal(m.fp)) }; };
  let best = null;
  for (let essai = 0; essai < 400; essai++) {
    const k = 1 + Math.floor(Math.random() * Math.min(3, pool.length));
    const types = [...pool].sort(() => Math.random() - 0.5).slice(0, k);
    const lot = types.map((mid) => { const m = monstre(mid); const l = choixFp(m); return { mid, nom: m.nom, fp: l.fp, e: 0, nombre: 1 + Math.floor(Math.random() * 4), px: l.px || pxDeFp(fpVal(l.fp)) }; });
    const total = lot.reduce((a, x) => a + x.nombre, 0);
    const eq = fpEquivalent(lot.reduce((a, x) => a + x.px * x.nombre, 0));
    const score = Math.abs(eq - cible) + (total > 8 ? (total - 8) * 0.3 : 0);
    if (!best || score < best.score) best = { score, lot, eq };
  }
  return best;
}

export async function chargerOneshots() {
  if (S.oneshots) return;
  S.oneshots = [];
  try { const r = await fetch('data/oneshots.json', { cache: 'no-cache' }); if (r.ok) S.oneshots = (await r.json()).oneshots || []; } catch (e) { console.warn(e); }
  softRender();
}

function listeDossiers() {
  const q = (S.dosQ || '').trim().toLowerCase();
  const vus = dossiers().filter((d) => !q || d.toLowerCase().includes(q)
    || groupesDe(d).some((r) => nomGroupe(r).toLowerCase().includes(q) || (r.monstres || []).some((x) => (x.nom || '').toLowerCase().includes(q))));
  return vus.map((d) => {
    const n = groupesDe(d).length;
    return `<button class="dossier ${d === S.dossier ? 'on' : ''}" data-act="dosSel" data-v="${esc(d)}" aria-pressed="${d === S.dossier}"><span class="grow">${esc(d)}</span><span class="muted small">${n} combat${n > 1 ? 's' : ''}</span></button>`;
  }).join('') || `<p class="muted small m-0">${S.rencontres.length ? 'Aucun résultat.' : 'Aucun groupe : crée-en un ou importe un one-shot.'}</p>`;
}

// Onglets des combats du groupe, puis la fiche du combat choisi
function selectionCombats(d, enCombat) {
  const l = groupesDe(d);
  const r = combatChoisi(l);
  return `
    <div class="combats-sel" role="tablist" aria-label="Combats du groupe ${esc(d)}">
      ${l.map((x) => `<button role="tab" class="combat-onglet ${x === r ? 'on' : ''}" aria-selected="${x === r}" data-act="renSel" data-e="${x.id}"><b>${esc(nomGroupe(x))}</b><span class="muted small">${nbMonstres(x)} monstre${nbMonstres(x) > 1 ? 's' : ''}</span></button>`).join('')}
      <button class="combat-onglet nouveau" data-act="renNew" aria-label="Ajouter un combat dans ${esc(d)}">＋ Combat</button>
    </div>
    ${r ? ficheCombat(r, enCombat, l.indexOf(r), l.length) : '<p class="muted small">Aucun combat dans ce groupe.</p>'}`;
}

export function groupesMonstres(enCombat) {
  chargerOneshots();
  const l = dossiers();
  if (!l.includes(S.dossier)) S.dossier = l[0] || null;
  const d = S.dossier;
  const ed = S.editDossier === d;
  return `
    <details class="deroulant" data-cle="deroulant-dossiers">
      <summary aria-label="Choisir le groupe"><span class="grow">${d ? esc(d) : 'Choisir un groupe'}</span>${d ? `<span class="muted small">${groupesDe(d).length} combat${groupesDe(d).length > 1 ? 's' : ''}</span>` : ''}</summary>
      <div class="deroulant-panneau">
        <input type="text" id="dosQ" value="${esc(S.dosQ || '')}" placeholder="Rechercher un groupe, un combat, un monstre…" aria-label="Rechercher" autocomplete="off">
        <div class="dossiers" id="dosListe">${listeDossiers()}</div>
        <div class="row gap-4 nowrap">
          <input type="text" id="dosNouveau" class="grow" placeholder="Nouveau groupe (ex. One-shot 1)" autocomplete="off">
          <button class="btn sm primary" data-act="dosNew">＋ Créer</button>
        </div>
        ${(S.oneshots || []).length ? `<div class="row gap-4 mt-5 nowrap"><select id="osImport" class="grow" aria-label="One-shot"><option value="">📥 Importer un one-shot comme groupe…</option>${S.oneshots.map((o) => `<option value="${esc(o.id)}">${esc(o.titre)} (${o.rencontres.length} combats)</option>`).join('')}</select><button class="btn sm ghost" data-act="osImport">Importer</button></div>` : ''}
      </div>
    </details>
    ${d ? `
    <div class="section-title">
      ${ed ? `<input type="text" id="dosNom" value="${esc(d)}" class="grow" aria-label="Nom du groupe"><button class="btn sm primary" data-act="dosNomSave">OK</button>`
        : `<h3 class="grow">${esc(d)}</h3><button class="btn sm ghost" data-act="dosNomEdit" aria-label="Renommer le groupe">✎</button>
      ${S.confirm === 'dos' ? '<button class="btn sm danger" data-act="dosDel">Supprimer ses combats</button>' : '<button class="btn sm ghost" data-act="dosAskDel" aria-label="Supprimer le groupe">🗑</button>'}`}
    </div>
    ${selectionCombats(d, enCombat)}` : ''}
    <datalist id="catalogueObjets">${catalogue().map((x) => `<option value="${esc(x.nom)}"></option>`).join('')}</datalist>
    <datalist id="listeBest">${S.bestiaire.map((m) => `<option value="${esc(m.nom)}" label="${esc(m.nom)} · FP ${esc(m.fp || '?')}"></option>`).join('')}</datalist>`;
}

export function panelBestiaire() {
  if (!S.bestiaire.length) {
    return `<div class="card empty"><div class="big">📕</div><p>Bestiaire vide.</p><p class="muted small">Il se synchronise avec le vault à chaque <code>firebase deploy</code>. En local : <code>python3 outils/sync-vault.py</code>, puis ⚙ Outils → Recharger.</p></div>`;
  }
  const q = (S.bestQ || '').toLowerCase();
  const cat = S.bestCat || 'tous';
  const list = S.bestiaire.filter((m) => (cat === 'tous' || m.categorie === cat) && (!q || m.nom.toLowerCase().includes(q)))
    .sort((a, b) => (a.fpNum ?? 0) - (b.fpNum ?? 0) || a.nom.localeCompare(b.nom));
  const sel = monstre(S.monstreSel);
  const fg = fpGroupe(groupeActif().cats);
  let detail = '';
  if (sel) {
    const e = Math.min(S.monstreEch || 0, (sel.echelles?.length || 1) - 1);
    const lignes = sel.echelles?.[e]?.lignes || [];
    const idx = Math.max(0, lignes.findIndex((l) => fpVal(l.fp) === fpVal(S.monstreFp ?? sel.fp)));
    const l = lignes[idx] || lignes.find((x) => x.ref);
    detail = `
      <div class="card monstre-detail">
        <div class="row between nowrap"><img class="monstre-img" src="${imgMonstre(sel)}" alt=""><h2 class="grow">${esc(sel.nom)}</h2><button class="btn sm ghost" data-act="monstreClose">✕</button></div>
        <p class="muted small m-2-6">${esc(NOM_CAT_BEST[sel.categorie] || sel.categorie)} · ${esc(sel.type)} ${esc(sel.taille)} · FP ${esc(sel.fp)}${sel.fpMin !== sel.fpMax ? ` (de ${esc(sel.fpMin)} à ${esc(sel.fpMax)})` : ''}</p>
        ${sel.echelles?.length > 1 ? `<div class="chips mb-6">${sel.echelles.map((x, k) => `<button class="chip ${k === e ? 'on' : ''}" data-act="monstreEch" data-v="${k}">${esc(x.titre)}</button>`).join('')}</div>` : ''}
        ${lignes.length ? `
        <div class="lisseur">
          <div class="row between"><span class="muted small">Lisseur de FP</span><b class="gold">FP ${esc(l.fp)}${l.ref ? ' (réf.)' : ''}</b></div>
          <input type="range" min="0" max="${lignes.length - 1}" step="1" value="${idx}" data-act-input="monstreFp">
          <div class="row small muted between"><span>${esc(lignes[0].fp)}</span>${fg != null ? `<button class="btn sm ghost" data-act="monstreFpGroupe">FP du groupe (${fpTxt(fg)})</button>` : ''}<span>${esc(lignes[lignes.length - 1].fp)}</span></div>
        </div>
        <div class="kpis kpis-3 mt-6">
          <div class="kpi"><div class="l">PV</div><div class="n">${l.pv}</div></div>
          <div class="kpi"><div class="l">CA</div><div class="n">${l.ca}</div></div>
          <div class="kpi"><div class="l">Attaque</div><div class="n">${l.atk == null ? '—' : fmtMod(l.atk)}</div></div>
          <div class="kpi"><div class="l">DD</div><div class="n">${l.dd ?? '—'}</div></div>
          <div class="kpi"><div class="l">Dégâts/round</div><div class="n">≈ ${l.deg}</div></div>
          <div class="kpi"><div class="l">× dégâts</div><div class="n">${String(l.mult).replace('.', ',')}</div></div>
        </div>
        <p class="muted small m-4-0">Maîtrise ${fmtMod(l.bm)}. Multiplie tous les dégâts de la fiche par ×${String(l.mult).replace('.', ',')} ; traits et capacités inchangés.</p>` : `
        <div class="kpis kpis-3"><div class="kpi"><div class="l">PV</div><div class="n">${sel.pv ?? '—'}</div></div><div class="kpi"><div class="l">CA</div><div class="n">${sel.ca ?? '—'}</div></div><div class="kpi"><div class="l">Initiative</div><div class="n">${fmtMod(sel.init || 0)}</div></div></div>
        <p class="muted small m-4-0">Pas de table d'échelle : profil tel quel${sel.categorie === 'AideDD' ? '' : ' (règle générale : Mise à l\'échelle des monstres)'}.</p>`}
        <div class="row mt-8 nowrap">
          <select id="ajoutRen" class="grow">${S.rencontres.map((r) => `<option value="${r.id}">${esc(`${dossierDe(r)} · ${nomGroupe(r)}`)}</option>`).join('')}<option value="__new">＋ Nouveau groupe</option></select>
          <button class="btn sm gold" data-act="monstreAjout">Ajouter</button>
        </div>
        ${mondes().length ? `<div class="row small" style="gap:.35rem;margin-top:.7rem;flex-wrap:wrap"><span class="muted">🌍 Mondes :</span>${mondes().map((w) => { const on = monstresDuMonde(w).includes(sel.id); return `<button class="chip ${on ? 'on' : ''}" data-act="mondeTag" data-w="${w.id}" data-m="${esc(sel.id)}" title="${on ? 'Retirer de ce Monde' : 'Ajouter à ce Monde'}">${on ? '✓ ' : ''}${esc(w.nom)}</button>`; }).join('')}</div>` : ''}
        ${sel.accroche ? `<p class="small m-9-0"><i>« ${esc(sel.accroche)} »</i></p>` : ''}
        <details class="acc" open><summary>Fiche (FP de référence)</summary><div>${mdBloc(sel.bloc)}</div></details>
        ${sel.auJeu ? `<details class="acc"><summary>Au jeu</summary><div>${mdBloc(sel.auJeu)}</div></details>` : ''}
      </div>`;
  }
  return `
    ${choixGroupe()}
    <div class="best ${sel ? 'with-detail' : ''}">
      <div class="best-list">
        <input type="text" id="bestQ" placeholder="Chercher un monstre…" value="${esc(S.bestQ || '')}" class="m-10-6">
        <div class="chips mb-6">${['tous', 'Bestiaire', 'Évidés', 'Dragons', 'AideDD'].map((k) => `<button class="chip ${cat === k ? 'on' : ''}" data-act="bestCat" data-v="${k}">${NOM_CAT_BEST[k] || k}</button>`).join('')}</div>
        <p class="muted small m-0-4">${list.length} créature${list.length > 1 ? 's' : ''}${list.length > 150 ? ' (150 premières : affine la recherche)' : ''}</p>
        <div class="card" style="padding:.3rem .9rem">${list.slice(0, 150).map((m) => `
          <button class="best-row ${S.monstreSel === m.id ? 'on' : ''}" data-act="monstreSel" data-v="${m.id}">
            <img class="mini-img" src="${imgMonstre(m)}" alt="" loading="lazy">
            <span class="grow"><b>${esc(m.nom)}</b><br><span class="muted small">${esc(m.type)} · ${esc(NOM_CAT_BEST[m.categorie] || m.categorie)}</span></span>
            <span class="badge muted">FP ${esc(m.fp)}</span>${m.fpMin !== m.fpMax ? `<span class="muted small">${esc(m.fpMin)}–${esc(m.fpMax)}</span>` : ''}
          </button>`).join('') || '<p class="muted small">Aucun résultat.</p>'}</div>
      </div>
      ${detail}
    </div>`;
}

export function choixCat(cats, id) {
  return `<select class="mini-select give-sel" id="${id}">${cats.map((c) => `<option value="${c.id}">${esc(c.nom || '?')}</option>`).join('')}</select>`;
}

export function panelButin() {
  const g = groupeActif();
  const cibles = g.cats.length ? g.cats : S.cats.filter((c) => c.statut !== 'brouillon');
  const fg = fpGroupe(g.cats);
  const lieux = [...new Set(OBJETS.herbes.map((h) => h.lieu))].sort();
  const p = S.butinParams || { fp: fg ?? 1, magiques: 1, courants: 1, herbes: 0, lieu: '', pieces: true };
  const res = S.butin || [];
  const q = (S.catQ || '').toLowerCase();
  const catF = S.catF || 'tous';
  const liste = q.length >= 2 || catF !== 'tous'
    ? catalogue().filter((x) => (catF === 'tous' || x.cat === catF) && (!q || x.nom.toLowerCase().includes(q))).slice(0, 60) : [];
  const ligneObjet = (x, i, src) => `
    <div class="inv-row">
      <span class="grow"><b>${esc(x.nom)}</b> <span class="badge ${x.rarete ? 'warn' : 'muted'}">${esc(CATS_OBJETS[x.cat] || '💰')}</span><br>
        <span class="muted small">${esc(x.info || '')}${x.note && x.cat === 'magique' ? ` — ${esc(x.note)}` : ''}</span></span>
      ${cibles.length ? `<button class="btn sm" data-act="donner" data-src="${src}" data-i="${i}">Donner ›</button>` : ''}
    </div>`;
  return `
    ${choixGroupe()}
    <div class="row give-row m-10-4"><span class="muted small">Donner à</span>${cibles.length ? choixCat(cibles, 'donnerA') : '<span class="muted small">aucun Gardien</span>'}</div>

    <div class="card">
      <h3>🎲 Générer un butin</h3>
      <div class="grid2 mt-6">
        <label class="small"><span class="muted">FP</span><input type="number" id="bFp" min="0" max="30" value="${p.fp}"></label>
        <label class="small"><span class="muted">Objets magiques</span><input type="number" id="bMag" min="0" max="10" value="${p.magiques}"></label>
        <label class="small"><span class="muted">Objets courants</span><input type="number" id="bCour" min="0" max="10" value="${p.courants}"></label>
        <label class="small"><span class="muted">Herbes</span><input type="number" id="bHerb" min="0" max="10" value="${p.herbes}"></label>
      </div>
      <div class="row mt-5 nowrap">
        <label class="grow small"><span class="muted">Lieu des herbes</span><select id="bLieu"><option value="">Tous</option>${lieux.map((l) => `<option ${p.lieu === l ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
        <label class="row small pointeur mt-12"><input type="checkbox" id="bPieces" ${p.pieces ? 'checked' : ''}> Pièces</label>
      </div>
      <button class="btn gold block mt-7" data-act="genButin">🎲 Tirer le butin</button>
      ${res.length ? `<div class="mt-8">${res.map((x, i) => ligneObjet(x, i, 'butin')).join('')}</div>` : ''}
      <p class="muted small m-6-0">Règle : note « Tables de butin » du vault (rareté selon le FP).</p>
    </div>

    <div class="card mt-10">
      <h3>✏️ Objet personnalisé</h3>
      <select id="cType" class="mt-6"><option value="custom">Objet</option><option value="quete">Objet de quête</option><option value="lettre">Lettre</option></select>
      <input type="text" id="cNom" class="mt-5" placeholder="Nom (ex. Clé de la cave de Marsh)">
      <textarea id="cTexte" rows="3" class="mt-5" placeholder="Texte de la lettre (facultatif)"></textarea>
      <input type="text" id="cNote" class="mt-5" placeholder="Note (effet, origine…)">
      <div class="row mt-5">
        <input type="number" id="cQte" min="1" value="1" class="w-80">
        <label class="row small grow pointeur"><input type="checkbox" id="cAjuste"> Ajusté</label>
        <button class="btn sm primary" data-act="donnerCustom" ${cibles.length ? '' : 'disabled'}>Donner ›</button>
      </div>
    </div>

    <div class="card mt-10">
      <h3>📚 Catalogue</h3>
      <input type="text" id="catQ" class="mt-6" placeholder="Chercher (2 lettres min.)" value="${esc(S.catQ || '')}">
      <div class="chips my-6">${[['tous', 'Tout'], ...Object.entries(CATS_OBJETS)].map(([k, l]) => `<button class="chip ${catF === k ? 'on' : ''}" data-act="catF" data-v="${k}">${l}</button>`).join('')}</div>
      ${liste.map((x, i) => ligneObjet(x, i, 'cat')).join('') || '<p class="muted small m-0">Tape un nom ou choisis une catégorie.</p>'}
      <p class="small m-6-0"><a href="${OBJETS.liens.magiques}" target="_blank" rel="noopener">Objets magiques (AideDD) ↗</a> · <a href="${OBJETS.liens.herbes}" target="_blank" rel="noopener">Herbes (AideDD) ↗</a></p>
    </div>`;
}

export function listeCatalogueFiltre() {
  const q = (S.catQ || '').toLowerCase(); const catF = S.catF || 'tous';
  return q.length >= 2 || catF !== 'tous' ? catalogue().filter((x) => (catF === 'tous' || x.cat === catF) && (!q || x.nom.toLowerCase().includes(q))).slice(0, 60) : [];
}

export function donnerObjet(catId, x, qte = 1) {
  const c = S.cats.find((y) => y.id === catId); if (!c) return;
  if (x.cat === 'pieces') {
    const b = { chat: 0, ulthar: 0, ...(c.bourse || {}) }; b.chat += qte; c.bourse = b; render();
    store.updateCat(c.id, { 'bourse.chat': op.inc(qte) }).catch((e) => { console.error(e); toast('Échec.'); });
    toast(`${qte} po → ${c.nom}`); return;
  }
  const empile = x.cat === 'herbe' || x.cat === 'equipement';
  const ex = empile && (c.inventaire || []).find((i) => i.nom === x.nom && !i.ulthar);
  // Objet déjà présent (herbes, équipement) : on augmente sa quantité ; sinon ajout atomique à la liste
  if (ex) saveInventaire(catId, (inv) => { const e = inv.find((i) => i.id === ex.id); if (e) e.qte = (Number(e.qte) || 1) + qte; });
  else ajouterInventaire(catId, { id: uid(), nom: x.nom, qte, ajuste: !!x.ajuste, note: x.cat === 'quete' || x.cat === 'lettre' || x.cat === 'custom' ? (x.note || '') : noteObjet(x), cat: x.cat, rarete: x.rarete || null, ...(x.texte ? { texte: x.texte } : {}), ...(x.sort ? { sort: x.sort, note: x.note || '' } : {}) });
  toast(`${x.nom} → ${c.nom}`);
}

export function lireSeForm() {
  const g = (i) => document.getElementById(i);
  if (!g('seTitre') || !S.seDraft) return;
  Object.assign(S.seDraft, { titre: g('seTitre').value, monde: g('seMonde').value, date: g('seDate').value, statut: g('seStatut').value, noteMission: g('seNote').value });
}

export async function majRencontre(id, fn) {
  const r = S.rencontres.find((x) => x.id === id); if (!r) return;
  const data = clone(r); delete data.id; data.monstres = data.monstres || [];
  fn(data);
  Object.assign(r, data); render();
  try { await store.setDocument('rencontres', id, data); } catch (e) { console.error(e); toast("Échec de l'enregistrement"); }
}

Object.assign(actions, {
  // ── séances ──
  seNew() { S.editSeance = 'new'; S.seDraft = { participants: [...lirePresents()].filter((id) => S.cats.some((c) => c.id === id)), rencontres: [] }; render(); },
  seEdit(t) { S.editSeance = t.dataset.e; S.seDraft = clone(S.seances.find((x) => x.id === t.dataset.e) || {}); render(); },
  seCancel() { S.editSeance = null; S.seDraft = null; render(); },
  seTogglePart(t) { lireSeForm(); const l = new Set(S.seDraft.participants || []); if (l.has(t.dataset.v)) l.delete(t.dataset.v); else l.add(t.dataset.v); S.seDraft.participants = [...l]; render(); },
  seToggleRen(t) { lireSeForm(); const l = new Set(S.seDraft.rencontres || []); if (l.has(t.dataset.v)) l.delete(t.dataset.v); else l.add(t.dataset.v); S.seDraft.rencontres = [...l]; render(); },
  async seSave() {
    lireSeForm();
    const d = S.seDraft;
    if (!d.titre?.trim()) return toast('Donne un titre à la séance.');
    const data = { titre: d.titre.trim(), monde: d.monde || '', date: d.date || '', statut: d.statut || 'prevue', noteMission: d.noteMission || '',
      participants: d.participants || [], rencontres: d.rencontres || [],
      joueurs: [...new Set(catsDe(d.participants).map((c) => c.ownerUid))] };
    const id = S.editSeance === 'new' ? null : S.editSeance;
    S.editSeance = null; S.seDraft = null;
    try { await store.setDocument('seances', id, data); toast('Séance enregistrée.'); } catch (e) { console.error(e); toast("Échec de l'enregistrement"); }
    render();
  },
  seAskDel(t) { lireSeForm(); S.confirm = `se-${t.dataset.e}`; render(); },
  async seDel(t) { S.confirm = null; S.editSeance = null; await store.removeDocument('seances', t.dataset.e); render(); },
  seSoir(t) {
    const se = S.seances.find((x) => x.id === t.dataset.e); if (!se) return;
    ecrirePresents(new Set(se.participants || [])); S.tableFilter = 'presents'; S.groupeSrc = 'soir';
    toast('Participants marqués présents ce soir.'); render();
  },
  // ── rencontres ──
  cptGrpAjout(t) {
    const g = (i) => document.getElementById(`${i}-${t.dataset.e}`);
    const nom = g('cgNom').value.trim(); if (!nom) return toast('Donne un nom au compteur.');
    const c = { nom, max: Math.max(1, Number(g('cgMax').value) || 1), chance: Math.max(0, Math.min(100, Number(g('cgChance').value) || 0)), lie: g('cgLie').value || null, visible: g('cgVisible').checked, effet: g('cgEffet').value.trim() };
    majRencontre(t.dataset.e, (r) => { r.compteurs = [...(r.compteurs || []), c]; });
  },
  cptGrpSuppr(t) { majRencontre(t.dataset.e, (r) => { r.compteurs.splice(Number(t.dataset.i), 1); }); },
  dosSel(t) { document.querySelector('.deroulant')?.removeAttribute('open'); S.dossier = t.dataset.v; S.editDossier = null; S.editRencontreNom = null; S.renObj = null; render(); },
  async dosNew() {
    const nom = document.getElementById('dosNouveau')?.value.trim(); if (!nom) return toast('Donne un nom au groupe.');
    if (dossiers().includes(nom)) { S.dossier = nom; render(); return toast('Ce groupe existe déjà.'); }
    document.getElementById('dosNouveau').value = '';
    document.querySelector('.deroulant')?.removeAttribute('open');
    const id = await store.setDocument('rencontres', null, { dossier: nom, nom: 'Combat 1', monstres: [] });
    montrerGroupe(id, nom); render();
  },
  dosNomEdit() { S.editDossier = S.dossier; render(); document.getElementById('dosNom')?.select(); },
  async dosNomSave() {
    const nom = document.getElementById('dosNom').value.trim(); const ancien = S.dossier; S.editDossier = null;
    if (!nom || nom === ancien) return render();
    const l = groupesDe(ancien).map((r) => [r.id, nomGroupe(r)]);
    S.dossier = nom;
    for (const [id, court] of l) await majRencontre(id, (r) => { r.dossier = nom; r.nom = court; });
  },
  dosAskDel() { S.confirm = 'dos'; render(); },
  async dosDel() {
    S.confirm = null;
    const l = groupesDe(S.dossier);
    S.dossier = null;
    for (const r of l) await store.removeDocument('rencontres', r.id);
    toast(`Groupe supprimé (${l.length} combat${l.length > 1 ? 's' : ''}).`);
    render();
  },
  // Déplace un combat d'un cran dans son groupe ; seuls les combats dont la place change sont enregistrés
  async renOrdre(t) {
    const r = S.rencontres.find((x) => x.id === t.dataset.e); if (!r) return;
    const l = groupesDe(dossierDe(r));
    const i = l.indexOf(r); const j = i + Number(t.dataset.v);
    if (j < 0 || j >= l.length) return;
    [l[i], l[j]] = [l[j], l[i]];
    for (const [k, g] of l.entries()) if (g.ordre !== k) await majRencontre(g.id, (x) => { x.ordre = k; });
  },
  async renNew() {
    const dossier = S.dossier || 'Divers';
    const id = await store.setDocument('rencontres', null, { dossier, nom: `Combat ${groupesDe(dossier).length + 1}`, ordre: groupesDe(dossier).length, monstres: [] });
    montrerGroupe(id, dossier); render();
  },
  renMonstreAjout(t) {
    const champ = document.getElementById(`renAjout-${t.dataset.e}`);
    const nom = champ?.value.trim(); if (!nom) return;
    const m = S.bestiaire.find((x) => x.nom.toLowerCase() === nom.toLowerCase()); if (!m) return toast('Monstre introuvable : choisis-le dans la liste.');
    const n = Math.max(1, Math.min(50, Number(document.getElementById(`renAjoutNb-${t.dataset.e}`).value) || 1));
    champ.value = '';
    majRencontre(t.dataset.e, (r) => {
      const ex = r.monstres.find((x) => x.mid === m.id && fpVal(x.fp) === fpVal(m.fp) && !(x.e || 0) && (!x.camp || x.camp === 'ennemi'));
      if (ex) ex.nombre = (Number(ex.nombre) || 1) + n; else r.monstres.push({ mid: m.id, nom: m.nom, fp: m.fp, e: 0, nombre: n });
    });
  },
  async osImport() {
    const o = (S.oneshots || []).find((x) => x.id === document.getElementById('osImport')?.value);
    if (!o) return toast('Choisis un one-shot.');
    let n = 0;
    for (const r of o.rencontres) {
      if (groupesDe(o.titre).some((x) => nomGroupe(x) === r.nom)) continue;
      const monstres = r.monstres.filter((x) => monstre(x.mid)).map((x) => ({ mid: x.mid, nom: monstre(x.mid).nom, fp: x.fp || monstre(x.mid).fp, e: 0, nombre: x.nombre }));
      await store.setDocument('rencontres', null, { dossier: o.titre, nom: r.nom, monstres, butin: r.butin || [], compteurs: r.compteur ? [r.compteur] : [], oneshot: o.id });
      n++;
    }
    document.querySelector('.deroulant')?.removeAttribute('open'); S.dossier = o.titre; S.dosQ = ''; render();
    toast(n ? `« ${o.titre} » : ${n} combat${n > 1 ? 's' : ''} importé${n > 1 ? 's' : ''}.` : 'Déjà importé.');
  },
  renObjNew(t) { S.renObj = { renId: t.dataset.e, i: null, cat: t.dataset.v }; render(); document.getElementById('roNom')?.focus(); },
  renObjEdit(t) { S.renObj = { renId: t.dataset.e, i: Number(t.dataset.i) }; render(); },
  renObjAnnule() { S.renObj = null; render(); },
  renObjSave(t) {
    const g = (i) => document.getElementById(i);
    const nom = g('roNom').value.trim(); if (!nom) return toast("Donne un nom à l'objet.");
    const x = { cat: g('roCat').value, nom, note: g('roNote').value.trim(), texte: g('roTexte').value.trim(), qte: 1 };
    const i = t.dataset.i === '' ? null : Number(t.dataset.i);
    S.renObj = null;
    majRencontre(t.dataset.e, (r) => { r.butin = r.butin || []; if (i == null) r.butin.push(x); else r.butin[i] = { ...r.butin[i], ...x }; });
  },
  renObjDel(t) { majRencontre(t.dataset.e, (r) => { (r.butin || []).splice(Number(t.dataset.i), 1); }); },
  renObjCatalogue(t) {
    const el = document.getElementById(`roCatalogue-${t.dataset.e}`); const nom = el?.value.trim(); if (!nom) return;
    const ref = catalogue().find((x) => x.nom === nom);
    const x = ref ? { cat: ref.cat, nom: ref.nom, info: ref.info, note: ref.note || '', rarete: ref.rarete || null, harmo: ref.harmo || false, qte: 1 } : { cat: 'custom', nom, note: '', qte: 1 };
    majRencontre(t.dataset.e, (r) => { r.butin ??= []; r.butin.push(x); });
  },
  renObjTirer(t) {
    const fp = Number(t.dataset.fp) || 1;
    const l = genererButin({ fp, magiques: 1, courants: 1, herbes: 0, lieu: '', pieces: true });
    majRencontre(t.dataset.e, (r) => { r.butin ??= []; r.butin.push(...l.map((x) => ({ ...x }))); });
  },
  renObjDonner(t) {
    const r = S.rencontres.find((x) => x.id === t.dataset.e); const x = r?.butin?.[Number(t.dataset.i)]; if (!x) return;
    const cible = document.getElementById(`renA-${r.id}`)?.value; if (!cible) return;
    donnerObjet(cible, x, x.qte || 1);
  },
  renObjTout(t) {
    const r = S.rencontres.find((x) => x.id === t.dataset.e); if (!r?.butin?.length) return;
    const cible = document.getElementById(`renA-${r.id}`)?.value; if (!cible) return;
    for (const x of r.butin) donnerObjet(cible, x, x.qte || 1);
  },
  renSel(t) { S.combatSel = t.dataset.e; S.editRencontreNom = null; S.confirm = null; render(); },
  renNomEdit(t) { S.editRencontreNom = t.dataset.e; render(); document.getElementById('renNom')?.select(); },
  renNomAnnule() { S.editRencontreNom = null; render(); },
  renNomSave(t) { const nom = document.getElementById('renNom')?.value.trim() || 'Combat'; S.editRencontreNom = null; majRencontre(t.dataset.e, (r) => { r.dossier = dossierDe(r); r.nom = nom; }); },
  renNb(t) {
    majRencontre(t.dataset.e, (r) => {
      const x = r.monstres[Number(t.dataset.i)]; if (!x) return;
      x.nombre = (Number(x.nombre) || 1) + Number(t.dataset.v);
      if (x.nombre <= 0) r.monstres.splice(Number(t.dataset.i), 1);
    });
  },
  renAjuster(t) {
    const fg = fpGroupe(groupeActif().cats); if (fg == null) return;
    majRencontre(t.dataset.e, (r) => {
      // On décale tous les monstres du même nombre de crans dans leur table, pour approcher le FP du groupe.
      const tables = r.monstres.map((x) => monstre(x.mid)?.echelles?.[x.e || 0]?.lignes || []);
      const refIdx = r.monstres.map((_x, i) => Math.max(0, tables[i].findIndex((l) => l.ref)));
      let best = null;
      for (let d = -12; d <= 12; d++) {
        const essai = r.monstres.map((_x, i) => { const l = tables[i]; return l.length ? l[Math.min(l.length - 1, Math.max(0, refIdx[i] + d))] : null; });
        const px = essai.reduce((a, l, i) => a + (l ? l.px : pxDeFp(fpVal(r.monstres[i].fp))) * (Number(r.monstres[i].nombre) || 1), 0);
        const ecart = Math.abs(fpEquivalent(px) - fg);
        if (!best || ecart < best.ecart - 1e-9) best = { ecart, essai };
      }
      best.essai.forEach((l, i) => { if (l) r.monstres[i].fp = l.fp; });
    });
    toast(`FP ajustés vers le FP du groupe (${fpTxt(fg)}).`);
  },
  async renDup(t) {
    const r = S.rencontres.find((x) => x.id === t.dataset.e); if (!r) return;
    const { id, ...data } = clone(r); data.dossier = dossierDe(r); data.nom = `${nomGroupe(r)} (copie)`;
    montrerGroupe(await store.setDocument('rencontres', null, data), data.dossier); render();
  },
  renAskDel(t) { S.confirm = `ren-${t.dataset.e}`; render(); },
  async renDel(t) { S.confirm = null; await store.removeDocument('rencontres', t.dataset.e); },
  // ── bestiaire ──
  bestCat(t) { S.bestCat = t.dataset.v; render(); },
  monstreSel(t) { S.monstreSel = t.dataset.v; S.monstreEch = 0; S.monstreFp = null; render(); document.querySelector('.monstre-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
  monstreClose() { S.monstreSel = null; render(); },
  monstreEch(t) { S.monstreEch = Number(t.dataset.v); S.monstreFp = null; render(); },
  monstreFpGroupe() {
    const fg = fpGroupe(groupeActif().cats); const m = monstre(S.monstreSel); if (fg == null || !m) return;
    const l = m.echelles?.[S.monstreEch || 0]?.lignes || [];
    const proche = l.reduce((a, b) => (Math.abs(fpVal(b.fp) - fg) < Math.abs(fpVal(a.fp) - fg) ? b : a), l[0]);
    S.monstreFp = proche?.fp; render();
  },
  async monstreAjout() {
    const m = monstre(S.monstreSel); if (!m) return;
    const e = S.monstreEch || 0;
    const fp = S.monstreFp ?? m.fp;
    let rid = document.getElementById('ajoutRen').value;
    const dossier = S.dossier || 'Divers';
    const nomNouveau = `Groupe ${groupesDe(dossier).length + 1}`;
    if (rid === '__new') rid = await store.setDocument('rencontres', null, { dossier, nom: nomNouveau, monstres: [] });
    const r = S.rencontres.find((x) => x.id === rid) || { dossier, nom: nomNouveau, monstres: [] };
    const data = clone(r); delete data.id;
    const ex = data.monstres.find((x) => x.mid === m.id && fpVal(x.fp) === fpVal(fp) && (x.e || 0) === e);
    if (ex) ex.nombre = (Number(ex.nombre) || 1) + 1; else data.monstres.push({ mid: m.id, nom: m.nom, fp, e, nombre: 1 });
    await store.setDocument('rencontres', rid, data);
    montrerGroupe(rid, dossierDe(data));
    toast(`${m.nom} (FP ${fp}) ajouté à « ${nomGroupe(data)} » (${dossierDe(data)}).`);
  },
  finOneShot(t) { S.finOneShot = t.dataset.v === '1'; render(); },
  async finOneShotOk() {
    const vis = document.getElementById('fosMonde').value; const res = document.getElementById('fosRes').value;
    S.finOneShot = false;
    for (const w of mondes()) {
      if (w.id === vis) {
        await majMonde(w.id, (d) => { d.depuis = 0; d.visites += 1; d.fissures += res === 'reussite' ? -1 : res === 'echec' ? 1 : 0; },
          `one-shot ${res === 'reussite' ? 'réussi (−1 Fissure)' : res === 'echec' ? 'échoué (+1 Fissure)' : 'terminé'}`);
      } else {
        const derive = w.depuis + 1 >= 3;
        await majMonde(w.id, (d) => { d.depuis = derive ? 0 : d.depuis + 1; if (derive) d.fissures += 1; }, derive ? 'non visité depuis 3 one-shots : +1 Fissure' : '');
        if (derive) toast(`${w.nom} : non visité depuis 3 one-shots → +1 Fissure.`);
      }
    }
    toast('Fin de one-shot enregistrée.');
  },
  mondeStep(t) {
    const k = t.dataset.k; const v = Number(t.dataset.v);
    majMonde(t.dataset.w, (d) => { d[k] += v; }, `${v > 0 ? '+' : '−'}1 ${k === 'fissures' ? 'Fissure' : 'Rumeur'}`);
  },
  mondeTag(t) {
    const m = t.dataset.m; const w = mondes().find((x) => x.id === t.dataset.w); if (!w) return;
    const on = monstresDuMonde(w).includes(m);
    majMonde(w.id, (d) => {
      if (on) { d.ajoutes = d.ajoutes.filter((x) => x !== m); if (w.monstres.includes(m) && !d.retires.includes(m)) d.retires.push(m); }
      else { d.retires = d.retires.filter((x) => x !== m); if (!w.monstres.includes(m) && !d.ajoutes.includes(m)) d.ajoutes.push(m); }
    });
  },
  mondeAjout(t) {
    const el = document.getElementById(`mondeAjout-${t.dataset.w}`); const nom = el?.value.trim(); if (!nom) return;
    const m = S.bestiaire.find((x) => x.nom.toLowerCase() === nom.toLowerCase()); if (!m) return toast('Monstre introuvable dans le bestiaire.');
    const w = mondes().find((x) => x.id === t.dataset.w); if (w && monstresDuMonde(w).includes(m.id)) return toast('Déjà dans ce Monde.');
    t.dataset.m = m.id; actions.mondeTag(t);
  },
  mondeNotes(t) { const v = document.getElementById(`mondeNotes-${t.dataset.w}`)?.value || ''; majMonde(t.dataset.w, (d) => { d.notes = v; }); toast('Notes enregistrées.'); },
  async mondeGenerer(t) {
    const w = mondes().find((x) => x.id === t.dataset.w); if (!w) return;
    const g = S.genMonde?.[w.id] || {}; const fg = fpGroupe(groupeActif().cats); if (fg == null) return toast('Choisis un groupe.');
    const r = genererRencontreMonde(w, g.lieu || '', g.diff || 'equilibree', fg);
    if (!r) return toast('Aucun monstre pour ce lieu.');
    const nomDiff = { facile: 'facile', equilibree: 'équilibrée', difficile: 'difficile', mortelle: 'mortelle' }[g.diff || 'equilibree'];
    const data = { dossier: w.nom, nom: `${g.lieu || 'Rencontre'} (${nomDiff})`, monstres: r.lot.map(({ px, ...x }) => x), monde: w.id };
    montrerGroupe(await store.setDocument('rencontres', null, data), w.nom);
    toast(`Groupe créé : ${r.lot.map((x) => `${x.nombre} ${x.nom}`).join(', ')} (FP éq. ${fpTxt(Math.round(r.eq * 4) / 4)}).`);
    S.panelTab = 'combat'; render();
  },
  // butin
  genButin() {
    const g = (i) => document.getElementById(i);
    const p = { fp: Number(g('bFp').value) || 0, magiques: Number(g('bMag').value) || 0, courants: Number(g('bCour').value) || 0, herbes: Number(g('bHerb').value) || 0, lieu: g('bLieu').value, pieces: g('bPieces').checked };
    S.butinParams = p; S.butin = genererButin(p); render();
  },
  donner(t) {
    const cible = document.getElementById('donnerA')?.value; if (!cible) return;
    const l = t.dataset.src === 'butin' ? S.butin : listeCatalogueFiltre();
    const x = l?.[Number(t.dataset.i)]; if (!x) return;
    donnerObjet(cible, x, x.qte || 1);
    if (t.dataset.src === 'butin') { S.butin.splice(Number(t.dataset.i), 1); render(); }
  },
  donnerCustom() {
    const g = (i) => document.getElementById(i);
    const nom = g('cNom').value.trim(); if (!nom) return toast("Donne un nom à l'objet.");
    const cible = g('donnerA')?.value; if (!cible) return;
    donnerObjet(cible, { cat: g('cType')?.value || 'custom', nom, note: g('cNote').value.trim(), texte: g('cTexte')?.value.trim() || '', ajuste: g('cAjuste').checked }, Math.max(1, Number(g('cQte').value) || 1));
    g('cNom').value = ''; g('cNote').value = ''; if (g('cTexte')) g('cTexte').value = '';
  },
  catF(t) { S.catF = t.dataset.v; render(); },
});

Object.assign(changeActions, {
  renDossier(el) {
    const d = el.value; S.dossier = d; S.combatSel = el.dataset.e;
    majRencontre(el.dataset.e, (r) => { r.nom = nomGroupe(r); r.dossier = d; });
  },
  genSet(el) { S.genMonde = S.genMonde || {}; S.genMonde[el.dataset.w] = { ...(S.genMonde[el.dataset.w] || {}), [el.dataset.k]: el.value }; },
  renParch(el) {
    const p = parcheminDe(el.value); if (!p) return toast('Sort introuvable : choisis-le dans la liste.');
    majRencontre(el.dataset.e, (r) => { const x = r.butin[Number(el.dataset.i)]; if (x) { Object.assign(x, p); x.info = p.note; } });
  },
  renCamp(el) { majRencontre(el.dataset.e, (r) => { const x = r.monstres[Number(el.dataset.i)]; if (!x) return; if (el.value === 'ennemi') delete x.camp; else x.camp = el.value; }); },
  renFp(el) { majRencontre(el.dataset.e, (r) => { const x = r.monstres[Number(el.dataset.i)]; if (x) x.fp = el.value; }); },
});

inputActions.monstreFp = (el) => {
  const m = monstre(S.monstreSel); const l = m?.echelles?.[S.monstreEch || 0]?.lignes || [];
  S.monstreFp = l[Number(el.value)]?.fp; render();
  document.querySelector('[data-act-input="monstreFp"]')?.focus();
};
brancherCapacites({ groupe: majRencontre });

inputActions.dosQ = (el) => { S.dosQ = el.value; const box = document.getElementById('dosListe'); if (box) box.innerHTML = listeDossiers(); };
inputActions.catQ = (el) => { S.catQ = el.value; renderGardeFocus(el); };
inputActions.bestQ = (el) => { S.bestQ = el.value; renderGardeFocus(el); };
