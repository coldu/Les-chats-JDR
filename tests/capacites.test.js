// Capacités limitées des monstres : détection dans les fiches (texte inventé) et déroulement des tours.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { debutTour, detecterCapacites, disponible, rendre, utiliser } from '../js/capacites.js';

const FICHE = `
***Souffle (Recharge 5–6).*** Texte.
***Cri (recharge 6).*** Texte.
***Résistance légendaire (3/jour).*** Texte.
***Mot (recharge après un repos court).*** Texte.
***Griffe.*** Rien à suivre.

### Actions légendaires

La bête peut entreprendre 3 actions légendaires, qu'elle récupère au début de son tour.

- **Coup.** Elle frappe.
• Bond (coûte 2 actions). Elle saute.
`;

test('détection dans une fiche', () => {
  const c = detecterCapacites(FICHE);
  assert.deepEqual(c.map((x) => [x.nom, x.type, x.seuil ?? x.max]), [
    ['Souffle', 'd6', 5], ['Cri', 'd6', 6], ['Résistance légendaire', 'charges', 3], ['Mot', 'charges', 1], ['Actions légendaires', 'legact', 3],
  ]);
  assert.deepEqual(c.at(-1).options, [{ nom: 'Coup', cout: 1 }, { nom: 'Bond', cout: 2 }]);
  assert.deepEqual(detecterCapacites(''), []);
});

test('recharge au d6 : seulement quand elle est vide', () => {
  let c = utiliser({ nom: 'Souffle', type: 'd6', seuil: 5 });
  assert.equal(disponible(c), false);
  c = debutTour([c], () => 4).capacites[0];
  assert.equal(disponible(c), false);
  const t = debutTour([c], () => 5);
  assert.equal(disponible(t.capacites[0]), true);
  assert.match(t.messages[0], /rechargé/);
  assert.deepEqual(debutTour(t.capacites, () => 1).messages, []);
});

test('recharge en tours, réserves et actions légendaires', () => {
  let t = utiliser({ nom: 'Charge', type: 'tours', max: 2 });
  t = debutTour([t]).capacites[0];
  assert.equal(disponible(t), false);
  t = debutTour([t]).capacites[0];
  assert.equal(disponible(t), true);

  const r = utiliser({ nom: 'Résistance', type: 'charges', max: 1 });
  assert.equal(disponible(r), false);
  assert.equal(disponible(debutTour([r]).capacites[0]), false, 'les utilisations par jour ne reviennent pas');
  assert.equal(disponible(rendre(r)), true);

  const l = utiliser({ nom: 'Actions légendaires', type: 'legact', max: 3 }, 2);
  assert.equal(disponible(l, 2), false);
  assert.equal(disponible(l, 1), true);
  assert.equal(utiliser(l, 2), l, 'pas assez : rien ne change');
  assert.equal(disponible(debutTour([l]).capacites[0], 3), true);
});
