// Panneau MD : battle map. Préparée avant le combat (thème, disposition, taille, placement des jetons) ;
// elle est gardée dans le groupe de monstres. Pendant le combat, la carte ne se régénère plus : jetons déplaçables,
// mesure, zones de déplacement, retouches du terrain difficile et du relief.
import { campJeton, couche, coucheTrajet, heurt, hostiles, volApres, caseDeBord, cheminValide, DISPOSITIONS, placer, tailleSuggeree, THEMES, VITESSE_MOYENNE, vitessesDuTexte } from '../carte.js';
import { carteDe } from '../carte-rendu.js';
import { blocCarte, dessinerCartes, sourceCarte } from '../carte-interaction.js';
import { race, statsDe } from '../data.js';
import { actions, changeActions, esc, imgRace, monstre, render, S, toast } from '../ui.js';
import { store } from '../store.js';

let sauver = null; let pvDe = null; let imageDe = null; let majGroupe = null;
export function brancherCarte(e) {
  if (e.sauver) sauver = e.sauver;
  if (e.pv) pvDe = e.pv;
  if (e.image) imageDe = e.image;
  if (e.groupe) majGroupe = e.groupe;
}

export const nouvelleGraine = () => Math.floor(Math.random() * 2 ** 31);
export const reglagesDefaut = () => ({ theme: 'donjon', disposition: 'face', auto: true, w: 28, h: 21, graine: nouvelleGraine() });
// Réglages d'un groupe : les mêmes pour l'aperçu et pour le combat (graine fixe tant qu'on ne demande pas une autre carte)
export const reglagesGroupe = (r) => ({ ...reglagesDefaut(), graine: 1, ...(r?.carte || {}) });

// Taille réelle d'une carte : suggérée selon le nombre de combattants, ou fixée par le MD
const taille = (p, n) => (p.auto !== false ? tailleSuggeree(n) : { w: Math.max(12, Math.min(60, Number(p.w) || 28)), h: Math.max(9, Math.min(45, Number(p.h) || 21)) });
export const parametresCarte = (p, n) => ({ theme: p.theme || 'donjon', disposition: p.disposition || 'face', ...taille(p, n), n, graine: p.graine ?? nouvelleGraine() });

const equipes = (l) => l.map((k) => ({ k: k.k, camp: campJeton(k) }));
// Carte du combat : celle préparée dans le groupe (même graine que l'aperçu), placement selon la disposition
export function creerCarte(combattants, p = reglagesDefaut()) {
  if (p.active === false) return null;
  const carte = parametresCarte(p, combattants.length);
  const pos = placer(carteDe(carte), equipes(combattants), carte.disposition, carte.graine);
  for (const k of combattants) k.pos = pos[k.k] || null;
  return carte;
}
// Nouveau venu (renforts, PNJ) : sur le bord, côté des ennemis (ou des joueurs pour un chat ou un allié)
export function placerArrivant(cb, k) {
  if (!cb.carte || k.pos) return;
  const occupees = cb.combattants.filter((y) => y.pos).map((y) => y.pos);
  k.pos = caseDeBord(carteDe(cb.carte), occupees, ['joueurs', 'allies'].includes(campJeton(k)) ? 3 : 1, cb.carte.graine + occupees.length);
}

// Vitesses d'un combattant : fiche du chat (marche + vol, nage, escalade ajustés par le MD) ou texte du bestiaire
// Monstre : vitesses structurées du bestiaire (fiches harmonisées), sinon lues dans le texte ; 9 m si rien n'est connu
function vitessesMonstre(mid) {
  const m = monstre(mid);
  if (m?.vitesses) return { marche: Number(m.vitesses.marche) || 0, vol: Number(m.vitesses.vol) || 0, nage: Number(m.vitesses.nage) || 0, escalade: Number(m.vitesses.escalade) || 0 };
  const v = vitessesDuTexte(m?.vitesse);
  return { ...v, marche: v.marche || (v.vol || v.nage || v.escalade ? 0 : VITESSE_MOYENNE) };
}
function vitessesDe(j) {
  if (j.catId) { const s = statsDe(S.cats.find((x) => x.id === j.catId) || {}); return { marche: s.vitesse, vol: s.vol, nage: s.nage, escalade: s.escalade }; }
  return vitessesMonstre(j.mid);
}
const numero = (nom) => nom.match(/(\d+)$/)?.[1] || '';
const lettre = (nom) => nom.replace(/\s*\d+$/, '').split(/\s+/).map((m) => m[0]).join('').slice(0, 2).toUpperCase();

