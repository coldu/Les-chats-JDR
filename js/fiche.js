// Fiche de jeu d'un chat (onglets Fiche, Sorts, Compétences) et ses actions.
import { store } from './store.js';
import {
  AIDEDD_SORTS, aj, attaqueDe, bm, bonusComp, bonusJds, caDe, caracFinale, CARACS, caracSortsDe, catalogue, classe,
  COMPETENCES, COUT_PM, demandeLien, DONS, estParchemin, etatPV, fhMaxDe, fhResteRounds, fhUtiliseRounds, fmtMod,
  fmtRounds, fmtXp, liensMax, listeClasseDe, MANIFESTATIONS, MANOEUVRES, mod, niveauComp, NOMS_LANCEUR, noteObjet,
  OBJETS, origine, parcheminDe, pmDe, PRESETS_RESSOURCES, pvChat, pvMax, race, reflexesFelins, resMax, sansPrixNiRarete,
  sautsDe, sauvegardesDe, SOCLE, sortDuParchemin, SORTS, sortsStats, statsDe, STATUTS, traitsDe, typeLanceur,
  TYPES_ARMURE, TYPES_DEGATS, usagesMax, wikiUrl, xpInfo,
} from './data.js';
import {
  actions, AIDEDD_CLASSES, ajTags, badgeSource, barrePV, champParchemin, changeActions, chargerDescSorts, CLASSES_SORTS,
  competencesDe, descHtml, detailParchemin, esc, ficheVerrouillee, formeBadge, gear, go, imgRace, inputActions, jauge,
  mdMode, modales, modifierPV, nbMorts, nomCl, nomClasse, nomOrigine, NOMS_NIV, patchRes, plat, render, reposLong,
  retourChat, route, S, saveAjust, saveInventaire, saveJournal, saveListe, shell, stars, statutBadge, stepOuPip, toast,
  uid, usagesTxt,
} from './ui.js';

