// Panneau MD : groupe de la soirée (présents ou séance).
import { fpGroupe, fpTxt } from '../data.js';
import { changeActions, esc, render, S } from '../ui.js';

export const lirePresents = () => { try { return new Set(JSON.parse(localStorage.getItem('md-presents') || '[]')); } catch { return new Set(); } };

export function ecrirePresents(set) { try { localStorage.setItem('md-presents', JSON.stringify([...set])); } catch { /* stockage indisponible */ } }

export const catsDe = (ids) => (ids || []).map((id) => S.cats.find((c) => c.id === id)).filter(Boolean);

// Groupe de référence pour les calculs : la table de ce soir, ou les participants d'une séance
export function groupeActif() {
  const src = S.groupeSrc || 'soir';
  if (src !== 'soir') {
    const se = S.seances.find((x) => x.id === src);
    if (se) return { nom: se.titre || 'Séance', cats: catsDe(se.participants) };
  }
  const p = lirePresents();
  return { nom: 'Table de ce soir', cats: S.cats.filter((c) => p.has(c.id)) };
}

export function choixGroupe(compact = false) {
  const g = groupeActif();
  const fg = fpGroupe(g.cats);
  const moy = g.cats.length ? g.cats.reduce((a, c) => a + (Number(c.niveau) || 1), 0) / g.cats.length : 0;
  return `
    <div class="card groupe-card">
      <div class="row nowrap">
        <label class="grow small"><span class="muted">Joueurs</span>
          <select data-act-change="groupeSrc"><option value="soir" ${(S.groupeSrc || 'soir') === 'soir' ? 'selected' : ''}>Table de ce soir (${lirePresents().size})</option>
          ${[...S.seances].sort((a, b) => (b.date || '').localeCompare(a.date || '')).map((se) => `<option value="${se.id}" ${S.groupeSrc === se.id ? 'selected' : ''}>${esc(se.titre || 'Séance')}${se.date ? ` · ${esc(se.date)}` : ''}</option>`).join('')}</select></label>
        <div class="fp-groupe"><span class="muted small">FP du groupe</span><b>${fg == null ? '—' : fpTxt(fg)}</b></div>
      </div>
      ${compact && g.cats.length ? '' : `<p class="muted small m-4-0">${g.cats.length ? `${g.cats.length} Gardien${g.cats.length > 1 ? 's' : ''} · niveau moyen ${String(Math.round(moy * 10) / 10).replace('.', ',')} — ${g.cats.map((c) => esc(c.nom || '?')).join(', ')}` : 'Aucun Gardien : coche les présents dans l\'onglet Table, ou choisis une séance.'}</p>`}
      ${compact ? '' : '<p class="muted small m-2-0">Monstre seul : FP = FP du groupe. Plusieurs monstres : leur FP équivalent doit s\'en approcher. Rappel : en chat, les Gardiens n\'ont que la moitié de leurs PV.</p>'}
    </div>`;
}

Object.assign(changeActions, {
  groupeSrc(el) { S.groupeSrc = el.value; render(); },
});
