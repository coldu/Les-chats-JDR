// Fait lire à js/data.js les données FACTICES de tests/donnees/ au lieu de data/ (sous licence, hors dépôt).
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';

globalThis.fetch = async (url) => {
  const fichier = new URL(`./donnees/${basename(String(url))}`, import.meta.url);
  try {
    const texte = await readFile(fichier, 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(texte) };
  } catch {
    return { ok: false, status: 404, json: async () => ({}) };
  }
};

export const D = await import('../js/data.js');
await D.chargerDonnees('');
