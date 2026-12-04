// Glossaire : sorts, dons, manifestations, manœuvres et objets.
import { DONS, MANIFESTATIONS, MANOEUVRES, OBJETS, RARETES, SORTS, TYPES_ARMURE } from './data.js';
import {
  actions, badgeSource, changeActions, chargerDescSorts, CLASSES_SORTS, descHtml, esc, inputActions, nomCl, plat,
  render, S, shell,
} from './ui.js';

export const GLO_CATS = [['magiques', 'Objets magiques'], ['armes', 'Armes'], ['armures', 'Armures'], ['equipement', 'Équipement'], ['outils', 'Outils'], ['herbes', 'Herbes'], ['campagne', 'Campagne']];

export function gloSortsRes() {
  const q = plat(S.gloQ); const cls = S.gloCls || ''; const niv = S.gloNiv ?? 'tous'; const src = S.gloSrc || '';
  const l = SORTS.filter((y) => (!cls || y.classes.includes(cls)) && (niv === 'tous' || y.niv === Number(niv)) && (!src || (y.source || '').startsWith(src))
    && (!q || plat(y.nom).includes(q) || plat(y.vo).includes(q))).sort((a, b) => a.niv - b.niv || a.nom.localeCompare(b.nom));
  if (!l.length) return '<p class="muted small">Aucun sort ne correspond.</p>';
  return `<p class="muted small m-0-5">${l.length} sort${l.length > 1 ? 's' : ''}</p>` + l.slice(0, 80).map((y) => `
    <details class="acc glo-item"><summary><span class="grow"><b>${esc(y.nom)}</b>${badgeSource(y.source)}${y.conc ? ' <span class="badge muted">C</span>' : ''}${y.rituel ? ' <span class="badge muted">R</span>' : ''}
      <br><span class="muted small">${y.niv ? `Niveau ${y.niv}` : 'Tour de magie'} · ${esc(y.ecole)} · ${y.classes.map(nomCl).join(', ') || 'MD seulement'}</span></span></summary>
      <div><p class="small m-0-3">${[['Incantation', y.temps], ['Portée', y.portee], ['Composantes', y.comp], ['Durée', y.duree]].filter(([, v]) => v).map(([k, v]) => `<span class="muted">${k} :</span> ${esc(v)}`).join(' · ')}${y.vo ? ` · <span class="muted">VO :</span> ${esc(y.vo)}` : ''}</p>
      ${descHtml(y.nom, y.source)}${y.lien ? `<p class="small m-4-0"><a href="${esc(y.lien)}" target="_blank" rel="noopener">Fiche AideDD ↗</a></p>` : ''}</div></details>`).join('')
    + (l.length > 80 ? `<p class="muted small">… et ${l.length - 80} autres : affine la recherche.</p>` : '');
}

export function gloOptionsRes() {
  const q = plat(S.gloQ); const tab = S.gloTab; const cat = S.gloOptCat || ''; const src = S.gloSrc || '';
  const base = tab === 'dons' ? DONS : tab === 'manifs' ? MANIFESTATIONS : MANOEUVRES;
  const l = base.filter((x) => (!cat || x.cat === cat) && (!src || (src === '2014' ? /2014/.test(x.source) : !/2014/.test(x.source)))
    && (!q || plat(x.nom).includes(q) || plat(x.vo).includes(q) || plat(x.prereq).includes(q)));
  if (!l.length) return '<p class="muted small">Aucun résultat.</p>';
  return `<p class="muted small m-0-4">${l.length} résultat${l.length > 1 ? 's' : ''} · touche un nom pour le résumé ; ↗ ouvre le texte officiel.</p>${l.map((x) => `
    <div class="inv-row"><details class="grow pick-det"><summary><b>${esc(x.nom)}</b>${badgeSource(x.source)}${x.rep ? ' <span class="badge muted">répétable</span>' : ''}
      <br><span class="muted small">${[x.cat, x.vo, x.prereq ? `Prérequis : ${x.prereq}` : '', x.source].filter(Boolean).map(esc).join(' · ')}</span></summary>
      ${x.desc ? `<p class="small sort-desc m-4-0">${esc(x.desc)}</p>` : ''}</details>
      ${x.lien ? `<a class="btn ghost sm" href="${esc(x.lien)}" target="_blank" rel="noopener" title="Texte complet">↗</a>` : ''}</div>`).join('')}`;
}

