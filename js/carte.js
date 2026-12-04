// Battle map : génération cohérente par thème et placement des combattants (fonctions pures, testées).
// Une carte = grille de cases { bloque, eau, couches: [{ t: tuile, r: quart de tour }] }, déterministe pour une graine.
// Tuiles : Kenney « Scribble Dungeons » (CC0), dans assets/tuiles/. Une case = 1,5 m.

export const THEMES = {
  donjon: { nom: 'Donjon', bordFerme: true },
  grotte: { nom: 'Grotte', bordFerme: true },
  foret: { nom: 'Forêt', bordFerme: false },
  ville: { nom: 'Ville', bordFerme: false },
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

// Cases atteignables avec une vitesse donnée (en mètres) : diagonales autorisées sans couper un coin bloqué,
// l'eau compte double (terrain difficile), les autres combattants ne bloquent pas le passage mais pas l'arrêt.
export function zoneDeplacement(carte, depart, metres, occupees = []) {
  const max = Math.floor(metres / METRES_PAR_CASE);
  const { w, h, cases } = carte;
  const pris = new Set(occupees.map((p) => `${p.x},${p.y}`));
  const cout = new Map([[`${depart.x},${depart.y}`, 0]]);
  const file = [[depart.x, depart.y, 0]];
  while (file.length) {
    file.sort((a, b) => a[2] - b[2]);
    const [x, y, c] = file.shift();
    if (c > (cout.get(`${x},${y}`) ?? Infinity)) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx; const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || cases[ny][nx].bloque) continue;
      if (dx && dy && (cases[y][nx].bloque || cases[ny][x].bloque)) continue; // pas de coin coupé
      const nc = c + (cases[ny][nx].eau ? 2 : 1);
      if (nc > max || nc >= (cout.get(`${nx},${ny}`) ?? Infinity)) continue;
      cout.set(`${nx},${ny}`, nc);
      file.push([nx, ny, nc]);
    }
  }
  cout.delete(`${depart.x},${depart.y}`);
  for (const k of pris) cout.delete(k);
  return cout; // « x,y » → nombre de cases dépensées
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
  const h = c.length; const w = c[0].length;
  const cx = Math.floor(w / 2); const cy = Math.floor(h / 2);
  // Salle centrale assez grande pour la mêlée, mais pas plus de la moitié de la carte : place pour les autres salles
  const rw = Math.max(5, Math.min(Math.floor(w * 0.4), Math.round(Math.sqrt(n * 6)) + 2)); const rh = Math.max(4, Math.min(Math.floor(h * 0.45), Math.round(rw * 0.7)));
  const salles = [{ x0: cx - Math.floor(rw / 2), y0: cy - Math.floor(rh / 2), x1: cx - Math.floor(rw / 2) + rw - 1, y1: cy - Math.floor(rh / 2) + rh - 1 }];
  for (let essai = 0; essai < 120 && salles.length < 3 + Math.floor((w * h) / 70); essai++) {
    const sw = r.entre(3, 6); const sh = r.entre(3, 5);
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
    const large = r() < 0.35 ? 1 : 0;
    if (r() < 0.5) { creuser(c, Math.min(ax, bx), ay, Math.max(ax, bx), ay + large); creuser(c, bx, Math.min(ay, by), bx + large, Math.max(ay, by)); }
    else { creuser(c, ax, Math.min(ay, by), ax + large, Math.max(ay, by)); creuser(c, Math.min(ax, bx), by, Math.max(ax, bx), by + large); }
  }
  relier(c, cx, cy);
  // Sols : dalles, avec variantes fissurées et décorées
  c.forEach((l) => l.forEach((k) => { if (!k.bloque) k.sol = r() < 0.12 ? 'tiles_cracked' : r() < 0.04 ? 'tiles_decorative' : 'tiles'; }));
  const centre = salles[0];
  for (let y = centre.y0 + 1; y < centre.y1; y++) for (let x = centre.x0 + 1; x < centre.x1; x++) if (c[y]?.[x] && !c[y][x].bloque && r() < 0.5) c[y][x].sol = 'tiles_center';
  // Mobilier contre les murs des salles, pièges dans les couloirs, un escalier
  const contreMur = (x, y) => VOISINS.findIndex(([dx, dy]) => !libre(c, x + dx, y + dy));
  for (const [i, s] of salles.entries()) {
    const meubles = i === 0 ? ['barrel', 'barrels', 'crate', 'crate_small', 'chest'] : r.choix([['bed', 'chair', 'table', 'chest'], ['coffin', 'coffin', 'crate_small'], ['barrels_stacked', 'barrels', 'crate', 'cart'], ['table', 'chair', 'chair', 'barrel']]);
    for (let k = 0; k < Math.max(1, Math.round(((s.x1 - s.x0) * (s.y1 - s.y0)) / 12)); k++) {
      const x = r.entre(s.x0, s.x1); const y = r.entre(s.y0, s.y1);
      const m = contreMur(x, y);
      if (m >= 0) poser(c, x, y, r.choix(meubles), m, !['chair', 'crate_small'].includes(meubles[0]) && r() < 0.6);
    }
  }
  const sx = salles.at(-1); poser(c, sx.x0, sx.y0, r.choix(['stairs_down', 'stairs_down_detail', 'trap_door']), 0);
  c.forEach((l, y) => l.forEach((k, x) => { if (!k.bloque && contreMur(x, y) < 0 && r() < 0.012) poser(c, x, y, r.choix(['trap', 'trapdoor_round', 'trapdoor_square', 'puddle']), 0); }));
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
  ({ donjon, grotte, foret, ville })[th](c, r, n);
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
  return {
    theme: th, w, h, graine, sentiers,
    cases: c.map((l) => l.map((k) => ({ bloque: k.bloque, massif: k.bloque && !k.decor, eau: k.eau, couches: k.couches, ...(k.porte ? { porte: k.porte.r } : {}) }))),
  };
}

// ── Placement des combattants selon la disposition ──
// equipes : liste de { k, camp: 'joueurs' | 'ennemis' } ; renvoie { [k]: { x, y } } sur des cases libres et distinctes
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
  const joueurs = equipes.filter((e) => e.camp === 'joueurs'); const ennemis = equipes.filter((e) => e.camp !== 'joueurs');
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
