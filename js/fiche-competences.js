// Fiche : onglet Compétences (sauvegardes, compétences, capacités de classe, dons, traits félins, progression).
import { store } from './store.js';
import { boutonJet } from './jets.js';
import {
  aj, bm, bonusComp, bonusJds, CARACS, classe, COMPETENCES, DONS, fmtMod, MANIFESTATIONS, MANOEUVRES, niveauComp,
  origine, pmDe, race, reflexesFelins, resMax, sauvegardesDe, SOCLE, statsDe, traitsDe, usagesMax,
} from './data.js';
import {
  actions, AIDEDD_CLASSES, ajTags, changeActions, esc, formeBadge, gear, jauge, mdMode, patchRes, render, S, stepOuPip,
  toast,
} from './ui.js';

export const SOCLE_HORS_CAPACITES = ['Type de créature', 'Taille', 'Vitesse', 'Points de vie', 'Griffes']; // Griffes : arme naturelle (section Armes)

// Table de progression de la classe (repliée), niveau actuel surligné
export function tableProgression(c, surligne = Number(c.niveau) || 1) {
  const cl = classe(c.classe); const p = cl?.progression;
  if (!p) return '';
  const lignes = p.rows.map((r, i) => {
    const n = i + 1; const pm = pmDe({ ...c, niveau: n });
    return `<tr class="${n === surligne ? 'cur' : ''}"><td>${n}</td><td>${fmtMod(bm(n))}</td><td class="cap">${esc(r[0])}</td>${r.slice(1).map((v) => `<td>${esc(v)}</td>`).join('')}<td>${pm.max}</td><td>${pm.nivMax || '–'}</td></tr>`;
  }).join('');
  return `<details class="acc card prog-card"><summary><b>📈 Progression : ${esc(cl.nom)}</b></summary>
    <div class="prog-wrap"><table class="prog">
      <thead><tr><th>Niv</th><th>Maîtrise</th><th>Capacités</th>${p.cols.map((k) => `<th>${esc(k)}</th>`).join('')}<th>PM</th><th>Sort max</th></tr></thead>
      <tbody>${lignes}</tbody></table></div>
    <p class="muted small m-5-0">Manuel des joueurs 2024 ; emplacements remplacés par les points de magie.</p>
  </details>`;
}

export function capacitesFelines(c) {
  const r = race(c.race); const niv = c.niveau || 1; const res = c.ressources || {};
  const ligne = (nom, texte, extra = '', corps = '') => `<details class="acc"><summary><span class="grow"><b>${esc(nom)}</b>${extra}</span></summary><div>${corps}<div class="prewrap small">${esc(texte)}</div></div></details>`;
  const traits = traitsDe(c).map((t) => {
    const n = (t.usages || aj(c, `use.${t.id}`)) ? usagesMax(t, niv, c) : 0;
    const u = Math.min(res.usages?.[t.id] || 0, n);
    return ligne(t.nom.replace(/^.* — /, ''), t.texte,
      ` ${formeBadge(t.forme)}${n ? `<br><span class="muted small">${n - u} / ${n} · repos long</span>` : ''}`,
      n || aj(c, `use.${t.id}`) || mdMode() ? `<div class="row gap-4 mb-4">${n ? jauge(n, u, 'usage', `data-id="${c.id}" data-t="${t.id}"`) : ''}${gear(c, `use.${t.id}`)}${ajTags(c, `use.${t.id}`)}</div>` : '');
  }).join('');
  const st = statsDe(c); const humain = res.forme === 'humain';
  const ronU = Math.min(res.ronronUtilise || 0, st.ronron);
  const socle = SOCLE.filter(([n]) => !SOCLE_HORS_CAPACITES.includes(n)).map(([n, t]) => (n === 'Ronron'
    ? ligne(n, t, `${gear(c, 'ronron')}<br><span class="muted small">${st.ronron - ronU} / ${st.ronron} · repos long · DD ${st.dd}${humain ? ' · indisponible en humain' : ''}</span>`,
      `<div class="row gap-4 mb-4">${jauge(st.ronron, ronU, 'ronron', `data-id="${c.id}"`)}${ajTags(c, 'ronron')}</div>`)
    : ligne(n, t))).join('');
  return `${r ? `<div class="muted small cap-groupe">Race : ${esc(r.nom)}</div><div class="card">${traits || '<p class="muted small m-0">Option de race non choisie.</p>'}</div>` : ''}
    <div class="muted small cap-groupe">Gardien de Bast (tous les chats)</div><div class="card">${socle}</div>`;
}

// Dons, manifestations occultes, manœuvres proposés à ce chat
export const TYPES_OPTION = { don: 'Don', manif: 'Manifestation occulte', man: 'Manœuvre' };

export function optionsDe(c) {
  const l = DONS.map((x) => ({ ...x, type: 'don' }));
  if (c.classe === 'occultiste') l.push(...MANIFESTATIONS.map((x) => ({ ...x, type: 'manif' })));
  if (c.classe === 'guerrier' || (c.resClasse || []).some((x) => /adepte martial/i.test(x.nom))) l.push(...MANOEUVRES.map((x) => ({ ...x, type: 'man' })));
  return l;
}

