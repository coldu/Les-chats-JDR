// Outils purs de js/outils.js : écritures champ par champ, opérations atomiques, dés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appliquerPatch, cheminsModifies, lancerDes, lireChemin, op, resultatD20 } from '../js/outils.js';

test('cheminsModifies : seuls les champs changés, en chemins', () => {
  const avant = { pv: 10, pvTemp: 0, usages: { a: 1, b: 2 }, pvTempAvant: 3 };
  const apres = { pv: 7, pvTemp: 0, usages: { a: 1, b: 3, c: 1 } };
  assert.deepEqual(cheminsModifies('ressources', avant, apres), {
    'ressources.pv': 7,
    'ressources.usages.b': 3,
    'ressources.usages.c': 1,
    'ressources.pvTempAvant': op.suppr(),
  });
  assert.deepEqual(cheminsModifies('ressources', avant, structuredClone(avant)), {});
});

test('cheminsModifies : clé exotique → objet entier', () => {
  assert.deepEqual(cheminsModifies('r', { 'a.b': 1 }, { 'a.b': 2 }), { r: { 'a.b': 2 } });
});

test("deux appareils : les patchs ne s'écrasent pas", () => {
  const serveur = { ressources: { pv: 10, ronronUtilise: 0 }, xp: 100, bourse: { chat: 10 } };
  const copie = structuredClone(serveur.ressources);
  // Appareil du joueur : un Ronron ; appareil du MD : −3 PV, tous deux à partir de la même copie
  appliquerPatch(serveur, cheminsModifies('ressources', copie, { ...copie, ronronUtilise: 1 }));
  appliquerPatch(serveur, cheminsModifies('ressources', copie, { ...copie, pv: 7 }));
  appliquerPatch(serveur, { xp: op.inc(50) });
  appliquerPatch(serveur, { xp: op.inc(25), 'bourse.chat': op.inc(-4), 'bourse.ulthar': op.inc(4) });
  assert.deepEqual(serveur, { ressources: { pv: 7, ronronUtilise: 1 }, xp: 175, bourse: { chat: 6, ulthar: 4 } });
});

test('appliquerPatch : ajout sans doublon, suppression, chemins profonds', () => {
  const d = { inventaire: [{ id: 1 }] };
  appliquerPatch(d, { inventaire: op.ajoute({ id: 1 }, { id: 2 }), 'a.b.c': 5 });
  assert.deepEqual(d, { inventaire: [{ id: 1 }, { id: 2 }], a: { b: { c: 5 } } });
  appliquerPatch(d, { 'a.b.c': op.suppr() });
  assert.deepEqual(d.a, { b: {} });
  assert.equal(lireChemin({ a: { b: 2 } }, 'a.b'), 2);
  assert.equal(lireChemin({ a: null }, 'a.b'), undefined);
});

test('lancerDes : expressions, signes, bonus', () => {
  const toujours = (v) => () => v;
  assert.equal(lancerDes('1d8 + 3', toujours(5)).total, 8);
  assert.equal(lancerDes('2d6+1d4−1', toujours(2)).total, 5);
  assert.equal(lancerDes('d20', toujours(17)).total, 17);
  assert.equal(lancerDes('1d6 - 2', toujours(1)).total, -1);
  const r = lancerDes('2d6 + 3', toujours(4));
  assert.equal(r.texte, '2d6 [4, 4] + 3');
  assert.equal(lancerDes('abc'), null);
  assert.equal(lancerDes(''), null);
  for (let i = 0; i < 200; i++) {
    const v = lancerDes('1d20').total;
    assert.ok(v >= 1 && v <= 20);
  }
});

test('resultatD20 : avantage, désavantage, critiques', () => {
  assert.deepEqual(resultatD20([7], 3), { garde: 7, total: 10, critique: false, echec: false });
  assert.equal(resultatD20([7, 15], 3, 'avantage').total, 18);
  assert.equal(resultatD20([7, 15], 3, 'desavantage').total, 10);
  assert.equal(resultatD20([20], 0).critique, true);
  assert.equal(resultatD20([1, 1], 5, 'avantage').echec, true);
});
