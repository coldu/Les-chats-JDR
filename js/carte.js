// Battle map : génération cohérente par thème et placement des combattants (fonctions pures, testées).
// Une carte = grille de cases { bloque, eau, difficile, couches: [{ t: tuile, r: quart de tour }] }, déterministe pour une graine.
// Tuiles : Kenney « Scribble Dungeons » (CC0), dans assets/tuiles/. Une case = 1,5 m.

export const THEMES = {
  donjon: { nom: 'Donjon', bordFerme: true },
  grotte: { nom: 'Grotte', bordFerme: true },
  caveArene: { nom: 'Cave (arène)', bordFerme: true },
  foret: { nom: 'Forêt', bordFerme: false },
  foretArene: { nom: 'Forêt (arène)', bordFerme: false },
  ville: { nom: 'Ville', bordFerme: false },
  taverne: { nom: 'Taverne', bordFerme: true },
  sousSol: { nom: 'Sous-sol', bordFerme: true },
  sousSolArene: { nom: 'Sous-sol (arène)', bordFerme: true },
};

export const DISPOSITIONS = {
  face: 'Face à face',
  tortue: 'Tortue (joueurs groupés, ennemis d\'un côté)',
  encercles: 'Joueurs encerclés',
  encerclants: 'Joueurs encerclant les ennemis',
  embuscade: 'Embuscade (ennemis dispersés aux abords)',
  melee: 'Mêlée (tout le monde mélangé)',
};

// Échelle : une case = 1,5 m ; déplacement moyen 9 m = 6 cases par tour
export const METRES_PAR_CASE = 1.5;
export const VITESSE_MOYENNE = 9;
// Taille conseillée : de quoi faire plusieurs tours de déplacement (≈ 60 cases par combattant), format 4/3,
// au moins 24×18 cases (36×27 m, soit 4 déplacements de 9 m en largeur), au plus 60×45
export function tailleSuggeree(n) {
  const w = Math.max(24, Math.min(60, Math.round(Math.sqrt(Math.max(1, n) * 60 * 4 / 3))));
  return { w, h: Math.max(18, Math.min(45, Math.round(w * 3 / 4))) };
}

// Distance sur la grille (règles 2024 : une diagonale compte une case)
export const distanceCases = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
export const enMetres = (cases) => `${String(Math.round(cases * METRES_PAR_CASE * 10) / 10).replace('.', ',')} m`;

// ── Déplacement ──
// Options : { mode: 'marche' | 'vol' | 'nage' | 'escalade', ignore: terrain difficile ignoré (objet, sort),
//   bloquants: cases des ennemis (infranchissables), bonus: mètres en plus accordés par le MD }
export const MODES = { marche: '🚶 Marche', vol: '🕊 Vol', nage: '🏊 Nage', escalade: '🧗 Escalade' };
// Vitesse d'un mode : un nombre seul est la vitesse de marche
export const vitesseMode = (v, m = 'marche') => (typeof v === 'number' ? (m === 'marche' ? v : 0) : Number(v?.[m]) || 0);
const casesDe = (metres) => Math.floor(metres / METRES_PAR_CASE + 1e-9);

// Coût pour entrer dans une case selon le mode (Infinity : impossible). Roche et murs : jamais ;
// mobilier, arbres, rochers : franchis en volant ou en escaladant ; eau : double sauf à la nage ou en vol ;
// terrain difficile : double sauf en vol ou si on l'ignore.
export function coutCase(k, o = {}) {
  const m = o.mode || 'marche';
  if (k.bloque) return k.massif !== false || (m !== 'vol' && m !== 'escalade') ? Infinity : 1;
  if (k.eau) return m === 'nage' || m === 'vol' ? 1 : 2;
  if (k.difficile) return m === 'vol' || o.ignore ? 1 : 2;
  return 1;
}
// Peut-on s'arrêter sur cette case (pas sur un meuble, un arbre…) ?
const arret = (carte, p) => !carte.cases[p.y]?.[p.x]?.bloque;
const dansCarte = (carte, x, y) => x >= 0 && y >= 0 && x < carte.w && y < carte.h;
// Changer de niveau : gratuit par un escalier ou une pente (un niveau à la fois) et en vol ; sinon on escalade la paroi
// (3 m par niveau : 2 cases avec une vitesse d'escalade, 4 sans, en montant comme en descendant)
export function coutNiveau(a, b, o = {}) {
  const d = Math.abs((b.h || 0) - (a.h || 0));
  if (!d || o.mode === 'vol' || (d === 1 && (a.rampe || b.rampe))) return 0;
  return d * (METRES_PAR_NIVEAU / METRES_PAR_CASE) * (o.mode === 'escalade' ? 1 : 2);
}
// Pas d'une case à une voisine : praticable pour ce mode, pas sur un ennemi, sans couper un coin infranchissable
function pas(carte, x, y, nx, ny, o, ennemis) {
  if (!dansCarte(carte, nx, ny) || ennemis.has(`${nx},${ny}`)) return Infinity;
  const c = coutCase(carte.cases[ny][nx], o);
  if (c === Infinity) return c;
  if (nx !== x && ny !== y && (coutCase(carte.cases[y][nx], o) === Infinity || coutCase(carte.cases[ny][x], o) === Infinity)) return Infinity;
  return c + coutNiveau(carte.cases[y][x], carte.cases[ny][nx], o);
}
// Plus courts chemins depuis une case (Dijkstra, diagonale = 1 case) dans la limite de max cases.
// À coût égal, le trajet le plus court à vol d'oiseau : des lignes droites plutôt que des zigzags.
function parcourir(carte, depart, max, o = {}) {
  const ennemis = new Set((o.bloquants || []).map((p) => `${p.x},${p.y}`));
  const d0 = `${depart.x},${depart.y}`;
  const cout = new Map([[d0, 0]]); const lg = new Map([[d0, 0]]); const prec = new Map();
  const file = [[depart.x, depart.y, 0, 0]];
  while (file.length) {
    file.sort((a, b) => a[2] - b[2] || a[3] - b[3]);
    const [x, y, c, l] = file.shift();
    if (c > cout.get(`${x},${y}`) || (c === cout.get(`${x},${y}`) && l > lg.get(`${x},${y}`) + 1e-9)) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx; const ny = y + dy;
      const pc = pas(carte, x, y, nx, ny, o, ennemis);
      if (pc === Infinity) continue;
      const nc = c + pc; const nl = l + (dx && dy ? Math.SQRT2 : 1); const kk = `${nx},${ny}`;
      if (nc > max) continue;
      const vc = cout.get(kk) ?? Infinity;
      if (nc > vc || (nc === vc && nl >= lg.get(kk) - 1e-9)) continue;
      cout.set(kk, nc); lg.set(kk, nl); prec.set(kk, `${x},${y}`);
      file.push([nx, ny, nc, nl]);
    }
  }
  return { cout, prec };
}

