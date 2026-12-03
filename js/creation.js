// Assistant de création en 7 étapes et montée de niveau.
import { store } from './store.js';
import {
  bm, BUDGET_POINTS, caracFinale, CARACS, classe, CLASSES, COMPETENCES, COUT_POINTS, DONS, fhMaxDe, fmtMod, fmtXp, mod,
  niveauSousClasse, niveauxAmelio, niveauxFaveur, nouveauChat, origine, ORIGINES, pmDe, pvChat, race, RACES,
  RACES_PAR_ORIGINE, SOURCES, SOUS_CLASSES, wikiUrl, xpInfo,
} from './data.js';
import {
  actions, AIDEDD_CLASSES, changeActions, clone, competencesDe, esc, formeBadge, go, imgRace, render, S, setPath, shell,
  stars, toast, uid, usagesTxt,
} from './ui.js';
import { sheetCore } from './fiche.js';
import { sourceOption, tableProgression } from './fiche-competences.js';

export const ETAPES = ['Race', 'Origine', 'Classe', 'Caractéristiques', 'Compétences', 'Identité', 'Récapitulatif'];

export function startDraft(id) {
  if (S.draftFor === (id || 'new') && S.draft) return;
  if (id) {
    const c = S.cats.find((x) => x.id === id);
    if (!c) return;
    S.draft = clone(c);
    const d = S.draft;
    // Achat de points uniquement : on ramène une ancienne fiche dans les bornes
    if (d.methode !== 'points' || CARACS.some((k) => !(d.caracs?.[k.id] >= 8 && d.caracs[k.id] <= 15)) || coutPoints(d) > BUDGET_POINTS) {
      d.methode = 'points';
      CARACS.forEach((k) => { d.caracs[k.id] = Math.min(15, Math.max(8, Number(d.caracs?.[k.id]) || 8)); });
      if (coutPoints(d) > BUDGET_POINTS) CARACS.forEach((k) => { d.caracs[k.id] = 8; });
    }
  } else {
    S.draft = nouveauChat(S.user);
  }
  S.draftFor = id || 'new';
  S.step = 0;
}

export function etapeValide(d, i) {
  const r = race(d.race);
  switch (i) {
    case 0: if (!r) return 'Choisis une race.';
      if (r.options && !d.raceOption) return `Choisis l'option de ${r.traitUnique.nom}.`;
      if (r.choixIncantation && !d.caracIncantation) return "Choisis ta caractéristique d'incantation.";
      return '';
    case 1: if (!d.origine) return 'Choisis une origine.';
      if (d.origine === 'autre' && !d.origineLibre?.trim()) return "Indique le nom de l'origine.";
      return '';
    case 2: if (!d.classe) return 'Choisis une classe.';
      if (d.classe === 'autre' && !d.classeLibre?.trim()) return 'Indique le nom de la classe.';
      return '';
    case 3: {
      if (CARACS.some((c) => d.caracs[c.id] == null || d.caracs[c.id] === '')) return 'Attribue toutes les caractéristiques.';
      if (coutPoints(d) > BUDGET_POINTS) return 'Budget de points dépassé.';
      const b = Object.values(d.bonusOrigine || {}).reduce((a, x) => a + x, 0);
      if (b !== 3) return "Répartis les bonus d'origine (+2/+1 ou +1/+1/+1).";
      return '';
    }
    case 5: return d.nom?.trim() ? '' : 'Donne un nom à ton chat.';
    default: return '';
  }
}

export const coutPoints = (d) => CARACS.reduce((a, c) => a + (COUT_POINTS[d.caracs[c.id]] ?? 0), 0);

