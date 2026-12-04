// Panneau MD : battle map. Préparée dans chaque groupe de monstres (thème, disposition, taille, aperçu) ;
// la carte de l'aperçu est celle du combat. Pendant le combat : jetons déplaçables, mesure, zones de déplacement.
import { caseDeBord, DISPOSITIONS, placer, tailleSuggeree, THEMES, VITESSE_MOYENNE } from '../carte.js';
import { carteDe } from '../carte-rendu.js';
import { blocCarte, sourceCarte } from '../carte-interaction.js';
import { race, statsDe } from '../data.js';
import { actions, changeActions, esc, imgRace, monstre, S } from '../ui.js';

let sauver = null; let pvDe = null; let imageDe = null; let majGroupe = null; let joueursActifs = () => [];
export function brancherCarte(e) {
  if (e.sauver) sauver = e.sauver;
  if (e.pv) pvDe = e.pv;
  if (e.image) imageDe = e.image;
  if (e.groupe) majGroupe = e.groupe;
  if (e.joueurs) joueursActifs = e.joueurs;
}

export const nouvelleGraine = () => Math.floor(Math.random() * 2 ** 31);
export const reglagesDefaut = () => ({ theme: 'donjon', disposition: 'face', auto: true, w: 28, h: 21, graine: nouvelleGraine() });
// Réglages d'un groupe : les mêmes pour l'aperçu et pour le combat (graine fixe tant qu'on ne demande pas une autre carte)
export const reglagesGroupe = (r) => ({ ...reglagesDefaut(), graine: 1, ...(r?.carte || {}) });

// Taille réelle d'une carte : suggérée selon le nombre de combattants, ou fixée par le MD
const taille = (p, n) => (p.auto !== false ? tailleSuggeree(n) : { w: Math.max(12, Math.min(60, Number(p.w) || 28)), h: Math.max(9, Math.min(45, Number(p.h) || 21)) });
export const parametresCarte = (p, n) => ({ theme: p.theme || 'donjon', disposition: p.disposition || 'face', ...taille(p, n), n, graine: p.graine ?? nouvelleGraine() });

const equipes = (l) => l.map((k) => ({ k: k.k, camp: k.type === 'chat' ? 'joueurs' : 'ennemis' }));
// Carte du combat : celle préparée dans le groupe (même graine que l'aperçu), placement selon la disposition
export function creerCarte(combattants, p = reglagesDefaut()) {
  if (p.active === false) return null;
  const carte = parametresCarte(p, combattants.length);
  const pos = placer(carteDe(carte), equipes(combattants), carte.disposition, carte.graine);
  for (const k of combattants) k.pos = pos[k.k] || null;
  return carte;
}
// Nouveau venu (renforts, PNJ) : sur le bord, côté des ennemis (ou des joueurs pour un chat)
export function placerArrivant(cb, k) {
  if (!cb.carte || k.pos) return;
  const occupees = cb.combattants.filter((y) => y.pos).map((y) => y.pos);
  k.pos = caseDeBord(carteDe(cb.carte), occupees, k.type === 'chat' ? 3 : 1, cb.carte.graine + occupees.length);
}

// Vitesse d'un monstre lue dans sa fiche (« 6 m, escalade 6 m » → 6), sinon 9 m
const vitesseMonstre = (mid) => Number(String(monstre(mid)?.vitesse || '').replace(',', '.').match(/[\d.]+/)?.[0]) || VITESSE_MOYENNE;
const numero = (nom) => nom.match(/(\d+)$/)?.[1] || '';
const lettre = (nom) => nom.replace(/\s*\d+$/, '').split(/\s+/).map((m) => m[0]).join('').slice(0, 2).toUpperCase();

// ── Dans un groupe de monstres : réglages et aperçu ──
function combattantsApercu(r) {
  const l = joueursActifs().map((c) => ({ k: `c-${c.id}`, type: 'chat', catId: c.id, nom: c.nom || '?' }));
  for (const x of r.monstres || []) {
    const n = Number(x.nombre) || 1;
    for (let i = 1; i <= n; i++) l.push({ k: `m-${x.mid}-${i}-${l.length}`, type: 'monstre', mid: x.mid, nom: n > 1 ? `${x.nom} ${i}` : x.nom });
  }
  return l;
}
export function carteGroupe(r) {
  const p = r.carte || {};
  const n = combattantsApercu(r).length;
  const t = taille(p, n);
  const sel = (k, l, v) => `<select class="mini-select" data-act-change="renCarte" data-e="${r.id}" data-k="${k}" aria-label="${k}">${Object.entries(l).map(([c, nom]) => `<option value="${c}" ${v === c ? 'selected' : ''}>${esc(nom.nom || nom.split(' (')[0])}</option>`).join('')}</select>`;
  return `
    <details class="acc" data-cle="carte-g-${r.id}"><summary>🗺 Battle map · ${esc(THEMES[p.theme || 'donjon'].nom)}, ${t.w}×${t.h} cases (${Math.round(t.w * 1.5)}×${Math.round(t.h * 1.5)} m)</summary><div>
      <div class="row gap-4">
        ${sel('theme', THEMES, p.theme || 'donjon')}
        ${sel('disposition', DISPOSITIONS, p.disposition || 'face')}
        <label class="row gap-4 small pointeur"><input type="checkbox" data-act-change="renCarte" data-e="${r.id}" data-k="auto" ${p.auto !== false ? 'checked' : ''}> taille auto (${n} combattant${n > 1 ? 's' : ''})</label>
        ${p.auto === false ? `<input type="number" class="num-in w-64" min="12" max="60" value="${t.w}" data-act-change="renCarte" data-e="${r.id}" data-k="w" aria-label="Largeur en cases"> × <input type="number" class="num-in w-64" min="9" max="45" value="${t.h}" data-act-change="renCarte" data-e="${r.id}" data-k="h" aria-label="Hauteur en cases">` : ''}
      </div>
      <div class="mt-5">${blocCarte('groupe', r.id, `<button class="btn sm ghost" data-act="renCarteNouvelle" data-e="${r.id}">🎲 Autre carte</button>`)}</div>
      <p class="muted small m-4-0">C'est cette carte qui servira au lancement du combat (joueurs de la table actuelle).</p>
    </div></details>`;
}
sourceCarte('groupe', (cv) => {
  const r = S.rencontres.find((x) => x.id === cv.dataset.e); if (!r) return null;
  const l = combattantsApercu(r);
  const carte = carteDe(parametresCarte(reglagesGroupe(r), l.length));
  const pos = placer(carte, equipes(l), carte.disposition, carte.graine);
  return {
    carte,
    jetons: l.filter((k) => pos[k.k]).map((k) => {
      const c = k.catId && S.cats.find((x) => x.id === k.catId);
      return { k: k.k, ...pos[k.k], nom: k.nom, camp: k.type === 'chat' ? 'joueurs' : 'ennemis', img: c ? imgRace(race(c.race)) : imageDe({ mid: k.mid }), lettre: lettre(k.nom), num: numero(k.nom), catId: k.catId, mid: k.mid };
    }),
    vitesse: (j) => (j.catId ? statsDe(S.cats.find((x) => x.id === j.catId)).vitesse : vitesseMonstre(j.mid)),
    cercle: () => true,
  };
});

