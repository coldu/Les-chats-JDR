// Battle map : dessin sur canvas. Les tuiles (noir sur blanc) sont teintées selon le thème, puis un grain
// de papier et un vignettage donnent l'ambiance (« shader » en 2D). Une case = 1,5 m.
import { aleatoire, distance3D, distanceCases, enMetres, genererCarte, METRES_PAR_CASE, METRES_PAR_NIVEAU, retoucherCarte, THEMES, VITESSE_MOYENNE } from './carte.js';

export const PALETTES = {
  donjon: { chemin: '#ddd3bf', fond: '#cdc3ae', clair: '#e3dbca', encre: '#2a2330', plein: '#3b3442', eau: '#8fa7b5' },
  grotte: { chemin: '#cbb896', fond: '#b8a284', clair: '#cdbb9e', encre: '#2b1f16', plein: '#46382b', eau: '#7d9aa8' },
  foret: { chemin: '#d8cc98', fond: '#9cb67a', clair: '#cbdca9', encre: '#1f321e', plein: '#2e4a2b', eau: '#7fa8c2' },
  ville: { chemin: '#d9d2c4', fond: '#c8c1b4', clair: '#e5ded1', encre: '#2a2a33', plein: '#7a5f4b', eau: '#86a6bd' },
  taverne: { chemin: '#dcbc8e', fond: '#c79d6a', clair: '#e9d2ab', encre: '#2c1b0f', plein: '#4a2f1d', eau: '#8aa3b0' },
  sousSol: { chemin: '#c9bfae', fond: '#b3a48e', clair: '#d4c8b4', encre: '#211b17', plein: '#2c2825', eau: '#7f97a3' },
};
// Les arènes reprennent les couleurs de leur lieu
PALETTES.caveArene = PALETTES.grotte;
PALETTES.foretArene = PALETTES.foret;
PALETTES.sousSolArene = PALETTES.sousSol;
const SOLS = new Set(['tile', 'tiles', 'tiles_center', 'tiles_cracked', 'tiles_decorative', 'grass', 'water', 'wood']);

// ── Images ──
const images = new Map();
let aRedessiner = null;
function image(src) {
  let im = images.get(src);
  if (!im) {
    im = new Image();
    im.onload = () => aRedessiner?.();
    im.src = src;
    images.set(src, im);
  }
  return im.complete && im.naturalWidth ? im : null;
}

// Tuile teintée : l'encre remplace le noir, la teinte claire remplace le blanc (cache par thème)
const teintes = new Map();
const rgb = (h) => [1, 3, 5].map((i) => Number.parseInt(h.slice(i, i + 2), 16));
function teinte(nom, encre, clair) {
  const cle = `${nom}|${encre}|${clair}`;
  if (teintes.has(cle)) return teintes.get(cle);
  const im = image(`assets/tuiles/${nom}.png`);
  if (!im) return null;
  const cv = document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight;
  const ctx = cv.getContext('2d'); ctx.drawImage(im, 0, 0);
  const d = ctx.getImageData(0, 0, cv.width, cv.height); const p = d.data;
  const [er, eg, eb] = rgb(encre); const [cr, cg, cb] = rgb(clair);
  for (let i = 0; i < p.length; i += 4) {
    const l = (p[i] + p[i + 1] + p[i + 2]) / 765;
    p[i] = er + (cr - er) * l; p[i + 1] = eg + (cg - eg) * l; p[i + 2] = eb + (cb - eb) * l;
  }
  ctx.putImageData(d, 0, 0);
  teintes.set(cle, cv);
  return cv;
}

// Grain de papier (motif généré une fois)
let grain = null;
function motifGrain(ctx) {
  if (!grain) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const g = cv.getContext('2d'); const d = g.createImageData(128, 128); const r = aleatoire(7);
    for (let i = 0; i < d.data.length; i += 4) { const v = 110 + r() * 145; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0);
    grain = cv;
  }
  return ctx.createPattern(grain, 'repeat');
}

