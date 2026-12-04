// Interactions communes aux battle maps (aperçu d'un groupe, combat du MD, vue des joueurs) :
//   règle de mesure (bouton 📏), cercle de déplacement au double-clic sur un jeton, déplacement par le MD.
// Chaque canvas porte data-carte="<type>" (+ data-e) ; une « source » par type fournit carte, jetons et règles.
import { METRES_PAR_CASE, VITESSE_MOYENNE, zoneDeplacement } from './carte.js';
import { dessinerCarte } from './carte-rendu.js';
import { annoncer } from './a11y.js';
import { actions, apresRendus } from './ui.js';

// sources[type](canvas) → { carte, jetons, vitesse(jeton) → mètres|null, cercle(jeton) → bool, deplacer?(k, x, y) }
const sources = {};
export const sourceCarte = (type, f) => { sources[type] = f; };

const etats = new Map(); // clé du canvas → { mesure, a, b, fige, cercle, sel }
const cle = (cv) => `${cv.dataset.carte}:${cv.dataset.e || ''}`;
const etat = (k) => { if (!etats.has(k)) etats.set(k, { mesure: false, a: null, b: null, fige: false, cercle: null, sel: null }); return etats.get(k); };
export const selectionCarte = (type, e = '') => etat(`${type}:${e}`).sel;

function dessiner(cv) {
  const src = sources[cv.dataset.carte]?.(cv);
  if (!src?.carte) return;
  if (cv.closest('details:not([open])')) return; // carte repliée : rien à dessiner
  const st = etat(cle(cv));
  const extra = {};
  const j = st.cercle && src.jetons.find((x) => x.k === st.cercle);
  if (j) {
    const m = src.vitesse(j) || VITESSE_MOYENNE;
    extra.depart = j; extra.rayon = Math.floor(m / METRES_PAR_CASE); extra.titre = j.nom;
    extra.zone = zoneDeplacement(src.carte, j, m, src.jetons.filter((x) => x.k !== j.k));
  }
  if (st.a) extra.mesure = { a: st.a, b: st.b || st.a };
  const jetons = src.jetons.map((x) => ({ ...x, sel: x.sel || st.sel === x.k }));
  cv.dataset.case = dessinerCarte(cv, src.carte, jetons, () => dessiner(cv), extra);
  const aide = cv.closest('.carte-bloc')?.querySelector('.carte-aide');
  if (aide) aide.innerHTML = texteAide(st, src);
}

function texteAide(st, src) {
  if (st.mesure) return st.a ? (st.fige ? '📏 Mesure posée. Clique pour en commencer une autre.' : '📏 Clique sur la case d\'arrivée.') : '📏 Clique sur la case de départ.';
  const sel = st.sel && src.jetons.find((x) => x.k === st.sel);
  if (sel) return `Déplacer <b>${sel.nom}</b> : clique sur une case libre (ou sur le jeton pour annuler).`;
  return `Double-clic sur un jeton : sa zone de déplacement.${src.deplacer ? ' Clic sur un jeton puis sur une case : le déplacer.' : ''}`;
}

export function dessinerCartes() { for (const cv of document.querySelectorAll('canvas[data-carte]')) dessiner(cv); }
apresRendus.push(dessinerCartes);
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
  if (st.mesure) {
    if (!st.a || st.fige) { st.a = p; st.b = p; st.fige = false; } else { st.b = p; st.fige = true; }
    return dessiner(cv);
  }
  if (!src.deplacer) return;
  const ici = src.jetons.find((j) => j.x === p.x && j.y === p.y);
  if (ici) { st.sel = st.sel === ici.k ? null : ici.k; return dessiner(cv); }
  if (!st.sel) return;
  if (src.carte.cases[p.y]?.[p.x]?.bloque) { annoncer('Case infranchissable.'); return; }
  const k = st.sel; st.sel = null; st.cercle = null;
  src.deplacer(k, p.x, p.y);
});

document.addEventListener('mousemove', (e) => {
  const cv = e.target.closest?.('canvas[data-carte]');
  if (!cv) return;
  const st = etat(cle(cv));
  if (!st.mesure || !st.a || st.fige) return;
  const p = caseSous(cv, e);
  if (st.b?.x === p.x && st.b?.y === p.y) return;
  st.b = p; dessiner(cv);
});

document.addEventListener('dblclick', (e) => {
  const cv = e.target.closest?.('canvas[data-carte]');
  if (!cv) return;
  const src = sources[cv.dataset.carte]?.(cv); if (!src?.carte) return;
  const p = caseSous(cv, e); const st = etat(cle(cv));
  const j = src.jetons.find((x) => x.x === p.x && x.y === p.y);
  st.sel = null;
  st.cercle = j && src.cercle(j) && st.cercle !== j.k ? j.k : null;
  if (j && !src.cercle(j)) annoncer('Tu ne peux afficher que le déplacement de ton chat.');
  dessiner(cv);
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  for (const st of etats.values()) { st.mesure = false; st.a = st.b = null; st.cercle = null; st.sel = null; }
  dessinerCartes();
});

Object.assign(actions, {
  carteMesure(t) {
    const st = etat(t.dataset.v); st.mesure = !st.mesure; st.a = st.b = null; st.fige = false; st.sel = null;
    t.classList.toggle('on', st.mesure); t.setAttribute('aria-pressed', st.mesure);
    for (const cv of document.querySelectorAll('canvas[data-carte]')) if (cle(cv) === t.dataset.v) dessiner(cv);
  },
});

// Barre d'outils et légende communes
export const outilsCarte = (type, e = '') => {
  const st = etat(`${type}:${e}`);
  return `<button class="btn sm ghost ${st.mesure ? 'on' : ''}" data-act="carteMesure" data-v="${type}:${e}" aria-pressed="${st.mesure}">📏 Mesurer</button>`;
};
export const blocCarte = (type, e = '', outils = '') => `
  <div class="carte-bloc">
    <div class="carte-zone"><canvas data-carte="${type}" ${e ? `data-e="${e}"` : ''} aria-label="Battle map. Double-clic sur un jeton : zone de déplacement."></canvas></div>
    <p class="small muted carte-aide m-4-0"></p>
    <div class="row gap-4 mt-4">${outilsCarte(type, e)}${outils}<span class="muted small grow droite">1 case = 1,5 m · 9 m = 6 cases</span></div>
  </div>`;