export function gloObjetsRes() {
  const md = !!S.user?.isMD; const q = plat(S.gloQ); const cat = S.gloCat || 'magiques'; const rar = S.gloRar || '';
  const prix = (x) => (md && x.prix ? ` · <span class="gold">${esc(x.prix)}</span>` : '');
  const poids = (x) => (x.poids ? ` · ${String(x.poids).replace('.', ',')} kg` : '');
  const lignes = {
    magiques: (x) => [`${esc(x.type)} · <b>${esc(x.rarete)}</b>${x.harmonisation ? ' · harmonisation' : ''}${prix(x)}`, x.resume],
    campagne: (x) => [`${esc(x.type)} · <b>${esc(x.rarete || '')}</b>${x.ajuste ? ' · ✦ ajusté' : ''}`, x.resume],
    armes: (x) => [`${esc(x.categorie)} · ${esc(x.des)} ${esc((x.type || '').toLowerCase())}${poids(x)}${prix(x)}`, x.proprietes],
    armures: (x) => [`${esc(TYPES_ARMURE[x.type]?.nom || x.type)} · CA ${esc(x.ca)}${x.force && x.force !== '—' ? ` · For ${esc(x.force)}` : ''}${x.discretion && x.discretion !== '—' ? ` · Discrétion : ${esc(x.discretion)}` : ''}${poids(x)}${prix(x)}`, ''],
    equipement: (x) => [`Équipement${poids(x)}${prix(x)}`, x.note],
    outils: (x) => [`Outil${poids(x)}${prix(x)}`, x.note],
    herbes: (x) => [`${esc(x.type || '')} · ${esc(x.preparation || '')} · ${esc(x.lieu || '')}${prix(x)}`, ''],
  };
  const l = (OBJETS[cat] || []).filter((x) => (!q || plat(x.nom).includes(q)) && (!rar || x.rarete === rar)).sort((a, b) => a.nom.localeCompare(b.nom));
  if (!l.length) return '<p class="muted small">Aucun objet ne correspond.</p>';
  return `<p class="muted small m-0-5">${l.length} objet${l.length > 1 ? 's' : ''}</p><div class="card">` + l.slice(0, 120).map((x) => {
    const [info, note] = lignes[cat](x);
    return `<div class="inv-row"><span class="grow"><b>${esc(x.nom)}</b><br><span class="small">${info}</span>${note ? `<br><span class="muted small">${esc(note)}</span>` : ''}</span></div>`;
  }).join('') + '</div>' + (l.length > 120 ? `<p class="muted small">… et ${l.length - 120} autres : affine la recherche.</p>` : '')
    + (OBJETS.liens?.[cat] ? `<p class="small"><a href="${esc(OBJETS.liens[cat])}" target="_blank" rel="noopener">Descriptions complètes sur AideDD ↗</a></p>` : '');
}

