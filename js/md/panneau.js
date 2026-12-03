// Panneau MD (chargé à la demande, jamais pour les joueurs) : onglets Table, Fiches, Carnets, Outils.
import { store } from '../store.js';
import {
  bm, etatPV, fhMaxDe, fhResteRounds, fmtMod, fmtRounds, fmtXp, pmDe, pvChat, race, resMax, statsDe, xpInfo,
} from '../data.js';
import {
  actions, barrePV, esc, go, imgRace, inputActions, nbMorts, nomClasse, render, renderGardeFocus, reposLong, route, S,
  shell, softRender, statutBadge, toast,
} from '../ui.js';
import { sheetBody } from '../fiche.js';
import { ecrirePresents, lirePresents } from './groupe.js';
import { chargerBestiaire, panelBestiaire, panelButin, panelMondes, panelRencontres, panelSeances } from './preparation.js';
import { panelCombat, publierCombat } from './combat.js';

export function viewPanel(id) {
  const tab = S.panelTab || 'table';
  const sel = id ? S.cats.find((c) => c.id === id) : null;
  const aValider = S.cats.filter((c) => c.statut === 'soumis').length;
  const tabs = [['table', '🎲 Table'], ['combat', `⚔ Combat${S.combat?.actif ? ' <span class="pastille">●</span>' : ''}`], ['seances', '📅 Séances'], ['mondes', '🌍 Mondes'], ['rencontres', '🐾 Rencontres'], ['bestiaire', '📕 Bestiaire'], ['butin', '💰 Butin'],
    ['fiches', `📜 Fiches${aValider ? ` <span class="pastille">${aValider}</span>` : ''}`], ['carnets', '📓 Carnets'], ['outils', '⚙ Outils']];
  const contenu = !S.loaded ? '<p class="empty">Chargement…</p>' : { table: panelTable, combat: panelCombat, seances: panelSeances, rencontres: panelRencontres, mondes: panelMondes, bestiaire: panelBestiaire, butin: panelButin, fiches: panelFiches, carnets: panelCarnets, outils: panelOutils }[tab]();
  const body = `
    <div class="panel ${sel ? 'with-drawer' : ''}">
      <section class="panel-main">
        <div class="tabs">${tabs.map(([k, l]) => `<button class="tab ${tab === k ? 'on' : ''}" data-act="panelTab" data-v="${k}">${l}</button>`).join('')}</div>
        ${contenu}
      </section>
      ${sel ? `<aside class="drawer">
        <div class="drawer-head"><span class="muted small">Fiche de ${esc(sel.joueur || 'joueur')}</span><a class="btn sm ghost" href="#/panel">✕ Fermer</a></div>
        ${sheetBody(sel)}
      </aside>` : id ? '<aside class="drawer"><p class="empty">Chat introuvable.</p></aside>' : ''}
    </div>`;
  return shell({ title: 'Panneau du MD', body, wide: 'full' });
}