// Cases où l'on peut finir son déplacement avec une vitesse donnée (en mètres) : diagonales autorisées sans couper
// un coin, eau et terrain difficile comptés double, alliés traversables (mais pas d'arrêt), ennemis infranchissables.
export function zoneDeplacement(carte, depart, metres, occupees = [], o = {}) {
  const { cout } = parcourir(carte, depart, casesDe(metres), o);
  cout.delete(`${depart.x},${depart.y}`);
  for (const p of occupees) cout.delete(`${p.x},${p.y}`);
  for (const k of [...cout.keys()]) { const [x, y] = k.split(',').map(Number); if (!arret(carte, { x, y })) cout.delete(k); }
  return cout; // « x,y » → nombre de cases dépensées
}

// ── Parcours d'un tour (fil d'Ariane) : cases depuis la case de départ du tour, chacune avec son mode (m) ──
export const coutChemin = (carte, chemin, o = {}) => chemin.slice(1).reduce((s, p, i) => {
  const a = chemin[i]; const om = { ...o, mode: p.m || 'marche' };
  return s + coutCase(carte.cases[p.y][p.x], om) + coutNiveau(carte.cases[a.y][a.x], carte.cases[p.y][p.x], om);
}, 0);
// Mètres qu'il reste dans le mode choisi (en changeant de mode, ce qui est déjà parcouru est décompté)
export const resteMetres = (carte, chemin, vitesses, o = {}) => Math.max(0, vitesseMode(vitesses, o.mode) + (o.bonus || 0) - coutChemin(carte, chemin, o) * METRES_PAR_CASE);
// Parcours conforme : cases voisines, praticables dans le mode de chaque pas, jamais plus loin que la vitesse
// de ce mode, arrivée sur une case libre où l'on peut s'arrêter
export function cheminValide(carte, chemin, vitesses, occupees = [], o = {}) {
  if (!Array.isArray(chemin) || !chemin.length) return false;
  const ennemis = new Set((o.bloquants || []).map((p) => `${p.x},${p.y}`));
  let depense = 0;
  for (let i = 1; i < chemin.length; i++) {
    const a = chemin[i - 1]; const b = chemin[i]; const om = { ...o, mode: b?.m || 'marche' };
    if (!MODES[om.mode] || !Number.isInteger(b?.x) || !Number.isInteger(b?.y) || Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) !== 1) return false;
    const c = pas(carte, a.x, a.y, b.x, b.y, om, ennemis);
    depense += c;
    if (c === Infinity || depense > casesDe(vitesseMode(vitesses, om.mode) + (o.bonus || 0))) return false;
  }
  const fin = chemin.at(-1);
  return chemin.length === 1 || (arret(carte, fin) && !occupees.some((p) => p.x === fin.x && p.y === fin.y));
}
// Nouveau parcours vers une case : revenir sur ses pas rend le mouvement (le fil est coupé à cette case),
// sinon le plus court chemin depuis la position actuelle, dans le mode choisi, avec ce qu'il reste. null si impossible.
export function prolongerChemin(carte, chemin, cible, vitesses, occupees = [], o = {}) {
  const i = chemin.findIndex((p) => p.x === cible.x && p.y === cible.y);
  if (i >= 0) return chemin.slice(0, i + 1);
  if (!arret(carte, cible) || occupees.some((p) => p.x === cible.x && p.y === cible.y)) return null;
  const ici = chemin.at(-1); const mode = o.mode || 'marche';
  const reste = casesDe(vitesseMode(vitesses, mode) + (o.bonus || 0)) - coutChemin(carte, chemin, o);
  const { cout, prec } = parcourir(carte, ici, reste, o);
  if (!cout.has(`${cible.x},${cible.y}`)) return null;
  const suite = []; let c = `${cible.x},${cible.y}`;
  while (c && c !== `${ici.x},${ici.y}`) { const [x, y] = c.split(',').map(Number); suite.unshift(mode === 'marche' ? { x, y } : { x, y, m: mode }); c = prec.get(c); }
  return [...chemin, ...suite];
}
// Zone encore atteignable (depuis la position actuelle, avec ce qu'il reste), plus les cases du fil (retour en arrière)
export function zoneRestante(carte, chemin, vitesses, occupees = [], o = {}) {
  const zone = zoneDeplacement(carte, chemin.at(-1), resteMetres(carte, chemin, vitesses, o), occupees, o);
  for (const p of chemin.slice(0, -1)) if (arret(carte, p) && !occupees.some((x) => x.x === p.x && x.y === p.y)) zone.set(`${p.x},${p.y}`, 0);
  return zone;
}

// Vitesses lues dans un texte de bestiaire (« 12 m, vol 24 m, nage 6 m », « 4,5 m ») ; marche 9 m si rien n'est indiqué
export function vitessesDuTexte(t) {
  const s = String(t || '').toLowerCase().replace(/(\d),(\d)/g, '$1.$2');
  const n = (re) => { const x = s.match(re); return x ? Number(x[1]) : 0; };
  const premier = s.match(/^\s*(\d+(?:\.\d+)?)\s*m/);
  const marche = premier ? Number(premier[1]) : /(vol|nage|escalade)[^\d]*\d/.test(s) ? 0 : 9; // « 0 m, vol 12 m » : ne marche pas
  return { marche, vol: n(/vol[^\d]*(\d+(?:[.,]\d+)?)/), nage: n(/nage[^\d]*(\d+(?:[.,]\d+)?)/), escalade: n(/escalade[^\d]*(\d+(?:[.,]\d+)?)/), creusement: n(/(?:creusement|fouissage|fouissement)[^\d]*(\d+(?:[.,]\d+)?)/) };
}

// Générateur pseudo-aléatoire déterministe (mulberry32)
export function aleatoire(graine) {
  let a = Number(graine) >>> 0 || 1;
  const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.entre = (min, max) => min + Math.floor(r() * (max - min + 1));
  r.choix = (l) => l[Math.floor(r() * l.length)];
  return r;
}

const VOISINS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // N, E, S, O : l'indice est le quart de tour de la tuile de mur

function grille(w, h, bloque) {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => ({ bloque, eau: false, couches: [] })));
}
const dans = (c, x, y) => y >= 0 && y < c.length && x >= 0 && x < c[0].length;
const libre = (c, x, y) => dans(c, x, y) && !c[y][x].bloque;

