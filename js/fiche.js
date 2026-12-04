// Fiche de jeu d'un chat : en-tête, PV et ressources, combat, armes, résistances, XP, outils du MD.
// Les onglets Sorts et Compétences et l'inventaire sont dans fiche-sorts.js, fiche-competences.js, fiche-inventaire.js.
import { store } from './store.js';
import { boutonDes, boutonJet, champJetLibre } from './jets.js';
import {
  attaqueDe, bonusJds, caDe, caracFinale, CARACS, caracSortsDe, classe, COMPETENCES, etatPV, fhMaxDe, fhResteRounds,
  fhUtiliseRounds, fmtMod, fmtRounds, fmtXp, mod, OBJETS, origine, pmDe, PRESETS_RESSOURCES, pvChat, pvMax, race,
  reflexesFelins, resMax, sautsDe, sauvegardesDe, SOCLE, sortsStats, statsDe, STATUTS, traitsDe, TYPES_ARMURE,
  TYPES_DEGATS, wikiUrl, xpInfo,
} from './data.js';
import {
  actions, AIDEDD_CLASSES, ajTags, annulerRes, barrePV, changeActions, dernierChangement, esc, ficheVerrouillee,
  formeBadge, gear, go, imgRace, mdMode, modales, modifierPV, nbMorts, nomClasse, nomOrigine, patchRes, render,
  reposLong, retourChat, route, S, saveAjust, saveListe, shell, stars, statutBadge, stepOuPip, toast, uid, usagesTxt,
} from './ui.js';
import { pageSorts } from './fiche-sorts.js';
import { optionNommee, pageComp } from './fiche-competences.js';
import { carnet, inventaire } from './fiche-inventaire.js';

