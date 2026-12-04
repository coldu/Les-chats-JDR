// Socle partagé : état, utilitaires, gabarit, enregistrements, registres d'actions.
import { store, op } from './store.js';
import { appliquerPatch, cheminsModifies, estObjet, lireChemin } from './outils.js';
import { annoncer } from './a11y.js';
import { bm, classe, CLASSES, origine, pvChat, sortDuParchemin, SORTS, STATUTS, vignette } from './data.js';

// ───────────── Registres : chaque module y ajoute ses actions ─────────────
export const actions = {};        // clic sur [data-act="…"]
export const changeActions = {};  // changement de [data-act-change="…"]
export const inputActions = {};   // saisie : clé = id du champ ou data-act-input
export const modales = [];
export const apresRendus = []; // dessins à faire une fois le HTML en place (canvas de la battle map…)        // fenêtres affichées par-dessus la page (fonctions → HTML)
let rendu = () => {};
export const definirRendu = (f) => { rendu = f; };
export function render() { rendu(); }
// Re-rendu pendant une saisie : le curseur reste dans le champ
export function renderGardeFocus(el) {
  const pos = el.selectionStart; const id = el.id;
  render();
  const n = document.getElementById(id); n?.focus(); n?.setSelectionRange(pos, pos);
}

export const S = {
  user: null, cats: [], loaded: false, unsub: null,
  draft: null, draftFor: null, step: 0,
  mdFilter: 'tous', pendingRender: false, confirm: null,
  noteUnsub: null, note: '', noteFor: null, editNote: null,
  seances: [], rencontres: [], bestiaire: [], combat: null, combatPub: null, unsubs: [],
};

export const $app = document.getElementById('app');

export const AIDEDD_CLASSES = 'https://www.aidedd.org/regles-24/classes/';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const clone = (o) => JSON.parse(JSON.stringify(o));

export const imgRace = (r) => (!r ? '' : r.img?.startsWith('assets/') ? r.img : `assets/races/${r.img}.webp`);

export const stars = (n) => `<span class="stars">${'★'.repeat(n)}<span class="off">${'★'.repeat(3 - n)}</span></span>`;

export const formeBadge = (f) => (f === 'chat' ? '<span class="badge chat">🐈 Chat uniquement</span>' : '<span class="badge muted">⇄ Deux formes</span>');

export const usagesTxt = (t, niv) => (t.usages === 'bm' ? `${bm(niv)}× / repos long (BM)` : t.usages ? `${t.usages}× / repos long` : '');

export const statutBadge = (s) => { const st = STATUTS[s] || STATUTS.brouillon; return `<span class="badge ${st.cls}">${st.nom}</span>`; };

export const nomClasse = (c) => (c.classe === 'autre' ? c.classeLibre || 'Classe' : classe(c.classe)?.nom || 'Sans classe');

export const nomOrigine = (c) => (c.origine === 'autre' ? c.origineLibre || 'Origine' : origine(c.origine)?.nom || '—');

export const competencesDe = (c) => {
  const o = origine(c.origine);
  return [...new Set([...(o?.competences || []), ...(c.competences || [])])];
};

export function setPath(obj, path, val) {
  const ks = path.split('.');
  let o = obj;
  ks.slice(0, -1).forEach((k) => { o[k] = o[k] ?? {}; o = o[k]; });
  o[ks.at(-1)] = val;
}

export let toastTimer;

// Message éphémère, annoncé aussi aux lecteurs d'écran. action = { libelle, fn } : bouton (ex. « Annuler »)
export function toast(msg, action = null) {
  document.querySelector('.toast')?.remove();
  const d = document.createElement('div');
  d.className = 'toast'; d.textContent = msg;
  if (action) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'toast-btn'; b.textContent = action.libelle;
    b.addEventListener('click', () => { d.remove(); action.fn(); });
    d.appendChild(b);
  }
  document.body.appendChild(d);
  annoncer(msg);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => d.remove(), action ? 6000 : 2600);
}

