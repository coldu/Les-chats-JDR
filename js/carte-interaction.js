// Interactions communes aux battle maps (aperçu d'un groupe, combat du MD, vue des joueurs) :
//   outils 📏 mesure, ⭕ cercle (aura, zone de sort : pour soi ou pour tous) et 🪨 terrain difficile (MD),
//   zone de déplacement au double-clic, déplacement des jetons, zoom et glisser.
// Chaque canvas porte data-carte="<type>" (+ data-e) ; une « source » par type fournit carte, jetons et règles.
import { couche, coucheEnMode, coutCase, coutChemin, hostiles, METRES_PAR_CASE, MODES, prolongerChemin, resteMetres, VITESSE_MOYENNE, vitesseMode, zoneDeplacement, zoneRestante } from './carte.js';
import { dessinerCarte } from './carte-rendu.js';
import { actions, apresRendus, esc, S, toast } from './ui.js';
import { store } from './store.js';

// sources[type](canvas) → { carte, jetons, vitesse(jeton) → mètres|null, cercle(jeton) → bool, deplacer?(k, x, y),
//   deplacable?(jeton) → true | « raison du refus »,
//   parcours?(jeton) → { chemin, vitesses: { marche, vol, nage, escalade }, ignore, bonus } (trajet du tour depuis sa case de départ),
//   reglagesParcours?(jeton, par) → HTML en plus sous la carte (compteur du MD),
//   libre?: true si on peut aussi poser un jeton hors de sa portée (MD), deplacer(k, x, y, chemin?), fil?() → trajet à montrer,
//   auto?() → clé du jeton sélectionné d'office (le chat du joueur à son tour), peindre?(x, y) (terrain difficile),
//   relief?(x, y, niveau | 'rampe') (hauteur d'une case, escalier),
//   combat?: identifiant du combat (cercles partagés) }
const sources = {};
export const sourceCarte = (type, f) => { sources[type] = f; };

// outil : null | 'mesure' | 'cercle' | 'terrain' | 'relief'
const etats = new Map();
const cle = (cv) => `${cv.dataset.carte}:${cv.dataset.e || ''}`;
const etat = (k) => {
  if (!etats.has(k)) etats.set(k, { outil: null, a: null, b: null, fige: false, cercle: null, sel: null, zoom: 1, rayon: 3, pour: 'moi', mode: 'marche', niveau: 1 });
  return etats.get(k);
};
export const selectionCarte = (type, e = '') => etat(`${type}:${e}`).sel;

// ── Cercles (auras) : privés dans ce navigateur, partagés via la collection « auras » (un document par personne) ──
const K_CERCLES = 'gardiens-cercles';
const lirePrives = () => { try { return JSON.parse(localStorage.getItem(K_CERCLES)) || {}; } catch { return {}; } };
const portee = (cv, src) => `${cle(cv)}:${src.combat ?? ''}`;
let auras = []; // documents « auras » de tout le monde
export function ecouterAuras() {
  return store.watchCol('auras', null, (l) => { auras = l; dessinerCartes(); }, (e) => console.warn(e));
}
const COULEURS = ['#e67e22', '#16a085', '#c0392b', '#2980b9', '#d35400', '#27ae60', '#8e44ad', '#b7950b'];
const couleurDe = (uid) => COULEURS[[...String(uid)].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7) % COULEURS.length];
const mesPartages = (src) => auras.find((d) => d.id === S.user?.uid && d.combat === src.combat)?.cercles || [];

function cerclesVisibles(cv, src) {
  const pos = (c) => (c.k ? src.jetons.find((j) => j.k === c.k) : c);
  const l = [];
  for (const c of lirePrives()[portee(cv, src)] || []) { const p = pos(c); if (p) l.push({ ...c, x: p.x, y: p.y, couleur: '#8e44ad', prive: true }); }
  if (src.combat != null) {
    for (const d of auras) {
      if (d.combat !== src.combat) continue;
      for (const c of d.cercles || []) { const p = pos(c); if (p) l.push({ ...c, x: p.x, y: p.y, couleur: couleurDe(d.id) }); }
    }
  }
  return l;
}

