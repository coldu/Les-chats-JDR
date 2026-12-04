// Capacités limitées des monstres (fonctions pures, testées) :
//   d6      attaque rechargée si le d6 lancé au début de son tour atteint « seuil » (Recharge 5-6 : seuil 5)
//   tours   de nouveau disponible après « max » tours du monstre
//   charges « max » utilisations (N/jour, résistance légendaire…)
//   legact  réserve de « max » actions légendaires, rendue au début de son tour ; options avec leur coût
const propre = (t) => String(t).replace(/\*+/g, '').trim();

// Lit les capacités dans le texte d'une fiche du bestiaire
export function detecterCapacites(bloc) {
  const texte = String(bloc || '');
  const out = [];
  const ajoute = (c) => { if (!out.some((x) => x.nom === c.nom && x.type === c.type)) out.push({ id: `c${out.length}`, ...c }); };
  for (const [, nomBrut, detail] of texte.matchAll(/^[-• \t]*\*\*\*([^*\n(]+?)\s*\(([^()\n]*)\)\s*\.?\s*\*\*\*/gm)) {
    const nom = propre(nomBrut);
    const d6 = detail.match(/recharge\s*(\d)(?:\s*[-–‑−]\s*\d)?\s*$/i);
    const jour = detail.match(/(\d+)\s*\/\s*jour/i);
    if (d6) ajoute({ nom, type: 'd6', seuil: Number(d6[1]) });
    else if (jour) ajoute({ nom, type: 'charges', max: Number(jour[1]) });
    else if (/recharges? après/i.test(detail)) ajoute({ nom, type: 'charges', max: Number(detail.match(/(\d+)\s*fois|×\s*(\d+)/)?.slice(1).find(Boolean)) || 1 });
  }
  const section = texte.split(/^#+\s*Actions légendaires.*$/im)[1]?.split(/^#+\s/m)[0];
  if (section) {
    const max = Number(section.match(/(\d+)\s+actions?\s+légendaires?/i)?.[1]) || 3;
    const options = [];
    let enPuces = false;
    for (const ligne of section.split('\n')) {
      // Le style de la première option fait foi : puces, sinon paragraphes en gras
      const puce = /^[-•]/.test(ligne.trim());
      if (options.length && puce !== enPuces && ligne.trim()) break;
      const m = ligne.trim().match(/^(?:[-•]\s*|(?=\*\*))(.+)$/);
      if (!m) {
        if (options.length && ligne.trim()) break; // un paragraphe ordinaire termine la liste (repaire, antre…)
        continue;
      }
      const t = propre(m[1]);
      const o = t.match(/^([^.(]+?)\s*(?:\(([^)]*)\))?\s*\./);
      if (o && !options.length) enPuces = puce;
      if (o) options.push({ nom: o[1].trim(), cout: Number(o[2]?.match(/coûte\s*(\d)/i)?.[1]) || 1 });
    }
    ajoute({ nom: 'Actions légendaires', type: 'legact', max, options });
  }
  return out;
}

export const NOMS_TYPE = { d6: 'Recharge au d6', tours: 'Recharge en tours', charges: 'Utilisations limitées', legact: 'Actions légendaires' };

export function resumeCapacite(c) {
  if (c.type === 'd6') return `recharge ${c.seuil < 6 ? `${c.seuil}-6` : '6'}`;
  if (c.type === 'tours') return `recharge ${c.max} tour${c.max > 1 ? 's' : ''}`;
  if (c.type === 'legact') return `${c.max} par round`;
  return `${c.max} utilisation${c.max > 1 ? 's' : ''}`;
}

export const disponible = (c, cout = 1) =>
  c.type === 'd6' ? !c.vide : c.type === 'tours' ? !c.reste : (c.max || 0) - (c.pris || 0) >= cout;

export function utiliser(c, cout = 1) {
  if (!disponible(c, cout)) return c;
  if (c.type === 'd6') return { ...c, vide: true, dernier: null };
  if (c.type === 'tours') return { ...c, reste: c.max };
  return { ...c, pris: (c.pris || 0) + cout };
}

// Correction du MD : rend la capacité (une utilisation pour les réserves)
export function rendre(c) {
  if (c.type === 'd6') return { ...c, vide: false, dernier: null };
  if (c.type === 'tours') return { ...c, reste: 0 };
  return { ...c, pris: Math.max(0, (c.pris || 0) - 1) };
}

// Début du tour du monstre : jets de recharge, décompte des tours, actions légendaires rendues
export function debutTour(capacites, d6 = () => 1 + Math.floor(Math.random() * 6)) {
  const messages = [];
  const liste = (capacites || []).map((c) => {
    if (c.type === 'd6' && c.vide) {
      const jet = d6();
      const ok = jet >= c.seuil;
      messages.push(`${c.nom} : d6 = ${jet}, ${ok ? 'rechargé' : 'pas rechargé'}`);
      return { ...c, vide: !ok, dernier: jet };
    }
    if (c.type === 'tours' && c.reste) {
      if (c.reste === 1) messages.push(`${c.nom} : de nouveau disponible`);
      return { ...c, reste: c.reste - 1 };
    }
    if (c.type === 'legact' && c.pris) return { ...c, pris: 0 };
    return c;
  });
  return { capacites: liste, messages };
}
