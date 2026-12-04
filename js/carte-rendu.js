// Battle map : dessin sur canvas. Les tuiles (noir sur blanc) sont teintées selon le thème, puis un grain
// de papier et un vignettage donnent l'ambiance (« shader » en 2D). Une case = 1,5 m.
import { aleatoire, distanceCases, enMetres, genererCarte, METRES_PAR_CASE, THEMES, VITESSE_MOYENNE } from './carte.js';

export const PALETTES = {
  donjon: { chemin: '#ddd3bf', fond: '#cdc3ae', clair: '#e3dbca', encre: '#2a2330', plein: '#3b3442', eau: '#8fa7b5' },
  grotte: { chemin: '#cbb896', fond: '#b8a284', clair: '#cdbb9e', encre: '#2b1f16', plein: '#46382b', eau: '#7d9aa8' },
  foret: { chemin: '#d8cc98', fond: '#9cb67a', clair: '#cbdca9', encre: '#1f321e', plein: '#2e4a2b', eau: '#7fa8c2' },
  ville: { chemin: '#d9d2c4', fond: '#c8c1b4', clair: '#e5ded1', encre: '#2a2a33', plein: '#7a5f4b', eau: '#86a6bd' },
};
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
 * jetons : [{ k, x, y, img, camp: 'joueurs'|'ennemis', actif, ko, sel, lettre }]
 * Renvoie la taille d'une case en pixels (pour convertir un clic en case).
 */
// extra : { zone: Map « x,y » → cases (déplacement), depart: {x,y}, rayon: cases, mesure: { a, b } }
export function dessinerCarte(canvas, carte, jetons = [], redessiner = null, extra = {}) {
  aRedessiner = redessiner;
  const pal = PALETTES[carte.theme] || PALETTES.donjon;
  const largeur = canvas.parentElement?.clientWidth || 640;
  const t = Math.max(14, Math.floor(largeur / carte.w));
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
  // 2. Sentiers : un tracé continu et lissé
  for (const l of carte.sentiers || []) sentier(ctx, l, t, pal);
  // 3. Décors (arbres, mobilier…)
  carte.cases.forEach((ligne, y) => ligne.forEach((k, x) => {
    for (const c of k.couches) if (!SOLS.has(c.t)) dessinerTuile(ctx, teinte(c.t, pal.encre, pal.clair), x * t, y * t, t, c.r);
  }));
  // 4. Contour crayonné entre le sol et le terrain massif, portes comprises
  contour(ctx, carte, t, pal);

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

  // Zone de déplacement (sous les jetons)
  if (extra.zone) {
    ctx.save(); ctx.fillStyle = 'rgba(80, 140, 255, 0.28)'; ctx.strokeStyle = 'rgba(80, 140, 255, 0.55)'; ctx.lineWidth = 1;
    for (const k of extra.zone.keys()) { const [x, y] = k.split(',').map(Number); ctx.fillRect(x * t + 1, y * t + 1, t - 2, t - 2); }
    ctx.restore();
  }

  // Jetons
  for (const j of jetons) {
    const cx = j.x * t + t / 2; const cy = j.y * t + t / 2; const rayon = t * 0.42;
    ctx.save();
    if (j.ko) ctx.globalAlpha = 0.45;
    ctx.beginPath(); ctx.arc(cx, cy, rayon, 0, Math.PI * 2); ctx.closePath();
    ctx.fillStyle = j.camp === 'joueurs' ? '#dfe8ff' : '#f4dede'; ctx.fill();
    const im = j.img && image(j.img);
    if (im) { ctx.save(); ctx.clip(); const s = rayon * 2; const ratio = im.naturalWidth / im.naturalHeight; ctx.drawImage(im, cx - (s * Math.max(1, ratio)) / 2, cy - rayon, s * Math.max(1, ratio), s / Math.min(1, ratio)); ctx.restore(); }
    else { ctx.fillStyle = '#222'; ctx.font = `700 ${Math.round(t * 0.38)}px Inter, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(j.lettre || '?', cx, cy + 1); }
    ctx.lineWidth = j.actif ? Math.max(3, t / 9) : Math.max(2, t / 16);
    ctx.strokeStyle = j.actif ? '#e5b862' : j.camp === 'joueurs' ? '#3f6fe0' : '#c0392b';
    ctx.beginPath(); ctx.arc(cx, cy, rayon, 0, Math.PI * 2); ctx.stroke();
    if (j.sel) { ctx.setLineDash([4, 3]); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, rayon + 4, 0, Math.PI * 2); ctx.stroke(); }
    if (j.ko) { ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx - rayon * 0.6, cy - rayon * 0.6); ctx.lineTo(cx + rayon * 0.6, cy + rayon * 0.6); ctx.moveTo(cx + rayon * 0.6, cy - rayon * 0.6); ctx.lineTo(cx - rayon * 0.6, cy + rayon * 0.6); ctx.stroke(); }
    if (j.num) { ctx.fillStyle = '#111'; ctx.font = `700 ${Math.round(t * 0.26)}px Inter, sans-serif`; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.strokeText(j.num, cx + rayon + 2, cy + rayon + 3); ctx.fillText(j.num, cx + rayon + 2, cy + rayon + 3); }
    ctx.restore();
  }
  // Cercle de déplacement : la portée à vol d'oiseau, autour de la zone réellement atteignable
  if (extra.depart && extra.rayon) {
    const cx = extra.depart.x * t + t / 2; const cy = extra.depart.y * t + t / 2;
    ctx.save(); ctx.setLineDash([8, 5]); ctx.strokeStyle = '#3f6fe0'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(cx, cy, (extra.rayon + 0.5) * t, 0, Math.PI * 2); ctx.stroke();
    // au-dessus du cercle, ou en dessous si le haut de la carte est trop près
    const haut = cy - (extra.rayon + 0.5) * t - 4;
    etiquette(ctx, `${extra.titre ? `${extra.titre} · ` : ''}${enMetres(extra.rayon)} (${extra.rayon} cases)`, cx, haut > t ? haut : cy + (extra.rayon + 0.5) * t + Math.max(20, t * 0.5), t);
    ctx.restore();
  }

  // Règle de mesure
  if (extra.mesure?.a && extra.mesure?.b) {
    const { a, b } = extra.mesure;
    const ax = a.x * t + t / 2; const ay = a.y * t + t / 2; const bx = b.x * t + t / 2; const by = b.y * t + t / 2;
    ctx.save(); ctx.strokeStyle = '#e5b862'; ctx.lineWidth = 3; ctx.setLineDash([6, 4]);
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]);
    for (const [x, y] of [[ax, ay], [bx, by]]) { ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fillStyle = '#e5b862'; ctx.fill(); }
    const d = distanceCases(a, b);
    etiquette(ctx, `${enMetres(d)} · ${d} case${d > 1 ? 's' : ''}`, (ax + bx) / 2, (ay + by) / 2 - 8, t);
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
  const cle = `${p.theme}|${p.w}|${p.h}|${p.graine}|${p.n}`;
  if (!memo.has(cle)) memo.set(cle, genererCarte(p));
  return memo.get(cle);
}