// Creuse un rectangle (bornes incluses, limitées à l'intérieur de la carte)
function creuser(c, x0, y0, x1, y1, marge = 1) {
  for (let y = Math.max(marge, y0); y <= Math.min(c.length - 1 - marge, y1); y++) {
    for (let x = Math.max(marge, x0); x <= Math.min(c[0].length - 1 - marge, x1); x++) c[y][x].bloque = false;
  }
}

// Ne garde que la zone libre reliée au centre : rien d'inaccessible sur la carte
function relier(c, cx, cy, fourre = false) {
  if (!libre(c, cx, cy)) {
    let best = null;
    c.forEach((l, y) => l.forEach((k, x) => { if (!k.bloque) { const d = (x - cx) ** 2 + (y - cy) ** 2; if (!best || d < best.d) best = { x, y, d }; } }));
    if (!best) return;
    cx = best.x; cy = best.y;
  }
  const vu = c.map((l) => l.map(() => false));
  const pile = [[cx, cy]];
  vu[cy][cx] = true;
  while (pile.length) {
    const [x, y] = pile.pop();
    for (const [dx, dy] of VOISINS) {
      const nx = x + dx; const ny = y + dy;
      if (libre(c, nx, ny) && !vu[ny][nx]) { vu[ny][nx] = true; pile.push([nx, ny]); }
    }
  }
  c.forEach((l, y) => l.forEach((k, x) => {
    if (k.bloque || vu[y][x]) return;
    k.bloque = true;
    if (fourre && !k.eau) { k.decor = { t: 'tree', r: (x * 7 + y * 3) % 4 }; k.sentier = false; }
  }));
}

// Pose un décor sur une case libre (bloquant ou non) sans recouvrir un autre décor
function poser(c, x, y, t, r, bloquant = false) {
  const k = c[y]?.[x];
  if (!k || k.bloque || k.decor) return false;
  k.decor = { t, r: r ?? 0 };
  if (bloquant) k.bloque = true;
  return true;
}

// ── Donjon : salles reliées par des couloirs, une grande salle centrale pour le combat ──
function donjon(c, r, n) {
  planDeSalles(c, r, n, {
    salle: [3, 6, 3, 5], couloirLarge: 0.35,
    sol: () => (r() < 0.12 ? 'tiles_cracked' : r() < 0.04 ? 'tiles_decorative' : 'tiles'), solCentre: 'tiles_center',
    meubles: (i) => (i === 0 ? ['barrel', 'barrels', 'crate', 'crate_small', 'chest'] : r.choix([['bed', 'chair', 'table', 'chest'], ['coffin', 'coffin', 'crate_small'], ['barrels_stacked', 'barrels', 'crate', 'cart'], ['table', 'chair', 'chair', 'barrel']])),
    escalier: ['stairs_down', 'stairs_down_detail', 'trap_door'], couloir: ['trap', 'trapdoor_round', 'trapdoor_square', 'puddle'],
  });
}

// ── Sous-sol : caves et réserves étroites, plancher, tonneaux et caisses, couloirs d'une case ──
function sousSol(c, r, n) {
  planDeSalles(c, r, n, {
    salle: [2, 5, 2, 4], couloirLarge: 0, densite: 55,
    sol: () => (r() < 0.6 ? 'wood' : r() < 0.5 ? 'tile' : 'tiles_cracked'), solCentre: null,
    meubles: (i) => (i === 0 ? ['barrel', 'barrels', 'crate', 'crate_small'] : r.choix([['barrels_stacked', 'barrels', 'barrel'], ['crate', 'crate_small', 'crate'], ['table', 'chair', 'barrel'], ['bed', 'chest', 'crate_small']])),
    escalier: ['stairs_down', 'stairs_down_detail', 'trap_door', 'trapdoor_square'], couloir: ['puddle', 'crate_small', 'barrel', 'planks'],
    remplissage: 9,
  });
}

// Salles reliées par des couloirs (donjon, sous-sol), une salle centrale pour le combat
function planDeSalles(c, r, n, o) {
  const h = c.length; const w = c[0].length;
  const cx = Math.floor(w / 2); const cy = Math.floor(h / 2);
  // Salle centrale assez grande pour la mêlée, mais pas plus de la moitié de la carte : place pour les autres salles
  const rw = Math.max(5, Math.min(Math.floor(w * 0.4), Math.round(Math.sqrt(n * 6)) + 2)); const rh = Math.max(4, Math.min(Math.floor(h * 0.45), Math.round(rw * 0.7)));
  const salles = [{ x0: cx - Math.floor(rw / 2), y0: cy - Math.floor(rh / 2), x1: cx - Math.floor(rw / 2) + rw - 1, y1: cy - Math.floor(rh / 2) + rh - 1 }];
  for (let essai = 0; essai < 160 && salles.length < 3 + Math.floor((w * h) / (o.densite || 70)); essai++) {
    const sw = r.entre(o.salle[0], o.salle[1]); const sh = r.entre(o.salle[2], o.salle[3]);
    const s = { x0: r.entre(1, w - sw - 1), y0: r.entre(1, h - sh - 1) };
    s.x1 = s.x0 + sw - 1; s.y1 = s.y0 + sh - 1;
    if (salles.some((o) => s.x0 <= o.x1 + 1 && s.x1 >= o.x0 - 1 && s.y0 <= o.y1 + 1 && s.y1 >= o.y0 - 1)) continue;
    salles.push(s);
  }
  for (const s of salles) creuser(c, s.x0, s.y0, s.x1, s.y1);
  // Couloirs en L de chaque salle vers la plus proche déjà reliée
  for (let i = 1; i < salles.length; i++) {
    const a = salles[i]; const ax = Math.floor((a.x0 + a.x1) / 2); const ay = Math.floor((a.y0 + a.y1) / 2);
    const b = salles.slice(0, i).reduce((m, o) => { const d = Math.abs((o.x0 + o.x1) / 2 - ax) + Math.abs((o.y0 + o.y1) / 2 - ay); return d < m.d ? { o, d } : m; }, { d: Infinity }).o;
    const bx = Math.floor((b.x0 + b.x1) / 2); const by = Math.floor((b.y0 + b.y1) / 2);
    const large = r() < o.couloirLarge ? 1 : 0;
    if (r() < 0.5) { creuser(c, Math.min(ax, bx), ay, Math.max(ax, bx), ay + large); creuser(c, bx, Math.min(ay, by), bx + large, Math.max(ay, by)); }
    else { creuser(c, ax, Math.min(ay, by), ax + large, Math.max(ay, by)); creuser(c, Math.min(ax, bx), by, Math.max(ax, bx), by + large); }
  }
  relier(c, cx, cy);
  // Sols : dalles, avec variantes fissurées et décorées
  c.forEach((l) => l.forEach((k) => { if (!k.bloque) k.sol = o.sol(); }));
  const centre = salles[0];
  if (o.solCentre) for (let y = centre.y0 + 1; y < centre.y1; y++) for (let x = centre.x0 + 1; x < centre.x1; x++) if (c[y]?.[x] && !c[y][x].bloque && r() < 0.5) c[y][x].sol = o.solCentre;
  // Mobilier contre les murs des salles, pièges dans les couloirs, un escalier
  const contreMur = (x, y) => VOISINS.findIndex(([dx, dy]) => !libre(c, x + dx, y + dy));
  for (const [i, s] of salles.entries()) {
    const meubles = o.meubles(i);
    for (let k = 0; k < Math.max(1, Math.round(((s.x1 - s.x0 + 1) * (s.y1 - s.y0 + 1)) / (o.remplissage || 12))); k++) {
      const x = r.entre(s.x0, s.x1); const y = r.entre(s.y0, s.y1);
      const m = contreMur(x, y);
      if (m >= 0) poser(c, x, y, r.choix(meubles), m, !['chair', 'crate_small'].includes(meubles[0]) && r() < 0.6);
    }
  }
  const sx = salles.at(-1); poser(c, sx.x0, sx.y0, r.choix(o.escalier), 0);
  c.forEach((l, y) => l.forEach((k, x) => { if (!k.bloque && contreMur(x, y) < 0 && r() < 0.012) poser(c, x, y, r.choix(o.couloir), 0); }));
}

