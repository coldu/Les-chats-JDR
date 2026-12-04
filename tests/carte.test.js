// Battle map : génération cohérente (tout est accessible), déterminisme, placement des combattants.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { caseDeBord, distanceCases, enMetres, zoneDeplacement, DISPOSITIONS, genererCarte, placer, tailleSuggeree, THEMES } from '../js/carte.js';

// Toutes les cases libres sont reliées entre elles (pas d'îlot inaccessible)
function connexe(carte) {
  const { w, h, cases } = carte;
  const libres = []; cases.forEach((l, y) => l.forEach((k, x) => { if (!k.bloque) libres.push([x, y]); }));
  if (!libres.length) return false;
  const vu = new Set([libres[0].join()]); const pile = [libres[0]];
  while (pile.length) {
    const [x, y] = pile.pop();
    for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
      const nx = x + dx; const ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < w && ny < h && !cases[ny][nx].bloque && !vu.has(`${nx},${ny}`)) { vu.add(`${nx},${ny}`); pile.push([nx, ny]); }
    }
  }
  return vu.size === libres.length;
}

test('taille suggérée selon le nombre de combattants', () => {
  assert.deepEqual(tailleSuggeree(1), { w: 24, h: 18 });
  assert.deepEqual(tailleSuggeree(10), { w: 28, h: 21 });
  assert.deepEqual(tailleSuggeree(500), { w: 60, h: 45 });
  assert.ok(tailleSuggeree(20).w > tailleSuggeree(6).w);
});

test('chaque thème : carte cohérente, assez de place, déterministe', () => {
  for (const theme of Object.keys(THEMES)) {
    for (let graine = 1; graine <= 25; graine++) {
      const c = genererCarte({ theme, w: 20, h: 15, graine, n: 10 });
      assert.equal(c.cases.length, 15); assert.equal(c.cases[0].length, 20);
      assert.ok(connexe(c), `${theme} ${graine} : îlot inaccessible`);
      const libres = c.cases.flat().filter((k) => !k.bloque && !k.eau).length;
      assert.ok(libres >= 40, `${theme} ${graine} : trop peu de place (${libres})`);
      for (const k of c.cases.flat()) for (const couche of k.couches) assert.ok(couche.t && couche.r >= 0 && couche.r <= 3);
    }
    assert.deepEqual(genererCarte({ theme, graine: 42 }), genererCarte({ theme, graine: 42 }));
    assert.notDeepEqual(genererCarte({ theme, graine: 42 }), genererCarte({ theme, graine: 43 }));
  }
});

test('placement : cases libres, distinctes, et disposition respectée', () => {
  const carte = genererCarte({ theme: 'foret', w: 20, h: 15, graine: 3, n: 10 });
  const equipes = [...Array(4)].map((_, i) => ({ k: `j${i}`, camp: 'joueurs' })).concat([...Array(6)].map((_, i) => ({ k: `e${i}`, camp: 'ennemis' })));
  for (const d of Object.keys(DISPOSITIONS)) {
    const pos = placer(carte, equipes, d, 5);
    const l = Object.values(pos);
    assert.equal(l.length, 10, d);
    assert.equal(new Set(l.map((p) => `${p.x},${p.y}`)).size, 10, `${d} : deux combattants sur la même case`);
    for (const p of l) assert.ok(!carte.cases[p.y][p.x].bloque && !carte.cases[p.y][p.x].eau, d);
  }
  const moy = (pos, camp) => { const l = equipes.filter((e) => e.camp === camp).map((e) => pos[e.k]); return l.reduce((a, p) => a + p.x, 0) / l.length; };
  const face = placer(carte, equipes, 'face', 5);
  assert.ok(moy(face, 'joueurs') < moy(face, 'ennemis'), 'face à face : joueurs à gauche');
  const dist = (pos, camp) => { const l = equipes.filter((e) => e.camp === camp).map((e) => pos[e.k]); return l.reduce((a, p) => a + Math.hypot(p.x - 9.5, p.y - 7), 0) / l.length; };
  const enc = placer(carte, equipes, 'encercles', 5);
  assert.ok(dist(enc, 'joueurs') < dist(enc, 'ennemis'), 'encerclés : joueurs au centre');
  const p = caseDeBord(carte, Object.values(face), 1, 2);
  assert.ok(p.x >= 15 && !carte.cases[p.y][p.x].bloque, 'renfort sur le bord est');
});

test('distances et zone de déplacement (9 m = 6 cases)', () => {
  assert.equal(distanceCases({ x: 0, y: 0 }, { x: 4, y: 3 }), 4);
  assert.equal(enMetres(6), '9 m');
  assert.equal(enMetres(3), '4,5 m');
  // Carte ouverte de 15×15 : 6 cases dans toutes les directions, diagonales comprises
  const vide = { w: 15, h: 15, cases: Array.from({ length: 15 }, () => Array.from({ length: 15 }, () => ({ bloque: false, eau: false, couches: [] }))) };
  const z = zoneDeplacement(vide, { x: 7, y: 7 }, 9);
  assert.equal(z.size, 13 * 13 - 1);
  assert.ok(z.has('13,13') && !z.has('14,7'));
  // Mur vertical percé d'une porte : il faut le contourner
  for (let y = 0; y < 15; y++) if (y !== 2) vide.cases[y][9].bloque = true;
  const z2 = zoneDeplacement(vide, { x: 7, y: 7 }, 9);
  assert.ok(!z2.has('10,7'), 'le mur arrête le déplacement');
  assert.ok(z2.has('10,2') === false && z2.has('9,2'), 'la porte est à 5 cases : on la franchit à peine');
  // L'eau compte double, une case occupée n'est pas une arrivée
  vide.cases[7][6].eau = true;
  assert.equal(zoneDeplacement(vide, { x: 7, y: 7 }, 9).get('6,7'), 2);
  assert.ok(!zoneDeplacement(vide, { x: 7, y: 7 }, 9, [{ x: 8, y: 8 }]).has('8,8'));
});

test('cohérence du dessin : murs, portes, sentiers, fourrés', () => {
  const COTES = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  for (const theme of Object.keys(THEMES)) {
    for (let graine = 1; graine <= 20; graine++) {
      const c = genererCarte({ theme, w: 28, h: 21, graine, n: 10 });
      for (const [y, l] of c.cases.entries()) {
        for (const [x, k] of l.entries()) {
          assert.ok(!k.couches.some((z) => /^(wall|inner|path|track)/.test(z.t)), `${theme} ${graine} : tuile de mur ou de chemin posée`);
          if (k.massif) assert.ok(k.bloque && !k.couches.length, 'une case massive est bloquante et vide');
          if (k.porte != null) {
            const [dx, dy] = COTES[k.porte];
            assert.ok(!k.bloque && c.cases[y + dy]?.[x + dx]?.massif, `${theme} ${graine} : porte (${x},${y}) qui ne donne pas sur un mur`);
          }
        }
      }
      if (!THEMES[theme].bordFerme && theme === 'foret') {
        assert.ok(c.cases.flat().every((k) => !k.massif), 'forêt : pas de roche, les recoins isolés deviennent des fourrés');
        for (const s of c.sentiers) {
          for (const [i, [x, y]] of s.entries()) {
            assert.ok(!c.cases[y][x].bloque, 'sentier praticable');
            if (i) assert.ok(Math.abs(x - s[i - 1][0]) + Math.abs(y - s[i - 1][1]) <= 2, 'sentier sans saut');
          }
        }
      }
    }
  }
});
