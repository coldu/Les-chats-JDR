// Données de jeu (générées depuis le vault par outils/sync-vault.py : ne pas les modifier à la main).
// Chargées APRÈS la connexion par chargerDonnees(base) : en ligne, elles sont sous un chemin secret
// (contenu/<clé>/, voir outils/contenu.py) que seules les personnes connectées peuvent lire ;
// en démo locale, base = '' (dossier data/). Les exports ci-dessous sont remplis à ce moment-là.
export let BASE = ''; // dossier du contenu sous licence (données et images)
export let DONS;
export let MANIFESTATIONS;
export let MANOEUVRES;
export let SORTS;
export let OBJETS;
export let ETATS_RESUMES;
export let CARACS;
export let COMPETENCES;
export let RACES;
export let SOCLE;
export let ORIGINES;
export let RACES_PAR_ORIGINE;
export let CLASSES;
export let SOURCES;
export let SOUS_CLASSES;
export let CARAC_SORTS_CLASSE;
export let SAUVEGARDES_CLASSE;
export let COUT_POINTS;
export let BUDGET_POINTS;
export let TYPES_DEGATS;
export let TYPES_ARMURE;
export let PRESETS_RESSOURCES;
export let ETATS;
export let TABLE_FP;
export let NIVEAUX_XP;
let MAGIE = {};
export let COUT_PM = {};
let chargees = false;
export const donneesChargees = () => chargees;

export async function chargerDonnees(base = '') {
  const charger = (f) => fetch(`${base}data/${f}.json`, { cache: 'no-cache' })
    .then((r) => { if (!r.ok) throw new Error(`data/${f}.json : ${r.status}`); return r.json(); });
  const [dRaces, dOrigines, dSocle, dClasses, dComp, dRegles, dObjets, dSorts, dOptions] = await Promise.all(
    ['races', 'origines', 'socle', 'classes', 'competences', 'regles', 'objets', 'sorts', 'options'].map((f) => charger(f).catch((e) => { if (f !== 'options') throw e; return {}; })),
  );
  BASE = base;
  DONS = dOptions.dons || [];
  MANIFESTATIONS = dOptions.manifestations || [];
  MANOEUVRES = dOptions.manoeuvres || [];
  SORTS = dSorts.sorts;
  OBJETS = dObjets;
  ETATS_RESUMES = dRegles.etatsResumes || {};
  CARACS = dComp.caracs;
  COMPETENCES = dComp.competences;
  RACES = dRaces.races;
  SOCLE = dSocle.socle;
  ORIGINES = dOrigines.origines;
  RACES_PAR_ORIGINE = dOrigines.racesParOrigine;
  CLASSES = dClasses.classes;
  SOURCES = dClasses.sources;
  SOUS_CLASSES = dClasses.sousClasses;
  CARAC_SORTS_CLASSE = dClasses.caracSorts;
  SAUVEGARDES_CLASSE = dClasses.sauvegardes;
  COUT_POINTS = dRegles.coutPoints;
  BUDGET_POINTS = dRegles.budgetPoints;
  TYPES_DEGATS = dRegles.typesDegats;
  TYPES_ARMURE = dRegles.typesArmure;
  PRESETS_RESSOURCES = dRegles.presetsRessources;
  ETATS = dRegles.etats;
  TABLE_FP = dRegles.tableFp;
  NIVEAUX_XP = dRegles.niveauxXp;
  MAGIE = dClasses.magie;
  COUT_PM = MAGIE.coutPm || {};
  _catalogue = null;
  _profils.clear();
  chargees = true;
}