export function modaleForme() {
  const c = S.cats.find((x) => x.id === S.confirmForme); if (!c) return '';
  const res = c.ressources || {};
  const bonus = pvMax(c) - pvChat(c); const avant = res.pvTemp || 0;
  return `
    <div class="backdrop" data-act="formeAnnule"></div>
    <div class="bsheet" role="dialog" aria-label="Forme humaine">
      <h3 class="mt-0">🧍 ${esc(c.nom || 'Ce chat')} passe en forme humaine ?</h3>
      <p class="small">+<b>${bonus}</b> PV temporaires${avant ? ` (s'ajoutent aux ${avant} déjà présents : <b>${avant + bonus}</b> au total)` : ''}.<br>
      <span class="muted">Réserve restante : ${fmtRounds(fhResteRounds(c))}. En combat, le temps se décompte tout seul (1 round à chaque nouveau round) ; hors combat, retire les minutes avec −1 min.</span></p>
      <div class="row end mt-8"><button class="btn ghost sm" data-act="formeAnnule">Annuler</button><button class="btn primary sm" data-act="formeValide" data-id="${c.id}">Se transformer</button></div>
    </div>`;
}

export const LIBELLES_AJ = {
  ca: "Classe d'armure", init: 'Initiative', vitesse: 'Vitesse (m)', vol: 'Vitesse de vol (m)', nage: 'Vitesse de nage (m)', escalade: "Vitesse d'escalade (m)", perc: 'Perception passive', dd: 'DD du Ronron',
  pvMax: 'PV maximum (total, avant partage chat/humain)', fh: 'Réserve de forme humaine (minutes)', ronron: 'Utilisations du Ronron',
};

export const libelleAj = (c, key) => {
  if (LIBELLES_AJ[key]) return LIBELLES_AJ[key];
  if (key.startsWith('car.')) return CARACS.find((x) => x.id === key.slice(4))?.nom || key;
  if (key.startsWith('use.')) return traitsDe(c).find((t) => t.id === key.slice(4))?.nom.replace(/^.* — /, '') || 'Pouvoir';
  if (key.startsWith('slot.')) return `Emplacements de niveau ${key.slice(5)}`;
  if (key.startsWith('jds.')) return `Sauvegarde de ${CARACS.find((x) => x.id === key.slice(4))?.nom}`;
  if (key.startsWith('comp.')) return COMPETENCES.find((x) => x.id === key.slice(5))?.nom || key;
  if (key === 'ddSorts') return 'DD des sorts';
  if (key === 'pm') return 'Points de magie (max)';
  if (key === 'nivSort') return 'Niveau de sort maximal';
  if (key === 'sautL') return 'Saut en longueur (m)';
  if (key === 'sautH') return 'Saut en hauteur (m)';
  if (key === 'atkSorts') return 'Attaque de sort';
  if (key.startsWith('res.')) return (c.resClasse || []).find((r) => r.id === key.slice(4))?.nom || 'Ressource';
  return key;
};

export function sheetCore(c, { preview = false } = {}) {
  const r = race(c.race);
  const o = origine(c.origine);
  const niv = c.niveau || 1;
  return `
    <div class="section-title"><h3>Caractéristiques</h3></div>
    <div class="carac-grid">
      ${CARACS.map((k) => { const v = caracFinale(c, k.id); return `<div class="carac">${gear(c, `car.${k.id}`)}<div class="c">${k.court}</div><div class="m">${fmtMod(mod(v))}</div><div class="v">${v}</div>${ajTags(c, `car.${k.id}`)}</div>`; }).join('')}
    </div>


    <div class="section-title"><h3>${preview ? 'Traits et capacités' : 'Origine et classe'}</h3></div>
    <div class="card">
      ${r && preview ? `<details class="acc"><summary>${esc(r.nom)} ${stars(r.puissance)}</summary><div>
        ${traitsDe(c).map((t) => `<div class="trait"><div class="h"><b>${esc(t.nom)}</b>${formeBadge(t.forme)}${t.usages ? `<span class="badge muted">${usagesTxt(t, niv)}</span>` : ''}</div><p>${esc(t.texte)}</p></div>`).join('') || '<p class="muted">Option non choisie.</p>'}
        ${r.choixIncantation && c.caracIncantation ? `<p class="small muted mt-5">Caractéristique d'incantation : ${CARACS.find((x) => x.id === c.caracIncantation)?.nom}</p>` : ''}
      </div></details>` : ''}
      ${preview ? `<details class="acc"><summary>Socle commun des Gardiens</summary><div>
        ${SOCLE.map(([n, t]) => `<div class="trait"><div class="h"><b>${n}</b></div><p>${esc(t)}</p></div>`).join('')}
      </div></details>` : ''}
      <details class="acc"><summary>Origine : ${esc(nomOrigine(c))}</summary><div>
        ${o && !o.libre ? `<p class="small">Don : <b>${esc(o.don)}</b><br>Outil : ${esc(o.outil)}</p>` : `<p class="small">Don : ${esc(c.origineDon || '—')}</p>`}
      </div></details>
      <details class="acc"><summary>Classe : ${esc(nomClasse(c))}${c.sousClasse ? ` (${esc(c.sousClasse)})` : ''}</summary><div>
        <p class="small">Niveau ${niv} · Dé de vie d${c.deVie || classe(c.classe)?.de || 8}</p>
        <p class="small m-0"><a href="${AIDEDD_CLASSES}" target="_blank" rel="noopener">Règles 2024 en français (AideDD) ↗</a>${wikiUrl(classe(c.classe)) ? ` · <a href="${wikiUrl(classe(c.classe))}" target="_blank" rel="noopener">dnd5e.wikidot ↗</a>` : ''}</p>
      </div></details>
    </div>

    ${(c.pelage || c.apparenceHumaine || c.personnalite || c.histoire) ? `
    <div class="section-title"><h3>Identité</h3></div>
    <div class="card">
      ${[['Pelage et allure', c.pelage], ['Apparence humaine', c.apparenceHumaine], ['Personnalité', c.personnalite], ['Histoire', c.histoire]]
        .filter(([, v]) => v).map(([l, v]) => `<details class="acc" open><summary>${l}</summary><div class="prewrap muted">${esc(v)}</div></details>`).join('')}
      ${r ? `<p class="small m-5-0"><span class="gold">Marque féline :</span> <span class="muted">${esc(r.marque)}</span></p>` : ''}
    </div>` : ''}`;
}

export function viewSheet(id) {
  const c = S.cats.find((x) => x.id === id);
  if (!c) return shell({ title: 'Fiche', back: '#/chats', body: `<p class="empty">${S.loaded ? 'Ce chat est introuvable.' : 'Chargement…'}</p>` });
  const isOwner = c.ownerUid === S.user.uid;
  const imprimer = '<p class="no-print centre mt-15"><button class="btn ghost sm" data-act="imprimer">🖨 Imprimer cet onglet</button></p>';
  return shell({ title: c.nom || 'Fiche', back: S.user.isMD && !isOwner ? '#/panel' : '#/chats', body: sheetBody(c) + imprimer });
}

// Carte PV + rappels (points de magie, ressources de classe)
export function carteVitale(c, canEdit) {
  const { max, pv, temp, humain, bonus } = etatPV(c);
  const res = c.ressources || {};
  const pm = pmDe(c); const pmU = Math.min(res.pm || 0, pm.max);
  const mini = (nom, n, tot, cls) => `<div class="mini-bar ${cls}"><span class="l">${esc(nom)}</span><div class="b"><i style="width:${tot ? (n / tot) * 100 : 0}%"></i></div><span class="v">${n}<small>/${tot}</small></span></div>`;
  const ed = S.editRes && S.editRes.catId === c.id && S.sheetTab !== 'comp' ? S.editRes : null;
  const cls = (c.resClasse || []).filter((x) => resMax(c, x) > 0 || (ed && ed.resId === x.id)).map((x) => {
    if (ed && ed.resId === x.id) return formRes(c, x);
    const m = resMax(c, x); const u = Math.min(res.cls?.[x.id] || 0, m);
    return `<div class="mini-bar res ${canEdit ? 'edit' : ''}">
      <span class="l">${esc(x.nom)}${canEdit ? ` <button class="mini-edit" data-act="resEdit" data-id="${c.id}" data-e="${x.id}" aria-label="Modifier">✎</button>` : ''}${gear(c, `res.${x.id}`)}</span>
      <div class="b"><i style="width:${m ? ((m - u) / m) * 100 : 0}%"></i></div>
      <span class="v">${m - u}<small>/${m}</small></span>
      ${canEdit && S.resSuppr === c.id ? `<span class="pm-btns">${S.confirm === `res-${x.id}`
        ? `<button class="del-ok" data-act="resDel" data-id="${c.id}" data-e="${x.id}" title="Confirmer la suppression">Suppr.</button>`
        : `<button class="del" data-act="resAskDel" data-e="${x.id}" title="Supprimer">✕</button>`}</span>` : canEdit ? `<span class="pm-btns"><button data-act="cls" data-step="1" data-id="${c.id}" data-t="${x.id}" ${m - u <= 0 ? 'disabled' : ''}>−</button><button data-act="cls" data-step="-1" data-id="${c.id}" data-t="${x.id}" ${u <= 0 ? 'disabled' : ''}>＋</button></span>` : ''}
      <span class="muted rc">${x.recharge === 'court' ? 'repos court' : 'repos long'}</span>
    </div>`;
  }).join('');
  const btn = (act, v, txt) => (canEdit ? `<button data-act="${act}" data-id="${c.id}" data-v="${v}">${txt}</button>` : '');
  return `<div class="card vital">
    <div class="vital-top">
      <div class="vital-pv">
        <span class="muted small">Points de vie ${gear(c, 'pvMax')}</span>
        <div class="counter">${btn('pv', -1, '−')}<div class="val"><input type="number" inputmode="numeric" class="num-in big" data-act-change="pvSet" data-id="${c.id}" value="${pv}" ${canEdit ? '' : 'readonly'}><small>/${max}</small></div>${btn('pv', 1, '＋')}</div>
      </div>
      <div class="vital-tmp">
        <span class="gold small">Temporaires</span>
        <div class="counter">${btn('pvt', -1, '−')}<div class="val"><input type="number" inputmode="numeric" class="num-in gold-in" data-act-change="pvtSet" data-id="${c.id}" value="${temp}" ${canEdit ? '' : 'readonly'}></div>${btn('pvt', 1, '＋')}</div>
      </div>
    </div>
    ${barrePV(max, pv, temp)}
    <div class="muted small vital-meta">max ${max} en chat · +${bonus} temp. en humain${humain ? ' · perdus au retour en chat' : ''}</div>
    ${canEdit && dernierChangement(c.id) ? `<button class="btn ghost sm annuler-b" data-act="annulerRes" data-id="${c.id}">↶ Annuler (${esc(dernierChangement(c.id).libelle)})</button>` : ''}
    ${ajTags(c, 'pvMax')}
    <div class="mini-bars">${pm.max ? mini('Magie', pm.max - pmU, pm.max, 'pm') : ''}${cls}
      ${ed && !ed.resId ? formRes(c) : canEdit ? `<div class="row gap-4 nowrap"><button class="mini-add" data-act="resNew" data-id="${c.id}">＋ Ressource (ki, rage, inspiration…)</button>${(c.resClasse || []).length ? `<button class="mini-add mini-del ${S.resSuppr === c.id ? 'on' : ''}" data-act="resSuppr" data-id="${c.id}" title="Supprimer une ressource">${S.resSuppr === c.id ? 'Terminé' : '🗑'}</button>` : ''}</div>` : ''}
    </div>
  </div>`;
}

export function sheetBody(c) {
  const id = c.id;
  const r = race(c.race);
  const niv = c.niveau || 1;
  const { humain } = etatPV(c);
  const st = statsDe(c);
  const fhMax = fhMaxDe(c);
  const fhR = fhResteRounds(c);
  const isOwner = c.ownerUid === S.user.uid;
  const canEdit = isOwner || S.user.isMD;
  const md = mdMode();
  const morts = nbMorts(c);

  if (md && S.noteFor !== id) {
    S.noteUnsub?.(); S.noteFor = id; S.note = '';
    S.noteUnsub = store.watchNote(id, (t) => { S.note = t; const el = document.getElementById('mdNote'); if (el && document.activeElement !== el) el.value = t; });
  }

  const tile = (key, l, v, extra = '') => `<div class="kpi">${gear(c, key)}<div class="l">${l}</div><div class="n">${v}${extra}</div>${ajTags(c, key)}</div>`;

  return `
    <div class="hero">
      <div class="img" style="background-image:url('${imgRace(r)}')"></div>
      <div class="txt">
        ${S.user.isMD && !isOwner ? `<div class="joueur-tag">${esc(c.joueur || 'Joueur')}</div>` : ''}
        <h1>${esc(c.nom || 'Chat sans nom')}</h1>
        <div class="muted">${esc(r?.nom || '?')} · ${esc(nomClasse(c))}${c.sousClasse ? ` (${esc(c.sousClasse)})` : ''} · niv. ${niv}</div>
        <div class="row mt-5">${statutBadge(c.statut)}${morts ? `<span class="badge bad" title="Retours de Bast : Bast l'a ramené ${morts} fois">✝ ${morts}</span>` : ''}${humain ? '<span class="badge warn">🧍 Forme humaine</span>' : ''}<span class="muted small">${esc(nomOrigine(c))}</span></div>
      </div>
    </div>

    ${S.user.isMD && !md ? `<div class="note-md mt-10">Vue joueur. Pour les morts, les ajustements ⚙ et la supervision, <a href="#/panel/${c.id}">ouvre ce chat dans le panneau MD</a>.</div>` : ''}
    ${c.commentaireMD ? `<div class="note-md ${c.statut === 'acorriger' ? 'bad' : ''} mt-10"><b>Message du MD</b><div class="prewrap">${esc(c.commentaireMD)}</div></div>` : ''}
    ${c.statut === 'brouillon' && isOwner ? `<div class="note-md mt-10">Brouillon : le MD ne l'a pas encore reçu. <a href="#/modifier/${c.id}">Terminer et soumettre</a></div>` : ''}

    ${ongletsFiche(c)}
    ${S.sheetTab === 'sorts' ? pageSorts(c, canEdit) + (S.ajEdit && S.ajEdit.catId === c.id ? ajSheet(c) : '') : S.sheetTab === 'comp' ? pageComp(c, canEdit) + (S.ajEdit && S.ajEdit.catId === c.id ? ajSheet(c) : '') : `
    <div class="section-title"><h3>En jeu</h3>${canEdit ? `<div class="row gap-4"><button class="btn sm" data-act="reposCourt" data-id="${c.id}">☕ Court</button><button class="btn sm" data-act="reposLong" data-id="${c.id}">🌙 Long</button></div>` : ''}</div>
    ${carteVitale(c, canEdit)}
    <div class="card mt-7">
      <div class="forme-switch" role="group" aria-label="Forme">
        <button class="${!humain ? 'on' : ''}" data-act="forme" data-id="${c.id}" data-v="chat" ${!canEdit ? 'disabled' : ''}>🐈 Forme de chat</button>
        <button class="${humain ? 'on' : ''}" data-act="forme" data-id="${c.id}" data-v="humain" ${!canEdit || (!humain && fhR <= 0) ? 'disabled' : ''}>🧍 Forme humaine</button>
      </div>
      <div class="tracker">
        <div class="lab"><b>Forme humaine ${gear(c, 'fh')}</b><span>${niv} min par repos long (1 par niveau) · en combat −1 round à chaque nouveau round</span>${ajTags(c, 'fh')}</div>
        <div class="counter">
          <div class="val" style="min-width:86px">${fmtRounds(fhR)}<small> / ${fhMax} min</small></div>
          ${canEdit ? `<button data-act="fh" data-id="${c.id}" data-v="1" title="Retirer 1 round" ${fhR <= 0 ? 'disabled' : ''}>−1 rd</button><button data-act="fh" data-id="${c.id}" data-v="10" title="Retirer 1 minute" ${fhR <= 0 ? 'disabled' : ''}>−1 min</button>` : ''}
        </div>
      </div>
    </div>

    ${xpCard(c)}

    <div class="section-title"><h3>⚔ Combat</h3></div>
    <div class="kpis kpis-3">
      ${tile('ca', 'CA', st.ca)}
      ${tile('init', 'Initiative', boutonJet(c, 'Initiative', st.init, canEdit, { avantage: st.initAv }), st.initAv ? '<sup class="gold" title="Avantage">A</sup>' : '')}
      ${tile('vitesse', 'Vitesse', `${st.vitesse}<small> m</small>`)}
      ${[['vol', '🕊 Vol'], ['nage', '🏊 Nage'], ['escalade', '🧗 Escalade']].filter(([k]) => st[k] || mdMode()).map(([k, l]) => tile(k, l, `${st[k]}<small> m</small>`)).join('')}
      ${tile('perc', 'Perc. passive', st.perc)}
      ${tile('dd', 'DD Ronron', st.dd)}
      <div class="kpi"><div class="l">Maîtrise</div><div class="n">${fmtMod(st.bm)}</div></div>
    </div>
    ${(() => { const ss = sortsStats(c); const cs = caracSortsDe(c); const sv = sauvegardesDe(c); return `<div class="card jets">
      <div class="jets-grid">${CARACS.map((k) => `<div class="${sv.includes(k.id) ? 'jprof' : ''}"><span class="l">${k.court}</span>${boutonJet(c, `Test de ${k.nom}`, mod(caracFinale(c, k.id)), canEdit)}${canEdit ? boutonJet(c, `Sauvegarde de ${k.nom}`, bonusJds(c, k.id), true, { classe: 'js jet-js', texte: `JS ${fmtMod(bonusJds(c, k.id))}` }) : `<span class="js" title="Jet de sauvegarde${sv.includes(k.id) ? ' (maîtrisé)' : ''}${reflexesFelins(c, k.id) ? ' · Réflexes félins +2' : ''}">JS ${fmtMod(bonusJds(c, k.id))}</span>`}</div>`).join('')}</div>
      <div class="jets-magie"><span>🔮 Attaque magique ${boutonJet(c, 'Attaque magique', ss.atk, canEdit)}</span><span>DD des sorts <b>${ss.dd}</b></span><span class="muted">${CARACS.find((x) => x.id === cs)?.court || ''}</span></div>
    </div>${canEdit ? champJetLibre(c) : ''}`; })()}
    ${(() => { const sj = sautsDe(c); return `<div class="card saut-card">
      <div class="row between nowrap"><span><span class="muted small">Saut</span><br><b>${String(sj.l).replace('.', ',')} m</b> <span class="muted small">en longueur</span> · <b>${String(sj.h).replace('.', ',')} m</b> <span class="muted small">en hauteur</span></span>
      <span class="row gap-0">${gear(c, 'sautL')}${gear(c, 'sautH')}</span></div>
      <p class="muted small m-3-0">${sj.sansElan ? '🐈 Bond de chat : sans élan nécessaire' : 'Avec 3 m d\'élan ; sans élan, moitié'}${c.race === 'norvegien' && c.raceOption === 'bond-extraordinaire' ? ' · Bond extraordinaire ×3' : ''}</p>
      ${ajTags(c, 'sautL')}${ajTags(c, 'sautH')}
    </div>`; })()}
    ${armureEtArmes(c, canEdit)}
    ${resistances(c, canEdit)}

    ${inventaire(c, canEdit)}

    ${carnet(c, canEdit)}

    ${sheetCore(c)}

    ${md ? mdPanel(c) : ''}

    ${canEdit ? `
    <div class="row mt-15">
      ${c.statut === 'valide' ? `<a class="btn ${xpInfo(c).aMonter ? 'gold' : ''} grow" href="#/niveau/${c.id}">⬆ Monter de niveau</a>` : ''}
      ${c.statut === 'valide' && !mdMode() ? '' : `<a class="btn grow" href="#/modifier/${c.id}">✎ Modifier la fiche</a>
      ${S.confirm === `del-${c.id}`
        ? `<button class="btn danger" data-act="del" data-id="${c.id}">Confirmer la suppression</button>`
        : `<button class="btn danger" data-act="askDel" data-id="${c.id}">Supprimer</button>`}`}
    </div>
    ${c.statut === 'valide' && !mdMode() ? `<p class="muted small mt-5">${S.user?.isMD ? `Fiche validée : pour la modifier ou la supprimer, passe par le <a href="#/panel/${c.id}">panneau du MD</a>.` : 'Fiche validée par le MD : seule la montée de niveau est possible. Pour corriger autre chose, demande au MD.'}</p>` : ''}` : ''}
    ${S.ajEdit && S.ajEdit.catId === c.id ? ajSheet(c) : ''}`}`;
}

// Fenêtre d'ajustement (MD)
export function ajSheet(c) {
  const key = S.ajEdit.key;
  const list = c.ajust?.[key] || [];
  return `
    <div class="backdrop" data-act="ajClose"></div>
    <div class="bsheet" role="dialog" aria-label="Ajuster">
      <div class="row between mb-6"><h3>⚙ ${esc(libelleAj(c, key))}</h3><button class="btn sm ghost" data-act="ajClose">Fermer</button></div>
      <p class="muted small">Ajustements du MD, visibles par le joueur avec leur libellé. Valeur positive ou négative.</p>
      ${list.length ? list.map((x) => `
        <div class="inv-row"><span class="qte">${x.v > 0 ? '+' : '−'}${Math.abs(x.v)}</span><span class="grow">${esc(x.l || 'Sans libellé')}</span>
        <button class="btn ghost sm" data-act="ajDel" data-id="${c.id}" data-e="${x.id}" aria-label="Retirer">🗑</button></div>`).join('') : '<p class="muted small">Aucun ajustement.</p>'}
      <div class="row nowrap mt-8">
        <input type="number" id="ajV" inputmode="numeric" value="1" class="w-80">
        <input type="text" id="ajL" class="grow" placeholder="Libellé (ex. Anneau de protection)">
      </div>
      <button class="btn gold block mt-6" data-act="ajAdd" data-id="${c.id}">Ajouter</button>
    </div>`;
}

export function formRes(c, x = {}) {
  return `
    <div class="inv-form res-form">
      <div class="chips mb-6">${PRESETS_RESSOURCES.map(([n, rc]) => `<button class="chip" data-act="resPreset" data-n="${esc(n)}" data-r="${rc}">${esc(n)}</button>`).join('')}</div>
      <input type="text" id="rNom" value="${esc(x.nom)}" placeholder="Nom (ex. Points de focus)">
      <div class="row nowrap mt-5">
        <label class="grow small"><span class="muted">Maximum</span><input type="number" id="rMax" inputmode="numeric" min="0" value="${x.max ?? 2}"></label>
        <label class="grow small"><span class="muted">Se recharge</span><select id="rRec"><option value="long" ${x.recharge !== 'court' ? 'selected' : ''}>Repos long</option><option value="court" ${x.recharge === 'court' ? 'selected' : ''}>Repos court</option></select></label>
      </div>
      <div class="row end mt-6">
        ${x.id ? (S.confirm === `res-${x.id}` ? `<button class="btn danger sm" data-act="resDel" data-id="${c.id}" data-e="${x.id}">Confirmer</button>` : `<button class="btn danger sm" data-act="resAskDel" data-e="${x.id}">Supprimer</button>`) : ''}
        <span class="grow"></span>
        <button class="btn ghost sm" data-act="resCancel">Annuler</button>
        <button class="btn primary sm" data-act="resSave" data-id="${c.id}">Enregistrer</button>
      </div>
    </div>`;
}

export function armureEtArmes(c, canEdit) {
  const a = c.armure || { type: 'aucune' };
  const ca = caDe(c);
  const humain = c.ressources?.forme === 'humain';
  const edA = S.editArmure === c.id;
  const edW = S.editArme && S.editArme.catId === c.id ? S.editArme : null;
  const formA = `
    <div class="inv-form">
      <select id="aPick" data-act-change="aPick" class="mb-5"><option value="">Depuis le catalogue…</option>${OBJETS.armures.map((x) => `<option value="${x.id}">${esc(x.nom)} (${esc(x.ca)})</option>`).join('')}</select>
      <input type="text" id="aNom" value="${esc(a.nom)}" placeholder="Nom (ex. Cuir clouté)">
      <div class="row nowrap mt-5">
        <label class="grow small"><span class="muted">Type</span><select id="aType">${Object.entries(TYPES_ARMURE).map(([k, t]) => `<option value="${k}" ${a.type === k ? 'selected' : ''}>${t.nom}</option>`).join('')}</select></label>
        <label class="small w-90"><span class="muted">CA de base</span><input type="number" id="aBase" inputmode="numeric" value="${a.base ?? 11}"></label>
        <label class="small w-80"><span class="muted">Magie</span><input type="number" id="aMagie" inputmode="numeric" value="${a.magie ?? 0}"></label>
      </div>
      <label class="row small m-5-0 pointeur"><input type="checkbox" id="aBouclier" ${a.bouclier ? 'checked' : ''}> <span>Bouclier (+2, forme humaine seulement)</span></label>
      <label class="row small m-4-0 pointeur"><input type="checkbox" id="aAjustee" ${a.ajustee ? 'checked' : ''}> <span>Armure ajustée (protège aussi en forme de chat)</span></label>
      <div class="row end mt-6"><button class="btn ghost sm" data-act="armureCancel">Annuler</button><button class="btn primary sm" data-act="armureSave" data-id="${c.id}">Enregistrer</button></div>
    </div>`;
  const tArm = TYPES_ARMURE[a.type] || TYPES_ARMURE.aucune;
  const descA = a.type && a.type !== 'aucune'
    ? `<b>${esc(a.nom || tArm.nom)}</b> <span class="muted small">${tArm.nom} · ${a.base ?? 11}${tArm.dexMax ? ` + Dex${tArm.dexMax < 99 ? ' (max 2)' : ''}` : ''}${Number(a.magie) ? ` · +${a.magie} magique` : ''}${a.ajustee ? ' · ✦ ajustée' : ''}</span>`
    : '<b>Sans armure</b> <span class="muted small">10 + Dex</span>';
  const griffes = { nom: 'Griffes', carac: 'finesse', maitrise: true, des: '1d4', type: 'Tranchant', proprietes: 'Arme naturelle · Finesse · forme de chat' };
  const ligneArme = (w, fixe) => {
    const at = attaqueDe(c, w);
    const off = fixe ? humain : !humain;
    return `<div class="inv-row">
      <span class="grow ${off ? 'indispo-row' : ''}"><b>${esc(w.nom)}</b> ${boutonJet(c, `Attaque : ${w.nom}`, at.toucher, canEdit)}${!fixe && w.ajustee ? ' <span class="badge chat">✦ ajustée</span>' : ''}${!fixe && !humain ? `<br><span class="small" style="color:var(--warn)">${w.ajustee ? 'Portée, mais pas de mains en chat' : 'Non ajustée : tombe au retour en chat'}</span>` : ''}<br><span class="small">${boutonDes(c, `Dégâts : ${w.nom}`, at.degats, canEdit)} ${esc((w.type || '').toLowerCase())}</span>${w.proprietes ? ` <span class="muted small">· ${esc(w.proprietes)}</span>` : ''}</span>
      ${!fixe && canEdit ? `<button class="btn ghost sm" data-act="armeEdit" data-id="${c.id}" data-e="${w.id}" aria-label="Modifier">✎</button>` : ''}
    </div>`;
  };
  const formW = (w = {}) => `
    <div class="inv-form">
      <select id="wPick" data-act-change="wPick" class="mb-5"><option value="">Depuis le catalogue…</option>${OBJETS.armes.map((a) => `<option value="${a.id}">${esc(a.nom)} (${esc(a.des)})</option>`).join('')}</select>
      <input type="text" id="wNom" value="${esc(w.nom)}" placeholder="Arme (ex. Rapière, sort Flèche lumineuse)">
      <div class="row nowrap mt-5">
        <label class="grow small"><span class="muted">Caractéristique</span><select id="wCarac">${[['for', 'Force'], ['dex', 'Dextérité'], ['finesse', 'Finesse (meilleure For/Dex)'], ['int', 'Intelligence'], ['sag', 'Sagesse'], ['cha', 'Charisme'], ['', 'Aucune']].map(([k, l]) => `<option value="${k}" ${(w.carac ?? 'for') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="small w-80"><span class="muted">Magie</span><input type="number" id="wBonus" inputmode="numeric" value="${w.bonus ?? 0}"></label>
      </div>
      <div class="row nowrap mt-5">
        <label class="small w-90"><span class="muted">Dés</span><input type="text" id="wDes" value="${esc(w.des || '1d6')}"></label>
        <label class="grow small"><span class="muted">Type de dégâts</span><select id="wType">${TYPES_DEGATS.map((t) => `<option ${(w.type || 'Perforant') === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      </div>
      <input type="text" id="wProp" class="mt-5" value="${esc(w.proprietes)}" placeholder="Propriétés (ex. Légère, Portée 24/96 m)">
      <label class="row small m-5-0 pointeur"><input type="checkbox" id="wMaitrise" ${w.maitrise !== false ? 'checked' : ''}> <span>Maîtrisée (+ bonus de maîtrise)</span></label>
      <label class="row small m-4-0 pointeur"><input type="checkbox" id="wAjustee" ${w.ajustee ? 'checked' : ''}> <span>Ajustée (reste portée au changement de forme)</span></label>
      <div class="row end mt-6">
        ${w.id ? (S.confirm === `arme-${w.id}` ? `<button class="btn danger sm" data-act="armeDel" data-id="${c.id}" data-e="${w.id}">Confirmer</button>` : `<button class="btn danger sm" data-act="armeAskDel" data-e="${w.id}">Supprimer</button>`) : ''}
        <span class="grow"></span>
        <button class="btn ghost sm" data-act="armeCancel">Annuler</button><button class="btn primary sm" data-act="armeSave" data-id="${c.id}">Enregistrer</button>
      </div>
    </div>`;
  return `
    <div class="card mt-9">
      <div class="row between"><span class="muted small">Armure</span>${canEdit && !edA ? `<button class="btn ghost sm" data-act="armureEdit" data-id="${c.id}">✎</button>` : ''}</div>
      ${edA ? formA : `<div class="m-2-3">${descA}${a.bouclier ? ' <span class="badge muted">🛡 Bouclier</span>' : ''}</div>
        ${a.type && a.type !== 'aucune' && !ca.porte ? '<p class="small" style="color:var(--warn);margin:0">Armure non ajustée : elle ne protège pas en forme de chat.</p>' : ''}
        ${a.bouclier && !ca.bouclier ? '<p class="small muted m-0">Le bouclier ne compte qu\'en forme humaine.</p>' : ''}`}
      <div class="row between mt-9"><span class="muted small">Armes et attaques</span>${canEdit && !edW ? `<button class="btn ghost sm" data-act="armeNew" data-id="${c.id}">＋ Arme</button>` : ''}</div>
      ${ligneArme(griffes, true)}
      ${(c.armes || []).map((w) => (edW && edW.armeId === w.id ? formW(w) : ligneArme(w, false))).join('')}
      ${edW && !edW.armeId ? formW() : ''}
    </div>`;
}

export function resistances(c, canEdit) {
  const list = c.resistances || [];
  const ed = S.editResist === c.id;
  const lib = { res: 'Résistance', imm: 'Immunité', vul: 'Vulnérabilité' };
  return `
    <div class="card mt-9">
      <div class="row between"><span class="muted small">Résistances, immunités, vulnérabilités</span>${canEdit && !ed ? `<button class="btn ghost sm" data-act="resistNew" data-id="${c.id}">＋</button>` : ''}</div>
      <div class="chips mt-4">
        ${list.map((x) => `<span class="chip resist ${x.type}" title="${esc(x.source || '')}">${x.type === 'imm' ? '⛨' : x.type === 'vul' ? '⚠' : '🛡'} ${esc(x.degat)} · ${lib[x.type] || ''}${x.source ? ` <span class="muted">(${esc(x.source)})</span>` : ''}${canEdit ? ` <button class="x" data-act="resistDel" data-id="${c.id}" data-e="${x.id}" aria-label="Retirer">✕</button>` : ''}</span>`).join('') || (ed ? '' : '<span class="muted small">Aucune.</span>')}
      </div>
      ${ed ? `
      <div class="inv-form mt-6">
        <div class="row nowrap">
          <select id="xType" style="width:45%"><option value="res">Résistance</option><option value="imm">Immunité</option><option value="vul">Vulnérabilité</option></select>
          <select id="xDegat" class="grow">${TYPES_DEGATS.map((t) => `<option>${t}</option>`).join('')}<option value="__autre">Autre (état, etc.)…</option></select>
        </div>
        <input type="text" id="xAutre" class="mt-5" placeholder="Si « Autre » : ex. Charmé, Empoisonné">
        <input type="text" id="xSource" class="mt-5" placeholder="Source (ex. Paladin, Anneau)">
        <div class="row end mt-6"><button class="btn ghost sm" data-act="resistCancel">Annuler</button><button class="btn primary sm" data-act="resistSave" data-id="${c.id}">Ajouter</button></div>
      </div>` : ''}
    </div>`;
}

export function ongletsFiche(c) {
  const t = S.sheetTab || 'fiche';
  const nb = (c.sorts || []).length;
  return `<div class="sheet-tabs">
    ${[['fiche', '📜 Fiche'], ['sorts', `✨ Sorts${nb ? ` <small>${nb}</small>` : ''}`], ['comp', 'Compétences']].map(([k, l]) => `<button class="${t === k ? 'on' : ''}" data-act="sheetTab" data-v="${k}">${l}</button>`).join('')}
  </div>`;
}

export function xpCard(c) {
  const x = xpInfo(c);
  return `
    <div class="section-title"><h3>✨ Expérience</h3></div>
    <div class="card xp-card">
      <div class="row" style="justify-content:space-between;align-items:baseline;flex-wrap:nowrap">
        <span><b style="font-size:1.4rem">${fmtXp(x.xp)}</b> <span class="muted small">XP</span></span>
        <span class="muted small">${x.suiv == null ? 'Niveau maximal' : `niveau ${(Number(c.niveau) || 1) + 1} à ${fmtXp(x.suiv)}`}</span>
      </div>
      <div class="pm-bar"><span style="width:${x.pct}%"></span></div>
      ${x.aMonter ? `<p class="small gold m-6-0">⭐ Seuil du niveau ${x.atteint} atteint${c.ownerUid === S.user?.uid ? ` : <a href="#/niveau/${c.id}">monte de niveau</a>.` : '.'}</p>` : ''}
    </div>`;
}

export function mdPanel(c) {
  return `
    <div class="section-title"><h3>👁 Supervision MD</h3></div>
    <div class="card md-panel">
      <div class="row between nowrap mb-8"><span class="muted small">Retours de Bast (morts)</span>
        <div class="counter compact"><button data-act="mort" data-id="${c.id}" data-v="-1">−</button><div class="val" style="color:${nbMorts(c) ? 'var(--bad)' : 'inherit'}">${nbMorts(c)}</div><button data-act="mort" data-id="${c.id}" data-v="1">＋</button></div></div>
      <span class="muted small">Expérience : ${fmtXp(c.xp)} XP</span>
      <div class="row nowrap m-4-10">
        <input type="number" inputmode="numeric" id="xpChat" placeholder="XP (− pour retirer)" class="num-in" style="width:100%">
        <button class="btn sm gold" data-act="xpChat" data-id="${c.id}">Donner</button>
      </div>
      ${(c.niveaux || []).length ? `<p class="muted small" style="margin:-.6rem 0 1rem">Montées de niveau : ${c.niveaux.map((h) => `niv. ${h.niv}${h.choix ? ` (${esc(h.choix)})` : ''}${h.sousClasse ? ` · ${esc(h.sousClasse)}` : ''} le ${esc(h.le)}`).join(' ; ')}</p>` : ''}
      <span class="muted small">Statut de la fiche</span>
      <div class="chips m-4-10">
        ${Object.entries(STATUTS).map(([k, s]) => `<button class="chip ${c.statut === k ? 'on' : ''}" data-act="mdStatut" data-id="${c.id}" data-v="${k}">${s.nom}</button>`).join('')}
      </div>
      <label class="field"><span>Message au joueur (visible sur sa fiche)</span><textarea id="mdComment">${esc(c.commentaireMD)}</textarea></label>
      <label class="field"><span>Notes privées du MD (invisibles pour le joueur)</span><textarea id="mdNote" placeholder="Secrets, accroches, liens avec la trame…">${esc(S.noteFor === c.id ? S.note : '')}</textarea></label>
      <button class="btn gold block" data-act="mdSave" data-id="${c.id}">Enregistrer</button>
    </div>`;
}

modales.push(() => (S.confirmForme ? modaleForme() : ''));

Object.assign(actions, {
  annulerRes(t) { annulerRes(t.dataset.id); },
  imprimer() { window.print(); },
  back: (t) => go(t.dataset.to),
  // fiche
  pv(t) { patchRes(t.dataset.id, (r, c) => modifierPV(r, c, Number(t.dataset.v))); },
  pvt(t) { patchRes(t.dataset.id, (r) => { r.pvTemp = Math.max(0, (r.pvTemp || 0) + Number(t.dataset.v)); }); },
  reposCourt(t) {
    patchRes(t.dataset.id, (r, c) => { (c.resClasse || []).filter((x) => x.recharge === 'court').forEach((x) => { if (r.cls) delete r.cls[x.id]; }); });
    toast('Repos court : ressources « repos court » rechargées.');
  },
  cls(t) {
    patchRes(t.dataset.id, (r, c) => {
      const x = (c.resClasse || []).find((y) => y.id === t.dataset.t); if (!x) return;
      r.cls = r.cls || {};
      const n = resMax(c, x);
      r.cls[x.id] = stepOuPip(r.cls[x.id] || 0, n, t);
    });
  },
  ajOpen(t) { S.ajEdit = { catId: t.dataset.id, key: t.dataset.k }; render(); setTimeout(() => document.getElementById('ajL')?.focus(), 30); },
  ajClose() { S.ajEdit = null; render(); },
  ajAdd(t) {
    const v = Number(document.getElementById('ajV').value);
    const l = document.getElementById('ajL').value.trim();
    if (!v) return toast('Indique une valeur non nulle.');
    saveAjust(t.dataset.id, (a) => { const k = S.ajEdit.key; a[k] = [...(a[k] || []), { id: uid(), v, l }]; });
  },
  ajDel(t) { saveAjust(t.dataset.id, (a) => { const k = S.ajEdit.key; a[k] = (a[k] || []).filter((x) => x.id !== t.dataset.e); if (!a[k].length) delete a[k]; }); },
  // onglets, sorts, compétences
  sheetTab(t) { S.sheetTab = t.dataset.v; S.editRes = null; render(); },
  // ressources de classe
  resNew(t) { S.editRes = { catId: t.dataset.id, resId: null, ou: t.dataset.ou || '' }; render(); },
  resEdit(t) { S.editRes = { catId: t.dataset.id, resId: t.dataset.e }; render(); },
  resCancel() { S.editRes = null; render(); },
  resPreset(t) { document.getElementById('rNom').value = t.dataset.n; document.getElementById('rRec').value = t.dataset.r; },
  resSave(t) {
    const nom = document.getElementById('rNom').value.trim();
    if (!nom) return toast('Donne un nom à la ressource.');
    const x = { nom, max: Math.max(0, Number(document.getElementById('rMax').value) || 0), recharge: document.getElementById('rRec').value };
    const d = document.getElementById('rDesc'); if (d) x.desc = d.value.trim();
    const so = document.getElementById('rSource'); if (so) x.source = so.value.trim();
    const cc = S.cats.find((y) => y.id === t.dataset.id);
    const o = cc && optionNommee(cc, nom);
    if (o) { Object.assign(x, { type: o.type, lien: o.lien || '', prereq: o.prereq || '' }); if (!x.desc) x.desc = o.desc || ''; }
    const eid = S.editRes?.resId;
    saveListe(t.dataset.id, 'resClasse', (l) => { if (eid) Object.assign(l.find((y) => y.id === eid) || {}, x); else l.push({ id: uid(), ...x }); }, () => { S.editRes = null; });
  },
  resSuppr(t) { S.resSuppr = S.resSuppr === t.dataset.id ? null : t.dataset.id; S.confirm = null; render(); },
  resAskDel(t) { S.confirm = `res-${t.dataset.e}`; render(); },
  resDel(t) { S.confirm = null; saveListe(t.dataset.id, 'resClasse', (l) => { const i = l.findIndex((y) => y.id === t.dataset.e); if (i >= 0) l.splice(i, 1); }, () => { S.editRes = null; }); },
  // armure et armes
  armureEdit(t) { S.editArmure = t.dataset.id; render(); },
  armureCancel() { S.editArmure = null; render(); },
  async armureSave(t) {
    const c = S.cats.find((x) => x.id === t.dataset.id); if (!c) return;
    const g = (i) => document.getElementById(i);
    c.armure = { nom: g('aNom').value.trim(), type: g('aType').value, base: Number(g('aBase').value) || 10, magie: Number(g('aMagie').value) || 0, bouclier: g('aBouclier').checked, ajustee: g('aAjustee').checked };
    S.editArmure = null; render();
    try { await store.updateCat(c.id, { armure: c.armure }); } catch (e) { console.error(e); toast("Échec de l'enregistrement"); }
  },
  armeNew(t) { S.editArme = { catId: t.dataset.id, armeId: null }; render(); },
  armeEdit(t) { S.editArme = { catId: t.dataset.id, armeId: t.dataset.e }; render(); },
  armeCancel() { S.editArme = null; render(); },
  armeSave(t) {
    const g = (i) => document.getElementById(i);
    const nom = g('wNom').value.trim(); if (!nom) return toast("Donne un nom à l'arme.");
    const w = { nom, carac: g('wCarac').value, bonus: Number(g('wBonus').value) || 0, des: g('wDes').value.trim() || '1d4', type: g('wType').value, proprietes: g('wProp').value.trim(), maitrise: g('wMaitrise').checked, ajustee: g('wAjustee').checked };
    const eid = S.editArme?.armeId;
    saveListe(t.dataset.id, 'armes', (l) => { if (eid) Object.assign(l.find((y) => y.id === eid) || {}, w); else l.push({ id: uid(), ...w }); }, () => { S.editArme = null; });
  },
  armeAskDel(t) { S.confirm = `arme-${t.dataset.e}`; render(); },
  armeDel(t) { S.confirm = null; saveListe(t.dataset.id, 'armes', (l) => { const i = l.findIndex((y) => y.id === t.dataset.e); if (i >= 0) l.splice(i, 1); }, () => { S.editArme = null; }); },
  // résistances
  resistNew(t) { S.editResist = t.dataset.id; render(); },
  resistCancel() { S.editResist = null; render(); },
  resistSave(t) {
    const g = (i) => document.getElementById(i);
    let degat = g('xDegat').value;
    if (degat === '__autre') degat = g('xAutre').value.trim();
    if (!degat) return toast('Précise le type.');
    const x = { id: uid(), type: g('xType').value, degat, source: g('xSource').value.trim() };
    saveListe(t.dataset.id, 'resistances', (l) => l.push(x), () => { S.editResist = null; });
  },
  resistDel(t) { saveListe(t.dataset.id, 'resistances', (l) => { const i = l.findIndex((y) => y.id === t.dataset.e); if (i >= 0) l.splice(i, 1); }); },
  forme(t) {
    const c = S.cats.find((x) => x.id === t.dataset.id); if (!c) return;
    const humain = c.ressources?.forme === 'humain';
    if (t.dataset.v === 'humain' && !humain) {
      if (fhResteRounds(c) <= 0) return toast('Réserve de forme humaine épuisée.');
      S.confirmForme = c.id; render(); return;
    }
    if (t.dataset.v === 'chat' && humain) patchRes(c.id, (r) => retourChat(r));
  },
  formeAnnule() { S.confirmForme = null; render(); },
  formeValide(t) {
    S.confirmForme = null;
    patchRes(t.dataset.id, (r, c) => {
      const bonus = pvMax(c) - pvChat(c);
      r.forme = 'humain'; r.pvTempAvant = r.pvTemp || 0; r.pvTemp = (r.pvTemp || 0) + bonus;
      toast(`Forme humaine : +${bonus} PV temporaires (${r.pvTemp} au total).`);
    });
  },
  fh(t) {
    patchRes(t.dataset.id, (r, c) => {
      const max = fhMaxDe(c) * 10;
      r.fhRounds = Math.min(max, fhUtiliseRounds(r) + Number(t.dataset.v)); delete r.fhUtilise;
      if (r.fhRounds >= max && r.forme === 'humain') { retourChat(r); toast('Réserve épuisée : retour en forme de chat.'); }
    });
  },
  mort(t) {
    const plus = Number(t.dataset.v) > 0;
    if (!S.user.isMD) return;
    const c = S.cats.find((x) => x.id === t.dataset.id); if (!c) return;
    c.morts = Math.max(0, nbMorts(c) + Number(t.dataset.v));
    render();
    store.updateCat(c.id, { morts: c.morts }).catch((e) => { console.error(e); toast('Échec.'); });
    if (plus) toast('Bast le ramène… à quel prix ?');
  },
  reposLong(t) { patchRes(t.dataset.id, (r, c) => Object.assign(r, reposLong(r, c))); toast('Repos long : ressources rechargées.'); },
  askDel(t) {
    if (ficheVerrouillee(t.dataset.id)) return toast('Fiche validée : seul le MD peut la supprimer.'); S.confirm = `del-${t.dataset.id}`; render(); setTimeout(() => { if (S.confirm === `del-${t.dataset.id}`) { S.confirm = null; render(); } }, 5000); },
  async del(t) {
    S.confirm = null;
    if (ficheVerrouillee(t.dataset.id)) return toast('Fiche validée : seul le MD peut la supprimer.');
    try { await store.deleteCat(t.dataset.id); toast('Chat supprimé.'); go(S.user.isMD && route().name !== 'chats' ? '#/panel' : '#/chats'); }
    catch (e) { console.error(e); toast('Suppression impossible.'); }
  },
  xpChat(t) {
    if (!S.user.isMD) return;
    const c = S.cats.find((x) => x.id === t.dataset.id); if (!c) return;
    const v = Math.round(Number(String(document.getElementById('xpChat').value).replace(',', '.')));
    if (!v) return toast('Indique un nombre de XP.');
    const xp = Math.max(0, (Number(c.xp) || 0) + v);
    c.xp = xp; render();
    store.updateCat(c.id, { xp }).catch((e) => { console.error(e); toast('Échec.'); });
    toast(`${v > 0 ? '+' : ''}${v} XP → ${c.nom || 'chat'} (${fmtXp(xp)}).`);
  },
  async mdStatut(t) {
    const c = S.cats.find((x) => x.id === t.dataset.id); c.statut = t.dataset.v;
    const com = document.getElementById('mdComment')?.value;
    const note = document.getElementById('mdNote')?.value;
    render();
    const el1 = document.getElementById('mdComment'); if (el1 && com != null) el1.value = com;
    const el2 = document.getElementById('mdNote'); if (el2 && note != null) el2.value = note;
    try { await store.updateCat(c.id, { statut: c.statut }); toast(`Statut : ${STATUTS[c.statut].nom}`); } catch (e) { console.error(e); toast('Échec.'); }
  },
  async mdSave(t) {
    const id = t.dataset.id;
    const com = document.getElementById('mdComment').value;
    const note = document.getElementById('mdNote').value;
    try {
      await Promise.all([store.updateCat(id, { commentaireMD: com }), store.saveNote(id, note)]);
      S.note = note; toast('Enregistré.');
    } catch (e) { console.error(e); toast('Échec.'); }
  },
});

Object.assign(changeActions, {
  wPick(el) {
    const a = OBJETS.armes.find((x) => x.id === el.value); if (!a) return;
    const g = (i) => document.getElementById(i);
    g('wNom').value = a.nom; g('wDes').value = a.des; g('wType').value = a.type; g('wProp').value = a.proprietes === '—' ? '' : a.proprietes;
    g('wCarac').value = /Finesse/.test(a.proprietes) ? 'finesse' : /distance/.test(a.categorie) ? 'dex' : 'for';
  },
  aPick(el) {
    const a = OBJETS.armures.find((x) => x.id === el.value); if (!a) return;
    const g = (i) => document.getElementById(i);
    if (a.type === 'bouclier') { g('aBouclier').checked = true; return; }
    g('aNom').value = a.nom; g('aType').value = a.type; g('aBase').value = a.base;
  },
  pvtSet(el) { const v = Number(el.value); patchRes(el.dataset.id, (r) => { r.pvTemp = Math.max(0, Number.isFinite(v) ? v : 0); }); },
  pvSet(el) { const v = Number(el.value); patchRes(el.dataset.id, (r, c) => { r.pv = Math.max(0, Math.min(pvChat(c), Number.isFinite(v) ? v : 0)); }); },
});