// ── Grotte : automate cellulaire, une caverne centrale dégagée, des flaques et de la végétation ──
function grotte(c, r, n) {
  const h = c.length; const w = c[0].length;
  c.forEach((l, y) => l.forEach((k, x) => { k.bloque = x === 0 || y === 0 || x === w - 1 || y === h - 1 || r() < 0.45; }));
  for (let i = 0; i < 5; i++) {
    const avant = c.map((l) => l.map((k) => k.bloque));
    c.forEach((l, y) => l.forEach((k, x) => {
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) return;
      let pleins = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (avant[y + dy][x + dx]) pleins++;
      k.bloque = pleins >= 5;
    }));
  }
  const cx = Math.floor(w / 2); const cy = Math.floor(h / 2);
  const rayon = Math.max(2.5, Math.sqrt(n * 2.2));
  c.forEach((l, y) => l.forEach((k, x) => { if (x > 0 && y > 0 && x < w - 1 && y < h - 1 && ((x - cx) / 1.2) ** 2 + (y - cy) ** 2 <= rayon ** 2) k.bloque = false; }));
  relier(c, cx, cy);
  c.forEach((l) => l.forEach((k) => { if (!k.bloque) k.sol = r() < 0.08 ? 'tiles_cracked' : null; }));
  // Une nappe d'eau dans un recoin, des flaques et des plantes
  const libres = c.flatMap((l, y) => l.map((k, x) => [x, y, k])).filter(([, , k]) => !k.bloque);
  const [ex, ey] = r.choix(libres.filter(([x, y]) => Math.abs(x - cx) + Math.abs(y - cy) > rayon + 2) || libres) || [cx, cy];
  for (const [x, y, k] of libres) if (Math.hypot(x - ex, y - ey) < r.entre(1, 3) && r() < 0.8) { k.eau = true; k.sol = 'water'; }
  for (const [x, y, k] of libres) if (!k.eau && r() < 0.05) poser(c, x, y, r.choix(['puddle', 'plants', 'plants', 'crate_small']), r.entre(0, 3));
  if (r() < 0.5) { const [x, y] = r.choix(libres); poser(c, x, y, 'campfire', 0); }
}

// ── Arènes : une seule pièce, carrée ou ronde, avec peu d'obstacles ──
function arene(c, r, o) {
  const h = c.length; const w = c[0].length;
  const cx = (w - 1) / 2; const cy = (h - 1) / 2;
  const marge = o.marge ?? 1;
  const rond = o.forme === 'rond' || (o.forme !== 'carre' && r() < 0.5);
  // Bord légèrement irrégulier (roche) : quelques harmoniques aléatoires de l'angle
  const ph = [r() * 6.28, r() * 6.28, r() * 6.28];
  const bosse = (a) => (o.irregulier ? 0.06 * Math.sin(3 * a + ph[0]) + 0.04 * Math.sin(5 * a + ph[1]) + 0.03 * Math.sin(8 * a + ph[2]) : 0);
  const rx = w / 2 - marge - 0.5; const ry = h / 2 - marge - 0.5;
  c.forEach((l, y) => l.forEach((k, x) => {
    const dx = (x - cx) / rx; const dy = (y - cy) / ry; const a = Math.atan2(dy, dx);
    const dedans = rond ? Math.hypot(dx, dy) <= 1 + bosse(a) : Math.max(Math.abs(dx), Math.abs(dy)) <= 1 + bosse(a) * 0.6;
    k.bloque = !dedans;
    if (dedans) k.sol = o.sol();
    else if (o.dehors) { k.sol = o.dehors.sol; k.decor = { t: o.dehors.t, r: (x * 3 + y * 5) % 4 }; }
  }));
  // Obstacles épars (piliers, rochers, arbres, tonneaux…), loin du centre et les uns des autres
  const libres = c.flatMap((l, y) => l.map((k, x) => [x, y, k])).filter(([, , k]) => !k.bloque);
  const nb = Math.max(2, Math.round(libres.length / (o.espacement || 55)));
  const poses = [];
  for (let essai = 0; essai < 300 && poses.length < nb; essai++) {
    const [x, y, k] = r.choix(libres);
    if (Math.hypot((x - cx) / rx, (y - cy) / ry) < 0.3 || poses.some(([px, py]) => Math.abs(px - x) + Math.abs(py - y) < 4)) continue;
    const ob = r.choix(o.obstacles);
    if (ob === 'pilier') { k.bloque = true; k.sol = null; } else poser(c, x, y, ob, r.entre(0, 3), true);
    poses.push([x, y]);
  }
  for (const [x, y, k] of libres) if (!k.bloque && !k.decor && r() < (o.details ? 0.04 : 0)) poser(c, x, y, r.choix(o.details), r.entre(0, 3));
  if (o.coin) { const [x, y] = r.choix(libres.filter(([xx, yy, k]) => !k.bloque && Math.hypot((xx - cx) / rx, (yy - cy) / ry) > 0.75)) || []; if (x != null) poser(c, x, y, r.choix(o.coin), 0); }
}
function caveArene(c, r) {
  arene(c, r, { irregulier: true, sol: () => (r() < 0.12 ? 'tiles_cracked' : null), obstacles: ['pilier', 'pilier', 'puddle', 'crate_small'], details: ['puddle', 'plants'], espacement: 45 });
}
function foretArene(c, r) {
  arene(c, r, { forme: 'rond', marge: 2, irregulier: true, sol: () => 'grass', dehors: { sol: 'grass', t: 'tree' }, obstacles: ['tree', 'tree', 'planks', 'puddle'], details: ['plants', 'plants', 'puddle'], coin: ['campfire'], espacement: 60 });
}
function sousSolArene(c, r) {
  arene(c, r, { forme: r() < 0.75 ? 'carre' : 'rond', sol: () => (r() < 0.7 ? 'wood' : 'tiles_cracked'), obstacles: ['pilier', 'barrels', 'barrels_stacked', 'crate'], details: ['planks', 'crate_small', 'puddle'], coin: ['stairs_down', 'trap_door'], espacement: 50 });
}