// ── Préparation du combat : carte et placement des combattants, avant l'initiative ──
// P = S.prepCombat : { l: combattants, rid, reglages, carte: paramètres de la carte (ou null) }
export function placerPreparation(P) { P.carte = creerCarte(P.l, P.reglages); }
export function cartePreparation(P) {
  const p = P.reglages;
  const n = P.l.length;
  const t = taille(p, n);
  const sel = (k, l, v) => `<select class="mini-select" data-act-change="prepCarte" data-k="${k}" aria-label="${k}">${Object.entries(l).map(([c, nom]) => `<option value="${c}" ${v === c ? 'selected' : ''}>${esc(nom.nom || nom.split(' (')[0])}</option>`).join('')}</select>`;
  return `
    <div class="card mt-6">
      <div class="row gap-4">
        <label class="row gap-4 small pointeur"><input type="checkbox" data-act-change="prepCarte" data-k="active" ${p.active !== false ? 'checked' : ''}> 🗺 Battle map</label>
        ${p.active !== false ? `${sel('theme', THEMES, p.theme || 'donjon')}
        ${sel('disposition', DISPOSITIONS, p.disposition || 'face')}
        <label class="row gap-4 small pointeur"><input type="checkbox" data-act-change="prepCarte" data-k="auto" ${p.auto !== false ? 'checked' : ''}> taille auto (${n} combattant${n > 1 ? 's' : ''})</label>
        ${p.auto === false ? `<input type="number" class="num-in w-64" min="12" max="60" value="${t.w}" data-act-change="prepCarte" data-k="w" aria-label="Largeur en cases"> × <input type="number" class="num-in w-64" min="9" max="45" value="${t.h}" data-act-change="prepCarte" data-k="h" aria-label="Hauteur en cases">` : ''}` : ''}
      </div>
      ${P.carte ? `<div class="mt-5">${blocCarte('prep', '', `<button class="btn sm ghost" data-act="prepReplacer">↺ Replacer</button><button class="btn sm ghost" data-act="prepAutreCarte">🎲 Autre carte</button>`)}</div>
      <p class="muted small m-4-0">Clique sur un jeton puis sur une case pour le placer. Les jetons en pointillés sont invisibles pour les joueurs.</p>`
    : '<p class="muted small m-4-0">Combat sans carte.</p>'}
    </div>`;
}
sourceCarte('prep', () => {
  const P = S.prepCombat; if (!P?.carte) return null;
  return {
    carte: carteDe(P.carte),
    jetons: P.l.filter((k) => k.pos).map((k) => {
      const c = k.type === 'chat' ? S.cats.find((x) => x.id === k.catId) : null;
      return { k: k.k, x: k.pos.x, y: k.pos.y, nom: k.nom, camp: campJeton(k), img: c ? imgRace(race(c.race)) : imageDe(k), lettre: lettre(k.nom), num: numero(k.nom), catId: k.catId, mid: k.mid, cache: !!k.vis?.cache, vol: !!k.vol, alt: k.alt };
    }),
    vitesse: (j) => vitessesDe(j).marche,
    cercle: () => true,
    libre: true,
    deplacer: (k, x, y) => { const z = P.l.find((v) => v.k === k); if (z) z.pos = { x, y }; dessinerCartes(); },
  };
});
// Réglages de la carte : gardés dans le groupe pour la prochaine fois ; le placement repart de la disposition
function reglerPreparation(f) {
  const P = S.prepCombat; if (!P) return;
  f(P.reglages);
  if (P.rid) majGroupe(P.rid, (r) => { r.carte = { ...P.reglages }; });
  placerPreparation(P);
  render();
}