export function panelTable() {
  const presents = lirePresents();
  const filtre = S.tableFilter || (presents.size ? 'presents' : 'tous');
  const tous = [...S.cats].filter((c) => c.statut !== 'brouillon').sort((a, b) => (a.nom || '').localeCompare(b.nom || ''));
  const list = filtre === 'presents' ? tous.filter((c) => presents.has(c.id)) : tous;
  const pvTot = list.reduce((a, c) => { const e = etatPV(c); return a + e.pv + e.temp; }, 0);
  const pvMaxTot = list.reduce((a, c) => a + pvChat(c), 0);
  const ligne = (c) => {
    const r = race(c.race); const niv = c.niveau || 1; const b = bm(niv); const res = c.ressources || {};
    const { max, pv, temp, humain } = etatPV(c); const ratio = pv / max;
    const fhMax = fhMaxDe(c); const fhR = fhResteRounds(c); const pmI = pmDe(c); const pmU = Math.min(res.pm || 0, pmI.max);
    const st = statsDe(c); const m = nbMorts(c);
    return `
    <div class="trow ${ratio <= 0 ? 'ko' : ''}">
      <a class="tcell tchat" href="#/panel/${c.id}">
        <span class="ava">${r ? `<img loading="lazy" decoding="async" src="${imgRace(r)}" alt="">` : ''}</span>
        <span><b>${esc(c.nom || 'Sans nom')}</b>${xpInfo(c).aMonter ? ' <span title="Seuil de niveau atteint">⭐</span>' : ''}<br><span class="muted small">${esc(c.joueur || '')} · ${esc(r?.nom || '?')} · ${esc(nomClasse(c))} ${niv} · ${fmtXp(c.xp)} XP</span></span>
      </a>
      <div class="tcell tstats">
        <span title="Classe d'armure"><i>CA</i>${st.ca}</span>
        <span title="Initiative${st.initAv ? ' (avantage)' : ''}"><i>Init</i>${fmtMod(st.init)}${st.initAv ? '<sup>A</sup>' : ''}</span>
        <span title="Perception passive"><i>Perc</i>${st.perc}</span>
        <span title="DD du Ronron"><i>DD🐾</i>${st.dd}</span>
      </div>
      <div class="tcell tpv">
        <div class="counter compact">
          <button data-act="pv" data-id="${c.id}" data-v="-5">−5</button><button data-act="pv" data-id="${c.id}" data-v="-1">−</button>
          <div class="val">${pv}<small>/${max}</small>${temp ? `<small class="gold"> +${temp}</small>` : ''}</div>
          <button data-act="pv" data-id="${c.id}" data-v="1">＋</button><button data-act="pv" data-id="${c.id}" data-v="5">+5</button>
        </div>
        <div class="row" style="gap:.4rem;flex-wrap:nowrap;margin-top:.35rem">${barrePV(max, pv, temp).replace('class="hpbar', 'style="flex:1;margin:0" class="hpbar')}
          <div class="counter compact tmp"><button data-act="pvt" data-id="${c.id}" data-v="-1">−</button><div class="val gold">${temp}<small> temp</small></div><button data-act="pvt" data-id="${c.id}" data-v="1">＋</button></div></div>
      </div>
      <div class="tcell tfh" title="Forme humaine (minutes restantes)">
        <button class="forme-mini ${humain ? 'on' : ''}" data-act="forme" data-id="${c.id}" data-v="${humain ? 'chat' : 'humain'}" ${!humain && fhR <= 0 ? 'disabled' : ''} title="${humain ? 'Reprendre la forme de chat' : 'Passer en forme humaine'}">${humain ? '🧍 Humain' : '🐈 Chat'}</button>
        <div class="counter compact"><button data-act="fh" data-id="${c.id}" data-v="10" title="Retirer 1 minute" ${fhR <= 0 ? 'disabled' : ''}>−</button><div class="val">${fmtRounds(fhR)}<small>/${fhMax}m</small></div></div>
      </div>
      <div class="tcell tres">
        <div class="res" title="Points de magie"><span class="muted small">PM</span><div class="counter compact"><button data-act="pmStep" data-id="${c.id}" data-v="1" ${pmI.max - pmU <= 0 ? 'disabled' : ''}>−</button><div class="val">${pmI.max - pmU}<small>/${pmI.max}</small></div><button data-act="pmStep" data-id="${c.id}" data-v="-1" ${pmU <= 0 ? 'disabled' : ''} title="Rendre 1 PM">＋</button></div></div>
        ${(c.resClasse || []).filter((x) => resMax(c, x) > 0).map((x) => { const n = resMax(c, x); const u = Math.min(res.cls?.[x.id] || 0, n); return `<div class="res" title="${esc(x.nom)}"><span class="muted small res-nom">${esc(x.nom)}</span><div class="counter compact"><button data-act="cls" data-step="1" data-id="${c.id}" data-t="${x.id}" ${n - u <= 0 ? 'disabled' : ''}>−</button><div class="val">${n - u}<small>/${n}</small></div><button data-act="cls" data-step="-1" data-id="${c.id}" data-t="${x.id}" ${u <= 0 ? 'disabled' : ''}>＋</button></div></div>`; }).join('')}
      </div>
      <div class="tcell tmort" title="Retours de Bast">
        <span class="muted small">Morts</span>
        <div class="counter compact"><button data-act="mort" data-id="${c.id}" data-v="-1">−</button><div class="val" style="color:${m ? 'var(--bad)' : 'inherit'}">${m}</div><button data-act="mort" data-id="${c.id}" data-v="1">＋</button></div>
      </div>
      <button class="tcell tpres chip ${presents.has(c.id) ? 'on' : ''}" data-act="present" data-id="${c.id}" title="Présent ce soir">${presents.has(c.id) ? '✓ Ce soir' : 'Absent'}</button>
    </div>`;
  };
  return `
    <div class="toolbar">
      <div class="chips">
        <button class="chip ${filtre === 'presents' ? 'on' : ''}" data-act="tableFilter" data-v="presents">Ce soir · ${tous.filter((c) => presents.has(c.id)).length}</button>
        <button class="chip ${filtre === 'tous' ? 'on' : ''}" data-act="tableFilter" data-v="tous">Tous · ${tous.length}</button>
      </div>
      <span class="muted small grow" style="text-align:right">PV du groupe : <b style="color:var(--text)">${pvTot} / ${pvMaxTot}</b></span>
      ${S.confirm === 'reposAff'
        ? '<button class="btn sm gold" data-act="reposAff">Confirmer le repos long</button>'
        : '<button class="btn sm" data-act="askReposAff">🌙 Repos long (affichés)</button>'}
    </div>
    ${list.length ? `<div class="card xp-give">
      <span class="muted small">✨ Donner de l'XP</span>
      <div class="row" style="flex-wrap:nowrap;gap:.5rem;margin-top:.4rem">
        <input type="number" inputmode="numeric" id="xpGrp" placeholder="XP" class="num-in" style="width:90px">
        <select id="xpCible" class="grow"><option value="affiches">Les ${list.length} affiché${list.length > 1 ? 's' : ''}, à chacun</option><option value="partage">Les ${list.length} affiché${list.length > 1 ? 's' : ''}, partagé</option>${list.map((c) => `<option value="${c.id}">${esc(c.nom || 'Sans nom')} seul</option>`).join('')}</select>
        <button class="btn sm gold" data-act="xpGroupe">Donner</button>
      </div>
    </div>` : ''}
    ${list.length ? `<div class="ttable">
      <div class="trow thead"><div>Chat</div><div>Combat</div><div>Points de vie</div><div>Forme humaine</div><div>Ressources</div><div>Morts</div><div></div></div>
      ${list.map(ligne).join('')}
    </div>` : `<div class="card empty"><div class="big">🎲</div><p>${filtre === 'presents' ? 'Personne n\'est marqué présent. Passe sur « Tous » et coche les chats de ce soir.' : 'Aucune fiche envoyée pour l\'instant.'}</p></div>`}
    <p class="muted small" style="margin-top:.8rem">Les brouillons n'apparaissent pas ici (onglet Fiches). Un clic sur un chat ouvre sa fiche complète à côté.</p>`;
}