// ── Taverne : grande salle (tables et bancs), comptoir, cheminée, cuisine-réserve, porte d'entrée ──
function taverne(c, r, n) {
  const h = c.length; const w = c[0].length;
  creuser(c, 1, 1, w - 2, h - 2);
  // Cuisine et réserve d'un côté, séparées par une cloison percée d'un passage
  const cote = r() < 0.5 ? 'g' : 'd';
  const lc = Math.max(4, Math.round(w * 0.28));
  const xc = cote === 'g' ? lc : w - 1 - lc; // colonne de la cloison
  const passage = r.entre(2, h - 3);
  for (let y = 1; y < h - 1; y++) if (Math.abs(y - passage) > 0) c[y][xc].bloque = true;
  c.forEach((l) => l.forEach((k, x) => { if (!k.bloque) k.sol = (cote === 'g' ? x < xc : x > xc) ? (r() < 0.8 ? 'tiles' : 'tiles_cracked') : 'wood'; }));
  const salle = cote === 'g' ? [xc + 1, w - 2] : [1, xc - 1];
  const cuisine = cote === 'g' ? [1, xc - 1] : [xc + 1, w - 2];
  // Comptoir le long de la cloison, côté salle, en laissant le passage libre
  const xComptoir = cote === 'g' ? xc + 2 : xc - 2;
  for (let y = 2; y < h - 2; y++) if (Math.abs(y - passage) > 1 && y % 7 !== 0) poser(c, xComptoir, y, 'table', 1, true);
  // Cheminée au fond de la salle, tapis devant
  const xf = Math.round((salle[0] + salle[1]) / 2);
  poser(c, xf, 1, 'campfire', 0); poser(c, xf, 2, 'carpet', 0);
  // Tables entourées de chaises, en quinconce dans la salle (en laissant le centre plus dégagé pour le combat)
  const cx = Math.floor((salle[0] + salle[1]) / 2); const cy = Math.floor(h / 2);
  for (let y = 4; y < h - 3; y += 4) {
    for (let x = salle[0] + 3 + ((y / 4) % 2) * 2; x < salle[1] - 1; x += 5) {
      if (Math.abs(x - cx) < 2 && Math.abs(y - cy) < 2) continue;
      if (!poser(c, x, y, 'table', r.entre(0, 1), true)) continue;
      for (const [dx, dy, rot] of [[-1, 0, 1], [1, 0, 3], [0, -1, 2], [0, 1, 0]]) if (r() < 0.75) poser(c, x + dx, y + dy, 'chair', rot);
    }
  }
  // Cuisine et réserve : tonneaux et caisses contre les murs, une table de travail
  for (let y = 1; y < h - 1; y++) for (const x of [cuisine[0], cuisine[1]]) if (r() < 0.45) poser(c, x, y, r.choix(['barrels_stacked', 'barrels', 'barrel', 'crate', 'crate_small', 'chest']), r.entre(0, 3), r() < 0.7);
  poser(c, Math.round((cuisine[0] + cuisine[1]) / 2), Math.round(h / 3), 'table', 0, true);
  poser(c, Math.round((cuisine[0] + cuisine[1]) / 2), h - 3, 'trap_door', 0);
  // Porte d'entrée dans le mur sud de la salle
  const xp = r.entre(salle[0] + 1, salle[1] - 1);
  c[h - 2][xp].porte = { t: 'door_closed', r: 2 };
  if (c[h - 2][xp].decor) { c[h - 2][xp].decor = null; c[h - 2][xp].bloque = false; }
  void n;
}

// ── Forêt : herbe, arbres (bloquants) hors de la clairière, un sentier qui traverse, parfois un étang ──
function foret(c, r, n) {
  const h = c.length; const w = c[0].length;
  const cx = Math.floor(w / 2); const cy = Math.floor(h / 2);
  c.forEach((l) => l.forEach((k) => { k.bloque = false; k.sol = 'grass'; }));
  // Sentier : marche aléatoire d'un bord à l'autre, une case de large, qui passe près de la clairière
  let x = 0; let y = r.entre(2, h - 3);
  const sentier = [];
  while (x < w) {
    sentier.push([x, y]);
    const vers = y < cy - 1 ? 1 : y > cy + 1 ? -1 : r.choix([-1, 0, 0, 1]);
    if (vers && r() < 0.35 && y + vers > 0 && y + vers < h - 1) { y += vers; sentier.push([x, y]); }
    x++;
  }
  for (const [px, py] of sentier) c[py][px].sentier = true;
  c.sentiers = [sentier];
  if (r() < 0.6) { // étang
    const ex = r.choix([r.entre(2, Math.max(2, cx - 4)), r.entre(Math.min(w - 3, cx + 4), w - 3)]); const ey = r.entre(2, h - 3);
    c.forEach((l, yy) => l.forEach((k, xx) => { if (((xx - ex) / 1.4) ** 2 + (yy - ey) ** 2 < r.entre(2, 5) && !k.sentier) { k.eau = true; k.sol = 'water'; } }));
  }
  const clairiere = Math.max(3, Math.sqrt(n * 3));
  c.forEach((l, yy) => l.forEach((k, xx) => {
    if (k.sentier || k.eau) return;
    const d = Math.hypot((xx - cx) / 1.3, yy - cy);
    const densite = d < clairiere ? 0.01 : Math.min(0.32, 0.08 + (d - clairiere) * 0.05);
    if (r() < densite) poser(c, xx, yy, 'tree', r.entre(0, 3), true);
    else if (r() < 0.07) poser(c, xx, yy, r.choix(['plants', 'plants', 'puddle', 'planks']), r.entre(0, 3));
  }));
  if (r() < 0.5) poser(c, cx + r.entre(-2, 2), cy + r.entre(-1, 1), 'campfire', 0);
  relier(c, cx, cy, true);
}