async function basculerCercle(cv, src, st, p) {
  const ici = src.jetons.find((j) => j.x === p.x && j.y === p.y);
  const memeEndroit = (c) => (ici ? c.k === ici.k : !c.k && c.x === p.x && c.y === p.y);
  const nouveau = { id: Math.random().toString(36).slice(2, 9), metres: Math.max(1.5, Number(st.rayon) || 3), ...(ici ? { k: ici.k, nom: ici.nom } : { x: p.x, y: p.y }) };
  if (st.pour === 'tous' && src.combat != null) {
    if (!S.user) return;
    const l = mesPartages(src);
    const suite = l.some(memeEndroit) ? l.filter((c) => !memeEndroit(c)) : [...l, nouveau].slice(-20);
    try { await store.setDocument('auras', S.user.uid, { ownerUid: S.user.uid, combat: src.combat, cercles: suite }); }
    catch (e) { console.warn(e); toast('Cercle non partagé (connexion ou règles Firestore ?).'); }
  } else {
    const tout = lirePrives(); const l = tout[portee(cv, src)] || [];
    tout[portee(cv, src)] = l.some(memeEndroit) ? l.filter((c) => !memeEndroit(c)) : [...l, nouveau];
    localStorage.setItem(K_CERCLES, JSON.stringify(tout));
  }
  dessinerCartes();
}

// Options de déplacement du combattant choisi : mode choisi (s'il a cette vitesse), ennemis valides infranchissables
function optionsDe(st, src, choisi, par) {
  const mode = vitesseMode(par.vitesses, st.mode) > 0 ? st.mode : Object.keys(MODES).find((m) => vitesseMode(par.vitesses, m) > 0) || 'marche';
  // Seuls ceux de la même couche (sol, ou même altitude en vol) gênent le passage
  const niveau = coucheEnMode(choisi, mode);
  const bloquants = src.jetons.filter((x) => x.k !== choisi.k && hostiles(x.camp, choisi.camp) && !x.ko && couche(x) === niveau);
  return { mode, ignore: !!par.ignore, bonus: Number(par.bonus) || 0, bloquants, niveau };
}
const autresQue = (src, choisi, o) => src.jetons.filter((x) => x.k !== choisi.k && (o?.niveau == null || couche(x) === o.niveau));

// ── Dessin ──
function dessiner(cv) {
  const src = sources[cv.dataset.carte]?.(cv);
  if (!src?.carte) return;
  if (cv.closest('details:not([open])')) return; // carte repliée : rien à dessiner
  const st = etat(cle(cv));
  const extra = { zoom: st.zoom, cercles: cerclesVisibles(cv, src) };
  // Combattant dont c'est le tour (ou jeton choisi) : zone restante et fil d'Ariane, affichés en permanence
  const selK = st.sel || src.auto?.() || null;
  const choisi = selK && src.jetons.find((x) => x.k === selK);
  const par = choisi && src.parcours?.(choisi);
  const j = !par && st.cercle && src.jetons.find((x) => x.k === st.cercle);
  if (st.modeK !== selK) { st.modeK = selK; st.mode = 'marche'; } // nouveau combattant : on repart à pied
  const o = par && optionsDe(st, src, choisi, par);
  if (par) {
    extra.zone = zoneRestante(src.carte, par.chemin, par.vitesses, autresQue(src, choisi, o), o);
    extra.double = (c) => coutCase(c, o) === 2; // jaune : coûte double dans ce mode
    extra.chemin = par.chemin; extra.depart = choisi; extra.rayon = 0; extra.titre = `${choisi.nom}${o.mode !== 'marche' ? ` (${MODES[o.mode].split(' ')[1].toLowerCase()})` : ''}`;
    extra.reste = resteMetres(src.carte, par.chemin, par.vitesses, o); extra.total = vitesseMode(par.vitesses, o.mode) + o.bonus;
  } else if (j) {
    const m = src.vitesse(j) || VITESSE_MOYENNE;
    extra.depart = j; extra.rayon = Math.floor(m / METRES_PAR_CASE); extra.titre = j.nom;
    extra.zone = zoneDeplacement(src.carte, j, m, src.jetons.filter((x) => x.k !== j.k));
  }
  if (!extra.chemin) extra.chemin = src.fil?.(); // trajet du combattant actif, visible de tous
  if (st.a) extra.mesure = { a: st.a, b: st.b || st.a };
  extra.traces = src.traces?.() || [];
  const jetons = src.jetons.map((x) => ({ ...x, sel: x.sel || selK === x.k }));
  cv.dataset.case = dessinerCarte(cv, src.carte, jetons, () => dessiner(cv), extra);
  const aide = cv.closest('.carte-bloc')?.querySelector('.carte-aide');
  if (aide) aide.innerHTML = texteAide(st, src, choisi, par) + (par && !st.outil ? compteur(cv, src, choisi, par, o) : '');
}