// ── Pendant le combat ──
export function carteCombat(cb) {
  if (!cb.carte) return '<div class="row gap-4 mt-6"><button class="btn sm ghost" data-act="carteAjouter">🗺 Ajouter une battle map</button></div>';
  const c = cb.carte;
  return `
    <details class="acc card mt-6" data-cle="carte-combat" open><summary>🗺 Battle map · ${esc(THEMES[c.theme]?.nom || '')} ${c.w}×${c.h} cases (${Math.round(c.w * 1.5)}×${Math.round(c.h * 1.5)} m)</summary><div>
      ${blocCarte('md', '', '', { terrain: true, partage: true })}
      <div class="row gap-4 mt-5">${c && S.combat.carteVisible === false
        ? '<span class="badge warn">🙈 Masquée aux joueurs</span><button class="btn sm gold" data-act="carteVisible" data-v="1">👁 Montrer la carte aux joueurs</button>'
        : '<span class="badge ok">👁 Visible des joueurs</span><button class="btn sm ghost" data-act="carteVisible" data-v="0">🙈 Masquer</button><span class="muted small">Les joueurs déplacent leur jeton pendant leur tour.</span>'}</div>
    </div></details>`;
}
sourceCarte('md', () => {
  const cb = S.combat; if (!cb?.carte) return null;
  const actif = cb.combattants[cb.tour];
  const vitesses = (j) => vitessesDe(j);
  const vitesse = (j) => vitesses(j).marche;
  return {
    carte: carteDe(cb.carte),
    jetons: cb.combattants.filter((k) => k.pos).map((k) => {
      const c = k.type === 'chat' ? S.cats.find((x) => x.id === k.catId) : null;
      return { k: k.k, x: k.pos.x, y: k.pos.y, nom: k.nom, camp: campJeton(k), img: c ? imgRace(race(c.race)) : imageDe(k),
        actif: cb.combattants[cb.tour]?.k === k.k, ko: pvDe(k).pv <= 0, cache: !!k.vis?.cache, vol: !!k.vol, alt: k.alt, lettre: lettre(k.nom), num: numero(k.nom), catId: k.catId, mid: k.mid, etats: k.etats || [] };
    }),
    combat: String(cb.debut || 0),
    traces: () => tracesDuRound(cb),
    vitesse,
    cercle: () => true,
    // Combattant dont c'est le tour : zone restante et fil d'Ariane ; le MD peut aussi le poser hors de portée
    auto: () => (actif?.pos ? actif.k : null),
    parcours: (j) => (j.k === actif?.k ? { chemin: actif.chemin?.length ? actif.chemin : [actif.depart || actif.pos], vitesses: vitesses(j), ignore: actif.ignoreDifficile, bonus: actif.bonusDep } : null),
    // Compteur du MD : déplacement accordé en plus (par pas de 1,5 m) et terrain difficile ignoré (objet, sort)
    reglagesParcours: () => `<span class="row gap-0 nowrap"><button class="btn sm ghost" data-act="depBonus" data-v="-1.5" aria-label="Retirer 1,5 m" ${actif.bonusDep ? '' : 'disabled'}>−</button><span class="btn sm ghost" aria-hidden="true">1,5 m</span><button class="btn sm ghost" data-act="depBonus" data-v="1.5" aria-label="Accorder 1,5 m">＋</button></span>
      <button class="btn sm ghost ${actif.ignoreDifficile ? 'on' : ''}" data-act="depIgnore" aria-pressed="${!!actif.ignoreDifficile}" title="Objet ou sort : le terrain difficile ne lui coûte rien de plus (tout le combat)">🪶 Ignore terrain difficile</button>`,
    libre: true,
    deplacer: (k, x, y, chemin) => sauver((c) => {
      const z = c.combattants.find((v) => v.k === k); if (!z) return;
      z.pos = { x, y };
      if (chemin) { z.chemin = chemin; z.depart = chemin[0]; z.vol = volApres(chemin, z.vol); }
    }),
    // Terrain difficile retouché à la main : liste des cases inversées par rapport à la carte générée
    // Relief retouché : niveau imposé à une case, ou escalier ajouté/enlevé
    relief: (x, y, v) => sauver((c) => {
      const p = `${x},${y}`;
      if (v === 'rampe') { const l = new Set(c.carte.rampes || []); if (l.has(p)) l.delete(p); else l.add(p); c.carte.rampes = [...l]; }
      else c.carte.niveaux = { ...(c.carte.niveaux || {}), [p]: v };
    }),
    peindre: (x, y) => sauver((c) => { const l = new Set(c.carte.terrain || []); const p = `${x},${y}`; if (l.has(p)) l.delete(p); else l.add(p); c.carte.terrain = [...l]; }),
  };
});

Object.assign(actions, {
  carteAjouter() { sauver((cb) => { cb.carte = creerCarte(cb.combattants, reglagesDefaut()); }); },
  prepReplacer() {
    const P = S.prepCombat; if (!P?.carte) return;
    const pos = placer(carteDe(P.carte), equipes(P.l), P.carte.disposition, nouvelleGraine());
    for (const k of P.l) k.pos = pos[k.k] || null;
    render();
  },
  prepAutreCarte() { reglerPreparation((p) => { p.graine = nouvelleGraine(); }); },
  depBonus(t) { sauver((cb) => { const k = cb.combattants[cb.tour]; if (k) k.bonusDep = Math.max(0, (k.bonusDep || 0) + Number(t.dataset.v)); }); },
  depIgnore() { sauver((cb) => { const k = cb.combattants[cb.tour]; if (k) k.ignoreDifficile = !k.ignoreDifficile; }); },
  carteVisible(t) { sauver((cb) => { cb.carteVisible = t.dataset.v === '1'; }); },
});
Object.assign(changeActions, {
  prepCarte(el) {
    const k = el.dataset.k;
    const v = el.type === 'checkbox' ? el.checked : ['w', 'h'].includes(k) ? Number(el.value) : el.value;
    reglerPreparation((p) => { p[k] = v; });
  },
});