// Adresse d'une image du contenu (races, monstres). vignette : petite version des monstres (en ligne seulement,
// générée par outils/contenu.py) pour les listes et le combat.
export function urlContenu(chemin, vignette = false) {
  if (!chemin || !/^assets\/(races|monstres)\//.test(chemin)) return chemin;
  if (vignette && BASE && chemin.startsWith('assets/monstres/')) return `${BASE}assets/monstres/vignettes/${chemin.slice(16)}`;
  return BASE + chemin;
}

export const wikiUrl = (c) => (c?.wiki ? `https://dnd5e.wikidot.com/${c.wiki}` : null);

export const STATUTS = {
  brouillon: { nom: 'Brouillon', cls: 'muted' },
  soumis: { nom: 'À valider', cls: 'warn' },
  acorriger: { nom: 'À corriger', cls: 'bad' },
  valide: { nom: 'Validé', cls: 'ok' },
};

// ---------- Calculs ----------
export const mod = (v) => Math.floor(((Number(v) || 10) - 10) / 2);
export const fmtMod = (m) => (m >= 0 ? '+' : '−') + Math.abs(m);
export const bm = (niv) => Math.ceil((Number(niv) || 1) / 4) + 1;
export const race = (id) => RACES.find((r) => r.id === id);
export const origine = (id) => ORIGINES.find((o) => o.id === id);
export const classe = (id) => CLASSES.find((c) => c.id === id);

// Ajustements libellés posés par le MD : cat.ajust = { cle: [{ id, v, l }] }
export const aj = (cat, key) => (cat?.ajust?.[key] || []).reduce((a, x) => a + (Number(x.v) || 0), 0);

export function caracFinale(cat, id) {
  const base = Number(cat.caracs?.[id] ?? 10);
  const bonus = Number(cat.bonusOrigine?.[id] ?? 0);
  const amelio = Number(cat.ameliorations?.[id] ?? 0); // augmentations de caractéristique (montées de niveau)
  return Math.min(20, base + bonus + amelio) + aj(cat, `car.${id}`);
}

export function pvMax(cat) {
  const c = classe(cat.classe) || { de: 8 };
  const de = Number(cat.deVie || c.de);
  const niv = Number(cat.niveau || 1);
  const m = mod(caracFinale(cat, 'con'));
  return Math.max(1, de + m + (niv - 1) * (de / 2 + 1 + m) + aj(cat, 'pvMax'));
}

// Réserve de forme humaine : 1 minute par niveau, plus le bonus accordé par le MD.
export const fhMaxDe = (cat) => Math.max(0, (Number(cat.niveau) || 1) + (Number(cat.bonusFH) || 0) + aj(cat, 'fh'));
// Réserve de forme humaine décomptée en rounds (1 minute = 10 rounds)
export const fhUtiliseRounds = (res = {}) => (res.fhRounds != null ? Number(res.fhRounds) || 0 : (Number(res.fhUtilise) || 0) * 10);
export const fhResteRounds = (cat) => Math.max(0, fhMaxDe(cat) * 10 - fhUtiliseRounds(cat.ressources || {}));
export const fmtRounds = (r) => { const m = Math.floor(r / 10); const d = r % 10; return m && d ? `${m} min ${d} rd` : m ? `${m} min` : `${d} rd`; };

// Forme de chat : la moitié des PV (arrondi inférieur, min. 1).
// Forme humaine : l'autre moitié en PV temporaires (voir « Forme humaine » dans le vault).
export const pvChat = (cat) => Math.max(1, Math.floor(pvMax(cat) / 2));
export const pvBonusHumain = (cat) => pvMax(cat) - pvChat(cat);
export function etatPV(cat) {
  const r = cat.ressources || {};
  const max = pvChat(cat);
  const humain = r.forme === 'humain';
  return { max, pv: Math.max(0, Math.min(r.pv ?? max, max)), temp: r.pvTemp || 0, humain, bonus: pvBonusHumain(cat) };
}

// ---------- Combat ----------

// En forme de chat, seule une armure ajustée protège, et pas de bouclier (pas de mains).
export function caDe(cat) {
  const dex = mod(caracFinale(cat, 'dex'));
  const a = cat.armure || {};
  const humain = cat.ressources?.forme === 'humain';
  const porte = a.type && a.type !== 'aucune' && (humain || a.ajustee);
  let base;
  if (porte) base = (Number(a.base) || 10) + Math.min(dex, TYPES_ARMURE[a.type]?.dexMax ?? 99);
  else if (!cat.armure && cat.ca) base = Number(cat.ca); // anciennes fiches
  else base = 10 + dex;
  const bouclier = a.bouclier && humain ? 2 : 0;
  const magie = porte ? Number(a.magie) || 0 : 0;
  return { total: base + bouclier + magie + aj(cat, 'ca'), porte, bouclier: !!bouclier };
}

export function statsDe(cat) {
  const b = bm(cat.niveau);
  const dex = mod(caracFinale(cat, 'dex'));
  return {
    bm: b,
    ca: caDe(cat).total,
    init: dex + (cat.origine === 'ruelle' ? b : 0) + aj(cat, 'init'), // don Alerte : + BM
    initAv: cat.race === 'gouttiere',
    vitesse: 9 + aj(cat, 'vitesse'),
    perc: 10 + bonusComp(cat, 'perception') + aj(cat, 'perc'),
    dd: 8 + b + Math.max(mod(caracFinale(cat, 'sag')), mod(caracFinale(cat, 'cha'))) + aj(cat, 'dd'),
    ronron: Math.max(0, b + aj(cat, 'ronron')),
  };
}

export function attaqueDe(cat, w) {
  const m = w.carac === 'finesse'
    ? Math.max(mod(caracFinale(cat, 'for')), mod(caracFinale(cat, 'dex')))
    : w.carac ? mod(caracFinale(cat, w.carac)) : 0;
  const bonus = Number(w.bonus) || 0;
  const toucher = m + (w.maitrise ? bm(cat.niveau) : 0) + bonus;
  const dm = m + bonus;
  return { toucher, degats: `${w.des || '1d4'}${dm ? (dm > 0 ? ' + ' : ' − ') + Math.abs(dm) : ''}` };
}

export const resMax = (cat, r) => Math.max(0, (Number(r.max) || 0) + aj(cat, `res.${r.id}`));

// Liste des traits de race effectifs (avec l'option choisie pour les races ★★★)
export function traitsDe(cat) {
  const r = race(cat.race);
  if (!r) return [];
  if (r.options) {
    const ALIAS = { 'vision-consequences': 'vision-des-consequences' };
    const o = r.options.find((x) => x.id === (ALIAS[cat.raceOption] || cat.raceOption));
    if (!o) return [];
    return [{ ...o, nom: `${r.traitUnique.nom} — ${o.nom}`, forme: r.traitUnique.forme }];
  }
  return r.traits;
}

export function usagesMax(trait, niveau, cat) {
  const base = trait.usages === 'bm' ? bm(niveau) : trait.usages || 0;
  return Math.max(0, base + aj(cat, `use.${trait.id}`));
}

export function nouveauChat(user) {
  return {
    ownerUid: user.uid,
    joueur: user.name || '',
    nom: '',
    race: '',
    raceOption: '',
    caracIncantation: '',
    origine: '',
    origineLibre: '',
    classe: '',
    classeLibre: '',
    sousClasse: '',
    niveau: 1,
    deVie: null,
    methode: 'points',
    caracs: { for: 8, dex: 8, con: 8, int: 8, sag: 8, cha: 8 },
    bonusOrigine: {},
    competences: [],
    ca: null,
    pelage: '',
    personnalite: '',
    histoire: '',
    apparenceHumaine: '',
    statut: 'brouillon',
    commentaireMD: '',
    ressources: null,
    journal: [],
    inventaire: [],
    morts: 0,
    xp: 0,
    bonusFH: 0,
    bourse: { chat: 0, ulthar: 0 },
    ajust: {},
    armure: null,
    armes: [],
    resistances: [],
    resClasse: [],
    sorts: [],
    emplacements: {},
    expertises: [],
    ameliorations: {},
    niveaux: [],
  };
}

// ---------- Sorts, sauvegardes, compétences ----------
export const AIDEDD_SORTS = 'https://www.aidedd.org/spell/fr/';

export const caracSortsDe = (cat) => cat.caracSorts || CARAC_SORTS_CLASSE[cat.classe] || cat.caracIncantation || 'int';
export function sortsStats(cat) {
  const m = mod(caracFinale(cat, caracSortsDe(cat)));
  const b = bm(cat.niveau);
  return { dd: 8 + b + m + aj(cat, 'ddSorts'), atk: b + m + aj(cat, 'atkSorts') };
}
// ── Points de magie (02 - Règles/Points de magie) ──
const estSousClasseLanceuse = (cat) => (MAGIE.sousClassesLanceuses || []).some(([cl, sc]) => cl === cat.classe && sc === cat.sousClasse);
export function typeLanceur(cat) {
  if (estSousClasseLanceuse(cat)) return 'tiers';
  return MAGIE.lanceurs?.[cat.classe] || 'aucun';
}
export const NOMS_LANCEUR = { complet: 'Lanceur complet', demi: 'Semi-lanceur', tiers: 'Sous-classe lanceuse (1/3)', aucun: 'Non-lanceur (1/5)' };
export function niveauLanceur(cat) {
  const n = Number(cat.niveau) || 1;
  const t = typeLanceur(cat);
  const v = t === 'complet' ? n : t === 'demi' ? Math.ceil(n / 2) : t === 'tiers' ? Math.ceil(n / 3) : Math.ceil(n / 5);
  return Math.min(20, Math.max(0, v));
}
export function pmDe(cat) {
  const nl = niveauLanceur(cat);
  const [pm, niv] = nl > 0 ? MAGIE.pm[nl - 1] : [0, 0];
  return { nl, max: Math.max(0, pm + aj(cat, 'pm')), nivMax: Math.min(9, Math.max(0, niv + aj(cat, 'nivSort'))) };
}
// Liste de sorts de la classe (les sous-classes lanceuses prennent celle du Magicien)
export const listeClasseDe = (cat) => (estSousClasseLanceuse(cat) ? 'magicien' : cat.classe);

export const sauvegardesDe = (cat) => cat.sauvegardes || SAUVEGARDES_CLASSE[cat.classe] || [];
// Réflexes félins : +2 aux JS de Dextérité en forme de chat
export const reflexesFelins = (cat, k) => (k === 'dex' && cat.ressources?.forme !== 'humain' ? 2 : 0);
export const bonusJds = (cat, k) => mod(caracFinale(cat, k)) + (sauvegardesDe(cat).includes(k) ? bm(cat.niveau) : 0) + reflexesFelins(cat, k) + aj(cat, `jds.${k}`);

// Sauts (règles 2024 : longueur = valeur de Force en pieds, hauteur = 3 + mod. de Force en pieds, avec élan ; 1 pied = 0,3 m).
// Bond de chat : en forme de chat, pas besoin d'élan et hauteur d'au moins 1,50 m. Bond extraordinaire (Norvégien) : ×3.
export function sautsDe(cat) {
  const chat = cat.ressources?.forme !== 'humain';
  const f = caracFinale(cat, 'for');
  let l = f * 0.3;
  let h = Math.max(0, 3 + mod(f)) * 0.3;
  if (chat) h = Math.max(h, 1.5);
  if (cat.race === 'norvegien' && cat.raceOption === 'bond-extraordinaire') { l *= 3; h *= 3; }
  l += aj(cat, 'sautL'); h += aj(cat, 'sautH');
  const r = (x) => Math.round(x * 10) / 10;
  return { l: r(l), h: r(h), sansElan: chat };
}
// 0 = rien, 1 = maîtrise, 2 = expertise
export function niveauComp(cat, k) {
  const orig = origine(cat.origine)?.competences || [];
  if ((cat.expertises || []).includes(k)) return 2;
  return orig.includes(k) || (cat.competences || []).includes(k) ? 1 : 0;
}
export function bonusComp(cat, k) {
  const comp = COMPETENCES.find((x) => x.id === k);
  return mod(caracFinale(cat, comp.carac)) + niveauComp(cat, k) * bm(cat.niveau) + aj(cat, `comp.${k}`);
}

// ---------- FP du groupe et rencontres (voir « Mise à l'échelle des monstres » dans le vault) ----------
// PX officiels par FP : servent seulement à additionner plusieurs monstres en un « FP équivalent ».
export function fpVal(s) {
  const t = String(s ?? '').trim();
  const m = t.match(/^(\d+)\s*\/\s*(\d+)/);
  if (m) return Number(m[1]) / Number(m[2]);
  const n = parseFloat(t.replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}
export function fpTxt(v) {
  if (v == null) return '—';
  if (v > 0 && v < 1) return v <= 0.13 ? '1/8' : v <= 0.26 ? '1/4' : '1/2';
  return String(Math.round(v * 10) / 10).replace('.', ',');
}
export const pxDeFp = (v) => (TABLE_FP.find(([f]) => f === v) || TABLE_FP.reduce((a, b) => (Math.abs(b[0] - v) < Math.abs(a[0] - v) ? b : a)))[1];

// FP du groupe : niveau moyen pour 4 Gardiens, ±1 par Gardien en plus ou en moins (règle maison du vault)
export function fpGroupe(cats) {
  const n = cats.length;
  if (!n) return null;
  const moy = cats.reduce((a, c) => a + (Number(c.niveau) || 1), 0) / n;
  const v = moy + (n - 4);
  if (v >= 1) return Math.round(v);
  return v >= 0.5 ? 0.5 : v >= 0.25 ? 0.25 : 0.125;
}

// FP équivalent d'une rencontre : le FP dont les PX égalent la somme des PX des monstres (interpolé)
export function fpEquivalent(pxTotal) {
  if (!pxTotal) return 0;
  for (let i = 1; i < TABLE_FP.length; i++) {
    const [f0, p0] = TABLE_FP[i - 1]; const [f1, p1] = TABLE_FP[i];
    if (pxTotal <= p1) return f0 + (f1 - f0) * ((pxTotal - p0) / (p1 - p0));
  }
  return 30;
}
export function difficulte(eq, grp) {
  if (grp == null || !eq) return null;
  const d = eq - grp;
  if (d < -1.5) return { nom: 'Facile', cls: 'ok' };
  if (d <= 0.5) return { nom: 'Équilibrée', cls: 'chat' };
  if (d <= 1.5) return { nom: 'Difficile', cls: 'warn' };
  return { nom: 'Mortelle', cls: 'bad' };
}

// Ligne d'échelle d'un monstre pour un FP donné
export function ligneEchelle(m, fp, e = 0) {
  const lignes = m?.echelles?.[e]?.lignes || [];
  return lignes.find((l) => fpVal(l.fp) === fpVal(fp)) || lignes.find((l) => l.ref) || lignes[0] || profilFixe(m);
}
// Monstres importés (Dragons, AideDD) : pas de table de mise à l'échelle, on lit leur propre profil
const _profils = new Map();
function profilFixe(m) {
  if (!m) return null;
  if (_profils.has(m.id)) return _profils.get(m.id);
  const t = m.bloc || '';
  const atk = t.match(/(?:\+|\u2212|-)\s?(\d+) (?:pour|au) toucher|att\. \+(\d+)|attaque[^:\n]*:\s*([+\u2212-]\d+)/i);
  const dd = t.match(/DD (?:de sauvegarde[^0-9]{0,20})?(\d+)/);
  const l = { fp: m.fp, pv: m.pv ?? 10, ca: m.ca ?? 10, px: m.px ?? null, ref: true, fixe: true, mult: 1,
    atk: atk ? Number(atk[1] ?? atk[2] ?? String(atk[3]).replace('\u2212', '-')) : null, dd: dd ? Number(dd[1]) : null };
  _profils.set(m.id, l); return l;
}


// ---------- Catalogue d'objets et butin ----------
let _catalogue = null;
export function catalogue() {
  if (_catalogue) return _catalogue;
  const o = OBJETS; const l = [];
  for (const x of o.campagne) l.push({ cat: 'campagne', nom: x.nom, info: `${x.type} · ${x.rarete}`, note: x.resume, ajuste: x.ajuste, rarete: x.rarete });
  for (const x of o.magiques) l.push({ cat: 'magique', nom: x.nom, info: `${x.type} · ${x.rarete}${x.harmonisation ? ' · harmonisation' : ''}${x.prix ? ` · ${x.prix}` : ''}`, note: x.resume, rarete: x.rarete, harmo: x.harmonisation });
  for (const x of o.armes) l.push({ cat: 'arme', nom: x.nom, info: `${x.des} ${x.type.toLowerCase()} · ${x.prix}`, note: [x.proprietes !== '—' ? x.proprietes : '', x.prix].filter(Boolean).join(' · '), arme: x });
  for (const x of o.armures) l.push({ cat: 'armure', nom: x.nom, info: `CA ${x.ca} · ${x.prix}`, note: `CA ${x.ca}${x.discretion !== '—' ? ' · discrétion : désavantage' : ''}`, armure: x });
  for (const x of o.equipement) l.push({ cat: 'equipement', nom: x.nom, info: `${x.prix}${x.poids ? ` · ${String(x.poids).replace('.', ',')} kg` : ''}`, note: x.note });
  for (const x of o.outils) l.push({ cat: 'outil', nom: x.nom, info: x.prix, note: '' });
  for (const x of o.herbes) l.push({ cat: 'herbe', nom: x.nom, info: `${x.type} · ${x.lieu} · ${x.prix}`, note: `${x.preparation} · ${x.type} · ${x.lieu}` });
  _catalogue = l;
  return l;
}
export const CATS_OBJETS = { campagne: 'Campagne', magique: 'Magique', arme: 'Arme', armure: 'Armure', equipement: 'Équipement', outil: 'Outil', herbe: 'Herbe', quete: 'Objet de quête', lettre: 'Lettre' };
export const RARETES = ['Courant', 'Peu courant', 'Rare', 'Très rare', 'Légendaire'];

const hasard = (l) => l[Math.floor(Math.random() * l.length)];
const de = (n) => 1 + Math.floor(Math.random() * n);
// Génère un butin selon « Tables de butin » (vault)
export function genererButin({ fp = 1, magiques = 1, courants = 0, herbes = 0, lieu = '', pieces = true }) {
  const res = [];
  const ligne = OBJETS.butin.rarete.find((r) => fp >= r.min && fp <= r.max) || OBJETS.butin.rarete[0];
  for (let i = 0; i < magiques; i++) {
    const total = Object.values(ligne.poids).reduce((a, b) => a + b, 0);
    let t = Math.random() * total; let rar = 'Courant';
    for (const [k, v] of Object.entries(ligne.poids)) { if (t < v) { rar = k; break; } t -= v; }
    let pool = OBJETS.magiques.filter((x) => x.rarete === rar);
    for (let d = 1; !pool.length && d < 5; d++) pool = OBJETS.magiques.filter((x) => Math.abs(RARETES.indexOf(x.rarete) - RARETES.indexOf(rar)) <= d);
    const x = hasard(pool);
    if (x) res.push({ cat: 'magique', nom: x.nom, info: `${x.type} · ${x.rarete}${x.harmonisation ? ' · harmonisation' : ''}${x.prix ? ` · ${x.prix}` : ''}`, note: x.resume, rarete: x.rarete, harmo: x.harmonisation });
  }
  for (let i = 0; i < courants; i++) { const x = hasard(OBJETS.equipement); res.push({ cat: 'equipement', nom: x.nom, info: x.prix, note: x.note }); }
  if (herbes) {
    const pool = OBJETS.herbes.filter((x) => !lieu || x.lieu === lieu);
    for (let i = 0; i < herbes && pool.length; i++) {
      let x = hasard(pool);
      if ((x.prixPo || 0) >= 75 && de(4) < 4) x = hasard(pool.filter((y) => (y.prixPo || 0) < 75)) || x;
      res.push({ cat: 'herbe', nom: x.nom, info: `${x.type} · ${x.lieu} · ${x.prix}`, note: `${x.preparation} · ${x.type} · ${x.lieu}` });
    }
  }
  if (pieces) {
    const po = Math.max(de(6) + de(6), (de(6) + de(6)) * Math.max(1, Math.round(fp)) * 5);
    res.push({ cat: 'pieces', nom: "Pièces d'or", info: `${po} po`, qte: po, note: '' });
  }
  return res;
}

// Expérience : le MD donne les PX, le joueur monte de niveau lui-même
export function xpInfo(cat) {
  const xp = Math.max(0, Number(cat.xp) || 0);
  let atteint = 1;
  for (const [n, px] of NIVEAUX_XP) if (xp >= px) atteint = n;
  const niv = Number(cat.niveau) || 1;
  const base = NIVEAUX_XP.find(([n]) => n === Math.min(20, niv))?.[1] ?? 0;
  const suiv = NIVEAUX_XP.find(([n]) => n === niv + 1)?.[1] ?? null;
  const pct = suiv == null ? 100 : Math.max(0, Math.min(100, Math.round(((xp - base) / (suiv - base)) * 100)));
  return { xp, atteint, suiv, pct, aMonter: atteint > niv };
}
export const fmtXp = (n) => (Number(n) || 0).toLocaleString('fr-FR');

// Niveaux qui donnent une Augmentation de caractéristique (ou un don), lus dans la table de progression de la classe
export const NIVEAUX_ASI = [4, 8, 12, 16, 19];
const niveauxOu = (cat, re) => (classe(cat.classe)?.progression?.rows || []).map((r, i) => (re.test(r[0]) ? i + 1 : 0)).filter(Boolean);
export const niveauxAmelio = (cat) => (classe(cat.classe)?.progression ? niveauxOu(cat, /Amélioration de caractéristique/i) : NIVEAUX_ASI);
export const niveauxFaveur = (cat) => niveauxOu(cat, /Faveur épique/i);
export const niveauSousClasse = (cat) => niveauxOu(cat, /^Sous-classe|, Sous-classe/i)[0] || 3;

// Note d'objet vue par le joueur : ni prix ni rareté
// Liens (harmonisation) : 3 objets ; l'Artificier 4 / 5 / 6 aux niveaux 10 / 14 / 18 (capacités 2014, à vérifier)
export const liensMax = (c) => (c.classe === 'artificier' ? 3 + [10, 14, 18].filter((n) => (c.niveau || 1) >= n).length : 3);
export const demandeLien = (it) => !!(it.harmo ?? catalogue().find((x) => x.nom === it.nom)?.harmo);
// Parchemins de sort : rareté et DD selon le niveau du sort (Guide du maître, à vérifier)
export const estParchemin = (x) => /^parchemin de sort/i.test(x?.nom || '');
const RARETE_PARCH = ['Courant', 'Courant', 'Peu courant', 'Peu courant', 'Rare', 'Rare', 'Très rare', 'Très rare', 'Très rare', 'Légendaire'];
const DD_PARCH = [[13, 5], [13, 5], [13, 5], [15, 7], [15, 7], [17, 9], [17, 9], [18, 10], [18, 10], [19, 11]];
export function parcheminDe(nomSort) {
  const s = SORTS.find((y) => y.nom.toLowerCase() === String(nomSort || '').trim().toLowerCase()); if (!s) return null;
  const [dd, att] = DD_PARCH[s.niv];
  return { cat: 'magique', nom: `Parchemin de sort (${s.nom})`, sort: s.id, rarete: RARETE_PARCH[s.niv], harmo: false,
    note: `${s.niv ? `Sort de niveau ${s.niv}` : 'Sort mineur'} · ${s.ecole} · DD ${dd}, attaque +${att} · usage unique` };
}
export const sortDuParchemin = (x) => (x?.sort ? SORTS.find((y) => y.id === x.sort) : null);
export const noteObjet = (x) => [x.harmo ? 'Harmonisation requise' : '', x.note].filter(Boolean).join(' — ');
const RE_PRIX_RARETE = /^(\d[\d\s\u202f.,]*\s?(po|pa|pc|pe|pp)|courant|peu courant|rare|très rare|légendaire|artefact)$/i;
export const sansPrixNiRarete = (t) => String(t || '').split(' — ').map((seg) => seg.split(' · ').filter((p) => !RE_PRIX_RARETE.test(p.trim())).join(' · ')).filter(Boolean).join(' — ');