function texteAide(st, src, choisi, par) {
  if (st.outil === 'mesure') return st.a ? (st.fige ? '📏 Mesure posée. Clique pour en commencer une autre.' : '📏 Clique sur la case d\'arrivée.') : '📏 Clique sur la case de départ.';
  if (st.outil === 'cercle') return '⭕ Clique sur une case ou un jeton (le cercle le suit) pour poser un cercle ; reclique au même endroit pour l\'enlever.';
  if (st.outil === 'terrain') return '🪨 Clique sur une case pour ajouter ou retirer du terrain difficile (déplacement ×2).';
  if (st.outil === 'relief') return st.niveau === 'rampe' ? '🪜 Clique sur une case en bord de relief pour y mettre ou enlever un escalier.' : `⛰ Clique sur les cases à mettre à ${st.niveau ? `${st.niveau > 0 ? '+' : '−'}${Math.abs(st.niveau) * 3} m` : 'niveau du sol'}. Sans escalier, changer de niveau demande d'escalader.`;
  if (choisi && par) return `<b>${esc(choisi.nom)}</b> : clique sur une case bleue (jaune : terrain difficile, ×2). Reclique sur le trajet pour revenir en arrière. Les ennemis ne se traversent pas.`;
  if (choisi && src.deplacer) return `Déplacer <b>${esc(choisi.nom)}</b> : clique sur une case libre${st.sel ? ' (ou sur le jeton pour annuler)' : ''}.`;
  return `Double-clic sur un jeton : sa zone de déplacement.${src.deplacer && !src.auto ? ' Clic sur un jeton puis sur une case : le déplacer.' : ''}`;
}

// Compteur de déplacement : utilisé / disponible, choix du mode (marche, vol, nage, escalade), réglages du MD
function compteur(cv, src, choisi, par, o) {
  const m = (v) => `${String(Math.round(v * 10) / 10).replace('.', ',')} m`;
  const utilise = coutChemin(src.carte, par.chemin, o) * METRES_PAR_CASE;
  const modes = Object.keys(MODES).filter((k) => vitesseMode(par.vitesses, k) > 0);
  return `<span class="carte-compteur row gap-4 mt-4">
    <span class="badge">🦶 ${m(utilise)} parcourus · reste <b>${m(resteMetres(src.carte, par.chemin, par.vitesses, o))}</b></span>
    ${o.bonus ? `<span class="badge ok">+${m(o.bonus)} accordés</span>` : ''}${o.ignore ? '<span class="badge ok">🪶 ignore le terrain difficile</span>' : ''}
    ${modes.length > 1 ? `<span class="row gap-0 nowrap" role="group" aria-label="Mode de déplacement">${modes.map((k) => `<button class="btn sm ghost ${k === o.mode ? 'on' : ''}" data-act="carteMode" data-v="${k}" data-c="${cle(cv)}" aria-pressed="${k === o.mode}">${MODES[k]} ${vitesseMode(par.vitesses, k)} m</button>`).join('')}</span>` : ''}
    ${src.reglagesParcours?.(choisi, par) || ''}
  </span>`;
}

export function dessinerCartes() { for (const cv of document.querySelectorAll('canvas[data-carte]')) dessiner(cv); }
apresRendus.push(dessinerCartes);
// La fenêtre change de taille (rotation du téléphone, plein écran…) : la carte se réajuste à son cadre
let attente = null;
window.addEventListener('resize', () => { clearTimeout(attente); attente = setTimeout(dessinerCartes, 120); });
// Ouvrir l'accordéon d'une carte la dessine
document.addEventListener('toggle', (e) => { if (e.target.open) for (const cv of e.target.querySelectorAll?.('canvas[data-carte]') || []) dessiner(cv); }, true);

function caseSous(cv, e) {
  const t = Number(cv.dataset.case); const b = cv.getBoundingClientRect();
  return { x: Math.floor((e.clientX - b.left) / t), y: Math.floor((e.clientY - b.top) / t) };
}

