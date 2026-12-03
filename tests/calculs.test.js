// Calculs de js/data.js (PV, CA, sauvegardes, FP, points de magie, XP…) sur des données factices.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { D } from './donnees-factices.js';

// Chat de référence : For 8, Dex 14+1, Con 14, Int 15+2+1, Sag 12, Cha 10, niveau 5 (BM +3)
const chat = (plus = {}) => ({
  race: 'gouttiere', origine: 'ruelle', classe: 'magicien', niveau: 5,
  caracs: { for: 8, dex: 14, con: 14, int: 15, sag: 12, cha: 10 },
  bonusOrigine: { int: 2, dex: 1 }, ameliorations: { int: 1 },
  competences: [], expertises: [], ressources: { forme: 'chat' }, ajust: {},
  ...plus,
});

test('modificateurs et bonus de maîtrise', () => {
  assert.equal(D.mod(8), -1);
  assert.equal(D.mod(15), 2);
  assert.equal(D.mod(20), 5);
  assert.equal(D.fmtMod(3), '+3');
  assert.equal(D.fmtMod(-2), '−2');
  assert.deepEqual([1, 4, 5, 9, 13, 17, 20].map(D.bm), [2, 2, 3, 4, 5, 6, 6]);
});

test('caractéristique finale : origine, améliorations, plafond 20, ajustement du MD', () => {
  assert.equal(D.caracFinale(chat(), 'int'), 18);
  assert.equal(D.caracFinale(chat(), 'dex'), 15);
  assert.equal(D.caracFinale(chat({ ameliorations: { int: 5 } }), 'int'), 20);
  assert.equal(D.caracFinale(chat({ ajust: { 'car.int': [{ v: 1, l: 'Bandeau' }] } }), 'int'), 19);
});

test('PV : les deux formes', () => {
  const c = chat(); // d6, Con +2 : 6+2 puis 4 × (3+1+2)
  assert.equal(D.pvMax(c), 32);
  assert.equal(D.pvChat(c), 16);
  assert.equal(D.pvBonusHumain(c), 16);
  assert.equal(D.pvMax(chat({ ajust: { pvMax: [{ v: 5 }] } })), 37);
  const e = D.etatPV(chat({ ressources: { forme: 'humain', pv: 40, pvTemp: 3 } }));
  assert.deepEqual([e.max, e.pv, e.temp, e.humain], [16, 16, 3, true]);
});

test('CA : armure ajustée, forme de chat, bouclier, bonus magique', () => {
  assert.equal(D.caDe(chat()).total, 12);
  const armure = { type: 'intermediaire', base: 14, bouclier: true, magie: 1 };
  assert.equal(D.caDe(chat({ armure })).total, 12, "en chat, une armure non ajustée ne protège pas");
  assert.equal(D.caDe(chat({ armure: { ...armure, ajustee: true } })).total, 17, 'ajustée : 14 + Dex 2 (max) + 1, sans bouclier');
  assert.equal(D.caDe(chat({ armure, ressources: { forme: 'humain' } })).total, 19, 'humain : 14 + 2 + bouclier 2 + 1');
  assert.equal(D.caDe(chat({ armure: { type: 'lourde', base: 16 }, ressources: { forme: 'humain' } })).total, 16);
});

test('stats de combat : initiative (don Alerte), avantage, perception passive, DD du Ronron', () => {
  const s = D.statsDe(chat());
  assert.equal(s.bm, 3);
  assert.equal(s.init, 5); // Dex 2 + BM 3
  assert.equal(s.initAv, true);
  assert.equal(s.perc, 14); // 10 + Sag 1 + maîtrise 3 (origine)
  assert.equal(s.dd, 12); // 8 + 3 + max(Sag, Cha)
  assert.equal(s.ronron, 3);
  assert.equal(D.statsDe(chat({ origine: 'fontaine', race: 'norvegien' })).init, 2);
});

test('sauvegardes : maîtrise de classe et Réflexes félins en forme de chat', () => {
  assert.equal(D.bonusJds(chat(), 'dex'), 4);
  assert.equal(D.bonusJds(chat({ ressources: { forme: 'humain' } }), 'dex'), 2);
  assert.equal(D.bonusJds(chat(), 'int'), 7);
  assert.equal(D.bonusJds(chat(), 'for'), -1);
});

test('compétences : maîtrise d\'origine, expertise', () => {
  const c = chat({ expertises: ['discretion'] });
  assert.equal(D.niveauComp(c, 'discretion'), 2);
  assert.equal(D.niveauComp(c, 'perception'), 1);
  assert.equal(D.niveauComp(c, 'arcanes'), 0);
  assert.equal(D.bonusComp(c, 'discretion'), 8); // Dex 2 + 2 × 3
});