export function viewWizard(id) {
  startDraft(id);
  const d = S.draft;
  if (!d) return shell({ title: 'Fiche', back: '#/chats', body: '<p class="empty">Chargement…</p>' });
  const i = S.step;
  const err = etapeValide(d, i);
  const steps = ETAPES.map((_, k) => `<i class="${k < i ? 'done' : k === i ? 'cur' : ''}"></i>`).join('');
  const contenu = [stepRace, stepOrigine, stepClasse, stepCaracs, stepCompetences, stepIdentite, stepRecap][i](d);
  const last = i === ETAPES.length - 1;
  const foot = `
    <div class="wizard-foot">
      <p class="small foot-err" style="text-align:center;color:var(--warn);margin:0 0 .5rem;min-height:1.3em">${esc(err)}</p>
      <div class="row">
        ${i > 0 ? '<button class="btn ghost" data-act="prev">‹ Retour</button>' : ''}
        ${last
          ? `<button class="btn grow" data-act="saveDraft">Brouillon</button><button class="btn gold grow" data-act="submit" ${ETAPES.some((_, k) => etapeValide(d, k)) ? 'disabled' : ''}>Soumettre au MD</button>`
          : `<button class="btn primary grow" data-act="next" ${err ? 'disabled' : ''}>Suivant ›</button>`}
      </div>
    </div>`;
  const body = `
    <div class="steps">${steps}</div>
    <div class="step-head"><div class="k">Étape ${i + 1} / ${ETAPES.length}</div><h1>${ETAPES[i]}</h1></div>
    ${contenu}`;
  return shell({ title: id ? `Modifier ${d.nom || 'le chat'}` : 'Nouveau chat', back: id ? `#/chat/${id}` : '#/chats', body, foot });
}

