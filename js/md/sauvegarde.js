// Panneau MD : sauvegarde complète (fiches, séances, rencontres, Mondes, notes privées, combat) et restauration.
import { store } from '../store.js';
import { S, actions, changeActions, esc, render, toast } from '../ui.js';

const COLLECTIONS = [
  ['chats', 'fiches'], ['seances', 'séances'], ['rencontres', 'rencontres'], ['mondes', 'Mondes'],
  ['notesMD', 'notes privées'], ['combat', 'combat'], ['combatPublic', 'combat (vue des joueurs)'],
];
const FORMAT = 'gardiens-sauvegarde';

export function carteSauvegarde() {
  const R = S.restauration;
  const resume = R ? COLLECTIONS.filter(([k]) => Object.keys(R.collections[k] || {}).length).map(([k, l]) => `${Object.keys(R.collections[k]).length} ${l}`).join(', ') : '';
  return `
    <div class="card stack">
      <div><b>Sauvegarde</b> <span class="muted small">· fiches, séances, rencontres, Mondes, notes privées, combat</span></div>
      <button class="btn block" data-act="sauvegarder">⬇ Télécharger une sauvegarde complète (JSON)</button>
      <label class="btn ghost block pointeur">⬆ Restaurer depuis un fichier…
        <input type="file" accept="application/json,.json" class="sr-only" data-act-change="restaurerFichier"></label>
      ${R ? `<div class="note-md">
        <p class="m-0"><b>${esc(R.nom)}</b> (sauvegarde du ${esc(new Date(R.date).toLocaleString('fr-FR'))}) : ${esc(resume)}.</p>
        <p class="muted small m-4-0">Les documents de la sauvegarde remplacent ceux qui ont le même identifiant ; les autres ne sont pas touchés.</p>
        <div class="row end gap-4 mt-6"><button class="btn ghost sm" data-act="restaurerAnnuler">Annuler</button>
        <button class="btn gold sm" data-act="restaurerConfirmer">Restaurer maintenant</button></div></div>` : ''}
    </div>`;
}

Object.assign(actions, {
  async sauvegarder() {
    try {
      toast('Préparation de la sauvegarde…');
      const collections = {};
      for (const [k] of COLLECTIONS) {
        const l = await store.lireCollection(k);
        collections[k] = Object.fromEntries(l.map(({ id, ...d }) => [id, d]));
      }
      const data = { format: FORMAT, version: 1, date: new Date().toISOString(), collections };
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
      a.download = `gardiens-sauvegarde-${data.date.slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      toast(`Sauvegarde : ${COLLECTIONS.map(([k, l]) => `${Object.keys(collections[k]).length} ${l}`).join(', ')}.`);
    } catch (e) { console.error(e); toast('Échec de la sauvegarde.'); }
  },
  restaurerAnnuler() { S.restauration = null; render(); },
  async restaurerConfirmer() {
    const R = S.restauration;
    if (!R) return;
    S.restauration = null; render();
    let n = 0; let echecs = 0;
    for (const [k] of COLLECTIONS) {
      for (const [id, d] of Object.entries(R.collections[k] || {})) {
        try {
          if (k === 'notesMD') await store.saveNote(id, d.texte || '');
          else await store.setDocument(k, id, d);
          n++;
        } catch (e) { console.error(k, id, e); echecs++; }
      }
    }
    toast(echecs ? `Restauration : ${n} document(s), ${echecs} échec(s) (voir la console).` : `Restauration terminée : ${n} document(s).`);
  },
});

Object.assign(changeActions, {
  async restaurerFichier(el) {
    const f = el.files?.[0];
    el.value = '';
    if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (d?.format !== FORMAT || typeof d.collections !== 'object') return toast("Ce fichier n'est pas une sauvegarde complète des Gardiens.");
      S.restauration = { nom: f.name, date: d.date, collections: d.collections };
      render();
    } catch { toast('Fichier illisible (JSON invalide).'); }
  },
});