// Demandes des joueurs (collection « deplacements », un document par chat) : trajet du tour et fin du tour.
// Appliquées seulement pendant le tour de ce chat, si le trajet part de sa case de début de tour et tient dans sa vitesse.
// Traces « ❓ présence » laissées par une collision avec un invisible : elles durent jusqu'à la fin du round
export const tracesDuRound = (cb) => (cb?.traces || []).filter((x) => x.round === cb.round);

export function ecouterDeplacements() {
  return store.watchCol('deplacements', null, (docs) => {
    const cb = S.combat; if (!cb?.actif) return;
    for (const d of docs) {
      const k = cb.combattants.find((v) => v.type === 'chat' && v.catId === d.id);
      // Demande faite pendant CE tour de ce chat (début du combat, round, combattant), pas encore traitée
      if (!k || cb.combattants[cb.tour]?.k !== k.k || d.tour !== `${cb.debut || 0}:${cb.round}:${k.k}` || d.t <= (k.depT || 0)) continue;
      let chemin = null; let heurte = null;
      if (cb.carte && Array.isArray(d.chemin) && d.chemin.length) {
        const c = S.cats.find((x) => x.id === k.catId);
        const depart = k.chemin?.[0] || k.depart || k.pos;
        // Seuls comptent ceux de la même couche que le trajet (sol, ou même altitude en vol)
        const niveau = coucheTrajet(k, d.chemin);
        const ici = (v) => v.k !== k.k && v.pos && couche(v) === niveau;
        const autres = cb.combattants.filter((v) => ici(v) && !v.vis?.cache).map((v) => v.pos);
        const st = statsDe(c || {});
        const bloquants = cb.combattants.filter((v) => ici(v) && campJeton(v) === 'ennemis' && !v.vis?.cache && pvDe(v).pv > 0).map((v) => v.pos); // ennemis valides
        // Hostiles invisibles pour les joueurs : le trajet s'arrête juste avant (le joueur ne pouvait pas les voir)
        const presences = cb.combattants.filter((v) => ici(v) && v.vis?.cache && hostiles(campJeton(v), 'joueurs') && pvDe(v).pv > 0);
        let trajet = d.chemin;
        const i = heurt(trajet, presences.map((v) => v.pos));
        if (i > 0) {
          heurte = { qui: presences.find((v) => v.pos.x === trajet[i].x && v.pos.y === trajet[i].y), x: trajet[i].x, y: trajet[i].y };
          trajet = trajet.slice(0, i);
          while (trajet.length > 1 && autres.some((p) => p.x === trajet.at(-1).x && p.y === trajet.at(-1).y)) trajet = trajet.slice(0, -1);
        }
        const o = { ignore: !!k.ignoreDifficile, bonus: k.bonusDep || 0, bloquants };
        const ok = depart && trajet[0].x === depart.x && trajet[0].y === depart.y
          && cheminValide(carteDe(cb.carte), trajet, { marche: st.vitesse, vol: st.vol, nage: st.nage, escalade: st.escalade }, autres, o);
        if (ok) chemin = trajet.map((p) => (p.m && p.m !== 'marche' ? { x: p.x, y: p.y, m: p.m } : { x: p.x, y: p.y }));
        else if (!d.fin) { sauver((x) => { const z = x.combattants.find((v) => v.k === k.k); if (z) z.depT = d.t; }); continue; }
      }
      sauver((x) => {
        const z = x.combattants.find((v) => v.k === k.k); if (!z) return;
        z.depT = d.t;
        if (chemin) { z.chemin = chemin; z.pos = { x: chemin.at(-1).x, y: chemin.at(-1).y }; z.vol = volApres(chemin, z.vol); }
        if (heurte && chemin) x.traces = [...tracesDuRound(x), { x: heurte.x, y: heurte.y, round: x.round, catId: k.catId, t: Date.now() }];
      });
      if (heurte && chemin) toast(`👻 ${k.nom} heurte ${heurte.qui?.nom || 'une présence'} (invisible pour les joueurs) : trajet arrêté juste avant.`);
      if (d.fin) { toast(`${k.nom} termine son tour.`); actions.combatNext(); }
    }
  }, (e) => console.warn(e));
}