// ── Ville : pâtés de maisons (bloqués, murs autour), rues pavées, une place centrale ──
function ville(c, r, n) {
  const h = c.length; const w = c[0].length;
  const cx = Math.floor(w / 2); const cy = Math.floor(h / 2);
  c.forEach((l) => l.forEach((k) => { k.bloque = false; k.sol = r() < 0.06 ? 'tiles_cracked' : 'tiles'; }));
  // Place centrale (rectangle) gardée libre pour la mêlée
  const pw = Math.max(3, Math.round(Math.sqrt(n * 1.6) * 1.2)); const ph = Math.max(2, Math.round(Math.sqrt(n * 1.6) * 0.8));
  for (let essai = 0; essai < 200; essai++) {
    const bw = r.entre(3, 6); const bh = r.entre(3, 5);
    const x0 = r.entre(0, w - bw); const y0 = r.entre(0, h - bh);
    if (x0 <= cx + pw && x0 + bw - 1 >= cx - pw && y0 <= cy + ph && y0 + bh - 1 >= cy - ph) continue;
    let ok = true;
    for (let y = y0 - 1; y <= y0 + bh && ok; y++) for (let x = x0 - 1; x <= x0 + bw && ok; x++) if (dans(c, x, y) && (c[y][x].maison || c[y][x].bloque)) ok = false;
    if (!ok) continue;
    for (let y = y0; y < y0 + bh; y++) for (let x = x0; x < x0 + bw; x++) { c[y][x].bloque = true; c[y][x].maison = true; }
    // Porte : sur une case de rue devant un mur de la maison
    const portes = [];
    for (let x = x0; x < x0 + bw; x++) { portes.push([x, y0 - 1, 2]); portes.push([x, y0 + bh, 0]); }
    for (let y = y0; y < y0 + bh; y++) { portes.push([x0 - 1, y, 1]); portes.push([x0 + bw, y, 3]); }
    const p = r.choix(portes.filter(([x, y]) => libre(c, x, y)));
    if (p) c[p[1]][p[0]].porte = { t: r.choix(['door_closed', 'door_closed', 'door_open', 'doorway']), r: p[2] };
  }
  // Quelques jardins (herbe, arbres) et la vie de la rue
  c.forEach((l, y) => l.forEach((k, x) => {
    if (k.bloque) return;
    if (r() < 0.04) { k.sol = 'grass'; if (!k.porte && r() < 0.4) poser(c, x, y, 'tree', r.entre(0, 3), true); }
    else if (!k.porte && r() < 0.05) poser(c, x, y, r.choix(['barrel', 'barrels', 'crate', 'crate_small', 'cart', 'table', 'chair', 'puddle', 'plants']), r.entre(0, 3), r() < 0.3);
  }));
  relier(c, cx, cy, true);
}

export function genererCarte({ theme = 'donjon', w = 16, h = 12, graine = 1, n = 6 }) {
  const r = aleatoire(graine);
  const th = THEMES[theme] ? theme : 'donjon';
  const c = grille(w, h, true);
  ({ donjon, grotte, caveArene, foret, foretArene, ville, taverne, sousSol, sousSolArene })[th](c, r, n);
  relier(c, Math.floor(w / 2), Math.floor(h / 2), !THEMES[th].bordFerme); // un meuble ou un arbre ne doit jamais isoler une zone
  // Couches dessinées dans l'ordre : sol, chemin, décor, murs, porte
  c.forEach((l) => l.forEach((k) => {
    if (k.bloque && !k.decor) return;
    if (k.sol) k.couches.push({ t: k.sol, r: k.sol === 'water' || k.sol === 'grass' ? r.entre(0, 3) : 0 });
    if (k.decor) k.couches.push(k.decor);
  }));
  // massif : roche ou maison (bordée d'un contour) ; bloque : massif, arbre ou meuble ; porte : côté de la porte
  const sentiers = (c.sentiers || []).map((l) => l.filter(([x, y]) => !c[y][x].bloque));
  // Une porte n'est gardée que si elle s'ouvre bien sur un mur depuis une case praticable
  c.forEach((l, y) => l.forEach((k, x) => {
    if (!k.porte) return;
    const [dx, dy] = VOISINS[k.porte.r]; const v = c[y + dy]?.[x + dx];
    if (k.bloque || !v?.bloque || v.decor) delete k.porte;
  }));
  terrainDifficile(c, aleatoire(graine + 101), th);
  relief(c, aleatoire(graine + 202), th);
  return {
    theme: th, w, h, graine, sentiers,
    cases: c.map((l) => l.map((k) => ({
      bloque: k.bloque, massif: k.bloque && !k.decor, eau: k.eau, couches: k.couches,
      ...(k.difficile ? { difficile: true } : {}), ...(k.porte ? { porte: k.porte.r } : {}),
      ...(k.h ? { h: k.h } : {}), ...(k.rampe ? { rampe: true } : {}),
    }))),
  };
}