export const optionNommee = (c, nom) => optionsDe(c).find((x) => x.nom.toLowerCase() === String(nom).trim().toLowerCase());

export const sourceOption = (x) => [x.type === 'don' ? `Don ${x.cat ? x.cat.toLowerCase() : ''}`.trim() : TYPES_OPTION[x.type], x.source].filter(Boolean).join(' · ');

export function pageComp(c, canEdit) {
  const jds = sauvegardesDe(c);
  const ed = S.editRes && S.editRes.catId === c.id ? S.editRes : null;
  const caps = c.resClasse || [];
  const res = c.ressources || {};
  const formCap = (x = {}) => `
    <div class="inv-form">
      <input type="text" id="rNom" value="${esc(x.nom)}" placeholder="Nom, ou choisis un don${c.classe === 'occultiste' ? ', une manifestation' : ''}${c.classe === 'guerrier' ? ', une manœuvre' : ''}…" list="optionsCap" data-act-change="capPick" data-id="${c.id}" autocomplete="off">
      <datalist id="optionsCap">${optionsDe(c).map((o) => `<option value="${esc(o.nom)}" label="${esc(o.nom)} · ${esc(TYPES_OPTION[o.type])}${o.prereq ? ` · ${esc(o.prereq)}` : ''}"></option>`).join('')}</datalist>
      <p class="muted small m-3-0" id="rPrereq">${x.prereq ? `Prérequis : ${esc(x.prereq)}` : ''}</p>
      <div class="row nowrap mt-5">
        <label class="grow small"><span class="muted">Source</span><input type="text" id="rSource" value="${esc(x.source)}" placeholder="Moine 2, don, objet…"></label>
        <label class="small w-90"><span class="muted">Usages</span><input type="number" id="rMax" inputmode="numeric" min="0" value="${x.max ?? 0}"></label>
        <label class="small w-120"><span class="muted">Recharge</span><select id="rRec"><option value="long" ${x.recharge !== 'court' ? 'selected' : ''}>Repos long</option><option value="court" ${x.recharge === 'court' ? 'selected' : ''}>Repos court</option></select></label>
      </div>
      <p class="muted small m-3-0">Usages 0 = capacité passive (sans compteur).</p>
      <textarea id="rDesc" class="mt-5" placeholder="Ce que fait la capacité">${esc(x.desc)}</textarea>
      <div class="row end mt-6">
        ${x.id ? (S.confirm === `res-${x.id}` ? `<button class="btn danger sm" data-act="resDel" data-id="${c.id}" data-e="${x.id}">Confirmer</button>` : `<button class="btn danger sm" data-act="resAskDel" data-e="${x.id}">Supprimer</button>`) : ''}
        <span class="grow"></span>
        <button class="btn ghost sm" data-act="resCancel">Annuler</button><button class="btn primary sm" data-act="resSave" data-id="${c.id}">Enregistrer</button>
      </div>
    </div>`;
  return `
    <div class="section-title"><h3>Capacités</h3>${canEdit && !ed ? `<button class="btn sm" data-act="resNew" data-id="${c.id}">＋ Capacité</button>` : ''}</div>
    ${ed && !ed.resId ? formCap() : ''}
    ${tableProgression(c)}
    ${capacitesFelines(c)}
    <div class="muted small cap-groupe">Classe et dons</div>
    ${caps.length ? `<div class="card">${caps.map((x) => {
      if (ed && ed.resId === x.id) return formCap(x);
      const n = resMax(c, x); const u = Math.min(res.cls?.[x.id] || 0, n);
      return `<details class="acc">
        <summary><span class="grow">${x.type ? `<span class="badge opt-${x.type}">${{ don: 'Don', manif: 'Manif.', man: 'Manœuvre' }[x.type]}</span> ` : ''}<b>${esc(x.nom)}</b>${x.source ? ` <span class="muted small">· ${esc(x.source)}</span>` : ''}${n ? `<br><span class="muted small">${n - u} / ${n} · repos ${x.recharge === 'court' ? 'court' : 'long'}</span>` : ''}</span></summary>
        <div>
          ${n ? jauge(n, u, 'cls', `data-id="${c.id}" data-t="${x.id}"`) : ''}
          ${x.prereq ? `<p class="muted small m-4-0">Prérequis : ${esc(x.prereq)}</p>` : ''}
          ${x.desc ? `<div class="prewrap small mt-4">${esc(x.desc)}</div>` : x.lien ? '' : '<p class="muted small m-4-0">Pas de description.</p>'}
          ${x.lien ? `<p class="small m-4-0"><a href="${esc(x.lien)}" target="_blank" rel="noopener">Texte complet ↗</a></p>` : ''}
          ${canEdit ? `<div class="row end mt-5"><button class="btn ghost sm" data-act="resEdit" data-id="${c.id}" data-e="${x.id}">✎ Modifier</button></div>` : ''}
        </div>
      </details>`;
    }).join('')}</div>` : (ed ? '' : '<div class="card muted small">Ajoute les capacités de ta classe, de ta sous-classe et tes dons. Celles qui ont des usages ont aussi leur compteur sur la fiche.</div>')}
    <p class="small mt-8"><a href="${AIDEDD_CLASSES}" target="_blank" rel="noopener">Capacités des classes 2024 (AideDD) ↗</a></p>

    <div class="section-title"><h3>Jets de sauvegarde</h3></div>
    <div class="card">
      <div class="comp-list">
        ${CARACS.map((k) => { const on = jds.includes(k.id); return `
        <div class="comp-row">
          <button class="prof ${on ? 'p1' : ''}" ${canEdit ? `data-act="jdsToggle" data-id="${c.id}" data-k="${k.id}"` : 'disabled'} title="Maîtrise">${on ? '●' : '○'}</button>
          <span class="grow">${k.nom}${reflexesFelins(c, k.id) ? ' <span class="ajtag" style="display:inline">+2 Réflexes félins</span>' : ''}</span>${ajTags(c, `jds.${k.id}`)}${gear(c, `jds.${k.id}`)}${boutonJet(c, `Sauvegarde de ${k.nom}`, bonusJds(c, k.id), canEdit)}
        </div>`; }).join('')}
      </div>
    </div>

    <div class="section-title"><h3>Compétences</h3><span class="muted small">○ aucune · ● maîtrise · ◆ expertise</span></div>
    <div class="card">
      <div class="comp-list">
        ${COMPETENCES.map((k) => { const n = niveauComp(c, k.id); const orig = (origine(c.origine)?.competences || []).includes(k.id); return `
        <div class="comp-row ${n ? 'on' : ''}">
          <button class="prof p${n}" ${canEdit ? `data-act="compCycle" data-id="${c.id}" data-k="${k.id}"` : 'disabled'} title="${orig ? 'Origine' : ''}">${['○', '●', '◆'][n]}</button>
          <span class="grow">${k.nom} <span class="muted small">${CARACS.find((x) => x.id === k.carac).court}${orig ? ' · origine' : ''}</span></span>${ajTags(c, `comp.${k.id}`)}${gear(c, `comp.${k.id}`)}${boutonJet(c, k.nom, bonusComp(c, k.id), canEdit)}
        </div>`; }).join('')}
      </div>
    </div>

`;
}

