// Panneau MD : recharges, utilisations limitées, actions et résistances légendaires des monstres.
// Portée d'un bouton (data-s) : « k:<combattant> » en combat, « g:<groupe>:<ligne> » en préparation.
import { detecterCapacites, disponible, NOMS_TYPE, rendre, resumeCapacite, utiliser } from '../capacites.js';
import { actions, clone, esc, monstre, S, toast, uid } from '../ui.js';

let enregistrer = { combat: null, groupe: null };
export const brancherCapacites = (e) => { enregistrer = { ...enregistrer, ...e }; };

// Capacités d'un monstre : celles réglées par le MD, sinon celles lues dans sa fiche
export const capacitesDe = (x) => x?.capacites ?? detecterCapacites(monstre(x?.mid)?.bloc);

function lire(s) {
  const [type, a, b] = s.split(':');
  if (type === 'k') return capacitesDe(S.combat?.combattants?.find((k) => k.k === a));
  return capacitesDe(S.rencontres.find((r) => r.id === a)?.monstres?.[Number(b)]);
}
function ecrire(s, fn) {
  const [type, a, b] = s.split(':');
  const liste = fn(clone(lire(s)));
  if (type === 'k') enregistrer.combat((cb) => { const k = cb.combattants.find((y) => y.k === a); if (k) k.capacites = liste; });
  else enregistrer.groupe(a, (r) => { const x = r.monstres[Number(b)]; if (!x) return; if (liste) x.capacites = liste; else delete x.capacites; });
}

const bouton = (act, s, c, txt, plus = '', cls = 'ghost') => `<button class="btn sm ${cls}" data-act="${act}" data-s="${s}" data-c="${esc(c.id)}" ${plus}>${txt}</button>`;

function etat(c) {
  if (c.type === 'd6') return c.vide ? `<span class="badge bad">à recharger${c.dernier ? ` (d6 = ${c.dernier})` : ''}</span>` : '<span class="badge ok">prête</span>';
  if (c.type === 'tours') return c.reste ? `<span class="badge bad">dans ${c.reste} tour${c.reste > 1 ? 's' : ''}</span>` : '<span class="badge ok">prête</span>';
  return `<span class="badge ${disponible(c) ? 'ok' : 'bad'}">${(c.max || 0) - (c.pris || 0)}/${c.max}</span>`;
}

// Affichage en combat : état de chaque capacité, un bouton pour l'utiliser
export function capacitesCombat(k) {
  const l = capacitesDe(k);
  if (!l.length) return '';
  const s = `k:${k.k}`;
  return `<div class="capacites">${l.map((c) => {
    const utilisee = c.type === 'd6' ? c.vide : c.type === 'tours' ? c.reste : c.pris;
    return `<div class="capacite">
      <span class="grow"><b class="small">${esc(c.nom)}</b> <span class="muted small">${esc(resumeCapacite(c))}</span> ${etat(c)}</span>
      ${c.type === 'legact' && c.options?.length ? '' : bouton('capUtiliser', s, c, 'Utiliser', disponible(c) ? '' : 'disabled', '')}
      ${utilisee ? bouton('capRendre', s, c, '↺', 'title="Rendre" aria-label="Rendre"') : ''}
      ${c.type === 'legact' && c.options?.length ? `<div class="chips">${c.options.map((o) => `<button class="chip" data-act="capUtiliser" data-s="${s}" data-c="${esc(c.id)}" data-cout="${o.cout}" ${disponible(c, o.cout) ? '' : 'disabled'}>${esc(o.nom)}${o.cout > 1 ? ` <span class="muted">×${o.cout}</span>` : ''}</button>`).join('')}</div>` : ''}
    </div>`;
  }).join('')}</div>`;
}

// Réglage : liste, suppression, ajout (en préparation comme en combat)
export function reglageCapacites(x, s) {
  const l = capacitesDe(x);
  const id = s.replaceAll(':', '-');
  return `
    ${l.map((c) => `<div class="row nowrap gap-4"><span class="grow small"><b>${esc(c.nom)}</b> <span class="muted">${esc(NOMS_TYPE[c.type])} · ${esc(resumeCapacite(c))}</span></span><button class="mini-edit" data-act="capSuppr" data-s="${s}" data-c="${esc(c.id)}" aria-label="Retirer ${esc(c.nom)}">✕</button></div>`).join('') || '<p class="muted small m-0">Aucune capacité limitée.</p>'}
    <div class="row gap-4 mt-5">
      <select id="capType-${id}" aria-label="Type">${Object.entries(NOMS_TYPE).map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select>
      <input type="text" id="capNom-${id}" class="grow" placeholder="Nom (ex. Souffle)">
      <input type="number" id="capVal-${id}" class="num-in w-64" min="1" placeholder="Val." title="d6 : jet minimal (5 = recharge 5-6) · sinon : nombre de tours, d'utilisations ou d'actions" aria-label="Valeur">
    </div>
    <div class="row gap-4 mt-4">
      <input type="text" id="capOpt-${id}" class="grow" placeholder="Options légendaires : Coup, Bond:2" aria-label="Options légendaires">
      <button class="btn sm" data-act="capAjouter" data-s="${s}">＋ Capacité</button>
    </div>
    ${x.capacites ? `<button class="btn sm ghost mt-4" data-act="capDefaut" data-s="${s}">↺ Revenir à la fiche</button>` : ''}`;
}

Object.assign(actions, {
  capUtiliser(t) { ecrire(t.dataset.s, (l) => l.map((c) => (c.id === t.dataset.c ? utiliser(c, Number(t.dataset.cout) || 1) : c))); },
  capRendre(t) { ecrire(t.dataset.s, (l) => l.map((c) => (c.id === t.dataset.c ? rendre(c) : c))); },
  capSuppr(t) { ecrire(t.dataset.s, (l) => l.filter((c) => c.id !== t.dataset.c)); },
  capDefaut(t) {
    if (t.dataset.s.startsWith('k:')) { const k = S.combat.combattants.find((y) => y.k === t.dataset.s.slice(2)); ecrire(t.dataset.s, () => detecterCapacites(monstre(k?.mid)?.bloc)); }
    else ecrire(t.dataset.s, () => null);
  },
  capAjouter(t) {
    const id = t.dataset.s.replaceAll(':', '-');
    const g = (n) => document.getElementById(`${n}-${id}`)?.value.trim() || '';
    const type = g('capType');
    const nom = g('capNom') || (type === 'legact' ? 'Actions légendaires' : '');
    if (!nom) return toast('Donne un nom à la capacité.');
    const v = Number(g('capVal')) || 0;
    const c = { id: uid(), nom, type };
    if (type === 'd6') c.seuil = Math.min(6, Math.max(2, v || 5));
    else c.max = Math.max(1, v || (type === 'legact' ? 3 : 1));
    if (type === 'legact') c.options = g('capOpt').split(',').map((o) => o.split(':')).filter(([n]) => n.trim()).map(([n, cout]) => ({ nom: n.trim(), cout: Number(cout) || 1 }));
    ecrire(t.dataset.s, (l) => [...l, c]);
  },
});
