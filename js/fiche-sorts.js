// Fiche : onglet Sorts (points de magie, liste par niveau, ajout depuis la liste de la classe, lancer).
import { store } from './store.js';
import {
  AIDEDD_SORTS, CARACS, caracSortsDe, COUT_PM, fmtMod, listeClasseDe, NOMS_LANCEUR, pmDe, SORTS, sortsStats, typeLanceur,
} from './data.js';
import {
  actions, ajTags, badgeSource, changeActions, chargerDescSorts, CLASSES_SORTS, descHtml, esc, gear, inputActions,
  nomCl, NOMS_NIV, patchRes, plat, render, S, saveListe, toast, uid,
} from './ui.js';

export function resultatsSorts(c) {
  const p = S.sortPick || {};
  const md = !!S.user?.isMD;
  const { nivMax } = pmDe(c);
  const cls = md ? (p.cls ?? listeClasseDe(c)) : listeClasseDe(c);
  const q = plat(p.q);
  const niv = p.niv ?? 'tous';
  const connus = new Set((c.sorts || []).map((x) => x.nom));
  const l = SORTS.filter((y) => (!cls || y.classes.includes(cls)) && (md || y.niv <= nivMax) && (niv === 'tous' || y.niv === Number(niv))
    && (!q || plat(y.nom).includes(q) || plat(y.vo).includes(q)))
    .sort((a, b) => a.niv - b.niv || a.nom.localeCompare(b.nom));
  if (!l.length) return `<p class="muted small m-5-0">${cls && !SORTS.some((y) => y.classes.includes(cls)) ? `Pas de liste de sorts pour ${esc(nomCl(cls))} : seul le MD peut donner des sorts.` : 'Aucun sort ne correspond.'}</p>`;
  return l.slice(0, 60).map((y) => `
    <div class="pick-row">
      <details class="grow pick-det"><summary><b>${esc(y.nom)}</b>${badgeSource(y.source)}${y.conc ? ' <span class="badge muted">C</span>' : ''}${y.rituel ? ' <span class="badge muted">R</span>' : ''}
        <br><span class="muted small">${y.niv ? `Niv. ${y.niv}` : 'Tour'} · ${esc(y.ecole)} · ${esc(y.temps)} · ${esc(y.portee)}</span></summary>
        ${descHtml(y.nom, y.source)}${y.lien ? `<p class="small m-3-0"><a href="${esc(y.lien)}" target="_blank" rel="noopener">AideDD ↗</a></p>` : ''}</details>
      ${connus.has(y.nom) ? '<span class="muted small">✓ connu</span>' : `<button class="btn sm" data-act="sortAdd" data-id="${c.id}" data-s="${y.id}">＋</button>`}
    </div>`).join('') + (l.length > 60 ? `<p class="muted small m-5-0">… et ${l.length - 60} autres : affine la recherche.</p>` : '');
}