// ── Relief : niveaux de 3 m (h = 1 : estrade, corniche, butte ; h = 2 : sommet ; h = −1 : fosse, ravin) ──
// Escaliers et pentes (rampe) : on y change de niveau sans escalader. Tirage à part : le reste de la carte ne change pas.
export const METRES_PAR_NIVEAU = 3;
const RELIEF = {
  donjon: { nb: 1, bas: 0.25, taille: [2, 3], pente: false },
  sousSol: { nb: 1, bas: 0.35, taille: [2, 3], pente: false },
  sousSolArene: { nb: 1, bas: 0.5, taille: [2, 3], pente: false },
  grotte: { nb: 3, bas: 0.3, taille: [2, 4], pente: true, sommet: 0.25 },
  caveArene: { nb: 2, bas: 0.25, taille: [2, 4], pente: true, sommet: 0.2 },
  foret: { nb: 3, bas: 0.2, taille: [3, 5], pente: true, sommet: 0.35 },
  foretArene: { nb: 2, bas: 0.15, taille: [2, 4], pente: true, sommet: 0.25 },
  ville: { nb: 2, bas: 0, taille: [2, 3], pente: false },
  taverne: { nb: 1, bas: 0, taille: [2, 3], pente: false },
};
function relief(c, r, theme) {
  const p = RELIEF[theme]; if (!p) return;
  const h = c.length; const w = c[0].length;
  const pres = (x, y, f) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (f(c[y + dy]?.[x + dx])) return true; return false; };
  // Case qui peut changer de niveau : pas de roche ni d'eau, pas une porte ni à côté, pas déjà en relief à côté
  const ok = (x, y) => { const k = c[y]?.[x]; return k && !(k.bloque && !k.decor) && !k.eau && !pres(x, y, (v) => v?.porte); };
  const nb = Math.max(1, Math.round(p.nb * (w * h) / 600));
  for (let i = 0, essais = 0; i < nb && essais < 40; essais++) {
    const x0 = r.entre(2, w - 3); const y0 = r.entre(2, h - 3);
    if (!ok(x0, y0) || c[y0][x0].bloque || pres(x0, y0, (v) => v?.h)) continue;
    const rx = r.entre(...p.taille) + 0.5; const ry = r.entre(...p.taille) + 0.5;
    const niveau = r() < p.bas ? -1 : 1;
    const bloc = [];
    for (let y = y0 - 6; y <= y0 + 6; y++) for (let x = x0 - 6; x <= x0 + 6; x++) {
      const d = ((x - x0) / rx) ** 2 + ((y - y0) / ry) ** 2;
      if (d <= 1 + (p.pente ? (r() - 0.5) * 0.5 : 0) && ok(x, y) && !pres(x, y, (v) => v?.h && v.h !== niveau && !bloc.includes(v))) bloc.push(c[y][x]);
    }
    if (bloc.length < 4) continue;
    for (const k of bloc) k.h = niveau;
    // Un sommet (+2) au cœur des grandes buttes
    if (niveau === 1 && p.sommet && r() < p.sommet && Math.min(rx, ry) >= 3) {
      for (let y = y0 - 2; y <= y0 + 2; y++) for (let x = x0 - 2; x <= x0 + 2; x++) if (c[y]?.[x]?.h === 1 && ((x - x0) / (rx * 0.45)) ** 2 + ((y - y0) / (ry * 0.45)) ** 2 <= 1) c[y][x].h = 2;
    }
    i++;
  }
  // Escaliers (constructions) ou pentes (nature) sur les bords : chaque zone surélevée ou creusée a ses accès
  const bords = [];
  c.forEach((l, y) => l.forEach((k, x) => {
    if (!k.h || k.bloque) return;
    for (const [dx, dy] of VOISINS) { const v = c[y + dy]?.[x + dx]; if (v && !v.bloque && (v.h || 0) !== k.h) { bords.push([x, y, k]); return; } }
  }));
  if (p.pente) { for (const [, , k] of bords) if (r() < 0.4) k.rampe = true; }
  const zones = new Map(); // un ou deux escaliers par zone (repérée par sa première case de bord)
  for (const [x, y, k] of bords) {
    const cle = bords.find(([bx, by, bk]) => bk.h === k.h && Math.abs(bx - x) + Math.abs(by - y) <= 6) || [x, y];
    const z = `${cle[0]},${cle[1]}`; zones.set(z, [...(zones.get(z) || []), [x, y, k]]);
  }
  for (const l of zones.values()) {
    const [x, y, k] = r.choix(l); k.rampe = true;
    const voisin = l.find(([bx, by]) => Math.abs(bx - x) + Math.abs(by - y) === 1); if (voisin) voisin[2].rampe = true; // escalier de 2 cases
  }
  // Pas de relief sous les sentiers : on y monte en pente douce
  c.forEach((l) => l.forEach((k) => { if (k.sentier && k.h) k.rampe = true; }));
}

// Terrain difficile (déplacement ×2) : quelques plaques d'éboulis, de broussailles, de gravats ou de débris,
// jamais sur un chemin, une porte, l'eau ou un décor (tirage à part : le reste de la carte ne change pas)
const DIFFICILE = { foret: 1.4, foretArene: 1.2, grotte: 1.3, caveArene: 1, ville: 0.6, taverne: 0.4 };
function terrainDifficile(c, r, theme) {
  const h = c.length; const w = c[0].length;
  const ok = (x, y) => { const k = c[y]?.[x]; return k && !k.bloque && !k.eau && !k.sentier && !k.porte && !k.decor; };
  const nb = Math.round((w * h / 260) * (DIFFICILE[theme] ?? 0.8));
  for (let i = 0; i < nb; i++) {
    const x0 = r.entre(1, w - 2); const y0 = r.entre(1, h - 2); const rayon = 0.8 + r() * 1.6;
    for (let y = y0 - 2; y <= y0 + 2; y++) for (let x = x0 - 2; x <= x0 + 2; x++) {
      if (ok(x, y) && Math.hypot(x - x0, y - y0) <= rayon + r() * 0.6) c[y][x].difficile = true;
    }
  }
}

// Retouches du MD sur une carte générée : terrain difficile inversé (« x,y »), niveau imposé ({ « x,y »: h })
// et escaliers inversés (« x,y »)
export function retoucherCarte(carte, terrain = [], niveaux = {}, rampes = []) {
  if (!terrain.length && !Object.keys(niveaux).length && !rampes.length) return carte;
  const cases = carte.cases.map((l) => l.slice());
  const modifier = (p, f) => { const [x, y] = p.split(',').map(Number); const k = cases[y]?.[x]; if (k && !k.massif) cases[y][x] = { ...k, ...f(k) }; };
  for (const p of terrain) modifier(p, (k) => (k.bloque ? {} : { difficile: !k.difficile }));
  for (const [p, n] of Object.entries(niveaux)) modifier(p, () => ({ h: Number(n) || 0 }));
  for (const p of rampes) modifier(p, (k) => ({ rampe: !k.rampe }));
  return { ...carte, cases };
}