export function viewNiveau(id) {
  const c = S.cats.find((x) => x.id === id);
  if (!c) return shell({ title: 'Niveau', back: '#/chats', body: '<p class="empty">Chargement…</p>' });
  if (!S.lvl || S.lvl.id !== id) S.lvl = { id, sousClasse: '', asi: '2', a: '', b: '' };
  const L = S.lvl;
  const x = xpInfo(c); const niv = Number(c.niveau) || 1; const cible = niv + 1;
  const peut = niv < 20 && x.atteint >= cible;
  const asi = niveauxAmelio(c).includes(cible);
  const faveur = niveauxFaveur(c).includes(cible);
  const futur = { ...c, niveau: cible };
  const brut = (k) => Number(c.caracs?.[k] ?? 10) + Number(c.bonusOrigine?.[k] ?? 0) + Number(c.ameliorations?.[k] ?? 0);
  const optCar = (sel, plus) => `<option value="">— caractéristique —</option>${CARACS.map((k) => `<option value="${k.id}" ${sel === k.id ? 'selected' : ''} ${brut(k.id) + plus > 20 ? 'disabled' : ''}>${k.nom} (${brut(k.id)})</option>`).join('')}`;
  const liste = SOUS_CLASSES[c.classe];
  const scChamp = c.sousClasse || cible < niveauSousClasse(c) ? '' : `
    <div class="section-title"><h3>Sous-classe</h3></div>
    <div class="card">
      ${liste ? `<select data-act-change="lvlSc"><option value="">— Pas encore —</option>${Object.keys(liste).filter((k) => liste[k].length).map((k) => `<optgroup label="${SOURCES[k]}">${liste[k].map((n) => `<option ${L.sousClasse === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}</optgroup>`).join('')}</select>`
        : `<input type="text" id="lvlScLibre" value="${esc(L.sousClasse)}" placeholder="Nom de la sous-classe" data-act-change="lvlSc">`}
      <p class="muted small m-4-0">En 2024, la plupart des classes choisissent leur sous-classe au niveau 3. Une fois choisie, elle ne change plus.</p>
    </div>`;
  const asiChamp = !asi ? '' : `
    <div class="section-title"><h3>Augmentation de caractéristique</h3></div>
    <div class="card">
      <div class="chips mb-6">${[['2', '+2 à une'], ['11', '+1 à deux'], ['don', 'Un don']].map(([k, l]) => `<button class="chip ${L.asi === k ? 'on' : ''}" data-act="lvlAsi" data-v="${k}">${l}</button>`).join('')}</div>
      ${L.asi === '2' ? `<select data-act-change="lvlCar" data-k="a">${optCar(L.a, 2)}</select>` : ''}
      ${L.asi === '11' ? `<div class="row nowrap"><select data-act-change="lvlCar" data-k="a">${optCar(L.a, 1)}</select><select data-act-change="lvlCar" data-k="b">${optCar(L.b, 1)}</select></div>` : ''}
      ${L.asi === 'don' ? `<select data-act-change="lvlDon"><option value="">— Choisis un don —</option>${['Général', 'Style de combat'].map((cat) => `<optgroup label="Dons ${cat === 'Général' ? 'généraux' : 'de style de combat'}">${DONS.filter((d) => d.cat === cat).map((d) => `<option value="${esc(d.id)}" ${L.don === d.id ? 'selected' : ''}>${esc(d.nom)}${d.prereq ? ` (${esc(d.prereq)})` : ''}</option>`).join('')}</optgroup>`).join('')}</select>
        <p class="small muted m-4-0">Le don s'ajoute à Compétences › Capacités, avec son lien vers le texte complet. Vérifie les prérequis.${L.don && DONS.find((d) => d.id === L.don)?.desc ? `<br><span style="color:var(--text, #dfe6ff)">${esc(DONS.find((d) => d.id === L.don).desc)}</span>` : ''}${L.don && DONS.find((d) => d.id === L.don)?.lien ? ` <a href="${esc(DONS.find((d) => d.id === L.don).lien)}" target="_blank" rel="noopener">Lire ↗</a>` : ''}</p>` : ''}
      <p class="muted small m-5-0">Maximum 20 par caractéristique.</p>
    </div>`;
  const body = `
    <div class="step-head"><div class="k">${esc(c.nom || 'Chat')} · ${fmtXp(x.xp)} XP</div><h1>Niveau ${niv} → ${cible}</h1></div>
    ${!peut ? `<div class="card empty"><p>${niv >= 20 ? 'Niveau maximal atteint.' : `Il faut ${fmtXp(x.suiv)} XP pour le niveau ${cible} (le MD donne l'XP).`}</p><a class="btn" href="#/chat/${id}">Retour à la fiche</a></div>` : `
    <div class="section-title"><h3>Ce qui change</h3></div>
    <div class="card small">
      <div>Points de vie max (chat) : <b>${pvChat(c)} → ${pvChat(futur)}</b></div>
      <div>Bonus de maîtrise : <b>${fmtMod(bm(niv))} → ${fmtMod(bm(cible))}</b></div>
      <div>Forme humaine : <b>${fhMaxDe(c)} → ${fhMaxDe(futur)} min</b></div>
      <div>Points de magie : <b>${pmDe(c).max} → ${pmDe(futur).max}</b> (sorts jusqu'au niveau ${pmDe(futur).nivMax})</div>
      <p class="muted m-5-0">Nouvelles capacités de classe : voir <a href="${AIDEDD_CLASSES}" target="_blank" rel="noopener">AideDD ↗</a>, puis note-les dans Compétences › Capacités. Nouveaux sorts : onglet Sorts.</p>
    </div>
    ${scChamp}${asiChamp}
    ${faveur ? `<div class="section-title"><h3>Faveur épique</h3></div><div class="card small"><select data-act-change="lvlFaveur"><option value="">— Choisis une faveur —</option>${DONS.filter((d) => d.cat === 'Faveur épique').map((d) => `<option value="${esc(d.id)}" ${L.faveur === d.id ? 'selected' : ''}>${esc(d.nom)}</option>`).join('')}</select><p class="muted m-4-0">Elle s'ajoute à Compétences › Capacités.</p></div>` : ''}
    ${tableProgression(c, cible)}`}`;
  const foot = peut ? `<div class="wizard-foot"><div class="row"><a class="btn ghost" href="#/chat/${id}">Annuler</a><button class="btn gold grow" data-act="lvlUp" data-id="${id}">Passer niveau ${cible}</button></div></div>` : '';
  return shell({ title: 'Monter de niveau', back: `#/chat/${id}`, body, foot });
}

export function blocTraits(r, d, { choix = true } = {}) {
  const niv = d.niveau || 1;
  if (r.options) {
    return `
      <div class="trait"><div class="h"><b>${esc(r.traitUnique.nom)}</b>${formeBadge('deux')}</div>
      <p>${choix ? 'Choisis une option :' : ''}</p></div>
      ${r.options.map((o) => `
        <button class="opt ${d.raceOption === o.id ? 'on' : ''}" data-act="set" data-k="raceOption" data-v="${o.id}">
          <b>${esc(o.nom)}</b> ${o.usages ? `<span class="badge muted">${usagesTxt(o, niv)}</span>` : ''}
          <div class="d">${esc(o.texte)}</div>
        </button>`).join('')}`;
  }
  return r.traits.map((t) => `
    <div class="trait">
      <div class="h"><b>${esc(t.nom)}</b>${formeBadge(t.forme)}${t.usages ? `<span class="badge muted">${usagesTxt(t, niv)}</span>` : ''}</div>
      <p>${esc(t.texte)}</p>
    </div>`).join('');
}

export function stepRace(d) {
  const conseillees = RACES_PAR_ORIGINE[d.origine] || [];
  const r = race(d.race);
  return `
    <p class="muted">Ta race donne tes pouvoirs félins. Plus elle est puissante (★), moins elle a de traits.</p>
    <div class="race-grid">
      ${RACES.map((x) => `
        <button class="race-tile ${d.race === x.id ? 'on' : ''}" data-act="race" data-v="${x.id}">
          ${conseillees.includes(x.id) ? '<span class="badge warn reco">Conseillée</span>' : ''}
          <img src="${imgRace(x)}" alt="" loading="lazy">
          <div class="lbl"><b>${esc(x.nom)}</b>${stars(x.puissance)}</div>
        </button>`).join('')}
    </div>
    ${r ? `
      <div class="card mt-10" id="race-detail">
        <div class="row between"><h2>${esc(r.nom)}</h2>${stars(r.puissance)}</div>
        <p class="muted mt-4">${esc(r.univers)}</p>
        <p class="small"><span class="muted">Taille</span> ${r.taille} · <span class="muted">Caractéristiques conseillées</span> ${esc(r.conseil)}</p>
        ${blocTraits(r, d)}
        ${r.choixIncantation ? `
          <div class="trait"><div class="h"><b>Caractéristique d'incantation</b></div>
          <div class="chips mt-4">${['int', 'sag', 'cha'].map((k) => `<button class="chip ${d.caracIncantation === k ? 'on' : ''}" data-act="set" data-k="caracIncantation" data-v="${k}">${CARACS.find((c) => c.id === k).nom}</button>`).join('')}</div></div>` : ''}
        <div class="trait"><div class="h"><b>Marque féline</b><span class="badge muted">Forme humaine</span></div><p>${esc(r.marque)}</p></div>
      </div>` : ''}`;
}

export function stepOrigine(d) {
  return `
    <p class="muted">Ton origine raconte d'où vient ton chat. Elle donne un don, deux compétences et un outil.</p>
    ${ORIGINES.map((o) => {
      const reco = RACES_PAR_ORIGINE[o.id]?.includes(d.race);
      return `
      <button class="opt ${d.origine === o.id ? 'on' : ''}" data-act="set" data-k="origine" data-v="${o.id}">
        <div class="row between"><b>${esc(o.nom)}</b>${reco ? '<span class="badge warn">Conseillée</span>' : ''}</div>
        <div class="d">${o.libre ? 'Un historique officiel D&D 2024 (Acolyte, Sage, Soldat…), à valider avec le MD.'
          : `Don : ${esc(o.don)}<br>Compétences : ${o.competences.map((k) => COMPETENCES.find((c) => c.id === k).nom).join(', ')}<br>Outil : ${esc(o.outil)}`}</div>
      </button>`;
    }).join('')}
    ${d.origine === 'autre' ? `
      <div class="card mt-8">
        <label class="field"><span>Nom de l'origine</span><input type="text" data-bind="origineLibre" data-live value="${esc(d.origineLibre)}" placeholder="ex. Acolyte"></label>
        <label class="field m-0"><span>Don d'origine</span><input type="text" data-bind="origineDon" value="${esc(d.origineDon)}" placeholder="ex. Initié à la magie (Clerc)"></label>
      </div>` : ''}`;
}

export function stepClasse(d) {
  const c = classe(d.classe);
  return `
    <p class="muted">Toutes les classes et extensions de D&D sont permises. Pense à comment ton chat lance un sort ou manie une arme… avec des pattes.</p>
    <div class="chips">
      ${CLASSES.map((x) => `<button class="chip ${d.classe === x.id ? 'on' : ''}" data-act="set" data-k="classe" data-v="${x.id}">${esc(x.nom)}</button>`).join('')}
    </div>
    <div class="card mt-10">
      ${d.classe === 'autre' ? `
        <label class="field"><span>Nom de la classe</span><input type="text" data-bind="classeLibre" data-live value="${esc(d.classeLibre)}" placeholder="ex. Gardien des runes"></label>
        <label class="field"><span>Dé de vie</span>
          <select data-bind="deVie" data-num data-rerender>${[6, 8, 10, 12].map((n) => `<option value="${n}" ${Number(d.deVie || 8) === n ? 'selected' : ''}>d${n}</option>`).join('')}</select></label>` : ''}
      ${champSousClasse(d)}
      <div class="field"><span class="muted small" style="display:block;margin-bottom:.3rem">Niveau</span>
        <div class="counter">
          <button data-act="niv" data-v="-1" aria-label="Diminuer">−</button>
          <div class="val">${d.niveau}</div>
          <button data-act="niv" data-v="1" aria-label="Augmenter">＋</button>
          <span class="muted small" style="margin-left:.5rem">Maîtrise ${fmtMod(bm(d.niveau))}</span>
        </div>
      </div>
      ${c ? `<p class="small muted m-8-0">Dé de vie : d${d.deVie || c.de}<br>${AIDEDD_CLASSES ? `<a href="${AIDEDD_CLASSES}" target="_blank" rel="noopener">Classes 2024 en français (AideDD) ↗</a>` : ''}${wikiUrl(c) ? ` · <a href="${wikiUrl(c)}" target="_blank" rel="noopener">dnd5e.wikidot (anglais) ↗</a>` : ''}</p>` : ''}
    </div>`;
}

export function stepCaracs(d) {
  const reste = BUDGET_POINTS - coutPoints(d);
  const cell = (c) => {
    const v = Number(d.caracs[c.id]);
    const b = d.bonusOrigine?.[c.id];
    const fin = caracFinale(d, c.id);
    const cout = (COUT_POINTS[v + 1] ?? 99) - COUT_POINTS[v];
    return `<div class="carac">
      <div class="c">${c.court}</div>
      <div class="m">${fmtMod(mod(fin))}</div>
      <div class="v">${fin} ${b ? `<span class="plus">(+${b})</span>` : ''}</div>
      <div class="stepper"><button data-act="pt" data-c="${c.id}" data-v="-1" ${v <= 8 ? 'disabled' : ''}>−</button><b>${v}</b><button data-act="pt" data-c="${c.id}" data-v="1" ${v >= 15 || cout > reste ? 'disabled' : ''}>＋</button></div>
    </div>`;
  };
  const mode = d.bonusMode || '21';
  const bo = d.bonusOrigine || {};
  const plus2 = Object.keys(bo).find((k) => bo[k] === 2) || '';
  const plus1 = Object.keys(bo).find((k) => bo[k] === 1) || '';
  const r = race(d.race);
  return `
    ${r ? `<p class="muted small">Conseillé pour ${esc(r.nom)} : <b class="gold">${esc(r.conseil)}</b></p>` : ''}
    <div class="budget"><span class="muted">Achat de points · de 8 à 15 avant bonus</span><b class="gold">${reste} pt${reste > 1 ? 's' : ''} restant${reste > 1 ? 's' : ''}</b></div>
    <p class="muted small">Coût : 9 → 1 pt, 10 → 2, 11 → 3, 12 → 4, 13 → 5, 14 → 7, 15 → 9 (budget ${BUDGET_POINTS}).</p>
    <div class="carac-grid">${CARACS.map(cell).join('')}</div>

    <div class="card mt-10">
      <h3>Bonus d'origine</h3>
      <p class="muted small mt-3">+2 à une caractéristique et +1 à une autre, ou +1 à trois. Les caractéristiques liées à chaque origine ne sont pas encore fixées : vois avec ton MD.</p>
      <div class="chips mb-8">
        <button class="chip ${mode === '21' ? 'on' : ''}" data-act="bonusMode" data-v="21">+2 / +1</button>
        <button class="chip ${mode === '111' ? 'on' : ''}" data-act="bonusMode" data-v="111">+1 / +1 / +1</button>
      </div>
      ${mode === '21' ? `
        <div class="row nowrap">
          <label class="field grow m-0"><span>+2</span><select data-act-change="bonus2">${optCaracs(plus2, plus1)}</select></label>
          <label class="field grow m-0"><span>+1</span><select data-act-change="bonus1">${optCaracs(plus1, plus2)}</select></label>
        </div>` : `
        <div class="chips">${CARACS.map((c) => `<button class="chip ${bo[c.id] ? 'on' : ''}" data-act="bonus111" data-v="${c.id}">${c.nom}</button>`).join('')}</div>`}
    </div>`;
}

export function champSousClasse(d) {
  const liste = SOUS_CLASSES[d.classe];
  if (!liste) return `<label class="field"><span>Sous-classe (si tu en as une)</span><input type="text" data-bind="sousClasse" value="${esc(d.sousClasse)}" placeholder="ex. Voie du Berserker"></label>`;
  const toutes = Object.values(liste).flat();
  const libre = d.sousClasseLibre || (d.sousClasse && !toutes.includes(d.sousClasse));
  const groupes = Object.keys(SOURCES).filter((k) => liste[k]?.length)
    .map((k) => `<optgroup label="${SOURCES[k]}">${liste[k].map((n) => `<option ${!libre && d.sousClasse === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}</optgroup>`).join('');
  return `
    <label class="field"><span>Sous-classe <span class="muted">(noms de dnd5e.wikidot)</span></span>
      <select data-act-change="sousClasse">
        <option value="" ${!d.sousClasse && !libre ? 'selected' : ''}>— Pas encore (ou choisie plus tard) —</option>
        ${groupes}
        <option value="__libre" ${libre ? 'selected' : ''}>Autre (saisie libre)…</option>
      </select></label>
    <p class="small muted" style="margin:-.5rem 0 .9rem">Les sous-classes 2014 se jouent telles quelles ; le MD les ajuste si besoin.</p>
    ${libre ? `<label class="field"><span>Nom de la sous-classe</span><input type="text" data-bind="sousClasse" value="${esc(d.sousClasse)}" placeholder="ex. Circle of the Moon (2024)"></label>` : ''}`;
}

export const optCaracs = (sel, exclude) => `<option value="">—</option>${CARACS.map((c) => `<option value="${c.id}" ${sel === c.id ? 'selected' : ''} ${exclude === c.id ? 'disabled' : ''}>${c.nom}</option>`).join('')}`;

export function stepCompetences(d) {
  const o = origine(d.origine);
  const verr = o?.competences || [];
  const b = bm(d.niveau);
  return `
    <p class="muted">Les compétences de ton origine sont déjà cochées. Ajoute celles que te donne ta classe (en général 2 à 4).</p>
    <div class="chips">
      ${COMPETENCES.map((c) => {
        const lock = verr.includes(c.id);
        const on = lock || d.competences.includes(c.id);
        const val = mod(caracFinale(d, c.carac)) + (on ? b : 0);
        return `<button class="chip ${on ? 'on' : ''} ${lock ? 'locked' : ''}" data-act="skill" data-v="${c.id}" ${lock ? 'disabled title="Origine"' : ''}>${c.nom} <b>${fmtMod(val)}</b></button>`;
      }).join('')}
    </div>
    <p class="muted small mt-8">Pointillés : compétence apportée par l'origine.</p>`;
}

export function stepIdentite(d) {
  const r = race(d.race);
  return `
    <label class="field"><span>Nom du chat *</span><input type="text" data-bind="nom" data-live value="${esc(d.nom)}" placeholder="ex. Mistigri des Toits"></label>
    <label class="field"><span>Nom du joueur</span><input type="text" data-bind="joueur" value="${esc(d.joueur)}"></label>
    <label class="field"><span>Pelage et allure (forme de chat)</span><textarea data-bind="pelage" placeholder="Couleur, yeux, signes particuliers…">${esc(d.pelage)}</textarea></label>
    <label class="field"><span>Apparence humaine</span><textarea data-bind="apparenceHumaine" placeholder="À quoi ressembles-tu quand Bast te prête forme humaine ?">${esc(d.apparenceHumaine)}</textarea></label>
    ${r ? `<p class="small" style="margin:-.5rem 0 1rem"><span class="gold">Marque féline :</span> <span class="muted">${esc(r.marque)}</span></p>` : ''}
    <label class="field"><span>Personnalité</span><textarea data-bind="personnalite" placeholder="Manies, peurs, ce qui le fait ronronner…">${esc(d.personnalite)}</textarea></label>
    <label class="field"><span>Histoire</span><textarea data-bind="histoire" class="hmin-140" placeholder="D'où vient-il ? Comment Bast l'a-t-elle choisi ?">${esc(d.histoire)}</textarea></label>`;
}

export function stepRecap(d) {
  const manque = ETAPES.map((n, k) => [n, etapeValide(d, k)]).filter(([, e]) => e);
  return `
    ${manque.length ? `<div class="note-md bad mb-10"><b>Il manque encore :</b><br>${manque.map(([n, e]) => `<a href="javascript:void 0" data-act="goto" data-v="${ETAPES.indexOf(n)}">${n}</a> — ${esc(e)}`).join('<br>')}</div>` : ''}
    ${['valide', 'soumis'].includes(d.statut) ? '<div class="note-md mb-10">Modifier une fiche déjà envoyée la renvoie au MD pour validation.</div>' : ''}
    ${sheetCore(d, { preview: true })}`;
}

// Champs que l'assistant modifie. Pour une fiche existante, on n'envoie QU'EUX : le brouillon est une
// copie prise à l'ouverture, et renvoyer la fiche entière écraserait ce qui a changé entre-temps
// (PV, inventaire…) ou serait refusé par les règles si le MD a touché à l'XP, aux morts, à son message…
const CHAMPS_ASSISTANT = [
  'nom', 'joueur', 'race', 'raceOption', 'caracIncantation', 'origine', 'origineLibre', 'origineDon',
  'classe', 'classeLibre', 'sousClasse', 'sousClasseLibre', 'niveau', 'deVie', 'methode', 'caracs',
  'bonusMode', 'bonusOrigine', 'competences', 'pelage', 'personnalite', 'histoire', 'apparenceHumaine', 'statut',
];

export async function saveDraft(submit) {
  const d = S.draft;
  const wasNew = !d.id;
  const data = clone(d);
  // Le joueur qui modifie une fiche la renvoie au MD ; le MD garde le statut qu'il a fixé.
  if (submit) data.statut = 'soumis';
  else if (!S.user.isMD) data.statut = d.statut === 'soumis' ? 'soumis' : 'brouillon';
  data.competences = competencesDe(data);
  delete data.majLe; delete data.creeLe;
  try {
    let id = d.id;
    if (wasNew) id = await store.saveCat(data);
    else await store.updateCat(d.id, Object.fromEntries(CHAMPS_ASSISTANT.filter((k) => data[k] !== undefined).map((k) => [k, data[k]])));
    S.draft = null; S.draftFor = null;
    toast(submit ? 'Fiche envoyée au MD 🐾' : 'Brouillon enregistré.');
    go(`#/chat/${id || d.id}`);
    if (wasNew) render();
  } catch (e) { console.error(e); toast(`Échec de l'enregistrement : ${e.code || e.message}`); }
}

export function bindValue(el) {
  if (!S.draft) return;
  let v = el.value;
  if (el.hasAttribute('data-num')) v = v === '' ? null : Number(v);
  setPath(S.draft, el.dataset.bind, v);
}

Object.assign(actions, {
  // assistant
  race(t) { const d = S.draft; if (d.race !== t.dataset.v) { d.race = t.dataset.v; d.raceOption = ''; d.caracIncantation = ''; } render(); document.getElementById('race-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
  set(t) {
    const d = S.draft; const k = t.dataset.k; d[k] = t.dataset.v;
    if (k === 'classe') { d.deVie = t.dataset.v === 'autre' ? d.deVie || 8 : null; d.sousClasse = ''; d.sousClasseLibre = false; }
    render();
  },
  niv(t) { const d = S.draft; d.niveau = Math.max(1, Math.min(20, (d.niveau || 1) + Number(t.dataset.v))); render(); },
  pt(t) {
    const d = S.draft; const k = t.dataset.c; const v = Math.max(8, Math.min(15, Number(d.caracs[k]) + Number(t.dataset.v)));
    const old = d.caracs[k]; d.caracs[k] = v;
    if (coutPoints(d) > BUDGET_POINTS) { d.caracs[k] = old; toast('Plus assez de points.'); }
    render();
  },
  bonusMode(t) { S.draft.bonusMode = t.dataset.v; S.draft.bonusOrigine = {}; render(); },
  bonus111(t) {
    S.draft.bonusOrigine ??= {}; const bo = S.draft.bonusOrigine; const k = t.dataset.v;
    if (bo[k]) delete bo[k]; else if (Object.keys(bo).length < 3) bo[k] = 1; else toast('Trois caractéristiques au maximum.');
    render();
  },
  skill(t) {
    const d = S.draft; const k = t.dataset.v;
    d.competences = d.competences.includes(k) ? d.competences.filter((x) => x !== k) : [...d.competences, k];
    render();
  },
  next() { if (etapeValide(S.draft, S.step)) return; S.step++; render(); scrollTo(0, 0); },
  prev() { S.step = Math.max(0, S.step - 1); render(); scrollTo(0, 0); },
  goto(t) { S.step = Number(t.dataset.v); render(); scrollTo(0, 0); },
  saveDraft: () => saveDraft(false),
  submit: () => saveDraft(true),
  lvlAsi(t) { S.lvl.asi = t.dataset.v; S.lvl.a = ''; S.lvl.b = ''; render(); },
  async lvlUp(t) {
    const c = S.cats.find((x) => x.id === t.dataset.id); if (!c) return;
    const L = S.lvl; const niv = Number(c.niveau) || 1; const cible = niv + 1;
    if (niv >= 20 || xpInfo(c).atteint < cible) return toast('XP insuffisante.');
    const am = { ...(c.ameliorations || {}) }; let choix = '';
    if (niveauxAmelio(c).includes(cible)) {
      if (L.asi === '2') { if (!L.a) return toast('Choisis une caractéristique.'); am[L.a] = (am[L.a] || 0) + 2; choix = `+2 ${L.a.toUpperCase()}`; }
      else if (L.asi === '11') { if (!L.a || !L.b || L.a === L.b) return toast('Choisis deux caractéristiques différentes.'); am[L.a] = (am[L.a] || 0) + 1; am[L.b] = (am[L.b] || 0) + 1; choix = `+1 ${L.a.toUpperCase()}, +1 ${L.b.toUpperCase()}`; }
      else { const d = DONS.find((y) => y.id === L.don); if (!d) return toast('Choisis un don.'); choix = `don : ${d.nom}`; }
    }
    const patch = { niveau: cible, ameliorations: am, niveaux: [...(c.niveaux || []), { niv: cible, le: new Date().toISOString().slice(0, 10), choix }] };
    if (!c.sousClasse && L.sousClasse) { patch.sousClasse = L.sousClasse; patch.niveaux.at(-1).sousClasse = L.sousClasse; }
    const nouveaux = [L.asi === 'don' && niveauxAmelio(c).includes(cible) ? L.don : null, L.faveur].map((i) => DONS.find((d) => d.id === i)).filter(Boolean);
    if (nouveaux.length) patch.resClasse = [...(c.resClasse || []), ...nouveaux.map((d) => ({ id: uid(), nom: d.nom, max: 0, recharge: 'long', desc: d.desc || '', source: `${sourceOption({ ...d, type: 'don' })} · niv. ${cible}`, type: 'don', lien: d.lien || '', prereq: d.prereq || '' }))];
    Object.assign(c, patch); S.lvl = null;
    try { await store.updateCat(c.id, patch); toast(`Niveau ${cible} ! 🐾`); go(`#/chat/${c.id}`); }
    catch (e) { console.error(e); toast(`Échec : ${e.code || e.message}`); }
  },
});

Object.assign(changeActions, {
  lvlSc(el) { S.lvl.sousClasse = el.value.trim(); },
  lvlDon(el) { S.lvl.don = el.value; render(); },
  lvlFaveur(el) { S.lvl.faveur = el.value; },
  lvlCar(el) { S.lvl[el.dataset.k] = el.value; render(); },
  sousClasse(el) {
    const d = S.draft;
    if (el.value === '__libre') { d.sousClasseLibre = true; d.sousClasse = ''; }
    else { d.sousClasseLibre = false; d.sousClasse = el.value; }
    render();
  },
  bonus2(el) { const bo = Object.fromEntries(Object.entries(S.draft.bonusOrigine || {}).filter(([, v]) => v === 1)); S.draft.bonusOrigine = bo; if (el.value) { delete bo[el.value]; bo[el.value] = 2; } render(); },
  bonus1(el) { const bo = Object.fromEntries(Object.entries(S.draft.bonusOrigine || {}).filter(([, v]) => v === 2)); S.draft.bonusOrigine = bo; if (el.value) bo[el.value] = 1; render(); },
});