document.addEventListener('click', (e) => {
  const cv = e.target.closest?.('canvas[data-carte]');
  if (!cv) return;
  const src = sources[cv.dataset.carte]?.(cv); if (!src?.carte) return;
  const st = etat(cle(cv)); const p = caseSous(cv, e);
  if (p.x < 0 || p.y < 0 || p.x >= src.carte.w || p.y >= src.carte.h) return;
  if (st.outil === 'mesure') {
    if (!st.a || st.fige) { st.a = p; st.b = p; st.fige = false; } else { st.b = p; st.fige = true; }
    return dessiner(cv);
  }
  if (st.outil === 'cercle') return basculerCercle(cv, src, st, p);
  if (st.outil === 'terrain') {
    if (src.carte.cases[p.y][p.x].bloque) { toast('Case infranchissable : pas de terrain difficile ici.'); return; }
    return src.peindre?.(p.x, p.y);
  }
  if (st.outil === 'relief') {
    if (src.carte.cases[p.y][p.x].massif) { toast('Roche ou mur : pas de relief ici.'); return; }
    return src.relief?.(p.x, p.y, st.niveau);
  }
  if (!src.deplacer) return;
  const ici = src.jetons.find((j) => j.x === p.x && j.y === p.y);
  const auto = src.auto?.();
  if (ici) {
    if (ici.k === auto && !st.sel) return; // son chat est déjà sélectionné pendant son tour
    const ok = src.deplacable ? src.deplacable(ici) : true;
    if (ok !== true) { if (typeof ok === 'string') toast(ok); return; }
    st.sel = st.sel === ici.k ? null : ici.k; return dessiner(cv);
  }
  const selK = st.sel || auto;
  if (!selK) return;
  if (src.carte.cases[p.y]?.[p.x]?.bloque) { toast('Impossible de s\'arrêter ici.'); return; }
  const choisi = src.jetons.find((x) => x.k === selK);
  const par = choisi && src.parcours?.(choisi);
  st.cercle = null;
  if (par) {
    const o = optionsDe(st, src, choisi, par);
    const chemin = prolongerChemin(src.carte, par.chemin, p, par.vitesses, autresQue(src, choisi, o), o);
    if (chemin) { if (st.sel !== src.auto?.()) st.sel = null; return src.deplacer(selK, p.x, p.y, chemin); }
    if (!src.libre) { toast('Hors de portée : pas assez de déplacement, ou un ennemi barre le passage.'); return; }
  }
  st.sel = null;
  src.deplacer(selK, p.x, p.y, par ? [p] : undefined); // le MD pose le jeton où il veut (le trajet repart de là)
});

// Carte zoomée : on la fait glisser à la souris (barres de défilement masquées ; au doigt, le défilement natif suffit)
let glisse = null;
document.addEventListener('pointerdown', (e) => {
  const cv = e.target.closest?.('canvas[data-carte]'); const zone = cv?.closest('.carte-zone');
  if (!zone || e.pointerType !== 'mouse' || e.button !== 0) return;
  if (zone.scrollWidth <= zone.clientWidth && zone.scrollHeight <= zone.clientHeight) return;
  glisse = { zone, x: e.clientX, y: e.clientY, sl: zone.scrollLeft, st: zone.scrollTop, bouge: false };
});
document.addEventListener('pointermove', (e) => {
  if (!glisse) return;
  const dx = e.clientX - glisse.x; const dy = e.clientY - glisse.y;
  if (!glisse.bouge && Math.hypot(dx, dy) < 5) return;
  glisse.bouge = true; glisse.zone.classList.add('glisse');
  glisse.zone.scrollLeft = glisse.sl - dx; glisse.zone.scrollTop = glisse.st - dy;
});
document.addEventListener('pointerup', () => {
  if (!glisse) return;
  glisse.zone.classList.remove('glisse');
  // Un glissement n'est pas un clic : on ignore le clic qui suit
  if (glisse.bouge) {
    const avale = (e) => e.stopImmediatePropagation();
    document.addEventListener('click', avale, { capture: true, once: true });
    setTimeout(() => document.removeEventListener('click', avale, { capture: true }), 0);
  }
  glisse = null;
});

document.addEventListener('mousemove', (e) => {
  const cv = e.target.closest?.('canvas[data-carte]');
  if (!cv) return;
  const st = etat(cle(cv));
  if (st.outil !== 'mesure' || !st.a || st.fige) return;
  const p = caseSous(cv, e);
  if (st.b?.x === p.x && st.b?.y === p.y) return;
  st.b = p; dessiner(cv);
});