// ── Pendant le combat ──
export function carteCombat(cb) {
  if (!cb.carte) return '<div class="row gap-4 mt-6"><button class="btn sm ghost" data-act="carteAjouter">🗺 Ajouter une battle map</button></div>';
  const c = cb.carte;
  return `
    <details class="acc card mt-6" data-cle="carte-combat" open><summary>🗺 Battle map · ${esc(THEMES[c.theme]?.nom || '')} ${c.w}×${c.h} cases (${Math.round(c.w * 1.5)}×${Math.round(c.h * 1.5)} m)</summary><div>
      ${blocCarte('md', '', `
        <select class="mini-select" data-act-change="carteTheme" aria-label="Thème">${Object.entries(THEMES).map(([k, v]) => `<option value="${k}" ${c.theme === k ? 'selected' : ''}>${v.nom}</option>`).join('')}</select>
        <select class="mini-select" data-act-change="carteDispo" aria-label="Disposition">${Object.entries(DISPOSITIONS).map(([k, v]) => `<option value="${k}" ${c.disposition === k ? 'selected' : ''}>${esc(v.split(' (')[0])}</option>`).join('')}</select>
        <button class="btn sm ghost" data-act="carteNouvelle">🎲 Nouvelle carte</button>
        <button class="btn sm ghost" data-act="carteReplacer">↺ Replacer</button>
        <button class="btn sm ghost" data-act="carteRetirer">✕ Retirer</button>`)}
    </div></details>`;
}
sourceCarte('md', () => {
  const cb = S.combat; if (!cb?.carte) return null;
  return {
    carte: carteDe(cb.carte),
    jetons: cb.combattants.filter((k) => k.pos).map((k) => {
      const c = k.type === 'chat' ? S.cats.find((x) => x.id === k.catId) : null;
      return { k: k.k, x: k.pos.x, y: k.pos.y, nom: k.nom, camp: k.type === 'chat' ? 'joueurs' : 'ennemis', img: c ? imgRace(race(c.race)) : imageDe(k),
        actif: cb.combattants[cb.tour]?.k === k.k, ko: pvDe(k).pv <= 0, lettre: lettre(k.nom), num: numero(k.nom), catId: k.catId, mid: k.mid };
    }),
    vitesse: (j) => (j.catId ? statsDe(S.cats.find((x) => x.id === j.catId) || {}).vitesse : vitesseMonstre(j.mid)),
    cercle: () => true,
    deplacer: (k, x, y) => sauver((c) => { const z = c.combattants.find((v) => v.k === k); if (z) z.pos = { x, y }; }),
  };
});

const replacer = (cb, graine) => { const pos = placer(carteDe(cb.carte), equipes(cb.combattants), cb.carte.disposition, graine); for (const k of cb.combattants) k.pos = pos[k.k] || null; };
Object.assign(actions, {
  carteAjouter() { sauver((cb) => { cb.carte = creerCarte(cb.combattants, reglagesDefaut()); }); },
  carteNouvelle() { const c = S.combat.carte; sauver((cb) => { cb.carte = creerCarte(cb.combattants, { ...c, auto: false, graine: nouvelleGraine() }); }); },
  carteReplacer() { sauver((cb) => replacer(cb, nouvelleGraine())); },
  carteRetirer() { sauver((cb) => { cb.carte = null; for (const k of cb.combattants) delete k.pos; }); },
  renCarteNouvelle(t) { majGroupe(t.dataset.e, (r) => { r.carte = { ...reglagesGroupe(r), graine: nouvelleGraine() }; }); },
});
Object.assign(changeActions, {
  carteTheme(el) { const c = S.combat.carte; sauver((cb) => { cb.carte = creerCarte(cb.combattants, { ...c, auto: false, theme: el.value, graine: nouvelleGraine() }); }); },
  carteDispo(el) { sauver((cb) => { cb.carte.disposition = el.value; replacer(cb, cb.carte.graine); }); },
  renCarte(el) {
    const k = el.dataset.k;
    const v = el.type === 'checkbox' ? el.checked : ['w', 'h'].includes(k) ? Number(el.value) : el.value;
    majGroupe(el.dataset.e, (r) => { r.carte = { ...reglagesGroupe(r), [k]: v }; });
  },
});