// Hachures irrégulières dans les zones pleines (roche, murs, toits)
function hachures(ctx, x, y, t, encre, r) {
  ctx.save(); ctx.globalAlpha = 0.28; ctx.strokeStyle = encre; ctx.lineWidth = Math.max(1, t / 40);
  ctx.beginPath(); ctx.rect(x, y, t, t); ctx.clip();
  for (let i = -t; i < t * 2; i += t / 4) {
    const j = (r() - 0.5) * t * 0.15;
    ctx.moveTo(x + i + j, y); ctx.lineTo(x + i - t + j, y + t);
  }
  ctx.stroke(); ctx.restore();
}

// Sentier : courbe passant par le milieu des cases (bordure sombre, puis terre claire)
function sentier(ctx, l, t, pal) {
  const morceaux = [[]];
  for (const [i, p] of l.entries()) {
    const prec = l[i - 1];
    if (prec && Math.max(Math.abs(p[0] - prec[0]), Math.abs(p[1] - prec[1])) > 1) morceaux.push([]);
    morceaux.at(-1).push(p);
  }
  for (const m of morceaux.filter((x) => x.length > 1)) {
    const pts = m.map(([x, y]) => [x * t + t / 2, y * t + t / 2]);
    const trace = () => {
      ctx.beginPath(); ctx.moveTo(...pts[0]);
      for (let i = 1; i < pts.length - 1; i++) ctx.quadraticCurveTo(...pts[i], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
      ctx.lineTo(...pts.at(-1));
    };
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    trace(); ctx.strokeStyle = pal.encre; ctx.globalAlpha = 0.45; ctx.lineWidth = t * 0.68; ctx.stroke();
    trace(); ctx.globalAlpha = 1; ctx.strokeStyle = pal.chemin; ctx.lineWidth = t * 0.56; ctx.stroke();
    ctx.restore();
  }
}

// Contour : un trait sur chaque bord entre une case praticable et une case massive. Les sommets sont décalés
// d'un même petit écart (selon leur position) pour un tracé à la main qui reste raccordé.
function contour(ctx, carte, t, pal) {
  const ferme = THEMES[carte.theme]?.bordFerme;
  const massif = (x, y) => (y < 0 || x < 0 || y >= carte.h || x >= carte.w ? ferme : !!carte.cases[y][x].massif);
  const bruit = (x, y, k) => ((Math.sin((x * 127.1 + y * 311.7 + k * 74.7) * 0.0174533 * 57) * 43758.5453) % 1) * t * 0.07;
  const sommet = (x, y) => [x * t + bruit(x, y, 1), y * t + bruit(x, y, 2)];
  // côtés N, E, S, O : leurs deux sommets
  const COTES = [[[0, 0], [1, 0], 0, -1], [[1, 0], [1, 1], 1, 0], [[0, 1], [1, 1], 0, 1], [[0, 0], [0, 1], -1, 0]];
  ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = pal.encre; ctx.lineWidth = Math.max(2, t * 0.15);
  ctx.beginPath();
  const portes = [];
  carte.cases.forEach((l, y) => l.forEach((k, x) => {
    if (k.massif) return;
    COTES.forEach(([a, b, dx, dy], i) => {
      if (!massif(x + dx, y + dy)) return;
      const p1 = sommet(x + a[0], y + a[1]); const p2 = sommet(x + b[0], y + b[1]);
      if (k.porte === i) { portes.push([p1, p2]); return; }
      ctx.moveTo(...p1); ctx.lineTo(...p2);
    });
  }));
  ctx.stroke();
  // Porte : deux montants et un battant de bois dans l'ouverture
  for (const [[x1, y1], [x2, y2]] of portes) {
    const at = (f) => [x1 + (x2 - x1) * f, y1 + (y2 - y1) * f];
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(...at(0.18)); ctx.moveTo(...at(0.82)); ctx.lineTo(x2, y2); ctx.stroke();
    const [ax, ay] = at(0.2); const [bx, by] = at(0.8); const e = t * 0.09;
    const horiz = Math.abs(y2 - y1) < Math.abs(x2 - x1);
    ctx.fillStyle = '#9a6b3f'; ctx.lineWidth = Math.max(1.5, t * 0.05);
    if (horiz) { ctx.fillRect(ax, ay - e, bx - ax, 2 * e); ctx.strokeRect(ax, ay - e, bx - ax, 2 * e); }
    else { ctx.fillRect(ax - e, ay, 2 * e, by - ay); ctx.strokeRect(ax - e, ay, 2 * e, by - ay); }
    ctx.lineWidth = Math.max(2, t * 0.15);
  }
  ctx.restore();
}

function dessinerTuile(ctx, src, x, y, t, rot) {
  if (!src) return;
  ctx.save(); ctx.translate(x + t / 2, y + t / 2); ctx.rotate((rot || 0) * Math.PI / 2);
  ctx.drawImage(src, -t / 2, -t / 2, t, t); ctx.restore();
}

/**
 * Dessine la carte et les jetons.
 * jetons : [{ k, x, y, img, camp: 'joueurs'|'allies'|'neutres'|'ennemis', actif, ko, sel, lettre }]
 * Renvoie la taille d'une case en pixels (pour convertir un clic en case).
 */
// extra : { zone: Map « x,y » → cases (déplacement), depart: {x,y}, rayon: cases, mesure: { a, b } }
// Fond et contour des jetons par camp : bleu Gardiens, vert alliés, gris neutres, rouge ennemis
export const COULEURS_CAMPS = { joueurs: ['#dfe8ff', '#3f6fe0'], allies: ['#dcf3e3', '#27ae60'], neutres: ['#e6e7ea', '#8a8f99'], ennemis: ['#f4dede', '#c0392b'] };
export function dessinerCarte(canvas, carte, jetons = [], redessiner = null, extra = {}) {
  aRedessiner = redessiner;
  const pal = PALETTES[carte.theme] || PALETTES.donjon;
  // Taille d'une case : au zoom 1, la carte entière tient dans son cadre (largeur et hauteur disponibles), puis le zoom
  const cadre = canvas.parentElement;
  const largeur = cadre?.clientWidth || 640;
  const hauteur = Number.parseFloat(cadre ? getComputedStyle(cadre).maxHeight : '') || window.innerHeight * 0.75;
  const t = Math.max(6, Math.round(Math.max(6, Math.floor(Math.min(largeur / carte.w, hauteur / carte.h))) * (extra.zoom || 1)));
  const dpr = window.devicePixelRatio || 1;
  canvas.width = carte.w * t * dpr; canvas.height = carte.h * t * dpr;
  canvas.style.width = `${carte.w * t}px`; canvas.style.height = `${carte.h * t}px`;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingQuality = 'high';
  const r = aleatoire(carte.graine);

  // 1. Sols, et terrain massif (roche, maisons) hachuré
  carte.cases.forEach((ligne, y) => ligne.forEach((k, x) => {
    const px = x * t; const py = y * t;
    if (k.massif ?? (k.bloque && !k.couches.length)) {
      ctx.fillStyle = pal.plein; ctx.fillRect(px, py, t, t);
      hachures(ctx, px, py, t, '#000000', r);
      return;
    }
    ctx.fillStyle = k.eau ? pal.eau : pal.fond; ctx.fillRect(px, py, t, t);
    for (const c of k.couches) if (SOLS.has(c.t)) dessinerTuile(ctx, teinte(c.t, pal.encre, c.t === 'water' ? pal.eau : pal.fond), px, py, t, c.r);
  }));
  // 1 bis. Relief : les hauteurs plus claires, les creux plus sombres
  carte.cases.forEach((ligne, y) => ligne.forEach((k, x) => {
    if (!k.h || k.massif) return;
    ctx.fillStyle = k.h > 0 ? `rgba(255, 248, 230, ${Math.min(0.32, 0.14 * k.h)})` : `rgba(20, 10, 0, ${Math.min(0.4, 0.2 * -k.h)})`;
    ctx.fillRect(x * t, y * t, t, t);
  }));
  // 2. Sentiers : un tracé continu et lissé
  for (const l of carte.sentiers || []) sentier(ctx, l, t, pal);
  // 3. Décors (arbres, mobilier…)
  carte.cases.forEach((ligne, y) => ligne.forEach((k, x) => {
    for (const c of k.couches) if (!SOLS.has(c.t)) dessinerTuile(ctx, teinte(c.t, pal.encre, pal.clair), x * t, y * t, t, c.r);
  }));
  // 4. Terrain difficile : éboulis crayonnés (petits cailloux et traits)
  carte.cases.forEach((ligne, y) => ligne.forEach((k, x) => { if (k.difficile && !k.bloque) eboulis(ctx, x * t, y * t, t, pal, x * 31 + y * 17); }));
  // 5. Contour crayonné entre le sol et le terrain massif, portes comprises
  contour(ctx, carte, t, pal);
  // 6. Relief : falaises (bord épais et ombre portée en contrebas), marches d'escalier, hauteur de chaque zone
  dessinerRelief(ctx, carte, t, pal);

  // Grille des cases (1,5 m)
  ctx.save(); ctx.globalAlpha = 0.13; ctx.strokeStyle = pal.encre; ctx.lineWidth = 1; ctx.beginPath();
  for (let x = 0; x <= carte.w; x++) { ctx.moveTo(x * t + 0.5, 0); ctx.lineTo(x * t + 0.5, carte.h * t); }
  for (let y = 0; y <= carte.h; y++) { ctx.moveTo(0, y * t + 0.5); ctx.lineTo(carte.w * t, y * t + 0.5); }
  ctx.stroke(); ctx.restore();

  // « Shader » : grain de papier puis vignettage
  ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 0.16; ctx.fillStyle = motifGrain(ctx); ctx.fillRect(0, 0, carte.w * t, carte.h * t); ctx.restore();
  const g = ctx.createRadialGradient(carte.w * t / 2, carte.h * t / 2, Math.min(carte.w, carte.h) * t * 0.35, carte.w * t / 2, carte.h * t / 2, Math.max(carte.w, carte.h) * t * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.38)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, carte.w * t, carte.h * t);

  // Cercles (auras, zones de sort) : sous les jetons
  for (const c of extra.cercles || []) {
    const cx = c.x * t + t / 2; const cy = c.y * t + t / 2; const ray = (c.metres / METRES_PAR_CASE + 0.5) * t;
    ctx.save(); ctx.fillStyle = c.couleur; ctx.globalAlpha = 0.16; ctx.beginPath(); ctx.arc(cx, cy, ray, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.9; ctx.strokeStyle = c.couleur; ctx.lineWidth = 2; ctx.setLineDash(c.prive ? [5, 4] : []); ctx.stroke();
    ctx.restore();
    etiquette(ctx, `${c.nom ? `${c.nom} · ` : ''}${String(c.metres).replace('.', ',')} m${c.prive ? ' · 🔒' : ''}`, cx, Math.max(Math.max(16, t * 0.42) + 2, cy - ray - 2), t);
  }

  // Zone de déplacement (sous les jetons)
  // bleu : case normale ; jaune : terrain difficile ou eau (déplacement ×2)
  if (extra.zone) {
    ctx.save();
    for (const k of extra.zone.keys()) {
      const [x, y] = k.split(',').map(Number); const c = carte.cases[y][x];
      ctx.fillStyle = (extra.double ? extra.double(c) : c.difficile || c.eau) ? 'rgba(255, 200, 40, 0.42)' : 'rgba(80, 140, 255, 0.30)';
      ctx.fillRect(x * t + 1, y * t + 1, t - 2, t - 2);
    }
    ctx.restore();
  }
  // Fil d'Ariane : le trajet déjà fait pendant ce tour (case de départ → position actuelle)
  if (extra.chemin?.length > 1) {
    const pts = extra.chemin.map((p) => [p.x * t + t / 2, p.y * t + t / 2]);
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(10, 18, 38, 0.55)'; ctx.lineWidth = Math.max(4, t / 5);
    ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
    ctx.strokeStyle = '#f5d27a'; ctx.lineWidth = Math.max(2, t / 10); ctx.setLineDash([Math.max(4, t / 4), Math.max(3, t / 6)]);
    ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
    ctx.setLineDash([]); ctx.fillStyle = '#f5d27a'; ctx.strokeStyle = '#0a1226'; ctx.lineWidth = 1.5;
    for (const [x, y] of pts.slice(0, -1)) { ctx.beginPath(); ctx.arc(x, y, Math.max(2.5, t / 9), 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    ctx.restore();
  }

  // Jetons
  for (const j of jetons) {
    const cx = j.x * t + t / 2; const cy = j.y * t + t / 2; const rayon = t * 0.42;
    ctx.save();
    if (j.ko || j.cache) ctx.globalAlpha = 0.45;
    ctx.beginPath(); ctx.arc(cx, cy, rayon, 0, Math.PI * 2); ctx.closePath();
    ctx.fillStyle = (COULEURS_CAMPS[j.camp] || COULEURS_CAMPS.ennemis)[0]; ctx.fill();
    const im = j.img && image(j.img);
    if (im) { ctx.save(); ctx.clip(); const s = rayon * 2; const ratio = im.naturalWidth / im.naturalHeight; ctx.drawImage(im, cx - (s * Math.max(1, ratio)) / 2, cy - rayon, s * Math.max(1, ratio), s / Math.min(1, ratio)); ctx.restore(); }
    else { ctx.fillStyle = '#222'; ctx.font = `700 ${Math.round(t * 0.38)}px Inter, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(j.lettre || '?', cx, cy + 1); }
    ctx.lineWidth = j.actif ? Math.max(3, t / 9) : Math.max(2, t / 16);
    ctx.strokeStyle = j.actif ? '#e5b862' : (COULEURS_CAMPS[j.camp] || COULEURS_CAMPS.ennemis)[1];
    if (j.cache) ctx.setLineDash([4, 3]); // invisible pour les joueurs (vue du MD)
    ctx.beginPath(); ctx.arc(cx, cy, rayon, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    if (j.sel) { ctx.setLineDash([4, 3]); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, rayon + 4, 0, Math.PI * 2); ctx.stroke(); }
    if (j.ko) { ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx - rayon * 0.6, cy - rayon * 0.6); ctx.lineTo(cx + rayon * 0.6, cy + rayon * 0.6); ctx.moveTo(cx + rayon * 0.6, cy - rayon * 0.6); ctx.lineTo(cx - rayon * 0.6, cy + rayon * 0.6); ctx.stroke(); }
    if (j.etats?.length) iconesEtats(ctx, j.etats, cx, cy, rayon, t);
    const marques = [j.cache && '👻'].filter(Boolean);
    if (marques.length) pastilles(ctx, marques, cx, cy, rayon, t, -1);
    const hj = carte.cases[j.y]?.[j.x]?.h;
    if (hj || j.vol) { // hauteur du combattant : relief de sa case, altitude s'il vole
      const txt = [j.vol && `🕊${Math.max(1, Number(j.alt) || 1) * METRES_PAR_NIVEAU} m`, hj && `${hj > 0 ? '▲' : '▼'}${Math.abs(hj) * METRES_PAR_NIVEAU} m`].filter(Boolean).join(' ');
      ctx.save(); ctx.globalAlpha = 1; ctx.font = `700 ${Math.max(9, Math.round(t * 0.24))}px Inter, sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
      const l = ctx.measureText(txt).width + 6; const hx = cx - rayon - 2; const hy = cy + rayon + 4; const hh = Math.max(11, t * 0.3);
      const clair = j.vol || hj > 0;
      ctx.fillStyle = j.vol ? '#dff1fb' : clair ? '#f5e6b8' : '#3a2a1a'; ctx.fillRect(hx, hy - hh, l, hh);
      ctx.fillStyle = clair ? '#3a2a1a' : '#f5e6b8'; ctx.fillText(txt, hx + 3, hy - 1); ctx.restore();
    }
    if (j.num) { ctx.fillStyle = '#111'; ctx.font = `700 ${Math.round(t * 0.26)}px Inter, sans-serif`; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.strokeText(j.num, cx + rayon + 2, cy + rayon + 3); ctx.fillText(j.num, cx + rayon + 2, cy + rayon + 3); }
    ctx.restore();
  }
  // Présences devinées : un Gardien a heurté quelque chose d'invisible sur cette case (jusqu'à la fin du round)
  for (const p of extra.traces || []) {
    const px = p.x * t + t / 2; const py = p.y * t + t / 2;
    ctx.save(); ctx.globalAlpha = 0.9; ctx.setLineDash([3, 3]); ctx.strokeStyle = '#5a4fcf'; ctx.lineWidth = 2;
    ctx.fillStyle = 'rgba(120,110,230,0.25)'; ctx.beginPath(); ctx.arc(px, py, t * 0.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.setLineDash([]); ctx.fillStyle = '#2a2470'; ctx.font = `700 ${Math.round(t * 0.42)}px Inter, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('?', px, py + 1); ctx.restore();
  }
  // Portée de déplacement : seules les cases atteignables sont colorées ; rappel au-dessus de la case de départ
  if (extra.depart && extra.rayon != null) {
    const cx = extra.depart.x * t + t / 2; const cy = extra.depart.y * t;
    const m = (v) => `${String(Math.round(v * 10) / 10).replace('.', ',')} m`;
    const texte = extra.reste != null ? `reste ${m(extra.reste)} sur ${m(extra.total)}` : `${enMetres(extra.rayon)} (${extra.rayon} cases)`;
    etiquette(ctx, `${extra.titre ? `${extra.titre} · ` : ''}${texte}`, cx, cy > t ? cy - 2 : cy + t + Math.max(18, t * 0.45), t);
  }

  // Règle de mesure
  if (extra.mesure?.a && extra.mesure?.b) {
    const { a, b } = extra.mesure;
    const ax = a.x * t + t / 2; const ay = a.y * t + t / 2; const bx = b.x * t + t / 2; const by = b.y * t + t / 2;
    ctx.save(); ctx.strokeStyle = '#e5b862'; ctx.lineWidth = 3; ctx.setLineDash([6, 4]);
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]);
    for (const [x, y] of [[ax, ay], [bx, by]]) { ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fillStyle = '#e5b862'; ctx.fill(); }
    const d = distanceCases(a, b);
    // Hauteurs : relief de la case, plus l'altitude d'un jeton en vol qui s'y trouve
    const haut = (p) => (carte.cases[p.y]?.[p.x]?.h || 0) * METRES_PAR_NIVEAU + ((j) => (j?.vol ? Math.max(1, Number(j.alt) || 1) * METRES_PAR_NIVEAU : 0))(jetons.find((j) => j.x === p.x && j.y === p.y));
    const d3 = distance3D(a, b, haut(a), haut(b));
    const m = (v) => `${String(Math.round(v * 10) / 10).replace('.', ',')} m`;
    const deuxJetons = jetons.some((j) => j.x === a.x && j.y === a.y) && jetons.some((j) => j.x === b.x && j.y === b.y) && d > 0;
    const allonge = deuxJetons && d3.horizontal <= METRES_PAR_CASE && d3.metres > METRES_PAR_CASE ? ' · hors d\'allonge (1,5 m)' : '';
    etiquette(ctx, d3.vertical ? `${m(d3.metres)} (↔ ${m(d3.horizontal)} · ↕ ${m(d3.vertical)})${allonge}` : `${enMetres(d)} · ${d} case${d > 1 ? 's' : ''}`, (ax + bx) / 2, (ay + by) / 2 - 8, t);
    ctx.restore();
  }

  // Rappel de l'échelle : 9 m = 6 cases
  const n = Math.round(VITESSE_MOYENNE / METRES_PAR_CASE);
  const x0 = 10; const y0 = carte.h * t - 14;
  const legende = `1 case = ${String(METRES_PAR_CASE).replace('.', ',')} m · ${VITESSE_MOYENNE} m = ${n} cases`;
  ctx.save(); ctx.font = `600 ${Math.max(10, Math.round(t * 0.3))}px Inter, sans-serif`;
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(x0 - 6, y0 - 26, Math.max(n * t, ctx.measureText(legende).width) + 12, 34);
  ctx.fillStyle = '#222'; ctx.strokeStyle = '#222'; ctx.lineWidth = 2;
  for (let i = 0; i < n; i++) { if (i % 2 === 0) ctx.fillRect(x0 + i * t, y0 - 4, t, 6); }
  ctx.strokeRect(x0, y0 - 4, n * t, 6);
  ctx.textBaseline = 'bottom'; ctx.textAlign = 'left';
  ctx.fillText(legende, x0, y0 - 8);
  ctx.restore();
  return t;
}

// États du combattant (à terre, empoisonné…) : petites pastilles au-dessus du jeton
export const ICONES_ETATS = {
  'À terre': '🛌', Agrippé: '✊', Assourdi: '🔇', Aveuglé: '🙈', Charmé: '💘', Effrayé: '😱', Empoisonné: '🤢', Entravé: '⛓',
  'Étourdi': '💫', "Incapable d'agir": '⛔', Inconscient: '💤', Invisible: '👻', Paralysé: '🧊', 'Pétrifié': '🗿', Concentration: '🎯',
};
function iconesEtats(ctx, etats, cx, cy, rayon, t) { pastilles(ctx, etats.map((e) => ICONES_ETATS[e] || '❗'), cx, cy, rayon, t, 1); }
// Petites pastilles en haut du jeton : à droite les états, à gauche invisible (MD) et en vol
function pastilles(ctx, l, cx, cy, rayon, t, cote) {
  const vus = l.length > 3 ? [...l.slice(0, 2), `+${l.length - 2}`] : l;
  const s = Math.max(10, Math.round(t * 0.34));
  ctx.save(); ctx.globalAlpha = 1; ctx.font = `${s}px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  vus.forEach((ic, i) => {
    const x = cx + cote * (rayon * 0.9 - i * (s + 1)); const y = cy - rayon * 0.9;
    ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.beginPath(); ctx.arc(x, y, s * 0.62, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#222'; if (ic.startsWith('+')) ctx.font = `700 ${Math.round(s * 0.7)}px Inter, sans-serif`;
    ctx.fillText(ic, x, y + 1);
  });
  ctx.restore();
}

// Éboulis crayonnés d'une case de terrain difficile (déterministes pour la case)
function eboulis(ctx, px, py, t, pal, graine) {
  const r = aleatoire(graine);
  ctx.save();
  ctx.fillStyle = '#7a5a2e'; ctx.globalAlpha = 0.22; ctx.fillRect(px, py, t, t);
  ctx.strokeStyle = pal.encre; ctx.lineWidth = Math.max(1, t / 22);
  for (let i = 0; i < 4; i++) {
    const x = px + t * (0.2 + (i % 2) * 0.5 + (r() - 0.5) * 0.2); const y = py + t * (0.22 + Math.floor(i / 2) * 0.5 + (r() - 0.5) * 0.2);
    const s = t * (0.09 + r() * 0.06);
    ctx.beginPath(); ctx.moveTo(x - s, y + s * 0.6); ctx.lineTo(x - s * 0.2, y - s); ctx.lineTo(x + s, y - s * 0.1); ctx.lineTo(x + s * 0.4, y + s * 0.8); ctx.closePath();
    ctx.globalAlpha = 0.45; ctx.fillStyle = '#e9dcc0'; ctx.fill(); ctx.globalAlpha = 0.8; ctx.stroke();
  }
  ctx.restore();
}

// Relief : pour chaque bord entre deux niveaux, une falaise (trait épais + ombre en contrebas) ou un escalier
function dessinerRelief(ctx, carte, t, pal) {
  const C = carte.cases; const H = (k) => k?.h || 0;
  const bords = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  ctx.save();
  C.forEach((ligne, y) => ligne.forEach((k, x) => {
    if (k.massif) return;
    bords.forEach(([dx, dy]) => {
      const v = C[y + dy]?.[x + dx]; if (!v || v.massif || H(v) >= H(k)) return;
      const d = H(k) - H(v);
      // segment du bord commun (côté de la case haute k)
      const x0 = dx === 1 ? (x + 1) * t : x * t; const y0 = dy === 1 ? (y + 1) * t : y * t;
      const x1 = dy ? x0 + t : x0; const y1 = dx ? y0 + t : y0;
      if (d === 1 && (k.rampe || v.rampe)) { // escalier ou pente : marches dans la case qui porte la rampe
        const r = k.rampe ? { x, y, sens: 1 } : { x: x + dx, y: y + dy, sens: -1 };
        ctx.strokeStyle = pal.encre; ctx.globalAlpha = 0.55; ctx.lineWidth = Math.max(1, t / 20);
        for (let i = 1; i <= 4; i++) {
          const f = (r.sens === 1 ? i : 5 - i) / 5; // les marches descendent vers le bas
          ctx.beginPath();
          if (dx) { const mx = r.x * t + (dx === 1 ? f : 1 - f) * t; ctx.moveTo(mx, r.y * t + t * 0.12); ctx.lineTo(mx, r.y * t + t * 0.88); }
          else { const my = r.y * t + (dy === 1 ? f : 1 - f) * t; ctx.moveTo(r.x * t + t * 0.12, my); ctx.lineTo(r.x * t + t * 0.88, my); }
          ctx.stroke();
        }
        return;
      }
      // ombre portée dans la case basse
      const prof = t * Math.min(0.55, 0.28 * d);
      const gx0 = x0 + (dx === -1 ? -prof : 0); const gy0 = y0 + (dy === -1 ? -prof : 0);
      const g = ctx.createLinearGradient(x0, y0, x0 + dx * prof, y0 + dy * prof);
      g.addColorStop(0, 'rgba(0,0,0,0.45)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 1; ctx.fillStyle = g;
      ctx.fillRect(dx ? gx0 : x0, dy ? gy0 : y0, dx ? prof : t, dy ? prof : t);
      // arête de la falaise
      ctx.strokeStyle = pal.encre; ctx.globalAlpha = 0.85; ctx.lineWidth = Math.max(2, t / (d > 1 ? 7 : 10)); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    });
  }));
  ctx.restore();
  // Hauteur de chaque zone (une étiquette par zone de même niveau)
  const vu = new Set();
  C.forEach((ligne, y) => ligne.forEach((k, x) => {
    if (!H(k) || k.massif || vu.has(`${x},${y}`)) return;
    const pile = [[x, y]]; vu.add(`${x},${y}`); let n = 0;
    while (pile.length) {
      const [a, b] = pile.pop(); n++;
      for (const [dx, dy] of bords) { const v = C[b + dy]?.[a + dx]; const kk = `${a + dx},${b + dy}`; if (v && !v.massif && H(v) === H(k) && !vu.has(kk)) { vu.add(kk); pile.push([a + dx, b + dy]); } }
    }
    if (n < 3) return;
    const txt = `${H(k) > 0 ? '+' : '−'}${Math.abs(H(k)) * METRES_PAR_NIVEAU} m`;
    ctx.save(); ctx.font = `700 ${Math.max(9, Math.round(t * 0.27))}px Inter, sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    const l = ctx.measureText(txt).width + 6;
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(x * t + 2, y * t + 2, l, Math.max(12, t * 0.34));
    ctx.fillStyle = '#3a2a1a'; ctx.fillText(txt, x * t + 5, y * t + 3); ctx.restore();
  }));
}

function etiquette(ctx, texte, x, y, t) {
  ctx.save();
  ctx.font = `700 ${Math.max(11, Math.round(t * 0.32))}px Inter, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
  const l = ctx.measureText(texte).width + 10;
  ctx.fillStyle = 'rgba(10, 18, 38, 0.85)'; ctx.fillRect(x - l / 2, y - Math.max(16, t * 0.42), l, Math.max(16, t * 0.42));
  ctx.fillStyle = '#fff'; ctx.fillText(texte, x, y - 2);
  ctx.restore();
}

// Carte régénérée une seule fois par jeu de paramètres (elle est déterministe : on ne stocke que les paramètres)
const memo = new Map();
export function carteDe(p) {
  const base = `${p.theme}|${p.w}|${p.h}|${p.graine}|${p.n}`;
  if (!memo.has(base)) memo.set(base, genererCarte(p));
  const terrain = p.terrain || []; const niveaux = p.niveaux || {}; const rampes = p.rampes || [];
  if (!terrain.length && !Object.keys(niveaux).length && !rampes.length) return memo.get(base);
  // retouches du MD (terrain difficile, relief, escaliers)
  const cle = `${base}|${terrain.join(';')}|${Object.entries(niveaux).map((e) => e.join('=')).join(';')}|${rampes.join(';')}`;
  if (!memo.has(cle)) memo.set(cle, retoucherCarte(memo.get(base), terrain, niveaux, rampes));
  return memo.get(cle);
}