document.addEventListener('dblclick', (e) => {
  const cv = e.target.closest?.('canvas[data-carte]');
  if (!cv) return;
  const src = sources[cv.dataset.carte]?.(cv); if (!src?.carte) return;
  const st = etat(cle(cv)); if (st.outil) return;
  const p = caseSous(cv, e);
  const j = src.jetons.find((x) => x.x === p.x && x.y === p.y);
  if (j && j.k === src.auto?.()) return; // sa zone est déjà affichée
  st.sel = null;
  st.cercle = j && src.cercle(j) && st.cercle !== j.k ? j.k : null;
  if (j && !src.cercle(j)) toast('Tu ne peux afficher que le déplacement de ton chat.');
  dessiner(cv);
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  for (const st of etats.values()) { st.outil = null; st.a = st.b = null; st.cercle = null; st.sel = null; }
  for (const b of document.querySelectorAll('[data-act="carteOutil"]')) { b.classList.remove('on'); b.setAttribute('aria-pressed', 'false'); }
  for (const o of document.querySelectorAll('.carte-cercle-opts, .carte-relief-opts')) o.hidden = true;
  dessinerCartes();
});

// Réglages de l'outil cercle (rayon, pour qui)
document.addEventListener('change', (e) => {
  const el = e.target.closest?.('[data-cercle]'); if (!el) return;
  const st = etat(el.dataset.v);
  if (el.dataset.cercle === 'rayon') st.rayon = Number(el.value) || 3; else st.pour = el.value;
});

