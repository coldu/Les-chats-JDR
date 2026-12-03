// Fiche : inventaire (objets ajustés, Ulthar, liens), bourse et carnet de mission.
import { op, store } from './store.js';
import {
  catalogue, demandeLien, estParchemin, liensMax, noteObjet, OBJETS, parcheminDe, sansPrixNiRarete, sortDuParchemin,
} from './data.js';
import {
  actions, champParchemin, changeActions, detailParchemin, esc, mdMode, render, S, saveInventaire, saveJournal, toast,
} from './ui.js';

export function carnet(c, canEdit) {
  const notes = [...(c.journal || [])].sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.cree || 0) - (a.cree || 0));
  const ed = S.editNote && S.editNote.catId === c.id ? S.editNote : null;
  const missions = S.seances.filter((se) => (se.participants || []).includes(c.id)).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const fmtD = (d) => (d ? new Date(`${d}T12:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
  const form = (n = {}) => `
    <div class="card note-form">
      ${missions.length ? `<label class="field"><span>Séance</span><select id="jSeance" data-act-change="jSeance"><option value="">— Aucune —</option>${missions.map((se) => `<option value="${se.id}" ${n.seanceId === se.id ? 'selected' : ''}>${esc(se.titre || 'Séance')}${se.date ? ` · ${esc(se.date)}` : ''}</option>`).join('')}</select></label>` : ''}
      <label class="field"><span>One-shot / Monde</span><input type="text" id="jTitre" value="${esc(n.titre)}" placeholder="ex. Les Profonds — Arkham"></label>
      <label class="field"><span>Date de la partie</span><input type="date" id="jDate" value="${esc(n.date || new Date().toISOString().slice(0, 10))}"></label>
      <label class="field"><span>Notes</span><textarea id="jTexte" class="hmin-160" placeholder="PNJ rencontrés, indices, Fissures, promesses faites…">${esc(n.texte)}</textarea></label>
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
        <summary><span><b>${esc(n.titre || 'Sans titre')}</b>${n.seanceId && missions.some((se) => se.id === n.seanceId) ? ' <span class="badge chat">📅 séance</span>' : ''}<br><span class="muted small">${n.date ? new Date(`${n.date}T12:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : ''}</span></span></summary>
        <div><div class="prewrap">${esc(n.texte)}</div>
          ${canEdit ? `<div class="row end mt-6">
            <button class="btn ghost sm" data-act="noteEdit" data-id="${c.id}" data-e="${n.id}">✎ Modifier</button>
            ${S.confirm === `note-${n.id}` ? `<button class="btn danger sm" data-act="noteDel" data-id="${c.id}" data-e="${n.id}">Confirmer</button>` : `<button class="btn danger sm" data-act="noteAskDel" data-e="${n.id}">Supprimer</button>`}
          </div>` : ''}</div>
      </details>`).join('')}</div>`
      : !ed ? '<div class="card muted small">Aucune note pour l\'instant. Après chaque one-shot, note ce que ton chat a appris : PNJ, indices, Fissures refermées…</div>' : ''}`;
}

export function inventaire(c, canEdit) {
  const inv = c.inventaire || [];
  const ed = S.editItem && S.editItem.catId === c.id ? S.editItem : null;
  const form = (it = {}) => `
    <div class="inv-form">
      <div class="row nowrap">
        <input type="text" id="iNom" class="grow" value="${esc(it.nom)}" placeholder="Objet : catalogue ou nom libre" list="catalogueObjets" data-act-change="iNomPick" autocomplete="off">
        <datalist id="catalogueObjets">${catalogue().map((x) => `<option value="${esc(x.nom)}"></option>`).join('')}</datalist>
        <input type="number" id="iQte" inputmode="numeric" min="1" value="${it.qte || 1}" class="w-70">
      </div>
      <label class="row small my-5 pointeur"><input type="checkbox" id="iAjuste" ${it.ajuste ? 'checked' : ''}> <span>Ajusté (reste porté au changement de forme)</span></label>
      <label class="row small m-0-5 pointeur"><input type="checkbox" id="iHarmo" ${it.nom ? (demandeLien(it) ? 'checked' : '') : ''}> <span>🔗 Demande un lien (harmonisation)</span></label>
      <label class="small" style="display:block;margin-bottom:.5rem"><span class="muted">Où ?</span>
        <select id="iLieu"><option value="chat" ${!it.ulthar ? 'selected' : ''}>Sur le chat</option><option value="ulthar" ${it.ulthar ? 'selected' : ''}>À Ulthar (Temple de Bast)</option></select></label>
      <div id="iSortBox" style="margin-bottom:.5rem;${estParchemin(it) ? '' : 'display:none'}">${champParchemin('id="iSort"', sortDuParchemin(it)?.nom || '')}</div>
      <input type="text" id="iNote" value="${esc(it.note)}" placeholder="Note (facultatif)">
      <div class="row end mt-6">
        <button class="btn ghost sm" data-act="itemCancel">Annuler</button>
        <button class="btn primary sm" data-act="itemSave" data-id="${c.id}">Enregistrer</button>
      </div>
    </div>`;
  const ligne = (it) => ed && ed.itemId === it.id ? form(it) : `
    <div class="inv-row">
      <span class="qte">${it.qte > 1 ? `${it.qte}×` : ''}</span>
      <span class="grow"><b>${it.cat === 'lettre' ? '📜 ' : it.cat === 'quete' ? '🗝 ' : ''}${esc(it.nom)}</b>${it.cat === 'quete' ? ' <span class="badge gold-b">Quête</span>' : ''}${it.rarete && mdMode() ? ` <span class="badge warn">${esc(it.rarete)}</span>` : ''}${it.ajuste ? ' <span class="badge chat" title="Ajusté">✦ ajusté</span>' : ''}${demandeLien(it) ? (it.lie ? ' <span class="badge gold-b" title="Lié à ce chat">🔗 lié</span>' : ' <span class="badge lien-off" title="Demande un lien (repos court) pour fonctionner">🔗 non lié</span>') : ''}${it.note && (mdMode() ? it.note : sansPrixNiRarete(it.note)) ? `<br><span class="muted small">${esc(mdMode() ? it.note : sansPrixNiRarete(it.note))}</span>` : ''}${it.texte ? `<details class="lettre"><summary>Lire</summary><div class="prewrap">${esc(it.texte)}</div></details>` : ''}${estParchemin(it) ? (it.sort ? detailParchemin(it) : canEdit ? `<div class="mt-3">${champParchemin(`data-act-change="invParch" data-id="${c.id}" data-e="${it.id}"`)}</div>` : '<br><span class="muted small">Sort non précisé</span>') : ''}</span>
      ${canEdit && demandeLien(it) && !it.ulthar ? `<button class="btn ghost sm ${it.lie ? 'on-lien' : ''}" data-act="itemLien" data-id="${c.id}" data-e="${it.id}" title="${it.lie ? 'Rompre le lien' : 'Se lier (repos court)'}">🔗</button>` : ''}
      ${canEdit ? (it.ulthar
        ? `<button class="btn ghost sm" data-act="itemBack" data-id="${c.id}" data-e="${it.id}" title="Récupérer à Ulthar">↩</button>`
        : `<button class="btn ghost sm" data-act="itemSend" data-id="${c.id}" data-e="${it.id}" title="Rituel de la Fontaine : envoyer à Ulthar">⛲</button>`) : ''}
      ${canEdit ? `<button class="btn ghost sm" data-act="itemEdit" data-id="${c.id}" data-e="${it.id}" aria-label="Modifier">✎</button>
        ${S.confirm === `item-${it.id}` ? `<button class="btn danger sm" data-act="itemDel" data-id="${c.id}" data-e="${it.id}">Suppr.</button>` : `<button class="btn ghost sm" data-act="itemAskDel" data-e="${it.id}" aria-label="Supprimer">🗑</button>`}` : ''}
    </div>`;
  const ajustes = inv.filter((i) => i.ajuste && !i.ulthar);
  const autres = inv.filter((i) => !i.ajuste && !i.ulthar);
  const aUlthar = inv.filter((i) => i.ulthar);
  return `
    <div class="section-title"><h3>🎒 Inventaire</h3>${canEdit && !ed ? `<button class="btn sm" data-act="itemNew" data-id="${c.id}">＋ Objet</button>` : ''}</div>
    ${bourseCard(c, canEdit)}
    ${inv.some(demandeLien) ? `<p class="small liens-cpt">🔗 Liens : <b>${inv.filter((i) => i.lie && !i.ulthar).length} / ${liensMax(c)}</b> <span class="muted">· se lier prend un repos court${c.classe === 'artificier' ? ' · Artificier : 4 au niv. 10, 5 au 14, 6 au 18' : ''}</span></p>` : ''}
    <div class="card mt-7">
      ${ed && !ed.itemId ? form() : ''}
      ${inv.length ? `
        ${ajustes.length ? `<div class="inv-group"><span class="muted small">Sacoche ajustée — reste portée en chat comme en humain</span>${ajustes.map(ligne).join('')}</div>` : ''}
        ${autres.length ? `<div class="inv-group"><span class="muted small">Autres objets — tombent au retour en chat</span>${autres.map(ligne).join('')}</div>` : ''}
        ${aUlthar.length ? `<div class="inv-group"><span class="muted small">⛲ À Ulthar (Temple de Bast) — à récupérer entre deux missions</span>${aUlthar.map(ligne).join('')}</div>` : ''}`
      : !ed ? '<p class="muted small m-0">Rien pour l\'instant. Un chat voyage léger : seuls les objets ajustés le suivent quand il change de forme. ⛲ envoie un petit objet à Ulthar (Rituel de la Fontaine).</p>' : ''}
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
    <div class="bourse-col"><span class="muted small">💰 Sur le chat</span><div class="row gap-3 nowrap">${champ('chat')}<span class="muted small">po</span></div></div>
    ${canEdit ? `<div class="bourse-mid">
      <input type="number" inputmode="decimal" min="0" id="bMontant-${c.id}" placeholder="po" class="num-in">
      <div class="row gap-3 nowrap"><button class="btn sm ghost" data-act="bourseVers" data-id="${c.id}" data-v="ulthar" title="Déposer à Ulthar">→</button><button class="btn sm ghost" data-act="bourseVers" data-id="${c.id}" data-v="chat" title="Reprendre à Ulthar">←</button></div>
    </div>` : ''}
    <div class="bourse-col droite"><span class="muted small">⛲ À Ulthar</span><div class="row gap-3 nowrap fin">${champ('ulthar')}<span class="muted small">po</span></div></div>
  </div>`;
}

Object.assign(actions, {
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
    if (S.confirm !== `send-${t.dataset.e}`) { S.confirm = `send-${t.dataset.e}`; toast('Rituel de 10 minutes, objet petit (≤ 1 kg). Touche ⛲ encore pour confirmer.'); return; }
    S.confirm = null;
    saveInventaire(c.id, (inv) => { const it = inv.find((i) => i.id === t.dataset.e); if (it) { it.ulthar = true; it.ajuste = false; it.lie = false; } });
    toast("L'objet se dissout dans le Ronron… il attend à la Fontaine d'Ulthar.");
  },
  bourseVers(t) {
    const c = S.cats.find((x) => x.id === t.dataset.id); if (!c) return;
    const el = document.getElementById(`bMontant-${c.id}`);
    const b = { chat: 0, ulthar: 0, ...(c.bourse || {}) };
    const de = t.dataset.v === 'ulthar' ? 'chat' : 'ulthar';
    const m = Math.min(b[de], Math.max(0, Number(String(el?.value || '').replace(',', '.')) || b[de]));
    if (!m) return toast('Rien à déplacer.');
    b[de] = Math.round((b[de] - m) * 100) / 100; b[t.dataset.v] = Math.round((b[t.dataset.v] + m) * 100) / 100;
    c.bourse = b; render();
    // Transfert atomique : des pièces données par le MD au même moment ne sont pas effacées
    store.updateCat(c.id, { [`bourse.${de}`]: op.inc(-m), [`bourse.${t.dataset.v}`]: op.inc(m) }).catch((e) => { console.error(e); toast('Échec.'); });
    toast(t.dataset.v === 'ulthar' ? `${m} po déposées au Temple de Bast.` : `${m} po reprises au Temple de Bast.`);
  },
  itemBack(t) { saveInventaire(t.dataset.id, (inv) => { const it = inv.find((i) => i.id === t.dataset.e); if (it) delete it.ulthar; }); toast('Objet récupéré au Temple de Bast.'); },
  itemAskDel(t) { S.confirm = `item-${t.dataset.e}`; render(); },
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
  noteAskDel(t) { S.confirm = `note-${t.dataset.e}`; render(); },
  noteDel(t) { S.confirm = null; saveJournal(t.dataset.id, (j) => { const i = j.findIndex((n) => n.id === t.dataset.e); if (i >= 0) j.splice(i, 1); }); },
});

Object.assign(changeActions, {
  bourseSet(el) {
    const c = S.cats.find((x) => x.id === el.dataset.id); if (!c) return;
    const b = { chat: 0, ulthar: 0, ...(c.bourse || {}) }; b[el.dataset.k] = Math.max(0, Math.round((Number(String(el.value).replace(',', '.')) || 0) * 100) / 100);
    c.bourse = b; render(); store.updateCat(c.id, { [`bourse.${el.dataset.k}`]: b[el.dataset.k] }).catch((e) => { console.error(e); toast('Échec.'); });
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
  jSeance(el) {
    const se = S.seances.find((x) => x.id === el.value); if (!se) return;
    const t = document.getElementById('jTitre'); if (t && !t.value.trim()) t.value = se.titre || '';
    const d = document.getElementById('jDate'); if (d && se.date) d.value = se.date;
  },
});