export function viewGlossaire() {
  chargerDescSorts();
  const tab = S.gloTab || 'sorts';
  const opt = ['dons', 'manifs', 'manoeuvres'].includes(tab);
  const srcChips = `<div class="chips mt-5">${[['', 'Toutes sources'], ['2024', '2024'], ['2014', '2014']].map(([k, n]) => `<button class="chip ${(S.gloSrc || '') === k ? 'on' : ''}" data-act="gloChip" data-k="gloSrc" data-v="${k}">${n}</button>`).join('')}</div>`;
  const filtres = opt ? (tab === 'dons' ? `<div class="chips mt-5">${[['', 'Tous'], ['Origine', 'Origine'], ['Général', 'Généraux'], ['Style de combat', 'Style de combat'], ['Faveur épique', 'Faveur épique']].map(([k, n]) => `<button class="chip ${(S.gloOptCat || '') === k ? 'on' : ''}" data-act="gloChip" data-k="gloOptCat" data-v="${k}">${n}</button>`).join('')}</div>` : '') + srcChips
    : tab === 'sorts' ? `
    <div class="row nowrap mt-5">
      <select class="grow" data-act-change="gloSet" data-k="gloCls"><option value="">Toutes les classes</option>${CLASSES_SORTS.map((k) => `<option value="${k}" ${S.gloCls === k ? 'selected' : ''}>${esc(nomCl(k))}</option>`).join('')}</select>
      <select class="w-120" data-act-change="gloSet" data-k="gloNiv"><option value="tous">Niveaux</option>${Array.from({ length: 10 }, (_, i) => `<option value="${i}" ${String(S.gloNiv) === String(i) ? 'selected' : ''}>${i ? `Niveau ${i}` : 'Tours'}</option>`).join('')}</select>
    </div>
    <div class="chips mt-5">${[['', 'Toutes sources'], ['Manuel', '2024'], ['Grimoire', 'Grimoire'], ['2014', '2014']].map(([k, n]) => `<button class="chip ${(S.gloSrc || '') === k ? 'on' : ''}" data-act="gloChip" data-k="gloSrc" data-v="${k}">${n}</button>`).join('')}</div>`
    : `
    <div class="chips mt-5">${GLO_CATS.map(([k, n]) => `<button class="chip ${(S.gloCat || 'magiques') === k ? 'on' : ''}" data-act="gloChip" data-k="gloCat" data-v="${k}">${n}</button>`).join('')}</div>
    ${['magiques', 'campagne'].includes(S.gloCat || 'magiques') ? `<div class="chips mt-4">${['', ...RARETES].map((r) => `<button class="chip ${(S.gloRar || '') === r ? 'on' : ''}" data-act="gloChip" data-k="gloRar" data-v="${r}">${r || 'Toutes raretés'}</button>`).join('')}</div>` : ''}`;
  const body = `
    <div class="sheet-tabs mt-4">${[['sorts', '✨ Sorts'], ['objets', '🎒 Objets'], ['dons', '🏅 Dons'], ['manifs', '👁 Manif.'], ['manoeuvres', '⚔ Manœuvres']].map(([k, n]) => `<button class="${tab === k ? 'on' : ''}" data-act="gloChip" data-k="gloTab" data-v="${k}">${n}</button>`).join('')}</div>
    <input type="search" id="gloQ" value="${esc(S.gloQ || '')}" placeholder="Rechercher ${tab === 'sorts' ? 'un sort (français ou anglais)' : opt ? 'par nom, VO ou prérequis' : 'un objet'}" autocomplete="off" class="mt-8">
    ${filtres}
    <div id="gloRes" class="mt-8">${tab === 'sorts' ? gloSortsRes() : opt ? gloOptionsRes() : gloObjetsRes()}</div>
    <p class="muted small mt-10">📜 Contenu sous licence : sorts, objets, dons, bestiaire et règles viennent du Manuel des joueurs, du Manuel des monstres, du Guide du maître, d'AideDD (SRD 5.1, CC-BY-4.0) et d'autres ouvrages possédés par le MD. Usage privé de la table : ne pas copier ni diffuser.</p>`;
  return shell({ title: 'Glossaire', body });
}

Object.assign(actions, {
  gloChip(t) { S[t.dataset.k] = t.dataset.v; if (t.dataset.k === 'gloTab') { S.gloQ = ''; S.gloSrc = ''; S.gloOptCat = ''; } if (t.dataset.k === 'gloCat') S.gloRar = ''; render(); },
});

Object.assign(changeActions, {
  gloSet(el) { S[el.dataset.k] = el.value; render(); },
});

inputActions.gloQ = (el) => {
  S.gloQ = el.value; const box = document.getElementById('gloRes');
  if (box) box.innerHTML = (S.gloTab || 'sorts') === 'sorts' ? gloSortsRes() : ['dons', 'manifs', 'manoeuvres'].includes(S.gloTab) ? gloOptionsRes() : gloObjetsRes();
};