export function pageSorts(c, canEdit) {
  chargerDescSorts();
  const res = c.ressources || {};
  const carac = caracSortsDe(c);
  const ss = sortsStats(c);
  const md = !!S.user?.isMD;
  const { nl, max, nivMax } = pmDe(c);
  const used = Math.min(res.pm || 0, max);
  const pick = S.sortPick && S.sortPick.catId === c.id ? S.sortPick : null;
  const filtre = S.sortFiltre || 'tous';
  const sorts = (c.sorts || []).filter((x) => filtre === 'tous' || x.niv === 0 || x.prepare).sort((a, b) => a.niv - b.niv || a.nom.localeCompare(b.nom));
  const conc = res.conc;
  const clsListe = md ? (pick?.cls ?? listeClasseDe(c)) : listeClasseDe(c);

  const formPick = () => `
    <div class="inv-form sort-pick">
      <input type="search" id="sortQ" value="${esc(pick.q || '')}" placeholder="Rechercher un sort (nom français ou anglais)" autocomplete="off" data-id="${c.id}">
      <div class="row nowrap mt-5">
        ${md ? `<select class="grow" data-act-change="sortPickCls" title="Liste de classe">
          <option value="" ${clsListe === '' ? 'selected' : ''}>Toutes les classes</option>
          ${CLASSES_SORTS.map((k) => `<option value="${k}" ${clsListe === k ? 'selected' : ''}>${esc(nomCl(k))}</option>`).join('')}
        </select>` : ''}
        <select ${md ? 'style="width:130px"' : 'class="grow"'} data-act-change="sortPickNiv">
          <option value="tous">Tous niveaux</option>
          ${Array.from({ length: (md ? 9 : nivMax) + 1 }, (_, i) => `<option value="${i}" ${String(pick.niv) === String(i) ? 'selected' : ''}>${i ? `Niveau ${i}` : 'Tours de magie'}</option>`).join('')}
        </select>
      </div>
      <p class="muted small m-4-0">${md ? 'MD : tu peux donner n\'importe quel sort, de n\'importe quel niveau.' : `Liste ${clsListe ? `de ${esc(nomCl(clsListe))}` : ''}, jusqu'au niveau ${nivMax}.`}</p>
      <div id="sortResults" class="pick-list">${resultatsSorts(c)}</div>
      <div class="row end mt-6"><button class="btn ghost sm" data-act="sortPickClose">Fermer</button></div>
    </div>`;

  const ligneSort = (x) => {
    const lien = x.lien || SORTS.find((y) => y.nom === x.nom)?.lien;
    const peutLancer = canEdit && (x.niv === 0 ? x.conc : x.prepare);
    const niveaux = x.niv > 0 ? Array.from({ length: Math.max(0, nivMax - x.niv + 1) }, (_, i) => x.niv + i) : [];
    return `<details class="acc spell ${x.niv > 0 && !x.prepare ? 'non-prep' : ''}">
      <summary>
        <span class="grow"><b>${esc(x.nom)}</b>
          ${x.conc ? '<span class="badge muted" title="Concentration">C</span>' : ''}${x.rituel ? ' <span class="badge muted" title="Rituel">R</span>' : ''}
          ${badgeSource(SORTS.find((y) => y.nom === x.nom)?.source)}<br><span class="muted small">${[x.niv > 0 ? `${COUT_PM[x.niv] || 0} PM` : 'gratuit', x.ecole, x.temps, x.portee].filter(Boolean).map(esc).join(' · ')}</span></span>
        ${canEdit && x.niv > 0 ? `<button class="prep ${x.prepare ? 'on' : ''}" data-act="sortPrep" data-id="${c.id}" data-e="${x.id}" title="${x.prepare ? 'Préparé' : 'Non préparé'}">${x.prepare ? '★' : '☆'}</button>` : ''}
        ${peutLancer ? `<button class="btn sm" data-act="sortCast" data-id="${c.id}" data-e="${x.id}">Lancer</button>` : ''}
      </summary>
      <div>
        <p class="small muted m-0-4">${[x.comp && `Composantes : ${esc(x.comp)}`, x.duree && `Durée : ${esc(x.duree)}`].filter(Boolean).join(' · ')}</p>
        ${x.desc ? `<div class="prewrap small">${esc(x.desc)}</div>` : descHtml(x.nom, SORTS.find((y) => y.nom === x.nom)?.source)}
        ${lien ? `<p class="small m-4-0"><a href="${esc(lien)}" target="_blank" rel="noopener">Description complète (AideDD) ↗</a></p>` : ''}
        ${canEdit && niveaux.length > 1 ? `<label class="small row mt-5 gap-4 nowrap"><span class="muted">Lancer au niveau</span>
          <select id="up-${x.id}" style="width:auto">${niveaux.map((n) => `<option value="${n}">${n} (${COUT_PM[n]} PM)</option>`).join('')}</select></label>` : ''}
        ${canEdit ? `<div class="row end mt-5">${S.confirm === `sort-${x.id}`
          ? `<button class="btn ghost sm" data-act="sortAskDel" data-e="">Annuler</button><button class="btn danger sm" data-act="sortDel" data-id="${c.id}" data-e="${x.id}">Confirmer</button>`
          : `<button class="btn ghost sm" data-act="sortAskDel" data-e="${x.id}">Retirer</button>`}</div>` : ''}
      </div>
    </details>`;
  };

  const niveauxUtilises = [...new Set(sorts.map((x) => x.niv))].sort((a, b) => a - b);
  const pct = max ? Math.round(((max - used) / max) * 100) : 0;

  return `
    ${conc ? `<div class="note-md" style="margin-top:1rem;display:flex;align-items:center;gap:.6rem"><span class="grow">🌀 Concentration : <b>${esc(conc)}</b></span>${canEdit ? `<button class="btn sm" data-act="concStop" data-id="${c.id}">Arrêter</button>` : ''}</div>` : ''}

    <div class="section-title"><h3>Incantation</h3></div>
    <div class="kpis kpis-3">
      <div class="kpi"><div class="l">Caractéristique</div><div class="n">${canEdit ? `<select class="mini-select" data-act-change="caracSorts" data-id="${c.id}">${['int', 'sag', 'cha'].map((k) => `<option value="${k}" ${carac === k ? 'selected' : ''}>${CARACS.find((x) => x.id === k).court}</option>`).join('')}</select>` : CARACS.find((x) => x.id === carac).court}</div></div>
      <div class="kpi">${gear(c, 'ddSorts')}<div class="l">DD des sorts</div><div class="n">${ss.dd}</div>${ajTags(c, 'ddSorts')}</div>
      <div class="kpi">${gear(c, 'atkSorts')}<div class="l">Attaque de sort</div><div class="n">${fmtMod(ss.atk)}</div>${ajTags(c, 'atkSorts')}</div>
    </div>

    <div class="section-title"><h3>Points de magie</h3><a class="small" href="${AIDEDD_SORTS}" target="_blank" rel="noopener">Sorts 2024 ↗</a></div>
    <div class="card pm-card">
      <div class="row nowrap gap-8">
        <div class="grow">
          <div class="small"><b>${esc(NOMS_LANCEUR[typeLanceur(c)])}</b> · niveau de lanceur ${nl}</div>
          <div class="muted small">Sorts jusqu'au niveau <b>${nivMax}</b> ${gear(c, 'nivSort')} · tout revient au repos long</div>
          ${ajTags(c, 'pm')}${ajTags(c, 'nivSort')}
        </div>
        ${canEdit && max ? `<button class="btn sm ghost" data-act="pmStep" data-id="${c.id}" data-v="1" title="Dépenser 1 PM">−</button>` : ''}
        <div class="pm-n"><b>${max - used}</b><span class="muted small"> / ${max}</span>${gear(c, 'pm')}</div>
        ${canEdit && max ? `<button class="btn sm ghost" data-act="pmStep" data-id="${c.id}" data-v="-1" title="Récupérer 1 PM">＋</button>` : ''}
      </div>
      ${max ? `<div class="pm-bar"><span style="width:${pct}%"></span></div>` : `<p class="muted small m-5-0">Pas encore de points de magie (niveau de lanceur 0).</p>`}
      <p class="muted small m-5-0">Coût par niveau : ${Object.entries(COUT_PM).map(([n, v]) => `${n}→${v}`).join(' · ')}. Tours de magie gratuits.</p>
    </div>

    <div class="section-title"><h3>Sorts</h3>${canEdit && !pick ? `<button class="btn sm" data-act="sortPickOpen" data-id="${c.id}">＋ Sort</button>` : ''}</div>
    ${pick ? formPick() : ''}
    <div class="row mb-7">
      <div class="chips">${[['tous', 'Tous'], ['prep', 'Préparés']].map(([k, l]) => `<button class="chip ${filtre === k ? 'on' : ''}" data-act="sortFiltre" data-v="${k}">${l}</button>`).join('')}</div>
    </div>
    ${sorts.length ? niveauxUtilises.map((n) => `
      <div class="card spell-group">
        <div class="muted small spell-niv">${NOMS_NIV[n]}${n ? ` · ${COUT_PM[n]} PM` : ''}</div>
        ${sorts.filter((x) => x.niv === n).map(ligneSort).join('')}
      </div>`).join('') : `<div class="card muted small">${filtre === 'prep' ? 'Aucun sort préparé.' : 'Aucun sort. ＋ Sort pour choisir dans la liste de ta classe.'}</div>`}`;
}

inputActions.sortQ = (el) => {
  if (S.sortPick) S.sortPick.q = el.value;
  const c = S.cats.find((x) => x.id === el.dataset.id); const box = document.getElementById('sortResults');
  if (c && box) box.innerHTML = resultatsSorts(c);
};

Object.assign(actions, {
  sortFiltre(t) { S.sortFiltre = t.dataset.v; render(); },
  sortPickOpen(t) { S.sortPick = { catId: t.dataset.id, q: '', niv: 'tous' }; render(); document.getElementById('sortQ')?.focus(); },
  sortPickClose() { S.sortPick = null; render(); },
  sortAdd(t) {
    const y = SORTS.find((z) => z.id === t.dataset.s); if (!y) return;
    const x = { ref: y.id, nom: y.nom, lien: y.lien, niv: y.niv, ecole: y.ecole, temps: y.temps, portee: y.portee, comp: y.comp, duree: y.duree, conc: y.conc, rituel: y.rituel, prepare: true };
    saveListe(t.dataset.id, 'sorts', (l) => { if (!l.some((z) => z.nom === y.nom)) l.push({ id: uid(), ...x }); }, () => {});
    toast(`${y.nom} ajouté.`);
  },
  sortAskDel(t) { S.confirm = t.dataset.e ? `sort-${t.dataset.e}` : null; render(); },
  sortDel(t) { S.confirm = null; saveListe(t.dataset.id, 'sorts', (l) => { const i = l.findIndex((y) => y.id === t.dataset.e); if (i >= 0) l.splice(i, 1); }); },
  sortPrep(t) { saveListe(t.dataset.id, 'sorts', (l) => { const x = l.find((y) => y.id === t.dataset.e); if (x) x.prepare = !x.prepare; }); },
  sortCast(t) {
    const c = S.cats.find((x) => x.id === t.dataset.id); if (!c) return;
    const sp = (c.sorts || []).find((y) => y.id === t.dataset.e); if (!sp) return;
    const { max, nivMax } = pmDe(c);
    const n = sp.niv > 0 ? Number(document.getElementById(`up-${sp.id}`)?.value) || sp.niv : 0;
    if (n > nivMax) return toast(`Sort de niveau ${n} : hors de portée (niveau max ${nivMax}).`);
    const cout = n > 0 ? Number(COUT_PM[n]) || 0 : 0;
    const reste = max - Math.min(c.ressources?.pm || 0, max);
    if (cout > reste) return toast(`Pas assez de PM : ${cout} requis, ${reste} restants.`);
    patchRes(c.id, (r) => { r.pm = Math.min(max, r.pm || 0) + cout; if (sp.conc) r.conc = sp.nom; });
    toast(cout ? `${sp.nom} lancé (niv. ${n}) : −${cout} PM.` : `${sp.nom} lancé.`);
  },
  pmStep(t) {
    patchRes(t.dataset.id, (r, c) => { const { max } = pmDe(c); r.pm = Math.max(0, Math.min(max, Math.min(r.pm || 0, max) + Number(t.dataset.v))); });
  },
  concStop(t) { patchRes(t.dataset.id, (r) => { delete r.conc; }); },
});

Object.assign(changeActions, {
  sortPickCls(el) { if (S.sortPick) { S.sortPick.cls = el.value; render(); } },
  sortPickNiv(el) { if (S.sortPick) { S.sortPick.niv = el.value; render(); } },
  caracSorts(el) {
    const c = S.cats.find((x) => x.id === el.dataset.id); if (!c) return;
    c.caracSorts = el.value; render();
    store.updateCat(c.id, { caracSorts: el.value }).catch((e) => { console.error(e); toast('Échec.'); });
  },
});