// Zoom : boutons − / ＋ et Ctrl + molette, en gardant le point visé sous le curseur
function zoomer(cv, facteur, cx, cy) {
  const st = etat(cle(cv)); const zone = cv.closest('.carte-zone');
  const avant = st.zoom; st.zoom = Math.max(1, Math.min(4, Math.round(avant * facteur * 100) / 100));
  if (st.zoom === avant) return;
  const b = zone.getBoundingClientRect();
  const px = (cx ?? b.left + b.width / 2) - b.left + zone.scrollLeft; const py = (cy ?? b.top + b.height / 2) - b.top + zone.scrollTop;
  dessiner(cv);
  const k = st.zoom / avant;
  zone.scrollLeft = px * k - ((cx ?? b.left + b.width / 2) - b.left); zone.scrollTop = py * k - ((cy ?? b.top + b.height / 2) - b.top);
}
// Molette seule au-dessus de la carte : la page défile (la zone de la carte, en overscroll « contain »
// pour le tactile, garderait sinon la molette pour elle). Glissement horizontal (pavé tactile) : la carte.
// En plein écran, la molette fait défiler la carte elle-même.
const defilant = (el) => {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight) return p;
  }
  return document.scrollingElement || document.documentElement;
};
document.addEventListener('wheel', (e) => {
  const zone = e.target.closest?.('.carte-zone'); if (!zone) return;
  if (e.ctrlKey || e.metaKey) {
    const cv = zone.querySelector('canvas[data-carte]'); if (!cv) return;
    e.preventDefault();
    zoomer(cv, e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY);
    return;
  }
  if (document.fullscreenElement?.contains(zone) || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
  e.preventDefault();
  const f = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1;
  defilant(zone).scrollBy({ top: e.deltaY * f, behavior: 'instant' });
}, { passive: false });

Object.assign(actions, {
  carteZoom(t) {
    const cv = t.closest('.carte-bloc')?.querySelector('canvas[data-carte]'); if (!cv) return;
    if (t.dataset.v === '0') { etat(cle(cv)).zoom = 1; dessiner(cv); return; }
    zoomer(cv, Number(t.dataset.v));
  },
  async carteEcran(t) {
    const bloc = t.closest('.carte-bloc');
    if (document.fullscreenElement) await document.exitFullscreen();
    else await bloc?.requestFullscreen?.().catch(() => {});
    setTimeout(() => { const cv = bloc?.querySelector('canvas[data-carte]'); if (cv) dessiner(cv); }, 150);
  },
  carteNiveau(t) {
    const st = etat(t.dataset.c); st.niveau = t.dataset.v === 'rampe' ? 'rampe' : Number(t.dataset.v);
    for (const b of t.parentElement.querySelectorAll('[data-act="carteNiveau"]')) { const on = b.dataset.v === t.dataset.v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
    for (const cv of document.querySelectorAll('canvas[data-carte]')) if (cle(cv) === t.dataset.c) dessiner(cv);
  },
  carteMode(t) {
    const st = etat(t.dataset.c); st.mode = t.dataset.v;
    for (const cv of document.querySelectorAll('canvas[data-carte]')) if (cle(cv) === t.dataset.c) dessiner(cv);
  },
  carteOutil(t) {
    const st = etat(t.dataset.v); const o = t.dataset.o;
    st.outil = st.outil === o ? null : o; st.a = st.b = null; st.fige = false; st.sel = null; st.cercle = null;
    const bloc = t.closest('.carte-bloc');
    for (const b of bloc.querySelectorAll('[data-act="carteOutil"]')) { const on = b.dataset.o === st.outil; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
    const opts = bloc.querySelector('.carte-cercle-opts'); if (opts) opts.hidden = st.outil !== 'cercle';
    const rel = bloc.querySelector('.carte-relief-opts'); if (rel) rel.hidden = st.outil !== 'relief';
    const cv = bloc.querySelector('canvas[data-carte]'); if (cv) dessiner(cv);
  },
  carteCerclesEffacer(t) {
    const cv = t.closest('.carte-bloc')?.querySelector('canvas[data-carte]'); if (!cv) return;
    const src = sources[cv.dataset.carte]?.(cv); if (!src) return;
    const tout = lirePrives(); delete tout[portee(cv, src)]; localStorage.setItem(K_CERCLES, JSON.stringify(tout));
    if (src.combat != null && S.user && mesPartages(src).length) store.setDocument('auras', S.user.uid, { ownerUid: S.user.uid, combat: src.combat, cercles: [] }).catch((e) => console.warn(e));
    dessinerCartes();
  },
});

// Barre d'outils et légende communes
const bouton = (type, e, st, o, texte) => `<button class="btn sm ghost ${st.outil === o ? 'on' : ''}" data-act="carteOutil" data-o="${o}" data-v="${type}:${e}" aria-pressed="${st.outil === o}">${texte}</button>`;
export const outilsCarte = (type, e = '', { terrain = false, partage = false } = {}) => {
  const st = etat(`${type}:${e}`);
  const niv = (v, l) => `<button class="btn sm ghost ${String(st.niveau) === String(v) ? 'on' : ''}" data-act="carteNiveau" data-v="${v}" data-c="${type}:${e}" aria-pressed="${String(st.niveau) === String(v)}">${l}</button>`;
  return `${bouton(type, e, st, 'mesure', '📏 Mesurer')}${bouton(type, e, st, 'cercle', '⭕ Cercle')}${terrain ? bouton(type, e, st, 'terrain', '🪨 Terrain difficile') + bouton(type, e, st, 'relief', '⛰ Relief') : ''}
    ${terrain ? `<span class="carte-relief-opts row gap-0 nowrap" role="group" aria-label="Niveau à peindre" ${st.outil === 'relief' ? '' : 'hidden'}>${niv(-1, '−3 m')}${niv(0, 'Sol')}${niv(1, '+3 m')}${niv(2, '+6 m')}${niv('rampe', '🪜 Escalier')}</span>` : ''}
    <span class="carte-cercle-opts row gap-4 nowrap" ${st.outil === 'cercle' ? '' : 'hidden'}>
      <label class="small row gap-4 nowrap">rayon <input type="number" class="num-in w-64" min="1.5" max="60" step="1.5" value="${st.rayon}" data-cercle="rayon" data-v="${type}:${e}"> m</label>
      ${partage ? `<select class="mini-select" data-cercle="pour" data-v="${type}:${e}" aria-label="Visible par"><option value="moi" ${st.pour === 'moi' ? 'selected' : ''}>🔒 Pour moi</option><option value="tous" ${st.pour === 'tous' ? 'selected' : ''}>👁 Pour tous</option></select>` : ''}
      <button class="btn sm ghost" data-act="carteCerclesEffacer">Effacer mes cercles</button>
    </span>`;
};
export const blocCarte = (type, e = '', outils = '', options = {}) => `
  <div class="carte-bloc">
    <div class="carte-zone"><canvas data-carte="${type}" ${e ? `data-e="${e}"` : ''} aria-label="Battle map. Double-clic sur un jeton : zone de déplacement."></canvas></div>
    <p class="small muted carte-aide m-4-0"></p>
    <div class="row gap-4 mt-4 carte-outils">${outilsCarte(type, e, options)}
      <span class="row gap-0 nowrap"><button class="btn sm ghost" data-act="carteZoom" data-v="0.8" aria-label="Dézoomer">−</button><button class="btn sm ghost" data-act="carteZoom" data-v="0" aria-label="Taille normale">1:1</button><button class="btn sm ghost" data-act="carteZoom" data-v="1.25" aria-label="Zoomer">＋</button></span>
      <button class="btn sm ghost" data-act="carteEcran" aria-label="Plein écran">⛶</button>
      ${outils}<span class="muted small grow droite">1 case = 1,5 m · terrain difficile ×2 · Ctrl + molette : zoom · glisser : se déplacer</span></div>
  </div>`;