Object.assign(actions, {
  jdsToggle(t) {
    const c = S.cats.find((x) => x.id === t.dataset.id); if (!c) return;
    const l = [...sauvegardesDe(c)]; const k = t.dataset.k;
    const i = l.indexOf(k); if (i >= 0) l.splice(i, 1); else l.push(k);
    c.sauvegardes = l; render();
    store.updateCat(c.id, { sauvegardes: l }).catch((e) => { console.error(e); toast('Échec.'); });
  },
  compCycle(t) {
    const c = S.cats.find((x) => x.id === t.dataset.id); if (!c) return;
    const k = t.dataset.k; const orig = (origine(c.origine)?.competences || []).includes(k);
    const n = niveauComp(c, k);
    const comps = (c.competences || []).filter((x) => x !== k); const exp = (c.expertises || []).filter((x) => x !== k);
    const suivant = n === 0 ? 1 : n === 1 ? 2 : orig ? 1 : 0; // l'origine garde au moins la maîtrise
    if (suivant >= 1) comps.push(k);
    if (suivant === 2) exp.push(k);
    c.competences = comps; c.expertises = exp; render();
    store.updateCat(c.id, { competences: comps, expertises: exp }).catch((e) => { console.error(e); toast('Échec.'); });
  },
  ronron(t) { patchRes(t.dataset.id, (r, c) => { r.ronronUtilise = stepOuPip(Math.min(r.ronronUtilise || 0, statsDe(c).ronron), statsDe(c).ronron, t); }); },
  usage(t) {
    patchRes(t.dataset.id, (r, c) => {
      const tr = traitsDe(c).find((x) => x.id === t.dataset.t);
      r.usages = r.usages || {};
      const n = usagesMax(tr, c.niveau, c);
      r.usages[t.dataset.t] = stepOuPip(Math.min(r.usages[t.dataset.t] || 0, n), n, t);
    });
  },
});

Object.assign(changeActions, {
  capPick(el) {
    const c = S.cats.find((y) => y.id === el.dataset.id); const o = c && optionNommee(c, el.value); if (!o) return;
    el.value = o.nom;
    const so = document.getElementById('rSource'); if (so && !so.value.trim()) so.value = sourceOption(o);
    const pr = document.getElementById('rPrereq'); if (pr) pr.textContent = o.prereq ? `Prérequis : ${o.prereq}` : '';
    const de = document.getElementById('rDesc'); if (de && !de.value.trim()) de.value = o.desc || '';
  },
});
