// Panneau MD : journal des derniers jets de dés des Gardiens (lancés depuis leur fiche).
import { store } from '../store.js';
import { S, actions, esc, render, toast } from '../ui.js';

const heure = (t) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

export function journalJets(n = 8) {
  const l = (S.jets || []).slice(0, n);
  return `
    <div class="section-title"><h3>🎲 Derniers jets</h3>${l.length ? '<button class="btn sm ghost" data-act="jetsVider">Vider</button>' : ''}</div>
    <div class="card jets-journal" aria-live="polite">
      ${l.length ? l.map((j) => `<div class="jet-ligne">
        <span class="muted small">${heure(j.t)}</span>
        <span class="grow"><b>${esc(j.chat)}</b> · ${esc(j.libelle)}${j.parMD ? ' <span class="muted small">(par le MD)</span>' : ''}<br><span class="muted small">${esc(j.detail || '')}</span></span>
        <b class="jet-val ${j.critique ? 'crit' : j.echec ? 'rate' : ''}">${j.total}</b>
      </div>`).join('') : '<p class="muted small m-0">Aucun jet pour l\'instant. Les joueurs lancent depuis leur fiche (clic sur un bonus).</p>'}
    </div>`;
}

Object.assign(actions, {
  async jetsVider() {
    const l = S.jets || [];
    S.jets = []; render();
    try { await Promise.all(l.map((j) => store.removeDocument('jets', j.id))); toast('Journal des jets vidé.'); }
    catch (e) { console.error(e); toast('Échec.'); }
  },
});