export function modaleForme() {
  const c = S.cats.find((x) => x.id === S.confirmForme); if (!c) return '';
  const res = c.ressources || {};
  const bonus = pvMax(c) - pvChat(c); const avant = res.pvTemp || 0;
  return `
    <div class="backdrop" data-act="formeAnnule"></div>
    <div class="bsheet" role="dialog" aria-label="Forme humaine">
      <h3 style="margin-top:0">🧍 ${esc(c.nom || 'Ce chat')} passe en forme humaine ?</h3>
      <p class="small">+<b>${bonus}</b> PV temporaires${avant ? ` (s'ajoutent aux ${avant} déjà présents : <b>${avant + bonus}</b> au total)` : ''}.<br>
      <span class="muted">Réserve restante : ${fmtRounds(fhResteRounds(c))}. En combat, le temps se décompte tout seul (1 round à chaque nouveau round) ; hors combat, retire les minutes avec −1 min.</span></p>
      <div class="row end" style="margin-top:.8rem"><button class="btn ghost sm" data-act="formeAnnule">Annuler</button><button class="btn primary sm" data-act="formeValide" data-id="${c.id}">Se transformer</button></div>
    </div>`;
}

export const LIBELLES_AJ = {
  ca: "Classe d'armure", init: 'Initiative', vitesse: 'Vitesse (m)', perc: 'Perception passive', dd: 'DD du Ronron',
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
  const b = bm(niv);
  const comps = competencesDe(c);
  return `
    <div class="section-title"><h3>Caractéristiques</h3></div>
    <div class="carac-grid">
      ${CARACS.map((k) => { const v = caracFinale(c, k.id); return `<div class="carac">${gear(c, 'car.' + k.id)}<div class="c">${k.court}</div><div class="m">${fmtMod(mod(v))}</div><div class="v">${v}</div>${ajTags(c, 'car.' + k.id)}</div>`; }).join('')}
    </div>


    <div class="section-title"><h3>${preview ? 'Traits et capacités' : 'Origine et classe'}</h3></div>
    <div class="card">
      ${r && preview ? `<details class="acc"><summary>${esc(r.nom)} ${stars(r.puissance)}</summary><div>
        ${traitsDe(c).map((t) => `<div class="trait"><div class="h"><b>${esc(t.nom)}</b>${formeBadge(t.forme)}${t.usages ? `<span class="badge muted">${usagesTxt(t, niv)}</span>` : ''}</div><p>${esc(t.texte)}</p></div>`).join('') || '<p class="muted">Option non choisie.</p>'}
        ${r.choixIncantation && c.caracIncantation ? `<p class="small muted" style="margin-top:.5rem">Caractéristique d'incantation : ${CARACS.find((x) => x.id === c.caracIncantation)?.nom}</p>` : ''}
      </div></details>` : ''}
      ${preview ? `<details class="acc"><summary>Socle commun des Gardiens</summary><div>
        ${SOCLE.map(([n, t]) => `<div class="trait"><div class="h"><b>${n}</b></div><p>${esc(t)}</p></div>`).join('')}
      </div></details>` : ''}
      <details class="acc"><summary>Origine : ${esc(nomOrigine(c))}</summary><div>
        ${o && !o.libre ? `<p class="small">Don : <b>${esc(o.don)}</b><br>Outil : ${esc(o.outil)}</p>` : `<p class="small">Don : ${esc(c.origineDon || '—')}</p>`}
      </div></details>
      <details class="acc"><summary>Classe : ${esc(nomClasse(c))}${c.sousClasse ? ` (${esc(c.sousClasse)})` : ''}</summary><div>
        <p class="small">Niveau ${niv} · Dé de vie d${c.deVie || classe(c.classe)?.de || 8}</p>
        <p class="small" style="margin:0"><a href="${AIDEDD_CLASSES}" target="_blank" rel="noopener">Règles 2024 en français (AideDD) ↗</a>${wikiUrl(classe(c.classe)) ? ` · <a href="${wikiUrl(classe(c.classe))}" target="_blank" rel="noopener">dnd5e.wikidot ↗</a>` : ''}</p>
      </div></details>
    </div>

    ${(c.pelage || c.apparenceHumaine || c.personnalite || c.histoire) ? `
    <div class="section-title"><h3>Identité</h3></div>
    <div class="card">
      ${[['Pelage et allure', c.pelage], ['Apparence humaine', c.apparenceHumaine], ['Personnalité', c.personnalite], ['Histoire', c.histoire]]
        .filter(([, v]) => v).map(([l, v]) => `<details class="acc" open><summary>${l}</summary><div class="prewrap muted">${esc(v)}</div></details>`).join('')}
      ${r ? `<p class="small" style="margin:.5rem 0 0"><span class="gold">Marque féline :</span> <span class="muted">${esc(r.marque)}</span></p>` : ''}
    </div>` : ''}`;
}

export function viewSheet(id) {
  const c = S.cats.find((x) => x.id === id);
  if (!c) return shell({ title: 'Fiche', back: '#/chats', body: `<p class="empty">${S.loaded ? 'Ce chat est introuvable.' : 'Chargement…'}</p>` });
  const isOwner = c.ownerUid === S.user.uid;
  return shell({ title: c.nom || 'Fiche', back: S.user.isMD && !isOwner ? '#/panel' : '#/chats', body: sheetBody(c) });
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
      <span class="l">${esc(x.nom)}${canEdit ? ` <button class="mini-edit" data-act="resEdit" data-id="${c.id}" data-e="${x.id}" aria-label="Modifier">✎</button>` : ''}${gear(c, 'res.' + x.id)}</span>
      <div class="b"><i style="width:${m ? ((m - u) / m) * 100 : 0}%"></i></div>
      <span class="v">${m - u}<small>/${m}</small></span>
      ${canEdit && S.resSuppr === c.id ? `<span class="pm-btns">${S.confirm === 'res-' + x.id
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
    ${ajTags(c, 'pvMax')}
    <div class="mini-bars">${pm.max ? mini('Magie', pm.max - pmU, pm.max, 'pm') : ''}${cls}
      ${ed && !ed.resId ? formRes(c) : canEdit ? `<div class="row" style="gap:.4rem;flex-wrap:nowrap"><button class="mini-add" data-act="resNew" data-id="${c.id}">＋ Ressource (ki, rage, inspiration…)</button>${(c.resClasse || []).length ? `<button class="mini-add mini-del ${S.resSuppr === c.id ? 'on' : ''}" data-act="resSuppr" data-id="${c.id}" title="Supprimer une ressource">${S.resSuppr === c.id ? 'Terminé' : '🗑'}</button>` : ''}</div>` : ''}
    </div>
  </div>`;
}

export function sheetBody(c) {
  const id = c.id;
  const r = race(c.race);
  const niv = c.niveau || 1;
  const res = c.ressources || {};
  const { max, pv, temp, humain, bonus } = etatPV(c);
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
        <div class="row" style="margin-top:.5rem">${statutBadge(c.statut)}${morts ? `<span class="badge bad" title="Retours de Bast : Bast l'a ramené ${morts} fois">✝ ${morts}</span>` : ''}${humain ? '<span class="badge warn">🧍 Forme humaine</span>' : ''}<span class="muted small">${esc(nomOrigine(c))}</span></div>
      </div>
    </div>

    ${S.user.isMD && !md ? `<div class="note-md" style="margin-top:1rem">Vue joueur. Pour les morts, les ajustements ⚙ et la supervision, <a href="#/panel/${c.id}">ouvre ce chat dans le panneau MD</a>.</div>` : ''}
    ${c.commentaireMD ? `<div class="note-md ${c.statut === 'acorriger' ? 'bad' : ''}" style="margin-top:1rem"><b>Message du MD</b><div class="prewrap">${esc(c.commentaireMD)}</div></div>` : ''}
    ${c.statut === 'brouillon' && isOwner ? `<div class="note-md" style="margin-top:1rem">Brouillon : le MD ne l'a pas encore reçu. <a href="#/modifier/${c.id}">Terminer et soumettre</a></div>` : ''}

    ${ongletsFiche(c)}
    ${S.sheetTab === 'sorts' ? pageSorts(c, canEdit) + (S.ajEdit && S.ajEdit.catId === c.id ? ajSheet(c) : '') : S.sheetTab === 'comp' ? pageComp(c, canEdit) + (S.ajEdit && S.ajEdit.catId === c.id ? ajSheet(c) : '') : `
    <div class="section-title"><h3>En jeu</h3>${canEdit ? `<div class="row" style="gap:.4rem"><button class="btn sm" data-act="reposCourt" data-id="${c.id}">☕ Court</button><button class="btn sm" data-act="reposLong" data-id="${c.id}">🌙 Long</button></div>` : ''}</div>
    ${carteVitale(c, canEdit)}
    <div class="card" style="margin-top:.7rem">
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
      ${tile('init', 'Initiative', fmtMod(st.init), st.initAv ? '<sup class="gold" title="Avantage">A</sup>' : '')}
      ${tile('vitesse', 'Vitesse', `${st.vitesse}<small> m</small>`)}
      ${tile('perc', 'Perc. passive', st.perc)}
      ${tile('dd', 'DD Ronron', st.dd)}
      <div class="kpi"><div class="l">Maîtrise</div><div class="n">${fmtMod(st.bm)}</div></div>
    </div>
    ${(() => { const ss = sortsStats(c); const cs = caracSortsDe(c); const sv = sauvegardesDe(c); return `<div class="card jets">
      <div class="jets-grid">${CARACS.map((k) => `<div class="${sv.includes(k.id) ? 'jprof' : ''}"><span class="l">${k.court}</span><b>${fmtMod(mod(caracFinale(c, k.id)))}</b><span class="js" title="Jet de sauvegarde${sv.includes(k.id) ? ' (maîtrisé)' : ''}${reflexesFelins(c, k.id) ? ' · Réflexes félins +2' : ''}">JS ${fmtMod(bonusJds(c, k.id))}</span></div>`).join('')}</div>
      <div class="jets-magie"><span>🔮 Attaque magique <b>${fmtMod(ss.atk)}</b></span><span>DD des sorts <b>${ss.dd}</b></span><span class="muted">${CARACS.find((x) => x.id === cs)?.court || ''}</span></div>
    </div>`; })()}
    ${(() => { const sj = sautsDe(c); return `<div class="card saut-card">
      <div class="row" style="justify-content:space-between;flex-wrap:nowrap"><span><span class="muted small">Saut</span><br><b>${String(sj.l).replace('.', ',')} m</b> <span class="muted small">en longueur</span> · <b>${String(sj.h).replace('.', ',')} m</b> <span class="muted small">en hauteur</span></span>
      <span class="row" style="gap:0">${gear(c, 'sautL')}${gear(c, 'sautH')}</span></div>
      <p class="muted small" style="margin:.3rem 0 0">${sj.sansElan ? '🐈 Bond de chat : sans élan nécessaire' : 'Avec 3 m d\'élan ; sans élan, moitié'}${c.race === 'norvegien' && c.raceOption === 'bond-extraordinaire' ? ' · Bond extraordinaire ×3' : ''}</p>
      ${ajTags(c, 'sautL')}${ajTags(c, 'sautH')}
    </div>`; })()}
    ${armureEtArmes(c, canEdit)}
    ${resistances(c, canEdit)}

    ${inventaire(c, canEdit)}

    ${carnet(c, canEdit)}

    ${sheetCore(c)}

    ${md ? mdPanel(c) : ''}

    ${canEdit ? `
    <div class="row" style="margin-top:1.5rem">
      ${c.statut === 'valide' ? `<a class="btn ${xpInfo(c).aMonter ? 'gold' : ''} grow" href="#/niveau/${c.id}">⬆ Monter de niveau</a>` : ''}
      ${c.statut === 'valide' && !mdMode() ? '' : `<a class="btn grow" href="#/modifier/${c.id}">✎ Modifier la fiche</a>
      ${S.confirm === 'del-' + c.id
        ? `<button class="btn danger" data-act="del" data-id="${c.id}">Confirmer la suppression</button>`
        : `<button class="btn danger" data-act="askDel" data-id="${c.id}">Supprimer</button>`}`}
    </div>
    ${c.statut === 'valide' && !mdMode() ? `<p class="muted small" style="margin-top:.5rem">${S.user?.isMD ? `Fiche validée : pour la modifier ou la supprimer, passe par le <a href="#/panel/${c.id}">panneau du MD</a>.` : 'Fiche validée par le MD : seule la montée de niveau est possible. Pour corriger autre chose, demande au MD.'}</p>` : ''}` : ''}
    ${S.ajEdit && S.ajEdit.catId === c.id ? ajSheet(c) : ''}`}`;
}

// Fenêtre d'ajustement (MD)
export function ajSheet(c) {
  const key = S.ajEdit.key;
  const list = c.ajust?.[key] || [];
  return `
    <div class="backdrop" data-act="ajClose"></div>
    <div class="bsheet" role="dialog" aria-label="Ajuster">
      <div class="row" style="justify-content:space-between;margin-bottom:.6rem"><h3>⚙ ${esc(libelleAj(c, key))}</h3><button class="btn sm ghost" data-act="ajClose">Fermer</button></div>
      <p class="muted small">Ajustements du MD, visibles par le joueur avec leur libellé. Valeur positive ou négative.</p>
      ${list.length ? list.map((x) => `
        <div class="inv-row"><span class="qte">${x.v > 0 ? '+' : '−'}${Math.abs(x.v)}</span><span class="grow">${esc(x.l || 'Sans libellé')}</span>
        <button class="btn ghost sm" data-act="ajDel" data-id="${c.id}" data-e="${x.id}" aria-label="Retirer">🗑</button></div>`).join('') : '<p class="muted small">Aucun ajustement.</p>'}
      <div class="row" style="flex-wrap:nowrap;margin-top:.8rem">
        <input type="number" id="ajV" inputmode="numeric" value="1" style="width:80px">
        <input type="text" id="ajL" class="grow" placeholder="Libellé (ex. Anneau de protection)">
      </div>
      <button class="btn gold block" style="margin-top:.6rem" data-act="ajAdd" data-id="${c.id}">Ajouter</button>
    </div>`;
}

export function formRes(c, x = {}) {
  return `
    <div class="inv-form res-form">
      <div class="chips" style="margin-bottom:.6rem">${PRESETS_RESSOURCES.map(([n, rc]) => `<button class="chip" data-act="resPreset" data-n="${esc(n)}" data-r="${rc}">${esc(n)}</button>`).join('')}</div>
      <input type="text" id="rNom" value="${esc(x.nom)}" placeholder="Nom (ex. Points de focus)">
      <div class="row" style="flex-wrap:nowrap;margin-top:.5rem">
        <label class="grow small"><span class="muted">Maximum</span><input type="number" id="rMax" inputmode="numeric" min="0" value="${x.max ?? 2}"></label>
        <label class="grow small"><span class="muted">Se recharge</span><select id="rRec"><option value="long" ${x.recharge !== 'court' ? 'selected' : ''}>Repos long</option><option value="court" ${x.recharge === 'court' ? 'selected' : ''}>Repos court</option></select></label>
      </div>
      <div class="row end" style="margin-top:.6rem">
        ${x.id ? (S.confirm === 'res-' + x.id ? `<button class="btn danger sm" data-act="resDel" data-id="${c.id}" data-e="${x.id}">Confirmer</button>` : `<button class="btn danger sm" data-act="resAskDel" data-e="${x.id}">Supprimer</button>`) : ''}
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
      <select id="aPick" data-act-change="aPick" style="margin-bottom:.5rem"><option value="">Depuis le catalogue…</option>${OBJETS.armures.map((x) => `<option value="${x.id}">${esc(x.nom)} (${esc(x.ca)})</option>`).join('')}</select>
      <input type="text" id="aNom" value="${esc(a.nom)}" placeholder="Nom (ex. Cuir clouté)">
      <div class="row" style="flex-wrap:nowrap;margin-top:.5rem">
        <label class="grow small"><span class="muted">Type</span><select id="aType">${Object.entries(TYPES_ARMURE).map(([k, t]) => `<option value="${k}" ${a.type === k ? 'selected' : ''}>${t.nom}</option>`).join('')}</select></label>
        <label class="small" style="width:90px"><span class="muted">CA de base</span><input type="number" id="aBase" inputmode="numeric" value="${a.base ?? 11}"></label>
        <label class="small" style="width:80px"><span class="muted">Magie</span><input type="number" id="aMagie" inputmode="numeric" value="${a.magie ?? 0}"></label>
      </div>
      <label class="row small" style="margin:.5rem 0 0;cursor:pointer"><input type="checkbox" id="aBouclier" ${a.bouclier ? 'checked' : ''}> <span>Bouclier (+2, forme humaine seulement)</span></label>
      <label class="row small" style="margin:.4rem 0 0;cursor:pointer"><input type="checkbox" id="aAjustee" ${a.ajustee ? 'checked' : ''}> <span>Armure ajustée (protège aussi en forme de chat)</span></label>
      <div class="row end" style="margin-top:.6rem"><button class="btn ghost sm" data-act="armureCancel">Annuler</button><button class="btn primary sm" data-act="armureSave" data-id="${c.id}">Enregistrer</button></div>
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
      <span class="grow ${off ? 'indispo-row' : ''}"><b>${esc(w.nom)}</b> <span class="badge muted">${fmtMod(at.toucher)}</span>${!fixe && w.ajustee ? ' <span class="badge chat">✦ ajustée</span>' : ''}${!fixe && !humain ? `<br><span class="small" style="color:var(--warn)">${w.ajustee ? 'Portée, mais pas de mains en chat' : 'Non ajustée : tombe au retour en chat'}</span>` : ''}<br><span class="small">${esc(at.degats)} ${esc((w.type || '').toLowerCase())}</span>${w.proprietes ? ` <span class="muted small">· ${esc(w.proprietes)}</span>` : ''}</span>
      ${!fixe && canEdit ? `<button class="btn ghost sm" data-act="armeEdit" data-id="${c.id}" data-e="${w.id}" aria-label="Modifier">✎</button>` : ''}
    </div>`;
  };
  const formW = (w = {}) => `
    <div class="inv-form">
      <select id="wPick" data-act-change="wPick" style="margin-bottom:.5rem"><option value="">Depuis le catalogue…</option>${OBJETS.armes.map((a) => `<option value="${a.id}">${esc(a.nom)} (${esc(a.des)})</option>`).join('')}</select>
      <input type="text" id="wNom" value="${esc(w.nom)}" placeholder="Arme (ex. Rapière, sort Flèche lumineuse)">
      <div class="row" style="flex-wrap:nowrap;margin-top:.5rem">
        <label class="grow small"><span class="muted">Caractéristique</span><select id="wCarac">${[['for', 'Force'], ['dex', 'Dextérité'], ['finesse', 'Finesse (meilleure For/Dex)'], ['int', 'Intelligence'], ['sag', 'Sagesse'], ['cha', 'Charisme'], ['', 'Aucune']].map(([k, l]) => `<option value="${k}" ${(w.carac ?? 'for') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="small" style="width:80px"><span class="muted">Magie</span><input type="number" id="wBonus" inputmode="numeric" value="${w.bonus ?? 0}"></label>
      </div>
      <div class="row" style="flex-wrap:nowrap;margin-top:.5rem">
        <label class="small" style="width:90px"><span class="muted">Dés</span><input type="text" id="wDes" value="${esc(w.des || '1d6')}"></label>
        <label class="grow small"><span class="muted">Type de dégâts</span><select id="wType">${TYPES_DEGATS.map((t) => `<option ${(w.type || 'Perforant') === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      </div>
      <input type="text" id="wProp" style="margin-top:.5rem" value="${esc(w.proprietes)}" placeholder="Propriétés (ex. Légère, Portée 24/96 m)">
      <label class="row small" style="margin:.5rem 0 0;cursor:pointer"><input type="checkbox" id="wMaitrise" ${w.maitrise !== false ? 'checked' : ''}> <span>Maîtrisée (+ bonus de maîtrise)</span></label>
      <label class="row small" style="margin:.4rem 0 0;cursor:pointer"><input type="checkbox" id="wAjustee" ${w.ajustee ? 'checked' : ''}> <span>Ajustée (reste portée au changement de forme)</span></label>
      <div class="row end" style="margin-top:.6rem">
        ${w.id ? (S.confirm === 'arme-' + w.id ? `<button class="btn danger sm" data-act="armeDel" data-id="${c.id}" data-e="${w.id}">Confirmer</button>` : `<button class="btn danger sm" data-act="armeAskDel" data-e="${w.id}">Supprimer</button>`) : ''}
        <span class="grow"></span>
        <button class="btn ghost sm" data-act="armeCancel">Annuler</button><button class="btn primary sm" data-act="armeSave" data-id="${c.id}">Enregistrer</button>
      </div>
    </div>`;
  return `
    <div class="card" style="margin-top:.9rem">
      <div class="row" style="justify-content:space-between"><span class="muted small">Armure</span>${canEdit && !edA ? `<button class="btn ghost sm" data-act="armureEdit" data-id="${c.id}">✎</button>` : ''}</div>
      ${edA ? formA : `<div style="margin:.2rem 0 .3rem">${descA}${a.bouclier ? ' <span class="badge muted">🛡 Bouclier</span>' : ''}</div>
        ${a.type && a.type !== 'aucune' && !ca.porte ? '<p class="small" style="color:var(--warn);margin:0">Armure non ajustée : elle ne protège pas en forme de chat.</p>' : ''}
        ${a.bouclier && !ca.bouclier ? '<p class="small muted" style="margin:0">Le bouclier ne compte qu\'en forme humaine.</p>' : ''}`}
      <div class="row" style="justify-content:space-between;margin-top:.9rem"><span class="muted small">Armes et attaques</span>${canEdit && !edW ? `<button class="btn ghost sm" data-act="armeNew" data-id="${c.id}">＋ Arme</button>` : ''}</div>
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
    <div class="card" style="margin-top:.9rem">
      <div class="row" style="justify-content:space-between"><span class="muted small">Résistances, immunités, vulnérabilités</span>${canEdit && !ed ? `<button class="btn ghost sm" data-act="resistNew" data-id="${c.id}">＋</button>` : ''}</div>
      <div class="chips" style="margin-top:.4rem">
        ${list.map((x) => `<span class="chip resist ${x.type}" title="${esc(x.source || '')}">${x.type === 'imm' ? '⛨' : x.type === 'vul' ? '⚠' : '🛡'} ${esc(x.degat)} · ${lib[x.type] || ''}${x.source ? ` <span class="muted">(${esc(x.source)})</span>` : ''}${canEdit ? ` <button class="x" data-act="resistDel" data-id="${c.id}" data-e="${x.id}" aria-label="Retirer">✕</button>` : ''}</span>`).join('') || (ed ? '' : '<span class="muted small">Aucune.</span>')}
      </div>
      ${ed ? `
      <div class="inv-form" style="margin-top:.6rem">
        <div class="row" style="flex-wrap:nowrap">
          <select id="xType" style="width:45%"><option value="res">Résistance</option><option value="imm">Immunité</option><option value="vul">Vulnérabilité</option></select>
          <select id="xDegat" class="grow">${TYPES_DEGATS.map((t) => `<option>${t}</option>`).join('')}<option value="__autre">Autre (état, etc.)…</option></select>
        </div>
        <input type="text" id="xAutre" style="margin-top:.5rem" placeholder="Si « Autre » : ex. Charmé, Empoisonné">
        <input type="text" id="xSource" style="margin-top:.5rem" placeholder="Source (ex. Paladin, Anneau)">
        <div class="row end" style="margin-top:.6rem"><button class="btn ghost sm" data-act="resistCancel">Annuler</button><button class="btn primary sm" data-act="resistSave" data-id="${c.id}">Ajouter</button></div>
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
  if (!l.length) return `<p class="muted small" style="margin:.5rem 0 0">${cls && !SORTS.some((y) => y.classes.includes(cls)) ? `Pas de liste de sorts pour ${esc(nomCl(cls))} : seul le MD peut donner des sorts.` : 'Aucun sort ne correspond.'}</p>`;
  return l.slice(0, 60).map((y) => `
    <div class="pick-row">
      <details class="grow pick-det"><summary><b>${esc(y.nom)}</b>${badgeSource(y.source)}${y.conc ? ' <span class="badge muted">C</span>' : ''}${y.rituel ? ' <span class="badge muted">R</span>' : ''}
        <br><span class="muted small">${y.niv ? `Niv. ${y.niv}` : 'Tour'} · ${esc(y.ecole)} · ${esc(y.temps)} · ${esc(y.portee)}</span></summary>
        ${descHtml(y.nom, y.source)}${y.lien ? `<p class="small" style="margin:.3rem 0 0"><a href="${esc(y.lien)}" target="_blank" rel="noopener">AideDD ↗</a></p>` : ''}</details>
      ${connus.has(y.nom) ? '<span class="muted small">✓ connu</span>' : `<button class="btn sm" data-act="sortAdd" data-id="${c.id}" data-s="${y.id}">＋</button>`}
    </div>`).join('') + (l.length > 60 ? `<p class="muted small" style="margin:.5rem 0 0">… et ${l.length - 60} autres : affine la recherche.</p>` : '');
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
      <div class="row" style="flex-wrap:nowrap;margin-top:.5rem">
        ${md ? `<select class="grow" data-act-change="sortPickCls" title="Liste de classe">
          <option value="" ${clsListe === '' ? 'selected' : ''}>Toutes les classes</option>
          ${CLASSES_SORTS.map((k) => `<option value="${k}" ${clsListe === k ? 'selected' : ''}>${esc(nomCl(k))}</option>`).join('')}
        </select>` : ''}
        <select ${md ? 'style="width:130px"' : 'class="grow"'} data-act-change="sortPickNiv">
          <option value="tous">Tous niveaux</option>
          ${Array.from({ length: (md ? 9 : nivMax) + 1 }, (_, i) => `<option value="${i}" ${String(pick.niv) === String(i) ? 'selected' : ''}>${i ? `Niveau ${i}` : 'Tours de magie'}</option>`).join('')}
        </select>
      </div>
      <p class="muted small" style="margin:.4rem 0 0">${md ? 'MD : tu peux donner n\'importe quel sort, de n\'importe quel niveau.' : `Liste ${clsListe ? `de ${esc(nomCl(clsListe))}` : ''}, jusqu'au niveau ${nivMax}.`}</p>
      <div id="sortResults" class="pick-list">${resultatsSorts(c)}</div>
      <div class="row end" style="margin-top:.6rem"><button class="btn ghost sm" data-act="sortPickClose">Fermer</button></div>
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
        <p class="small muted" style="margin:0 0 .4rem">${[x.comp && `Composantes : ${esc(x.comp)}`, x.duree && `Durée : ${esc(x.duree)}`].filter(Boolean).join(' · ')}</p>
        ${x.desc ? `<div class="prewrap small">${esc(x.desc)}</div>` : descHtml(x.nom, SORTS.find((y) => y.nom === x.nom)?.source)}
        ${lien ? `<p class="small" style="margin:.4rem 0 0"><a href="${esc(lien)}" target="_blank" rel="noopener">Description complète (AideDD) ↗</a></p>` : ''}
        ${canEdit && niveaux.length > 1 ? `<label class="small row" style="margin-top:.5rem;gap:.4rem;flex-wrap:nowrap"><span class="muted">Lancer au niveau</span>
          <select id="up-${x.id}" style="width:auto">${niveaux.map((n) => `<option value="${n}">${n} (${COUT_PM[n]} PM)</option>`).join('')}</select></label>` : ''}
        ${canEdit ? `<div class="row end" style="margin-top:.5rem">${S.confirm === 'sort-' + x.id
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
      <div class="row" style="flex-wrap:nowrap;gap:.8rem">
        <div class="grow">
          <div class="small"><b>${esc(NOMS_LANCEUR[typeLanceur(c)])}</b> · niveau de lanceur ${nl}</div>
          <div class="muted small">Sorts jusqu'au niveau <b>${nivMax}</b> ${gear(c, 'nivSort')} · tout revient au repos long</div>
          ${ajTags(c, 'pm')}${ajTags(c, 'nivSort')}
        </div>
        ${canEdit && max ? `<button class="btn sm ghost" data-act="pmStep" data-id="${c.id}" data-v="1" title="Dépenser 1 PM">−</button>` : ''}
        <div class="pm-n"><b>${max - used}</b><span class="muted small"> / ${max}</span>${gear(c, 'pm')}</div>
        ${canEdit && max ? `<button class="btn sm ghost" data-act="pmStep" data-id="${c.id}" data-v="-1" title="Récupérer 1 PM">＋</button>` : ''}
      </div>
      ${max ? `<div class="pm-bar"><span style="width:${pct}%"></span></div>` : `<p class="muted small" style="margin:.5rem 0 0">Pas encore de points de magie (niveau de lanceur 0).</p>`}
      <p class="muted small" style="margin:.5rem 0 0">Coût par niveau : ${Object.entries(COUT_PM).map(([n, v]) => `${n}→${v}`).join(' · ')}. Tours de magie gratuits.</p>
    </div>

    <div class="section-title"><h3>Sorts</h3>${canEdit && !pick ? `<button class="btn sm" data-act="sortPickOpen" data-id="${c.id}">＋ Sort</button>` : ''}</div>
    ${pick ? formPick() : ''}
    <div class="row" style="margin-bottom:.7rem">
      <div class="chips">${[['tous', 'Tous'], ['prep', 'Préparés']].map(([k, l]) => `<button class="chip ${filtre === k ? 'on' : ''}" data-act="sortFiltre" data-v="${k}">${l}</button>`).join('')}</div>
    </div>
    ${sorts.length ? niveauxUtilises.map((n) => `
      <div class="card spell-group">
        <div class="muted small spell-niv">${NOMS_NIV[n]}${n ? ` · ${COUT_PM[n]} PM` : ''}</div>
        ${sorts.filter((x) => x.niv === n).map(ligneSort).join('')}
      </div>`).join('') : `<div class="card muted small">${filtre === 'prep' ? 'Aucun sort préparé.' : 'Aucun sort. ＋ Sort pour choisir dans la liste de ta classe.'}</div>`}`;
}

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
    <p class="muted small" style="margin:.5rem 0 0">Manuel des joueurs 2024 ; emplacements remplacés par les points de magie.</p>
  </details>`;
}

export function capacitesFelines(c) {
  const r = race(c.race); const niv = c.niveau || 1; const res = c.ressources || {};
  const ligne = (nom, texte, extra = '', corps = '') => `<details class="acc"><summary><span class="grow"><b>${esc(nom)}</b>${extra}</span></summary><div>${corps}<div class="prewrap small">${esc(texte)}</div></div></details>`;
  const traits = traitsDe(c).map((t) => {
    const n = (t.usages || aj(c, 'use.' + t.id)) ? usagesMax(t, niv, c) : 0;
    const u = Math.min(res.usages?.[t.id] || 0, n);
    return ligne(t.nom.replace(/^.* — /, ''), t.texte,
      ` ${formeBadge(t.forme)}${n ? `<br><span class="muted small">${n - u} / ${n} · repos long</span>` : ''}`,
      n || aj(c, 'use.' + t.id) || mdMode() ? `<div class="row" style="gap:.4rem;margin-bottom:.4rem">${n ? jauge(n, u, 'usage', `data-id="${c.id}" data-t="${t.id}"`) : ''}${gear(c, 'use.' + t.id)}${ajTags(c, 'use.' + t.id)}</div>` : '');
  }).join('');
  const st = statsDe(c); const humain = res.forme === 'humain';
  const ronU = Math.min(res.ronronUtilise || 0, st.ronron);
  const socle = SOCLE.filter(([n]) => !SOCLE_HORS_CAPACITES.includes(n)).map(([n, t]) => (n === 'Ronron'
    ? ligne(n, t, `${gear(c, 'ronron')}<br><span class="muted small">${st.ronron - ronU} / ${st.ronron} · repos long · DD ${st.dd}${humain ? ' · indisponible en humain' : ''}</span>`,
      `<div class="row" style="gap:.4rem;margin-bottom:.4rem">${jauge(st.ronron, ronU, 'ronron', `data-id="${c.id}"`)}${ajTags(c, 'ronron')}</div>`)
    : ligne(n, t))).join('');
  return `${r ? `<div class="muted small cap-groupe">Race : ${esc(r.nom)}</div><div class="card">${traits || '<p class="muted small" style="margin:0">Option de race non choisie.</p>'}</div>` : ''}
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
      <datalist id="optionsCap">${optionsDe(c).map((o) => `<option value="${esc(o.nom)}">${esc(TYPES_OPTION[o.type])}${o.prereq ? ' · ' + esc(o.prereq) : ''}</option>`).join('')}</datalist>
      <p class="muted small" id="rPrereq" style="margin:.3rem 0 0">${x.prereq ? 'Prérequis : ' + esc(x.prereq) : ''}</p>
      <div class="row" style="flex-wrap:nowrap;margin-top:.5rem">
        <label class="grow small"><span class="muted">Source</span><input type="text" id="rSource" value="${esc(x.source)}" placeholder="Moine 2, don, objet…"></label>
        <label class="small" style="width:90px"><span class="muted">Usages</span><input type="number" id="rMax" inputmode="numeric" min="0" value="${x.max ?? 0}"></label>
        <label class="small" style="width:120px"><span class="muted">Recharge</span><select id="rRec"><option value="long" ${x.recharge !== 'court' ? 'selected' : ''}>Repos long</option><option value="court" ${x.recharge === 'court' ? 'selected' : ''}>Repos court</option></select></label>
      </div>
      <p class="muted small" style="margin:.3rem 0 0">Usages 0 = capacité passive (sans compteur).</p>
      <textarea id="rDesc" style="margin-top:.5rem" placeholder="Ce que fait la capacité">${esc(x.desc)}</textarea>
      <div class="row end" style="margin-top:.6rem">
        ${x.id ? (S.confirm === 'res-' + x.id ? `<button class="btn danger sm" data-act="resDel" data-id="${c.id}" data-e="${x.id}">Confirmer</button>` : `<button class="btn danger sm" data-act="resAskDel" data-e="${x.id}">Supprimer</button>`) : ''}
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
          ${x.prereq ? `<p class="muted small" style="margin:.4rem 0 0">Prérequis : ${esc(x.prereq)}</p>` : ''}
          ${x.desc ? `<div class="prewrap small" style="margin-top:.4rem">${esc(x.desc)}</div>` : x.lien ? '' : '<p class="muted small" style="margin:.4rem 0 0">Pas de description.</p>'}
          ${x.lien ? `<p class="small" style="margin:.4rem 0 0"><a href="${esc(x.lien)}" target="_blank" rel="noopener">Texte complet ↗</a></p>` : ''}
          ${canEdit ? `<div class="row end" style="margin-top:.5rem"><button class="btn ghost sm" data-act="resEdit" data-id="${c.id}" data-e="${x.id}">✎ Modifier</button></div>` : ''}
        </div>
      </details>`;
    }).join('')}</div>` : (ed ? '' : '<div class="card muted small">Ajoute les capacités de ta classe, de ta sous-classe et tes dons. Celles qui ont des usages ont aussi leur compteur sur la fiche.</div>')}
    <p class="small" style="margin-top:.8rem"><a href="${AIDEDD_CLASSES}" target="_blank" rel="noopener">Capacités des classes 2024 (AideDD) ↗</a></p>

    <div class="section-title"><h3>Jets de sauvegarde</h3></div>
    <div class="card">
      <div class="comp-list">
        ${CARACS.map((k) => { const on = jds.includes(k.id); return `
        <div class="comp-row">
          <button class="prof ${on ? 'p1' : ''}" ${canEdit ? `data-act="jdsToggle" data-id="${c.id}" data-k="${k.id}"` : 'disabled'} title="Maîtrise">${on ? '●' : '○'}</button>
          <span class="grow">${k.nom}${reflexesFelins(c, k.id) ? ' <span class="ajtag" style="display:inline">+2 Réflexes félins</span>' : ''}</span>${ajTags(c, 'jds.' + k.id)}${gear(c, 'jds.' + k.id)}<b>${fmtMod(bonusJds(c, k.id))}</b>
        </div>`; }).join('')}
      </div>
    </div>

    <div class="section-title"><h3>Compétences</h3><span class="muted small">○ aucune · ● maîtrise · ◆ expertise</span></div>
    <div class="card">
      <div class="comp-list">
        ${COMPETENCES.map((k) => { const n = niveauComp(c, k.id); const orig = (origine(c.origine)?.competences || []).includes(k.id); return `
        <div class="comp-row ${n ? 'on' : ''}">
          <button class="prof p${n}" ${canEdit ? `data-act="compCycle" data-id="${c.id}" data-k="${k.id}"` : 'disabled'} title="${orig ? 'Origine' : ''}">${['○', '●', '◆'][n]}</button>
          <span class="grow">${k.nom} <span class="muted small">${CARACS.find((x) => x.id === k.carac).court}${orig ? ' · origine' : ''}</span></span>${ajTags(c, 'comp.' + k.id)}${gear(c, 'comp.' + k.id)}<b>${fmtMod(bonusComp(c, k.id))}</b>
        </div>`; }).join('')}
      </div>
    </div>

`;
}

export function carnet(c, canEdit) {
  const notes = [...(c.journal || [])].sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.cree || 0) - (a.cree || 0));
  const ed = S.editNote && S.editNote.catId === c.id ? S.editNote : null;
  const missions = S.seances.filter((se) => (se.participants || []).includes(c.id)).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const fmtD = (d) => (d ? new Date(d + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
  const form = (n = {}) => `
    <div class="card note-form">
      ${missions.length ? `<label class="field"><span>Séance</span><select id="jSeance" data-act-change="jSeance"><option value="">— Aucune —</option>${missions.map((se) => `<option value="${se.id}" ${n.seanceId === se.id ? 'selected' : ''}>${esc(se.titre || 'Séance')}${se.date ? ` · ${esc(se.date)}` : ''}</option>`).join('')}</select></label>` : ''}
      <label class="field"><span>One-shot / Monde</span><input type="text" id="jTitre" value="${esc(n.titre)}" placeholder="ex. Les Profonds — Arkham"></label>
      <label class="field"><span>Date de la partie</span><input type="date" id="jDate" value="${esc(n.date || new Date().toISOString().slice(0, 10))}"></label>
      <label class="field"><span>Notes</span><textarea id="jTexte" style="min-height:160px" placeholder="PNJ rencontrés, indices, Fissures, promesses faites…">${esc(n.texte)}</textarea></label>
      <div class="row end">
        <button class="btn ghost sm" data-act="noteCancel">Annuler</button>
        <button class="btn primary sm" data-act="noteSave" data-id="${c.id}">Enregistrer</button>
      </div>
    </div>`;
  return `
    ${missions.length ? `
    <div class="section-title"><h3>📜 Missions</h3><span class="muted small">notes du MD</span></div>
    <div class="card">${missions.map((se, i) => `
      <details class="acc" ${i === 0 ? 'open' : ''}>
        <summary><span><b>${esc(se.titre || 'Séance')}</b><br><span class="muted small">${[se.monde, fmtD(se.date)].filter(Boolean).map(esc).join(' · ')}${se.statut === 'jouee' ? '' : ' · à venir'}</span></span></summary>
        <div class="prewrap small">${esc(se.noteMission || 'Pas encore de note de mission.')}</div>
      </details>`).join('')}</div>` : ''}
    <div class="section-title"><h3>📓 Carnet de mission</h3>${canEdit && !ed ? `<button class="btn sm" data-act="noteNew" data-id="${c.id}">＋ Note</button>` : ''}</div>
    ${ed && !ed.entryId ? form() : ''}
    ${notes.length ? `<div class="card">${notes.map((n) => ed && ed.entryId === n.id ? form(n) : `
      <details class="acc journal">
        <summary><span><b>${esc(n.titre || 'Sans titre')}</b>${n.seanceId && missions.some((se) => se.id === n.seanceId) ? ' <span class="badge chat">📅 séance</span>' : ''}<br><span class="muted small">${n.date ? new Date(n.date + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : ''}</span></span></summary>
        <div><div class="prewrap">${esc(n.texte)}</div>
          ${canEdit ? `<div class="row end" style="margin-top:.6rem">
            <button class="btn ghost sm" data-act="noteEdit" data-id="${c.id}" data-e="${n.id}">✎ Modifier</button>
            ${S.confirm === 'note-' + n.id ? `<button class="btn danger sm" data-act="noteDel" data-id="${c.id}" data-e="${n.id}">Confirmer</button>` : `<button class="btn danger sm" data-act="noteAskDel" data-e="${n.id}">Supprimer</button>`}
          </div>` : ''}</div>
      </details>`).join('')}</div>`
      : !ed ? '<div class="card muted small">Aucune note pour l\'instant. Après chaque one-shot, note ce que ton chat a appris : PNJ, indices, Fissures refermées…</div>' : ''}`;
}

export function inventaire(c, canEdit) {
  const inv = c.inventaire || [];
  const ed = S.editItem && S.editItem.catId === c.id ? S.editItem : null;
  const form = (it = {}) => `
    <div class="inv-form">
      <div class="row" style="flex-wrap:nowrap">
        <input type="text" id="iNom" class="grow" value="${esc(it.nom)}" placeholder="Objet : catalogue ou nom libre" list="catalogueObjets" data-act-change="iNomPick" autocomplete="off">
        <datalist id="catalogueObjets">${catalogue().map((x) => `<option value="${esc(x.nom)}"></option>`).join('')}</datalist>
        <input type="number" id="iQte" inputmode="numeric" min="1" value="${it.qte || 1}" style="width:70px">
      </div>
      <label class="row small" style="margin:.5rem 0;cursor:pointer"><input type="checkbox" id="iAjuste" ${it.ajuste ? 'checked' : ''}> <span>Ajusté (reste porté au changement de forme)</span></label>
      <label class="row small" style="margin:0 0 .5rem;cursor:pointer"><input type="checkbox" id="iHarmo" ${it.nom ? (demandeLien(it) ? 'checked' : '') : ''}> <span>🔗 Demande un lien (harmonisation)</span></label>
      <label class="small" style="display:block;margin-bottom:.5rem"><span class="muted">Où ?</span>
        <select id="iLieu"><option value="chat" ${!it.ulthar ? 'selected' : ''}>Sur le chat</option><option value="ulthar" ${it.ulthar ? 'selected' : ''}>À Ulthar (Temple de Bast)</option></select></label>
      <div id="iSortBox" style="margin-bottom:.5rem;${estParchemin(it) ? '' : 'display:none'}">${champParchemin('id="iSort"', sortDuParchemin(it)?.nom || '')}</div>
      <input type="text" id="iNote" value="${esc(it.note)}" placeholder="Note (facultatif)">
      <div class="row end" style="margin-top:.6rem">
        <button class="btn ghost sm" data-act="itemCancel">Annuler</button>
        <button class="btn primary sm" data-act="itemSave" data-id="${c.id}">Enregistrer</button>
      </div>
    </div>`;
  const ligne = (it) => ed && ed.itemId === it.id ? form(it) : `
    <div class="inv-row">
      <span class="qte">${it.qte > 1 ? `${it.qte}×` : ''}</span>
      <span class="grow"><b>${it.cat === 'lettre' ? '📜 ' : it.cat === 'quete' ? '🗝 ' : ''}${esc(it.nom)}</b>${it.cat === 'quete' ? ' <span class="badge gold-b">Quête</span>' : ''}${it.rarete && mdMode() ? ` <span class="badge warn">${esc(it.rarete)}</span>` : ''}${it.ajuste ? ' <span class="badge chat" title="Ajusté">✦ ajusté</span>' : ''}${demandeLien(it) ? (it.lie ? ' <span class="badge gold-b" title="Lié à ce chat">🔗 lié</span>' : ' <span class="badge lien-off" title="Demande un lien (repos court) pour fonctionner">🔗 non lié</span>') : ''}${it.note && (mdMode() ? it.note : sansPrixNiRarete(it.note)) ? `<br><span class="muted small">${esc(mdMode() ? it.note : sansPrixNiRarete(it.note))}</span>` : ''}${it.texte ? `<details class="lettre"><summary>Lire</summary><div class="prewrap">${esc(it.texte)}</div></details>` : ''}${estParchemin(it) ? (it.sort ? detailParchemin(it) : canEdit ? `<div style="margin-top:.3rem">${champParchemin(`data-act-change="invParch" data-id="${c.id}" data-e="${it.id}"`)}</div>` : '<br><span class="muted small">Sort non précisé</span>') : ''}</span>
      ${canEdit && demandeLien(it) && !it.ulthar ? `<button class="btn ghost sm ${it.lie ? 'on-lien' : ''}" data-act="itemLien" data-id="${c.id}" data-e="${it.id}" title="${it.lie ? 'Rompre le lien' : 'Se lier (repos court)'}">🔗</button>` : ''}
      ${canEdit ? (it.ulthar
        ? `<button class="btn ghost sm" data-act="itemBack" data-id="${c.id}" data-e="${it.id}" title="Récupérer à Ulthar">↩</button>`
        : `<button class="btn ghost sm" data-act="itemSend" data-id="${c.id}" data-e="${it.id}" title="Rituel de la Fontaine : envoyer à Ulthar">⛲</button>`) : ''}
      ${canEdit ? `<button class="btn ghost sm" data-act="itemEdit" data-id="${c.id}" data-e="${it.id}" aria-label="Modifier">✎</button>
        ${S.confirm === 'item-' + it.id ? `<button class="btn danger sm" data-act="itemDel" data-id="${c.id}" data-e="${it.id}">Suppr.</button>` : `<button class="btn ghost sm" data-act="itemAskDel" data-e="${it.id}" aria-label="Supprimer">🗑</button>`}` : ''}
    </div>`;
  const ajustes = inv.filter((i) => i.ajuste && !i.ulthar);
  const autres = inv.filter((i) => !i.ajuste && !i.ulthar);
  const aUlthar = inv.filter((i) => i.ulthar);
  return `
    <div class="section-title"><h3>🎒 Inventaire</h3>${canEdit && !ed ? `<button class="btn sm" data-act="itemNew" data-id="${c.id}">＋ Objet</button>` : ''}</div>
    ${bourseCard(c, canEdit)}
    ${inv.some(demandeLien) ? `<p class="small liens-cpt">🔗 Liens : <b>${inv.filter((i) => i.lie && !i.ulthar).length} / ${liensMax(c)}</b> <span class="muted">· se lier prend un repos court${c.classe === 'artificier' ? ' · Artificier : 4 au niv. 10, 5 au 14, 6 au 18' : ''}</span></p>` : ''}
    <div class="card" style="margin-top:.7rem">
      ${ed && !ed.itemId ? form() : ''}
      ${inv.length ? `
        ${ajustes.length ? `<div class="inv-group"><span class="muted small">Sacoche ajustée — reste portée en chat comme en humain</span>${ajustes.map(ligne).join('')}</div>` : ''}
        ${autres.length ? `<div class="inv-group"><span class="muted small">Autres objets — tombent au retour en chat</span>${autres.map(ligne).join('')}</div>` : ''}
        ${aUlthar.length ? `<div class="inv-group"><span class="muted small">⛲ À Ulthar (Temple de Bast) — à récupérer entre deux missions</span>${aUlthar.map(ligne).join('')}</div>` : ''}`
      : !ed ? '<p class="muted small" style="margin:0">Rien pour l\'instant. Un chat voyage léger : seuls les objets ajustés le suivent quand il change de forme. ⛲ envoie un petit objet à Ulthar (Rituel de la Fontaine).</p>' : ''}
    </div>`;
}

export function bourseCard(c, canEdit) {
  const b = { chat: 0, ulthar: 0, ...(c.bourse || {}) };
  const fmt = (v) => String(Math.round(v * 100) / 100).replace('.', ',');
  const champ = (k) => (canEdit ? `<input type="number" inputmode="decimal" min="0" step="1" class="num-in" value="${b[k]}" data-act-change="bourseSet" data-id="${c.id}" data-k="${k}">` : `<b>${fmt(b[k])}</b>`);
  const kgPieces = b.chat * 0.01;
  const poidsObj = (c.inventaire || []).filter((it) => !it.ulthar).reduce((t, it) => {
    const ref = [...OBJETS.armes, ...OBJETS.armures, ...OBJETS.equipement, ...(OBJETS.outils || [])].find((x) => x.nom === it.nom);
    return t + (Number(ref?.poids) || 0) * (Number(it.qte) || 1);
  }, 0);
  const kg = (v) => String(Math.round(v * 100) / 100).replace('.', ',');
  return `<p class="muted small bourse-info">1 pièce = 10 g · sur le chat : <b>${kg(kgPieces)} kg</b> de pièces${poidsObj ? ` + ${kg(poidsObj)} kg d'objets connus = <b>${kg(kgPieces + poidsObj)} kg</b>` : ''}</p>
  <div class="card bourse">
    <div class="bourse-col"><span class="muted small">💰 Sur le chat</span><div class="row" style="gap:.3rem;flex-wrap:nowrap">${champ('chat')}<span class="muted small">po</span></div></div>
    ${canEdit ? `<div class="bourse-mid">
      <input type="number" inputmode="decimal" min="0" id="bMontant-${c.id}" placeholder="po" class="num-in">
      <div class="row" style="gap:.3rem;flex-wrap:nowrap"><button class="btn sm ghost" data-act="bourseVers" data-id="${c.id}" data-v="ulthar" title="Déposer à Ulthar">→</button><button class="btn sm ghost" data-act="bourseVers" data-id="${c.id}" data-v="chat" title="Reprendre à Ulthar">←</button></div>
    </div>` : ''}
    <div class="bourse-col" style="text-align:right"><span class="muted small">⛲ À Ulthar</span><div class="row" style="gap:.3rem;flex-wrap:nowrap;justify-content:flex-end">${champ('ulthar')}<span class="muted small">po</span></div></div>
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
      ${x.aMonter ? `<p class="small gold" style="margin:.6rem 0 0">⭐ Seuil du niveau ${x.atteint} atteint${c.ownerUid === S.user?.uid ? ` : <a href="#/niveau/${c.id}">monte de niveau</a>.` : '.'}</p>` : ''}
    </div>`;
}

export function mdPanel(c) {
  return `
    <div class="section-title"><h3>👁 Supervision MD</h3></div>
    <div class="card md-panel">
      <div class="row" style="justify-content:space-between;flex-wrap:nowrap;margin-bottom:.8rem"><span class="muted small">Retours de Bast (morts)</span>
        <div class="counter compact"><button data-act="mort" data-id="${c.id}" data-v="-1">−</button><div class="val" style="color:${nbMorts(c) ? 'var(--bad)' : 'inherit'}">${nbMorts(c)}</div><button data-act="mort" data-id="${c.id}" data-v="1">＋</button></div></div>
      <span class="muted small">Expérience : ${fmtXp(c.xp)} XP</span>
      <div class="row" style="flex-wrap:nowrap;margin:.4rem 0 1rem">
        <input type="number" inputmode="numeric" id="xpChat" placeholder="XP (− pour retirer)" class="num-in" style="width:100%">
        <button class="btn sm gold" data-act="xpChat" data-id="${c.id}">Donner</button>
      </div>
      ${(c.niveaux || []).length ? `<p class="muted small" style="margin:-.6rem 0 1rem">Montées de niveau : ${c.niveaux.map((h) => `niv. ${h.niv}${h.choix ? ` (${esc(h.choix)})` : ''}${h.sousClasse ? ` · ${esc(h.sousClasse)}` : ''} le ${esc(h.le)}`).join(' ; ')}</p>` : ''}
      <span class="muted small">Statut de la fiche</span>
      <div class="chips" style="margin:.4rem 0 1rem">
        ${Object.entries(STATUTS).map(([k, s]) => `<button class="chip ${c.statut === k ? 'on' : ''}" data-act="mdStatut" data-id="${c.id}" data-v="${k}">${s.nom}</button>`).join('')}
      </div>
      <label class="field"><span>Message au joueur (visible sur sa fiche)</span><textarea id="mdComment">${esc(c.commentaireMD)}</textarea></label>
      <label class="field"><span>Notes privées du MD (invisibles pour le joueur)</span><textarea id="mdNote" placeholder="Secrets, accroches, liens avec la trame…">${esc(S.noteFor === c.id ? S.note : '')}</textarea></label>
      <button class="btn gold block" data-act="mdSave" data-id="${c.id}">Enregistrer</button>
    </div>`;
}

Object.assign(actions, {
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
  sortFiltre(t) { S.sortFiltre = t.dataset.v; render(); },
  sortPickOpen(t) { S.sortPick = { catId: t.dataset.id, q: '', niv: 'tous' }; render(); document.getElementById('sortQ')?.focus(); },
  sortPickClose() { S.sortPick = null; render(); },
  sortAdd(t) {
    const y = SORTS.find((z) => z.id === t.dataset.s); if (!y) return;
    const x = { ref: y.id, nom: y.nom, lien: y.lien, niv: y.niv, ecole: y.ecole, temps: y.temps, portee: y.portee, comp: y.comp, duree: y.duree, conc: y.conc, rituel: y.rituel, prepare: true };
    saveListe(t.dataset.id, 'sorts', (l) => { if (!l.some((z) => z.nom === y.nom)) l.push({ id: uid(), ...x }); }, () => {});
    toast(`${y.nom} ajouté.`);
  },
  sortAskDel(t) { S.confirm = t.dataset.e ? 'sort-' + t.dataset.e : null; render(); },
  sortDel(t) { S.confirm = null; saveListe(t.dataset.id, 'sorts', (l) => { const i = l.findIndex((y) => y.id === t.dataset.e); if (i >= 0) l.splice(i, 1); }); },
  sortPrep(t) { saveListe(t.dataset.id, 'sorts', (l) => { const x = l.find((y) => y.id === t.dataset.e); if (x) x.prepare = !x.prepare; }); },
  sortCast(t) {
    const c = S.cats.find((x) => x.id === t.dataset.id); if (!c) return;
    const sp = (c.sorts || []).find((y) => y.id === t.dataset.e); if (!sp) return;
    const { max, nivMax } = pmDe(c);
    const n = sp.niv > 0 ? Number(document.getElementById('up-' + sp.id)?.value) || sp.niv : 0;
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
    let comps = (c.competences || []).filter((x) => x !== k); let exp = (c.expertises || []).filter((x) => x !== k);
    const suivant = n === 0 ? 1 : n === 1 ? 2 : orig ? 1 : 0; // l'origine garde au moins la maîtrise
    if (suivant >= 1) comps.push(k);
    if (suivant === 2) exp.push(k);
    c.competences = comps; c.expertises = exp; render();
    store.updateCat(c.id, { competences: comps, expertises: exp }).catch((e) => { console.error(e); toast('Échec.'); });
  },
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
  resAskDel(t) { S.confirm = 'res-' + t.dataset.e; render(); },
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
  armeAskDel(t) { S.confirm = 'arme-' + t.dataset.e; render(); },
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
  ronron(t) { patchRes(t.dataset.id, (r, c) => { r.ronronUtilise = stepOuPip(Math.min(r.ronronUtilise || 0, statsDe(c).ronron), statsDe(c).ronron, t); }); },
  usage(t) {
    patchRes(t.dataset.id, (r, c) => {
      const tr = traitsDe(c).find((x) => x.id === t.dataset.t);
      r.usages = r.usages || {};
      const n = usagesMax(tr, c.niveau, c);
      r.usages[t.dataset.t] = stepOuPip(Math.min(r.usages[t.dataset.t] || 0, n), n, t);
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
    if (ficheVerrouillee(t.dataset.id)) return toast('Fiche validée : seul le MD peut la supprimer.'); S.confirm = 'del-' + t.dataset.id; render(); setTimeout(() => { if (S.confirm === 'del-' + t.dataset.id) { S.confirm = null; render(); } }, 5000); },
  async del(t) {
    S.confirm = null;
    if (ficheVerrouillee(t.dataset.id)) return toast('Fiche validée : seul le MD peut la supprimer.');
    try { await store.deleteCat(t.dataset.id); toast('Chat supprimé.'); go(S.user.isMD && route().name !== 'chats' ? '#/panel' : '#/chats'); }
    catch (e) { console.error(e); toast('Suppression impossible.'); }
  },
  // inventaire
  itemNew(t) { S.editItem = { catId: t.dataset.id, itemId: null }; render(); document.getElementById('iNom')?.focus(); },
  itemEdit(t) { S.editItem = { catId: t.dataset.id, itemId: t.dataset.e }; render(); },
  itemCancel() { S.editItem = null; render(); },
  itemSave(t) {
    const nom = document.getElementById('iNom').value.trim();
    if (!nom) return toast("Donne un nom à l'objet.");
    const it = { nom, qte: Math.max(1, Number(document.getElementById('iQte').value) || 1), ajuste: document.getElementById('iAjuste').checked, note: document.getElementById('iNote').value.trim() };
    const ref = catalogue().find((x) => x.nom === nom); if (ref) { it.cat = ref.cat; it.rarete = ref.rarete || null; }
    it.ulthar = document.getElementById('iLieu')?.value === 'ulthar';
    it.harmo = !!document.getElementById('iHarmo')?.checked; if (!it.harmo || it.ulthar) it.lie = false;
    if (estParchemin(it)) { const p = parcheminDe(document.getElementById('iSort')?.value); if (p) Object.assign(it, p); else it.sort = null; }
    const eid = S.editItem?.itemId;
    saveInventaire(t.dataset.id, (inv) => {
      if (eid) Object.assign(inv.find((i) => i.id === eid) || {}, it);
      else inv.push({ id: Math.random().toString(36).slice(2, 10), ...it });
    });
  },
  itemLien(t) {
    const c = S.cats.find((x) => x.id === t.dataset.id); if (!c) return;
    const it = (c.inventaire || []).find((i) => i.id === t.dataset.e); if (!it) return;
    const n = (c.inventaire || []).filter((i) => i.lie && !i.ulthar).length;
    if (!it.lie && n >= liensMax(c)) return toast(`Déjà ${n} liens sur ${liensMax(c)} : romps-en un d'abord.`);
    saveInventaire(c.id, (inv) => { const x = inv.find((i) => i.id === it.id); if (x) { x.lie = !x.lie; x.harmo = true; } });
    toast(it.lie ? `Lien rompu avec ${it.nom}.` : `${c.nom || 'Le chat'} se lie à ${it.nom}.`);
  },
  itemSend(t) {
    const c = S.cats.find((x) => x.id === t.dataset.id); if (!c) return;
    if (S.confirm !== 'send-' + t.dataset.e) { S.confirm = 'send-' + t.dataset.e; toast('Rituel de 10 minutes, objet petit (≤ 1 kg). Touche ⛲ encore pour confirmer.'); return; }
    S.confirm = null;
    saveInventaire(c.id, (inv) => { const it = inv.find((i) => i.id === t.dataset.e); if (it) { it.ulthar = true; it.ajuste = false; it.lie = false; } });
    toast("L'objet se dissout dans le Ronron… il attend à la Fontaine d'Ulthar.");
  },
  bourseVers(t) {
    const c = S.cats.find((x) => x.id === t.dataset.id); if (!c) return;
    const el = document.getElementById('bMontant-' + c.id);
    const b = { chat: 0, ulthar: 0, ...(c.bourse || {}) };
    const de = t.dataset.v === 'ulthar' ? 'chat' : 'ulthar';
    const m = Math.min(b[de], Math.max(0, Number(String(el?.value || '').replace(',', '.')) || b[de]));
    if (!m) return toast('Rien à déplacer.');
    b[de] = Math.round((b[de] - m) * 100) / 100; b[t.dataset.v] = Math.round((b[t.dataset.v] + m) * 100) / 100;
    c.bourse = b; render();
    store.updateCat(c.id, { bourse: b }).catch((e) => { console.error(e); toast('Échec.'); });
    toast(t.dataset.v === 'ulthar' ? `${m} po déposées au Temple de Bast.` : `${m} po reprises au Temple de Bast.`);
  },
  itemBack(t) { saveInventaire(t.dataset.id, (inv) => { const it = inv.find((i) => i.id === t.dataset.e); if (it) delete it.ulthar; }); toast('Objet récupéré au Temple de Bast.'); },
  itemAskDel(t) { S.confirm = 'item-' + t.dataset.e; render(); },
  itemDel(t) { S.confirm = null; saveInventaire(t.dataset.id, (inv) => { const i = inv.findIndex((x) => x.id === t.dataset.e); if (i >= 0) inv.splice(i, 1); }); },
  // carnet
  noteNew(t) { S.editNote = { catId: t.dataset.id, entryId: null }; render(); document.getElementById('jTitre')?.focus(); },
  noteEdit(t) { S.editNote = { catId: t.dataset.id, entryId: t.dataset.e }; render(); document.getElementById('jTexte')?.focus(); },
  noteCancel() { S.editNote = null; render(); },
  noteSave(t) {
    const titre = document.getElementById('jTitre').value.trim();
    const date = document.getElementById('jDate').value;
    const texte = document.getElementById('jTexte').value;
    const seanceId = document.getElementById('jSeance')?.value || '';
    if (!titre && !texte.trim()) return toast('La note est vide.');
    const eid = S.editNote?.entryId;
    saveJournal(t.dataset.id, (j) => {
      if (eid) Object.assign(j.find((n) => n.id === eid) || {}, { titre, date, texte, seanceId });
      else j.push({ id: Math.random().toString(36).slice(2, 10), titre, date, texte, seanceId, cree: Date.now() });
    });
    toast('Note enregistrée.');
  },
  noteAskDel(t) { S.confirm = 'note-' + t.dataset.e; render(); },
  noteDel(t) { S.confirm = null; saveJournal(t.dataset.id, (j) => { const i = j.findIndex((n) => n.id === t.dataset.e); if (i >= 0) j.splice(i, 1); }); },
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
  sortPickCls(el) { if (S.sortPick) { S.sortPick.cls = el.value; render(); } },
  sortPickNiv(el) { if (S.sortPick) { S.sortPick.niv = el.value; render(); } },
  bourseSet(el) {
    const c = S.cats.find((x) => x.id === el.dataset.id); if (!c) return;
    const b = { chat: 0, ulthar: 0, ...(c.bourse || {}) }; b[el.dataset.k] = Math.max(0, Math.round((Number(String(el.value).replace(',', '.')) || 0) * 100) / 100);
    c.bourse = b; render(); store.updateCat(c.id, { bourse: b }).catch((e) => { console.error(e); toast('Échec.'); });
  },
  capPick(el) {
    const c = S.cats.find((y) => y.id === el.dataset.id); const o = c && optionNommee(c, el.value); if (!o) return;
    el.value = o.nom;
    const so = document.getElementById('rSource'); if (so && !so.value.trim()) so.value = sourceOption(o);
    const pr = document.getElementById('rPrereq'); if (pr) pr.textContent = o.prereq ? 'Prérequis : ' + o.prereq : '';
    const de = document.getElementById('rDesc'); if (de && !de.value.trim()) de.value = o.desc || '';
  },
  iNomPick(el) {
    const bx = document.getElementById('iSortBox'); if (bx) bx.style.display = estParchemin({ nom: el.value }) ? '' : 'none';
    const x = catalogue().find((y) => y.nom === el.value.trim()); if (!x) return;
    const n = document.getElementById('iNote'); if (n && !n.value.trim()) n.value = noteObjet(x);
    const a = document.getElementById('iAjuste'); if (a && x.ajuste) a.checked = true;
    const h = document.getElementById('iHarmo'); if (h) h.checked = !!x.harmo;
  },
  invParch(el) {
    const p = parcheminDe(el.value); if (!p) return toast('Sort introuvable : choisis-le dans la liste.');
    saveInventaire(el.dataset.id, (inv) => { const it = inv.find((i) => i.id === el.dataset.e); if (it) Object.assign(it, p); });
    toast(p.nom);
  },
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
  jSeance(el) {
    const se = S.seances.find((x) => x.id === el.value); if (!se) return;
    const t = document.getElementById('jTitre'); if (t && !t.value.trim()) t.value = se.titre || '';
    const d = document.getElementById('jDate'); if (d && se.date) d.value = se.date;
  },
  caracSorts(el) {
    const c = S.cats.find((x) => x.id === el.dataset.id); if (!c) return;
    c.caracSorts = el.value; render();
    store.updateCat(c.id, { caracSorts: el.value }).catch((e) => { console.error(e); toast('Échec.'); });
  },
  pvtSet(el) { const v = Number(el.value); patchRes(el.dataset.id, (r) => { r.pvTemp = Math.max(0, Number.isFinite(v) ? v : 0); }); },
  pvSet(el) { const v = Number(el.value); patchRes(el.dataset.id, (r, c) => { r.pv = Math.max(0, Math.min(pvChat(c), Number.isFinite(v) ? v : 0)); }); },
});

modales.push(() => (S.confirmForme ? modaleForme() : ''));
inputActions.sortQ = (el) => {
  if (S.sortPick) S.sortPick.q = el.value;
  const c = S.cats.find((x) => x.id === el.dataset.id); const box = document.getElementById('sortResults');
  if (c && box) box.innerHTML = resultatsSorts(c);
};