export function route() {
  const h = location.hash.replace(/^#\/?/, '');
  const [name = '', id = ''] = h.split('/');
  return { name, id };
}

export const go = (h) => { location.hash = h; };

// Bandeau « C'est ton tour » (toutes les pages)
function tonTour() {
  const c = monTour();
  return c ? `<div class="ton-tour" role="status">🐾 C'est ton tour, <b>${esc(c.nom || 'Gardien')}</b> !${route().name === 'combat' ? '' : ' <a class="btn sm" href="#/combat">Voir le combat</a>'}</div>` : '';
}

// Bandeau « le MD demande ton initiative » (sur toutes les pages, tant que le MD n'a pas validé)
function appelInitiative() {
  const p = S.initPub;
  if (!p?.ouvert || !S.user) return '';
  const miens = S.cats.filter((c) => c.ownerUid === S.user.uid && (p.catIds || []).includes(c.id) && S.initEnvoyes?.[c.id] !== p.id);
  return miens.map((c) => `<div class="appel-init" role="status">🎲 Le MD demande l'initiative de <b>${esc(c.nom || 'ton chat')}</b>
    <button class="btn sm gold" data-act="initJoueur" data-id="${c.id}">Lancer</button></div>`).join('');
}

export function shell({ title, back, body, wide = false, foot = '' }) {
  const r = route().name;
  const nav = [
    ['chats', '🐾', 'Mes chats', ['', 'chats', 'chat', 'creer', 'modifier', 'niveau']],
    ...(S.user?.isMD ? [['panel', '👁', 'Panneau MD', ['md', 'panel']]] : []),
    ...(S.combatPub?.actif ? [['combat', '⚔', 'Combat', ['combat']]] : []),
    ['glossaire', '📖', 'Glossaire', ['glossaire']],
    ['compte', '⚙', 'Compte', ['compte']],
  ];
  const appel = appelInitiative();
  return `
    <header class="topbar">
      ${back ? `<button class="back" data-act="back" data-to="${esc(back)}" aria-label="Retour">‹</button>` : ''}
      <div class="titre">${esc(title)}</div>
      ${store.mode === 'demo' ? '<span class="mode-badge">Démo</span>' : ''}
    </header>
    ${appel}${tonTour()}
    <main class="${wide === 'full' ? 'full' : wide ? 'wide' : ''} ${foot ? 'has-foot' : ''}">${body}</main>
    ${foot}
    <nav class="bottomnav">
      ${nav.map(([h, ico, lab, rs]) => `<a href="#/${h}" class="${rs.includes(r) ? 'active' : ''}"><span class="ico">${ico}</span>${lab}</a>`).join('')}
    </nav>`;
}

// Évite d'écraser une saisie en cours lors d'une mise à jour temps réel
export function softRender() {
  const a = document.activeElement;
  if ((a?.matches('input, textarea, select') && $app.contains(a)) || document.querySelector('.note-form, .inv-form, .bsheet')) { S.pendingRender = true; return; }
  render();
}

// Fiche validée : le joueur ne peut plus que monter de niveau (le MD garde tout)
export function ficheVerrouillee(id) {
  const c = S.cats.find((x) => x.id === id);
  return !!c && c.statut === 'valide' && !S.user?.isMD;
}

export const mdMode = () => S.user?.isMD && route().name === 'panel';

export const gear = (c, key) => (mdMode() ? `<button class="gear" data-act="ajOpen" data-id="${c.id}" data-k="${key}" title="Ajuster (MD)" aria-label="Ajuster">⚙</button>` : '');

export const ajTags = (c, key) => (c.ajust?.[key] || []).map((x) => `<span class="ajtag" title="${esc(x.l)}">${x.v > 0 ? '+' : '−'}${Math.abs(x.v)}${x.l ? ` ${esc(x.l)}` : ''}</span>`).join('');

export function pips(n, used, act, extra = '', cls = '') {
  return `<div class="pips">${Array.from({ length: n }, (_, k) => `<button class="pip ${cls} ${k < n - used ? '' : 'used'}" data-act="${act}" data-i="${k}" ${extra} aria-label="${k < n - used ? 'Disponible' : 'Utilisé'} (${k + 1} sur ${n})"></button>`).join('')}</div>`;
}

// Compteur : en ronds jusqu'à 12, au-delà en −/＋
export function jauge(n, used, act, extra) {
  if (n <= 12) return pips(n, used, act, extra);
  return `<div class="counter"><button data-act="${act}" data-step="1" ${extra}>−</button><div class="val">${Math.max(0, n - used)}<small> / ${n}</small></div><button data-act="${act}" data-step="-1" ${extra}>＋</button></div>`;
}

// Barre de vie : PV (vert/orange/rouge) + PV temporaires (or)
export function barrePV(max, pv, temp) {
  const tot = Math.max(max, pv + temp) || 1; const ratio = pv / max;
  return `<div class="hpbar ${ratio < .34 ? 'low' : ratio < .67 ? 'mid' : ''}"><i style="width:${(pv / tot) * 100}%"></i>${temp ? `<i class="tmp" style="width:${(temp / tot) * 100}%"></i>` : ''}</div>`;
}

export const NOMS_NIV = ['Tours de magie', '1er niveau', '2e niveau', '3e niveau', '4e niveau', '5e niveau', '6e niveau', '7e niveau', '8e niveau', '9e niveau'];

export const plat = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export const CLASSES_SORTS = ['artificier', 'barde', 'clerc', 'druide', 'ensorceleur', 'magicien', 'occultiste', 'paladin', 'rodeur'];

export const nomCl = (id) => CLASSES.find((x) => x.id === id)?.nom || id;

// Descriptions du Grimoire : chargées à la demande (fichier volumineux)
export async function chargerDescSorts() {
  if (S.descSorts || S.descLoading) return; S.descLoading = true;
  try { const r = await fetch('data/sorts-desc.json', { cache: 'no-cache' }); S.descSorts = (await r.json()).desc || {}; }
  catch (e) { console.warn('Descriptions indisponibles', e); S.descSorts = {}; }
  softRender();
}

export const badgeSource = (src) => (!src || src === 'Manuel des joueurs 2024' ? '' : ` <span class="badge ${src.startsWith('Grimoire') ? 'gold-b' : 'muted'}" title="${esc(src)}">${src.startsWith('Grimoire') ? 'Grimoire' : '2014'}</span>`);

export function descHtml(nom, source) {
  if (!S.descSorts) return '<p class="muted small m-3-0">Chargement de la description…</p>';
  const d = S.descSorts[nom]; if (!d) return '';
  const grim = (source || '').startsWith('Grimoire');
  return `<div class="sort-desc">${grim ? '' : `<p class="muted small m-0-3">Description du Grimoire${d.g !== nom ? ` (« ${esc(d.g)} »)` : ''}, version 2014 : peut différer de 2024.</p>`}<div class="prewrap small">${esc(d.d)}</div>${d.p ? `<p class="muted small m-3-0">Grimoire p. ${d.p}</p>` : ''}</div>`;
}

export async function saveInventaire(id, fn) {
  const c = S.cats.find((x) => x.id === id);
  if (!c) return;
  const inv = clone(c.inventaire || []);
  fn(inv);
  c.inventaire = inv;
  S.editItem = null;
  render();
  try { await store.updateCat(id, { inventaire: inv }); } catch (e) { console.error(e); toast("Échec de l'enregistrement"); }
}

// Ajout d'un objet sans réécrire l'inventaire : rien n'est perdu si le joueur le modifie au même moment
export async function ajouterInventaire(id, item) {
  const c = S.cats.find((x) => x.id === id);
  if (!c) return;
  c.inventaire = [...(c.inventaire || []), item];
  render();
  try { await store.updateCat(id, { inventaire: op.ajoute(item) }); } catch (e) { console.error(e); toast("Échec de l'enregistrement"); }
}

export async function saveJournal(id, fn) {
  const c = S.cats.find((x) => x.id === id);
  if (!c) return;
  const j = clone(c.journal || []);
  fn(j);
  c.journal = j;
  S.editNote = null;
  render();
  try { await store.updateCat(id, { journal: j }); } catch (e) { console.error(e); toast("Échec de l'enregistrement"); }
}

export const imgMonstre = (m) => vignette(m?.img) || 'assets/inconnu.svg';

export const monstre = (mid) => S.bestiaire.find((m) => m.id === mid);

// Champ « quel sort ? » des parchemins (liste de tous les sorts)
export const champParchemin = (attrs, val = '') => `<input type="text" class="parch-in" list="listeSortsParch" value="${esc(val)}" placeholder="📜 Quel sort ? (cherche un nom)" autocomplete="off" ${attrs}>
  <datalist id="listeSortsParch">${SORTS.map((y) => `<option value="${esc(y.nom)}" label="${esc(y.nom)} · ${y.niv ? `Niv. ${y.niv}` : 'Mineur'} · ${esc(y.ecole)}"></option>`).join('')}</datalist>`;

export function detailParchemin(x) {
  const y = sortDuParchemin(x); if (!y) return '';
  chargerDescSorts();
  return `<details class="lettre"><summary>Voir le sort</summary><div class="small"><b>${esc(y.nom)}</b> · ${y.niv ? `niveau ${y.niv}` : 'sort mineur'} · ${esc(y.ecole)} · ${esc(y.temps)} · ${esc(y.portee)} · ${esc(y.duree)}${y.conc ? ' · concentration' : ''}
    ${descHtml(y.nom, y.source)}${y.lien ? `<p class="m-3-0"><a href="${esc(y.lien)}" target="_blank" rel="noopener">Fiche AideDD ↗</a></p>` : ''}</div></details>`;
}

// Retour en chat : on perd les PV temporaires de la forme humaine (les dégâts les entament en premier)
export function retourChat(r) {
  r.forme = 'chat';
  r.pvTemp = Math.min(r.pvTemp || 0, r.pvTempAvant || 0);
  delete r.pvTempAvant;
}

export async function patchRes(id, fn) {
  const c = S.cats.find((x) => x.id === id);
  if (!c) return;
  const avant = c.ressources;
  const res = clone(avant || {});
  fn(res, c);
  c.ressources = res; // optimiste
  render();
  const patch = estObjet(avant) ? cheminsModifies('ressources', avant, res) : { ressources: res };
  if (!Object.keys(patch).length) return;
  memoriser(id, patch, { ressources: avant });
  try { await store.updateCat(id, patch); } catch (e) { console.error(e); toast("Échec de l'enregistrement"); }
}

// ── Annuler : on garde l'inverse des 10 derniers changements de ressources de chaque chat ──
const NOMS_CHAMPS = { pv: 'PV', pvTemp: 'PV temporaires', pvTempAvant: 'PV temporaires', forme: 'forme', fhRounds: 'forme humaine', fhUtilise: 'forme humaine', ronronUtilise: 'Ronron', pm: 'points de magie', usages: 'pouvoir', cls: 'ressource', conc: 'concentration' };
function memoriser(id, patch, avant) {
  const inverse = {};
  for (const ch of Object.keys(patch)) { const v = lireChemin(avant, ch); inverse[ch] = v === undefined ? op.suppr() : v; }
  const champs = [...new Set(Object.keys(patch).map((ch) => NOMS_CHAMPS[ch.split('.')[1]] || 'ressources'))];
  S.histo ??= {};
  S.histo[id] = [...(S.histo[id] || []).slice(-9), { inverse, libelle: champs.join(', ') }];
}
export const dernierChangement = (id) => S.histo?.[id]?.at(-1) || null;
export async function annulerRes(id) {
  const c = S.cats.find((x) => x.id === id);
  const h = S.histo?.[id]?.pop();
  if (!c || !h) return;
  const doc = { ressources: clone(c.ressources || {}) };
  appliquerPatch(doc, h.inverse);
  c.ressources = doc.ressources;
  render();
  toast(`Annulé : ${h.libelle}.`);
  try { await store.updateCat(id, h.inverse); } catch (e) { console.error(e); toast("Échec de l'enregistrement"); }
}

// ── C'est ton tour : un de mes chats est le combattant actif ──
export function monTour() {
  const cb = S.combatPub;
  const k = cb?.actif ? cb.combattants?.[cb.tour] : null;
  if (k?.type !== 'chat') return null;
  return S.cats.find((c) => c.id === k.catId && c.ownerUid === S.user?.uid) || null;
}

export const nbMorts = (c) => c.morts ?? c.ressources?.morts ?? c.ressources?.viesPerdues ?? 0;

export const reposLong = () => ({ pv: null, pvTemp: 0, forme: 'chat', fhUtilise: 0, fhRounds: 0, ronronUtilise: 0, usages: {}, cls: {}, pm: 0 });

// Un pip touché : s'il est disponible, on consomme jusqu'à lui ; sinon on le rend.
// Dégâts : les PV temporaires d'abord. À 0 PV, retour automatique en forme de chat.
export function modifierPV(r, c, delta) {
  const max = pvChat(c);
  let pv = Math.min(r.pv ?? max, max);
  if (delta < 0) {
    let dmg = -delta;
    if (r.pvTemp) { const a = Math.min(r.pvTemp, dmg); r.pvTemp -= a; dmg -= a; }
    pv = Math.max(0, pv - dmg);
    if (pv === 0 && r.forme === 'humain') { retourChat(r); toast('0 PV : retour en forme de chat.'); }
  } else {
    pv = Math.min(max, pv + delta);
  }
  r.pv = pv;
}

export const uid = () => crypto.randomUUID().slice(0, 8);

// Rond touché (data-i) ou bouton −/＋ (data-step : +1 = une utilisation)
export function stepOuPip(used, n, t) {
  if (t.dataset.step != null) return Math.max(0, Math.min(n, used + Number(t.dataset.step)));
  return togglePip(used, n, Number(t.dataset.i));
}

export async function saveListe(id, champ, fn, apres) {
  const c = S.cats.find((x) => x.id === id);
  if (!c) return;
  const l = clone(c[champ] || []);
  fn(l);
  c[champ] = l;
  apres?.();
  render();
  try { await store.updateCat(id, { [champ]: l }); } catch (e) { console.error(e); toast("Échec de l'enregistrement"); }
}

export async function saveAjust(id, fn) {
  const c = S.cats.find((x) => x.id === id);
  if (!c || !S.user.isMD) return;
  const a = clone(c.ajust || {});
  fn(a);
  c.ajust = a;
  render();
  try { await store.updateCat(id, { ajust: a }); } catch (e) { console.error(e); toast("Échec de l'enregistrement"); }
}

export function togglePip(used, n, i) {
  // Une touche = une utilisation : un rond plein se vide, un rond vide se remplit.
  return i < n - used ? Math.min(n, used + 1) : Math.max(0, used - 1);
}