test('attaque : finesse, maîtrise, bonus', () => {
  const a = D.attaqueDe(chat(), { carac: 'finesse', des: '1d4', maitrise: true, bonus: 1 });
  assert.deepEqual(a, { toucher: 6, degats: '1d4 + 3' });
  assert.equal(D.attaqueDe(chat(), { carac: 'for', des: '1d6' }).degats, '1d6 − 1');
});

test('points de magie selon le type de lanceur', () => {
  assert.deepEqual(D.pmDe(chat()), { nl: 5, max: 27, nivMax: 3 });
  assert.deepEqual(D.pmDe(chat({ classe: 'paladin' })), { nl: 3, max: 14, nivMax: 2 });
  assert.equal(D.typeLanceur(chat({ classe: 'guerrier', sousClasse: 'Sous-classe lanceuse' })), 'tiers');
  assert.deepEqual(D.pmDe(chat({ classe: 'guerrier', sousClasse: 'Sous-classe lanceuse' })), { nl: 2, max: 6, nivMax: 1 });
  assert.deepEqual(D.pmDe(chat({ classe: 'guerrier' })), { nl: 1, max: 4, nivMax: 1 });
  assert.equal(D.listeClasseDe(chat({ classe: 'guerrier', sousClasse: 'Sous-classe lanceuse' })), 'magicien');
});

test('FP : lecture, affichage, FP du groupe, FP équivalent, difficulté', () => {
  assert.equal(D.fpVal('1/4'), 0.25);
  assert.equal(D.fpVal('2,5'), 2.5);
  assert.equal(D.fpTxt(0.25), '1/4');
  assert.equal(D.fpTxt(2.5), '2,5');
  const groupe = (n, niv) => Array.from({ length: n }, () => ({ niveau: niv }));
  assert.equal(D.fpGroupe(groupe(4, 3)), 3);
  assert.equal(D.fpGroupe(groupe(5, 3)), 4);
  assert.equal(D.fpGroupe(groupe(2, 1)), 0.125);
  assert.equal(D.fpGroupe([]), null);
  assert.equal(D.fpEquivalent(0), 0);
  assert.equal(D.fpEquivalent(200), 1);
  assert.equal(D.fpEquivalent(325), 1.5);
  assert.equal(D.fpEquivalent(999999), 30);
  assert.equal(D.difficulte(1, 3).nom, 'Facile');
  assert.equal(D.difficulte(3, 3).nom, 'Équilibrée');
  assert.equal(D.difficulte(4, 3).nom, 'Difficile');
  assert.equal(D.difficulte(5, 3).nom, 'Mortelle');
  assert.equal(D.difficulte(2, null), null);
});

test('expérience : seuil atteint et progression', () => {
  const a = D.xpInfo({ xp: 1000, niveau: 2 });
  assert.deepEqual([a.atteint, a.suiv, a.pct, a.aMonter], [3, 900, 100, true]);
  const b = D.xpInfo({ xp: 500, niveau: 2 });
  assert.deepEqual([b.pct, b.aMonter], [33, false]);
});

test('forme humaine, sauts, traits et usages', () => {
  const c = chat({ bonusFH: 1, ressources: { forme: 'chat', fhRounds: 12 } });
  assert.equal(D.fhMaxDe(c), 6);
  assert.equal(D.fhResteRounds(c), 48);
  assert.equal(D.fmtRounds(48), '4 min 8 rd');
  assert.deepEqual(D.sautsDe(chat({ race: 'norvegien', raceOption: 'bond-extraordinaire', caracs: { for: 10 }, bonusOrigine: {}, ameliorations: {} })), { l: 9, h: 4.5, sansElan: true });
  const traits = D.traitsDe(chat({ race: 'norvegien', raceOption: 'bond-extraordinaire' }));
  assert.equal(traits[0].nom, 'Unique — Option bond');
  const t = D.traitsDe(chat())[0];
  assert.equal(D.usagesMax(t, 5, chat()), 3);
  assert.equal(D.usagesMax(t, 5, chat({ ajust: { 'use.t-a': [{ v: 1 }] } })), 4);
});

test('objets : parchemins, prix cachés, liens', () => {
  const p = D.parcheminDe('boule test');
  assert.equal(p.nom, 'Parchemin de sort (Boule test)');
  assert.equal(p.rarete, 'Peu courant');
  assert.match(p.note, /DD 15, attaque \+7/);
  assert.equal(D.parcheminDe('inconnu'), null);
  assert.equal(D.sansPrixNiRarete('Anneau · Rare · 500 po — Effet.'), 'Anneau — Effet.');
  assert.equal(D.liensMax({ classe: 'artificier', niveau: 14 }), 5);
  assert.equal(D.liensMax({ classe: 'magicien', niveau: 20 }), 3);
});