export function panelFiches() {
  const cols = ['soumis', 'acorriger', 'valide', 'brouillon'];
  const date = (t) => (t?.seconds ? new Date(t.seconds * 1000).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : '');
  return `<div class="kanban">${cols.map((k) => {
    const list = S.cats.filter((c) => (c.statut || 'brouillon') === k).sort((a, b) => (b.majLe?.seconds || 0) - (a.majLe?.seconds || 0));
    return `<div class="kcol">
      <div class="khead">${statutBadge(k)}<span class="muted small">${list.length}</span></div>
      ${list.map((c) => `
        <div class="kcard">
          <a href="#/panel/${c.id}"><b>${esc(c.nom || 'Sans nom')}</b></a>
          <div class="muted small">${esc(c.joueur || '')} · ${esc(race(c.race)?.nom || '?')} · ${esc(nomClasse(c))} ${c.niveau || 1}${date(c.majLe) ? ` · ${date(c.majLe)}` : ''}</div>
          ${c.commentaireMD ? `<div class="small" style="margin-top:.3rem;color:var(--warn)">💬 ${esc(c.commentaireMD.slice(0, 80))}${c.commentaireMD.length > 80 ? '…' : ''}</div>` : ''}
          <div class="row" style="margin-top:.5rem;gap:.4rem">
            ${k !== 'valide' ? `<button class="btn sm" data-act="mdStatut" data-id="${c.id}" data-v="valide">✓ Valider</button>` : ''}
            ${k !== 'acorriger' ? `<button class="btn sm ghost" data-act="mdStatut" data-id="${c.id}" data-v="acorriger">À corriger</button>` : ''}
            <a class="btn sm ghost" href="#/panel/${c.id}">Ouvrir</a>
          </div>
        </div>`).join('') || '<p class="muted small">—</p>'}
    </div>`;
  }).join('')}</div>`;
}

