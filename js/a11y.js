// Accessibilité : noms des boutons-symboles, fenêtres (Échap, focus, reste de la page inerte),
// focus clavier conservé entre deux rendus, annonces pour les lecteurs d'écran.

// ── Noms des boutons faits d'un seul symbole (＋ − ✕ ✎…) ──
const n = (t) => Math.abs(Number(t.dataset.v ?? t.dataset.step) || 1);
const plus = (t) => Number(t.dataset.v ?? -(t.dataset.step ?? 0)) > 0;
const NOMS_ACTION = {
  pv: (t) => `${plus(t) ? 'Rendre' : 'Retirer'} ${n(t)} PV`,
  combatPv: (t) => `${plus(t) ? 'Rendre' : 'Retirer'} ${n(t)} PV`,
  pvt: (t) => `${plus(t) ? 'Ajouter' : 'Retirer'} ${n(t)} PV temporaire${n(t) > 1 ? 's' : ''}`,
  combatPvt: (t) => `${plus(t) ? 'Ajouter' : 'Retirer'} ${n(t)} PV temporaire${n(t) > 1 ? 's' : ''}`,
  mort: (t) => (plus(t) ? 'Ajouter un retour de Bast' : 'Retirer un retour de Bast'),
  pmStep: (t) => (Number(t.dataset.v) > 0 ? 'Dépenser 1 point de magie' : 'Récupérer 1 point de magie'),
  cls: (t) => (Number(t.dataset.step) > 0 ? 'Utiliser une fois' : 'Récupérer une utilisation'),
  usage: (t) => (Number(t.dataset.step) > 0 ? 'Utiliser une fois' : 'Récupérer une utilisation'),
  ronron: (t) => (Number(t.dataset.step) > 0 ? 'Utiliser un Ronron' : 'Récupérer un Ronron'),
  pt: (t) => `${plus(t) ? 'Augmenter' : 'Baisser'} ${t.dataset.c ? t.dataset.c.toUpperCase() : 'la caractéristique'}`,
  renNb: (t) => (plus(t) ? 'Un monstre de plus' : 'Un monstre de moins'),
  mondeStep: (t) => `${t.dataset.k || 'Valeur'} ${plus(t) ? '+1' : '−1'}`,
  cptStep: (t) => (plus(t) ? 'Compteur +1' : 'Compteur −1'),
  combatPrev: () => 'Tour précédent',
  combatNext: () => 'Tour suivant',
  monstreClose: () => 'Fermer la fiche',
  ficheFerme: () => 'Fermer',
};
const NOMS_SYMBOLE = { '✎': 'Modifier', '✕': 'Retirer', '＋': 'Ajouter', '+': 'Ajouter', '−': 'Retirer', '◀': 'Précédent', '▶': 'Suivant', '▲': 'Monter', '▼': 'Descendre', '🗑': 'Supprimer', '⧉': 'Dupliquer', '🎲': 'Lancer le dé' };
const estSymbole = (txt) => txt.length <= 3 && !/[a-zà-ÿ0-9]{2}/i.test(txt);

function nommer(racine) {
  const boutons = [...racine.querySelectorAll('button:not([aria-label])')];
  if (racine.matches?.('button:not([aria-label])')) boutons.push(racine);
  for (const b of boutons) {
    const txt = b.textContent.trim();
    if (!estSymbole(txt) && txt) continue;
    const parAction = NOMS_ACTION[b.dataset.act]?.(b);
    const nom = parAction || b.title || NOMS_SYMBOLE[txt];
    if (nom) b.setAttribute('aria-label', nom);
  }
}

// ── Annonces (messages éphémères) ──
let zone = null;
export function annoncer(msg) {
  if (!zone) {
    zone = document.createElement('div');
    zone.className = 'sr-only';
    zone.setAttribute('aria-live', 'polite');
    zone.setAttribute('role', 'status');
    document.body.appendChild(zone);
  }
  zone.textContent = '';
  setTimeout(() => { zone.textContent = msg; }, 30); // vider puis remplir : relu même si identique
}

// ── Focus conservé entre deux rendus ──
const ATTRS = ['act', 'id', 'k', 'i', 'v', 't', 'e', 'w', 'step', 'c', 's', 'm'];
function cleFocus(el) {
  if (!el || el === document.body) return null;
  if (el.id) return `#${CSS.escape(el.id)}`;
  const attrs = ATTRS.filter((a) => el.dataset[a] != null).map((a) => `[data-${a}="${CSS.escape(el.dataset[a])}"]`);
  if (el.dataset.actChange) attrs.push(`[data-act-change="${CSS.escape(el.dataset.actChange)}"]`);
  if (el.dataset.bind) attrs.push(`[data-bind="${CSS.escape(el.dataset.bind)}"]`);
  return attrs.length ? el.tagName.toLowerCase() + attrs.join('') : null;
}
const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

let modaleOuverte = false;
let focusAvantModale = null;

// À appeler juste avant de remplacer le HTML de l'appli
export function avantRendu($app) {
  const a = document.activeElement;
  return { focus: $app.contains(a) ? cleFocus(a) : null, modale: modaleOuverte };
}

// À appeler juste après : fenêtres, focus, noms des boutons
export function apresRendu($app, etat, memePage) {
  nommer($app);
  const sheet = $app.querySelector('.bsheet');
  for (const el of $app.children) el.inert = !!sheet && !el.matches('.bsheet, .backdrop');
  if (sheet) {
    sheet.setAttribute('aria-modal', 'true');
    if (!sheet.hasAttribute('tabindex')) sheet.tabIndex = -1;
    if (!etat.modale) {
      // Fenêtre qui s'ouvre : on retient d'où l'on vient, on entre dans la fenêtre
      focusAvantModale = etat.focus;
      (sheet.querySelector('input, select, textarea') || sheet.querySelector(FOCUSABLE) || sheet).focus({ preventScroll: true });
      modaleOuverte = true;
      return;
    }
  } else if (etat.modale) {
    // Fenêtre fermée : retour à l'élément qui l'avait ouverte
    modaleOuverte = false;
    const el = focusAvantModale && $app.querySelector(focusAvantModale);
    focusAvantModale = null;
    if (el) { el.focus({ preventScroll: true }); return; }
  }
  modaleOuverte = !!sheet;
  if (memePage && etat.focus) {
    const el = $app.querySelector(etat.focus);
    if (el && document.activeElement !== el) el.focus({ preventScroll: true });
  }
}

// Échap ferme la fenêtre ouverte (même effet qu'un clic à côté)
export function echap(e, $app) {
  if (e.key !== 'Escape') return false;
  const fond = $app.querySelector('.backdrop[data-act]');
  if (!fond) return false;
  e.preventDefault();
  fond.click();
  return true;
}

// Mises à jour partielles (résultats de recherche…) : les nouveaux boutons sont nommés aussi
export function surveiller($app) {
  new MutationObserver((muts) => {
    for (const m of muts) {
      if (m.target === $app) continue; // rendu complet : déjà traité par apresRendu
      for (const nd of m.addedNodes) if (nd.nodeType === 1) nommer(nd);
    }
  }).observe($app, { childList: true, subtree: true });
}