// ── Camps : les Gardiens (joueurs), leurs alliés, les neutres et les ennemis ──
// Un adversaire du bestiaire ou un PNJ porte camp: 'ennemi' (défaut) | 'allie' | 'neutre'
export const CAMPS = { ennemi: 'Ennemi', allie: 'Allié', neutre: 'Neutre' };
export const campJeton = (k) => (k.type === 'chat' ? 'joueurs' : k.camp === 'allie' ? 'allies' : k.camp === 'neutre' ? 'neutres' : 'ennemis');
// Deux camps se bloquent le passage s'ils sont hostiles : ennemis contre Gardiens et alliés ; les neutres ne bloquent personne
// Petit badge HTML pour un allié ou un neutre (rien pour un ennemi ou un Gardien)
export const badgeCamp = (k) => (k.type !== 'monstre' ? '' : k.camp === 'allie' ? ' <span class="badge camp-allie">allié</span>' : k.camp === 'neutre' ? ' <span class="badge camp-neutre">neutre</span>' : '');
// En vol : posé par le MD, ou selon le dernier pas du trajet (un trajet terminé en vol laisse le combattant en l'air)
export const volApres = (chemin, avant = false) => (chemin?.length > 1 ? chemin.at(-1).m === 'vol' : !!avant);
// Couches : 0 au sol, sinon l'altitude en crans de 3 m (1 = 3 m). Le sol et l'air ne se bloquent pas.
export const couche = (j) => (j.vol ? Math.max(1, Number(j.alt) || 1) : 0);
// Couche d'un combattant qui se déplace dans ce mode (en décollant, il monte au premier cran)
export const coucheEnMode = (j, mode) => (mode === 'vol' ? Math.max(1, j.vol ? Number(j.alt) || 1 : 1) : 0);
// Couche d'un trajet : en l'air dès qu'un pas se fait en vol
export const coucheTrajet = (j, chemin) => coucheEnMode(j, (chemin || []).some((p) => p.m === 'vol') ? 'vol' : 'marche');
// Premier pas d'un trajet qui entre sur une case occupée par une présence invisible (index), -1 sinon
export function heurt(chemin, presences = []) {
  const l = new Set(presences.map((p) => `${p.x},${p.y}`));
  for (let i = 1; i < (chemin || []).length; i++) if (l.has(`${chemin[i].x},${chemin[i].y}`)) return i;
  return -1;
}
// Distance entre deux points en tenant compte de la hauteur (en mètres) : la plus grande des deux, comme sur la grille
export function distance3D(a, b, ha = 0, hb = 0) {
  const horizontal = distanceCases(a, b) * METRES_PAR_CASE; const vertical = Math.abs(ha - hb);
  return { metres: Math.max(horizontal, vertical), horizontal, vertical };
}
// Chute : une créature en vol tombe si elle est à terre ou si sa vitesse tombe à 0 ; 1d6 par 3 m (20d6 au plus)
export const ETATS_CHUTE = ['À terre', 'Agrippé', 'Entravé', 'Étourdi', 'Inconscient', 'Paralysé', 'Pétrifié'];
export const chute = (alt) => { const metres = Math.max(1, Number(alt) || 1) * METRES_PAR_NIVEAU; return { metres, des: Math.min(20, Math.floor(metres / 3)) }; };
export const hostiles = (a, b) => a !== 'neutres' && b !== 'neutres' && (a === 'ennemis') !== (b === 'ennemis');

// ── Placement des combattants selon la disposition ──
// equipes : liste de { k, camp: 'joueurs' | 'allies' | 'neutres' | 'ennemis' } (alliés avec les joueurs, neutres au milieu) ; renvoie { [k]: { x, y } } sur des cases libres et distinctes
export function placer(carte, equipes, disposition = 'face', graine = 1) {
  const r = aleatoire(graine + 7);
  const { w, h, cases } = carte;
  const cx = (w - 1) / 2; const cy = (h - 1) / 2;
  const pris = new Set();
  const pos = {};
  // Case libre la plus proche d'un point cible (recherche en spirale)
  const proche = (tx, ty) => {
    let best = null;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (cases[y][x].bloque || cases[y][x].eau || pris.has(`${x},${y}`)) continue;
      const d = (x - tx) ** 2 + (y - ty) ** 2 + r() * 0.01;
      if (!best || d < best.d) best = { x, y, d };
    }
    return best;
  };
  const anneau = (i, nb, rayon) => { const a = (i / Math.max(1, nb)) * Math.PI * 2 + r() * 0.3; return [cx + Math.cos(a) * rayon * (w / h), cy + Math.sin(a) * rayon]; };
  const joueurs = equipes.filter((e) => e.camp === 'joueurs' || e.camp === 'allies');
  const neutres = equipes.filter((e) => e.camp === 'neutres');
  const ennemis = equipes.filter((e) => !joueurs.includes(e) && !neutres.includes(e));
  const bloc = (l, x0, y0) => l.map((_, i) => [x0 + (i % 2) - 0.5, y0 + Math.floor(i / 2) - (l.length / 4)]);
  const cibles = new Map();
  const mettre = (l, pts) => l.forEach((e, i) => cibles.set(e.k, pts[i]));
  const rmin = Math.min(w, h) * 0.38;
  switch (disposition) {
    case 'tortue': mettre(joueurs, bloc(joueurs, w * 0.3, cy)); mettre(ennemis, ennemis.map((_, i) => [w * 0.85, (h / (ennemis.length + 1)) * (i + 1)])); break;
    case 'encercles': mettre(joueurs, bloc(joueurs, cx, cy)); mettre(ennemis, ennemis.map((_, i) => anneau(i, ennemis.length, rmin))); break;
    case 'encerclants': mettre(ennemis, bloc(ennemis, cx, cy)); mettre(joueurs, joueurs.map((_, i) => anneau(i, joueurs.length, rmin))); break;
    case 'embuscade': mettre(joueurs, bloc(joueurs, cx, cy)); mettre(ennemis, ennemis.map(() => { const a = r() * Math.PI * 2; const d = rmin * (1.05 + r() * 0.35); return [cx + Math.cos(a) * d * (w / h), cy + Math.sin(a) * d]; })); break;
    case 'melee': mettre([...joueurs, ...ennemis], [...joueurs, ...ennemis].map(() => [cx + (r() - 0.5) * w * 0.35, cy + (r() - 0.5) * h * 0.35])); break;
    default: mettre(joueurs, joueurs.map((_, i) => [w * 0.2, (h / (joueurs.length + 1)) * (i + 1)])); mettre(ennemis, ennemis.map((_, i) => [w * 0.8, (h / (ennemis.length + 1)) * (i + 1)]));
  }
  // Neutres : en mêlée avec tout le monde, sinon répartis sur une ligne entre les deux camps (hors du centre occupé)
  if (disposition === 'melee') mettre(neutres, neutres.map(() => [cx + (r() - 0.5) * w * 0.35, cy + (r() - 0.5) * h * 0.35]));
  else mettre(neutres, neutres.map((_, i) => [cx + (i % 2 ? 1 : -1) * w * 0.08, h * 0.12 + ((i * 2.5) % (h * 0.76))]));
  for (const e of equipes) {
    const [tx, ty] = cibles.get(e.k) || [cx, cy];
    const p = proche(tx, ty);
    if (!p) break;
    pris.add(`${p.x},${p.y}`);
    pos[e.k] = { x: p.x, y: p.y };
  }
  return pos;
}

// Case libre la plus proche d'un bord (renforts qui arrivent en cours de combat)
export function caseDeBord(carte, occupees = [], cote = 1, graine = 1) {
  const r = aleatoire(graine);
  const { w, h, cases } = carte;
  const pris = new Set(occupees.map((p) => `${p.x},${p.y}`));
  let best = null;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (cases[y][x].bloque || cases[y][x].eau || pris.has(`${x},${y}`)) continue;
    const d = [y, w - 1 - x, h - 1 - y, x][cote] + r() * 0.5;
    if (!best || d < best.d) best = { x, y, d };
  }
  return best ? { x: best.x, y: best.y } : null;
}
