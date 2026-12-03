// Outils purs (sans navigateur ni Firebase) : testables avec « node --test ».

// ── Écritures sans perte ──
// Opérations atomiques pour store.updateCat : appliquées par le serveur, elles ne perdent pas une modification
// faite au même moment sur un autre appareil (contrairement à « relire, modifier, tout réécrire »).
// Les clés de updateCat peuvent aussi être des chemins « ressources.pv » : seul ce champ est écrit.
export const op = {
  inc: (n) => ({ __op: 'inc', v: Number(n) || 0 }), // ajoute n à un nombre
  ajoute: (...l) => ({ __op: 'ajoute', v: l }), // ajoute des éléments à une liste
  suppr: () => ({ __op: 'suppr' }), // supprime le champ
};
export const estOp = (v) => !!v && typeof v === 'object' && typeof v.__op === 'string';
export const estObjet = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const memeValeur = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Différences entre deux objets, sous forme de chemins « ressources.pv » : seuls les champs changés
// sont envoyés, donc le MD et le joueur peuvent toucher la même fiche au même moment sans s'écraser.
export function cheminsModifies(prefixe, avant, apres, out = {}) {
  const cles = [...new Set([...Object.keys(avant), ...Object.keys(apres)])].filter((k) => !memeValeur(avant[k], apres[k]));
  // Clé inutilisable dans un chemin Firestore : on renvoie l'objet entier
  if (cles.some((k) => !/^[\w-]+$/.test(k))) {
    out[prefixe] = apres;
    return out;
  }
  for (const k of cles) {
    const a = avant[k];
    const b = apres[k];
    const ch = `${prefixe}.${k}`;
    if (b === undefined) out[ch] = op.suppr();
    else if (estObjet(a) && estObjet(b)) cheminsModifies(ch, a, b, out);
    else out[ch] = b;
  }
  return out;
}

// Applique un patch (chemins + opérations) à un objet : même sens que Firestore (mode démo, annulation).
export function appliquerPatch(doc, patch) {
  for (const [chemin, v] of Object.entries(patch)) {
    const ks = chemin.split('.');
    let o = doc;
    for (const k of ks.slice(0, -1)) {
      if (!estObjet(o[k])) o[k] = {};
      o = o[k];
    }
    const k = ks.at(-1);
    if (!estOp(v)) o[k] = v;
    else if (v.__op === 'inc') o[k] = (Number(o[k]) || 0) + v.v;
    else if (v.__op === 'ajoute') {
      const l = Array.isArray(o[k]) ? o[k] : [];
      for (const x of v.v) if (!l.some((y) => memeValeur(y, x))) l.push(x);
      o[k] = l;
    } else delete o[k];
  }
  return doc;
}

// Valeur actuelle à un chemin « a.b.c » (undefined si absente)
export const lireChemin = (doc, chemin) => chemin.split('.').reduce((o, k) => (o == null ? undefined : o[k]), doc);

// ── Dés ──
// « 1d8 + 3 », « 2d6+1d4−1 », « d20 » → { total, des: [{ n, faces, valeurs }], bonus, texte }
// alea(faces) → entier de 1 à faces (remplaçable dans les tests)
export const de = (faces) => 1 + Math.floor(Math.random() * faces);
export function lancerDes(expr, alea = de) {
  const t = String(expr || '').replace(/\s+/g, '').replace(/[−–]/g, '-').toLowerCase();
  if (!t || !/^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/.test(t)) return null;
  const des = [];
  let bonus = 0;
  for (const [, signe, terme] of t.matchAll(/([+-]?)(\d*d\d+|\d+)/g)) {
    const s = signe === '-' ? -1 : 1;
    const m = terme.match(/^(\d*)d(\d+)$/);
    if (!m) {
      bonus += s * Number(terme);
      continue;
    }
    const n = Math.min(50, Number(m[1] || 1));
    const faces = Number(m[2]);
    if (!faces) return null;
    const valeurs = Array.from({ length: n }, () => alea(faces));
    des.push({ n, faces, valeurs, signe: s });
  }
  const total = des.reduce((a, d) => a + d.signe * d.valeurs.reduce((x, y) => x + y, 0), 0) + bonus;
  const texte = [...des.map((d) => `${d.signe < 0 ? '−' : ''}${d.n}d${d.faces} [${d.valeurs.join(', ')}]`), bonus ? `${bonus > 0 ? '+' : '−'} ${Math.abs(bonus)}` : '']
    .filter(Boolean).join(' ');
  return { total, des, bonus, texte };
}

// Jet de d20 avec avantage / désavantage : d = liste des d20 tirés (1 ou 2)
export function resultatD20(d, bonus, mode = 'normal') {
  const garde = d.length < 2 || mode === 'normal' ? d[0] : mode === 'avantage' ? Math.max(...d) : Math.min(...d);
  return { garde, total: garde + bonus, critique: garde === 20, echec: garde === 1 };
}