export function panelCarnets() {
  const notes = S.cats.flatMap((c) => (c.journal || []).map((n) => ({ c, n })));
  if (!notes.length) return '<div class="card empty"><div class="big">📓</div><p>Aucune note de mission pour l\'instant.</p></div>';
  const groupes = new Map();
  notes.forEach((x) => {
    const se = x.n.seanceId ? S.seances.find((y) => y.id === x.n.seanceId) : null;
    const k = se ? 'se:' + se.id : (x.n.titre || 'Sans titre').trim().toLowerCase();
    if (!groupes.has(k)) groupes.set(k, { titre: se ? `📅 ${se.titre || 'Séance'}` : x.n.titre || 'Sans titre', date: se?.date || '', items: [] });
    const g = groupes.get(k); g.items.push(x); if ((x.n.date || '') > g.date) g.date = x.n.date || '';
  });
  const q = (S.carnetQ || '').toLowerCase();
  const fmt = (d) => (d ? new Date(d + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
  const list = [...groupes.values()].sort((a, b) => b.date.localeCompare(a.date))
    .map((g) => ({ ...g, items: g.items.filter(({ c, n }) => !q || `${g.titre} ${c.nom} ${n.texte}`.toLowerCase().includes(q)) }))
    .filter((g) => g.items.length);
  return `
    <input type="text" id="carnetQ" placeholder="Rechercher dans les carnets (PNJ, lieu, indice…)" value="${esc(S.carnetQ || '')}" style="margin-bottom:1rem">
    <div class="stack">${list.map((g) => `
      <div class="card">
        <div class="row" style="justify-content:space-between"><h3>${esc(g.titre)}</h3><span class="muted small">${fmt(g.date)}</span></div>
        ${g.items.map(({ c, n }) => `
          <div class="trait">
            <div class="h"><a href="#/panel/${c.id}"><b>${esc(c.nom || 'Sans nom')}</b></a><span class="muted small">${esc(c.joueur || '')}${n.date && n.date !== g.date ? ` · ${fmt(n.date)}` : ''}</span></div>
            <p class="prewrap">${esc(n.texte)}</p>
          </div>`).join('')}
      </div>`).join('') || '<p class="muted">Aucun résultat.</p>'}</div>`;
}

export function panelOutils() {
  const joueurs = new Set(S.cats.map((c) => c.ownerUid)).size;
  const base = location.origin + location.pathname.replace(/md(\.html)?$/, '');
  return `
    <div class="stats" style="margin-bottom:1rem">
      <div class="stat"><div class="n">${S.cats.length}</div><div class="l">Chats</div></div>
      <div class="stat"><div class="n gold">${S.cats.filter((c) => c.statut === 'valide').length}</div><div class="l">Validés</div></div>
      <div class="stat"><div class="n">${joueurs}</div><div class="l">Joueurs</div></div>
    </div>
    <div class="card stack">
      <div><span class="muted small">Lien à envoyer aux joueurs</span>
        <div class="row" style="flex-wrap:nowrap"><input type="text" readonly value="${esc(base)}" id="lienJoueurs"><button class="btn sm" data-act="copier" data-v="lienJoueurs">Copier</button></div></div>
      <div><span class="muted small">Ton lien MD (ouvre directement ce panneau)</span>
        <div class="row" style="flex-wrap:nowrap"><input type="text" readonly value="${esc(base.replace(/\/$/, '') + '/md')}" id="lienMD"><button class="btn sm" data-act="copier" data-v="lienMD">Copier</button></div></div>
    </div>
    <div class="card stack">
      ${S.confirm === 'reposTous'
        ? '<button class="btn gold block" data-act="reposTous">Confirmer : repos long pour tous les chats validés</button>'
        : '<button class="btn block" data-act="askReposTous">🌙 Repos long pour tous les chats validés</button>'}
      <button class="btn block" data-act="export">⬇ Exporter toutes les fiches (JSON)</button>
    </div>
    <div class="card stack">
      <div><b>Bestiaire</b> <span class="muted small">· ${S.bestiaire.length} monstres${S.bestiaireDate ? ` · synchronisé le ${new Date(S.bestiaireDate).toLocaleString('fr-FR')}` : ''}</span></div>
      <p class="muted small" style="margin:0">Synchronisé avec le vault à chaque <code>firebase deploy</code> (fiches et images). Pour synchroniser sans déployer : <code>python3 outils/export-bestiaire.py</code>.</p>
      <button class="btn block" data-act="rechargerBest">↻ Recharger le bestiaire</button>
    </div>`;
}

Object.assign(actions, {
  rechargerBest() { chargerBestiaire().then(() => toast(`${S.bestiaire.length} monstres chargés.`)); },
  // panneau MD
  panelTab(t) { S.panelTab = t.dataset.v; S.confirm = null; if (route().id) go('#/panel'); else render(); },
  tableFilter(t) { S.tableFilter = t.dataset.v; render(); },
  present(t) { const p = lirePresents(); const id = t.dataset.id; S.tableFilter = S.tableFilter || (p.size ? 'presents' : 'tous'); if (p.has(id)) p.delete(id); else p.add(id); ecrirePresents(p); render(); },
  async xpGroupe() {
    if (!S.user.isMD) return;
    const v = Math.round(Number(String(document.getElementById('xpGrp').value).replace(',', '.')));
    if (!v) return toast('Indique un nombre de XP.');
    const p = lirePresents();
    const filtre = S.tableFilter || (p.size ? 'presents' : 'tous');
    const choix = document.getElementById('xpCible').value;
    const cibles = ['affiches', 'partage'].includes(choix)
      ? S.cats.filter((c) => c.statut !== 'brouillon' && (filtre === 'tous' || p.has(c.id)))
      : S.cats.filter((c) => c.id === choix);
    if (!cibles.length) return;
    const chacun = choix !== 'partage';
    const part = chacun ? v : Math.trunc(v / cibles.length);
    cibles.forEach((c) => { c.xp = Math.max(0, (Number(c.xp) || 0) + part); });
    render();
    await Promise.all(cibles.map((c) => store.updateCat(c.id, { xp: c.xp }).catch((e) => { console.error(e); toast('Échec.'); })));
    toast(`${part > 0 ? '+' : ''}${part} XP × ${cibles.length} chat${cibles.length > 1 ? 's' : ''}.`);
  },
  askReposAff() { S.confirm = 'reposAff'; render(); setTimeout(() => { if (S.confirm === 'reposAff') { S.confirm = null; render(); } }, 5000); },
  async reposAff() {
    S.confirm = null;
    const p = lirePresents();
    const filtre = S.tableFilter || (p.size ? 'presents' : 'tous');
    const cibles = S.cats.filter((c) => c.statut !== 'brouillon' && (filtre === 'tous' || p.has(c.id)));
    await Promise.all(cibles.map((c) => store.updateCat(c.id, { ressources: reposLong(c.ressources || {}, c) })));
    toast(`Repos long : ${cibles.length} chat(s).`);
    render();
  },
  async copier(t) {
    const el = document.getElementById(t.dataset.v);
    try { await navigator.clipboard.writeText(el.value); toast('Lien copié.'); } catch { el.select(); toast('Sélectionné : copie-le.'); }
  },
  askReposTous() { S.confirm = 'reposTous'; render(); setTimeout(() => { if (S.confirm === 'reposTous') { S.confirm = null; render(); } }, 5000); },
  async reposTous() {
    S.confirm = null;
    const cibles = S.cats.filter((c) => c.statut === 'valide');
    await Promise.all(cibles.map((c) => store.updateCat(c.id, { ressources: reposLong(c.ressources || {}, c) })));
    toast(`Repos long : ${cibles.length} chat(s).`);
    render();
  },
  export() {
    const blob = new Blob([JSON.stringify(S.cats, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `gardiens-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
});

inputActions.carnetQ = (el) => { S.carnetQ = el.value; renderGardeFocus(el); };

// Abonnements propres au MD, lancés dès que ce module est chargé
export function initMD() {
  const err = (e) => console.warn(e);
  S.unsubs.push(store.watchCol('seances', null, (l) => { S.seances = l; softRender(); }, err));
  S.unsubs.push(store.watchCol('rencontres', null, (l) => { S.rencontres = l; softRender(); }, err));
  S.unsubs.push(store.watchCol('mondes', null, (l) => { S.mondesEtat = l; softRender(); }, err));
  chargerBestiaire();
  S.unsubs.push(store.watchDocument('combat', 'actuel', (d) => { S.combat = d; softRender(); }, err));
}
// Les fiches ont changé : la projection du combat pour les joueurs suit (PV des Gardiens)
export function surFiches() { if (S.combat?.actif) publierCombat(); }
