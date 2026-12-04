// Battle map : génération cohérente (tout est accessible), déterminisme, placement des combattants.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { campJeton, chute, couche, coucheEnMode, coucheTrajet, distance3D, heurt, hostiles, volApres, caseDeBord, cheminValide, coutNiveau, vitessesDuTexte, coutChemin, distanceCases, enMetres, prolongerChemin, resteMetres, zoneDeplacement, zoneRestante, DISPOSITIONS, genererCarte, placer, retoucherCarte, tailleSuggeree, THEMES } from '../js/carte.js';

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

test('terrain difficile : généré sur des cases praticables, coût double, retouchable par le MD', () => {
  let total = 0;
  for (const theme of Object.keys(THEMES)) for (let g = 1; g <= 4; g++) {
    const c = genererCarte({ theme, w: 30, h: 22, graine: g, n: 6 });
    for (const k of c.cases.flat()) if (k.difficile) { total++; assert.ok(!k.bloque && !k.eau, theme); }
  }
  assert.ok(total > 0, 'au moins une plaque de terrain difficile');
  const vide = { w: 9, h: 9, cases: Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => ({ bloque: false, eau: false, couches: [] }))) };
  const r = retoucherCarte(vide, ['5,4']);
  assert.equal(zoneDeplacement(r, { x: 4, y: 4 }, 9).get('5,4'), 2);
  assert.equal(zoneDeplacement(vide, { x: 4, y: 4 }, 9).get('5,4'), 1, 'la carte d\'origine n\'est pas modifiée');
  assert.equal(retoucherCarte(r, ['5,4']).cases[4][5].difficile, false);
});

test('parcours d\'un tour : fil d\'Ariane, reste du déplacement, retour en arrière', () => {
  const vide = { w: 12, h: 12, cases: Array.from({ length: 12 }, () => Array.from({ length: 12 }, () => ({ bloque: false, eau: false, couches: [] }))) };
  vide.cases[5][3].difficile = true;
  const depart = [{ x: 1, y: 5 }];
  // 3 cases vers la droite, dont une difficile : 4 cases dépensées sur 6
  const c1 = prolongerChemin(vide, depart, { x: 4, y: 5 }, 9);
  assert.ok(c1 && cheminValide(vide, c1, 9));
  assert.ok(coutChemin(vide, c1) <= 4);
  // Le plus court chemin évite la case difficile s'il le peut (diagonales gratuites) : 3 cases
  assert.equal(coutChemin(vide, c1), 3);
  assert.equal(resteMetres(vide, c1, 9), 4.5);
  // La suite part de la position actuelle avec le reste : 3 cases de plus, pas 4
  assert.ok(prolongerChemin(vide, c1, { x: 7, y: 5 }, 9));
  assert.equal(prolongerChemin(vide, c1, { x: 8, y: 5 }, 9), null);
  // Retour en arrière : le fil est coupé, le mouvement rendu
  const loin = prolongerChemin(vide, c1, { x: 7, y: 5 }, 9);
  assert.equal(resteMetres(vide, loin, 9), 0);
  const c2 = prolongerChemin(vide, loin, c1[1], 9);
  assert.deepEqual(c2, c1.slice(0, 2));
  assert.equal(resteMetres(vide, c2, 9), 7.5);
  // La zone restante contient les cases du fil (pour revenir) et pas plus loin que le reste
  const z = zoneRestante(vide, c1, 9);
  assert.ok(z.has('1,5') && z.has('7,5') && !z.has('8,5'));
  // Un parcours qui saute une case ou dépasse la vitesse est refusé
  assert.ok(!cheminValide(vide, [{ x: 1, y: 5 }, { x: 3, y: 5 }], 9));
  assert.ok(!cheminValide(vide, Array.from({ length: 8 }, (_, i) => ({ x: 1 + i, y: 6 })), 9));
  assert.ok(!cheminValide(vide, [{ x: 1, y: 5 }, { x: 2, y: 5 }], 9, [{ x: 2, y: 5 }]), 'arrivée sur une case occupée');
});

test('déplacement : ennemis infranchissables, trajets droits, vol, nage, escalade, terrain ignoré', () => {
  const vide = () => ({ w: 12, h: 12, cases: Array.from({ length: 12 }, () => Array.from({ length: 12 }, () => ({ bloque: false, eau: false, couches: [] }))) });
  const c = vide();
  // Un mur d'ennemis : on le contourne (allié : on le traverse sans s'y arrêter)
  const ennemis = [{ x: 5, y: 4 }, { x: 5, y: 5 }, { x: 5, y: 6 }];
  const z = zoneDeplacement(c, { x: 3, y: 5 }, 4.5, ennemis, { bloquants: ennemis });
  assert.ok(!z.has('6,5'), 'pas à travers les ennemis');
  assert.ok(zoneDeplacement(c, { x: 3, y: 5 }, 4.5, ennemis).has('6,5'), 'à travers des alliés');
  // Trajet en ligne droite puis diagonale, sans zigzag : 3 cases vers le haut puis 2 en diagonale
  const t = prolongerChemin(c, [{ x: 2, y: 9 }], { x: 4, y: 4 }, 9);
  const longueur = t.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - t[i].x, p.y - t[i].y), 0);
  assert.ok(Math.abs(longueur - (3 + 2 * Math.SQRT2)) < 1e-9, `trajet sans détour (${longueur})`);
  // Eau : double à pied, simple à la nage ou en vol ; terrain difficile ignoré
  c.cases[5][4].eau = true; c.cases[5][6].difficile = true;
  assert.equal(zoneDeplacement(c, { x: 5, y: 5 }, 9).get('4,5'), 2);
  assert.equal(zoneDeplacement(c, { x: 5, y: 5 }, 9, [], { mode: 'nage' }).get('4,5'), 1);
  assert.equal(zoneDeplacement(c, { x: 5, y: 5 }, 9, [], { ignore: true }).get('6,5'), 1);
  // Un meuble se franchit en volant ou en escaladant, pas à pied, et on ne s'arrête pas dessus
  const m = vide();
  for (let y = 0; y < 12; y++) { m.cases[y][6].bloque = true; m.cases[y][6].massif = false; }
  assert.equal(prolongerChemin(m, [{ x: 5, y: 5 }], { x: 7, y: 5 }, 9), null);
  const vol = prolongerChemin(m, [{ x: 5, y: 5 }], { x: 7, y: 5 }, { marche: 9, vol: 9 }, [], { mode: 'vol' });
  assert.ok(vol && vol.at(-1).m === 'vol');
  assert.ok(cheminValide(m, vol, { marche: 9, vol: 9 }));
  assert.ok(!cheminValide(m, vol, { marche: 9 }), 'pas de vitesse de vol : refusé');
  assert.equal(prolongerChemin(m, [{ x: 5, y: 5 }], { x: 6, y: 5 }, { marche: 9, vol: 9 }, [], { mode: 'vol' }), null);
  // Bonus du MD : 1,5 m de plus
  assert.equal(resteMetres(c, [{ x: 1, y: 1 }], 9, { bonus: 1.5 }), 10.5);
  assert.deepEqual(vitessesDuTexte('12 m, vol 24 m'), { marche: 12, vol: 24, nage: 0, escalade: 0, creusement: 0 });
  assert.equal(vitessesDuTexte('0 m, vol 12 m (stationnaire)').marche, 0);
  assert.equal(vitessesDuTexte('4,5 m, vol 18 m').marche, 4.5);
  assert.equal(vitessesDuTexte('9 m, fouissage 3 m').creusement, 3);
  assert.equal(vitessesDuTexte('').marche, 9);
});

test('relief : escalader coûte, escaliers et vol non ; génération et retouches cohérentes', () => {
  const c = { w: 10, h: 10, cases: Array.from({ length: 10 }, () => Array.from({ length: 10 }, () => ({ bloque: false, eau: false, couches: [] }))) };
  for (let y = 0; y < 10; y++) for (let x = 5; x < 10; x++) c.cases[y][x].h = 1; // estrade de 3 m à droite
  // Sans escalier : 1 case + 4 cases d'escalade (2 avec une vitesse d'escalade), rien en volant
  assert.equal(zoneDeplacement(c, { x: 4, y: 5 }, 9).get('5,5'), 5);
  assert.equal(zoneDeplacement(c, { x: 4, y: 5 }, 9, [], { mode: 'escalade' }).get('5,5'), 3);
  assert.equal(zoneDeplacement(c, { x: 4, y: 5 }, 9, [], { mode: 'vol' }).get('5,5'), 1);
  // Avec un escalier, on monte normalement ; le chemin passe par l'escalier s'il est moins cher
  const r = retoucherCarte(c, [], {}, ['5,2']);
  assert.equal(zoneDeplacement(r, { x: 4, y: 2 }, 9).get('5,2'), 1);
  const ch = prolongerChemin(r, [{ x: 4, y: 3 }], { x: 6, y: 3 }, 9);
  assert.ok(ch.some((p) => p.x === 5 && p.y === 2), 'passe par l\'escalier');
  assert.ok(cheminValide(r, ch, 9));
  assert.equal(coutNiveau({ h: 0 }, { h: 2, rampe: true }), 8, 'un escalier ne franchit qu\'un niveau');
  // Retouche : niveau imposé
  assert.equal(retoucherCarte(c, [], { '1,1': 2 }).cases[1][1].h, 2);
  // Génération : chaque zone en relief a au moins un accès (escalier ou pente), jamais de relief sur une porte
  for (const theme of Object.keys(THEMES)) for (let g = 1; g <= 3; g++) {
    const m = genererCarte({ theme, w: 30, h: 22, graine: g, n: 6 });
    const f = m.cases.flat();
    if (f.some((k) => k.h)) assert.ok(f.some((k) => k.rampe), `${theme} ${g} : des accès`);
    for (const k of f) if (k.porte !== undefined) assert.ok(!k.h, `${theme} : porte au sol`);
  }
});

test('camps : alliés avec les joueurs, neutres sans blocage', () => {
  assert.equal(campJeton({ type: 'chat' }), 'joueurs');
  assert.equal(campJeton({ type: 'monstre' }), 'ennemis');
  assert.equal(campJeton({ type: 'monstre', camp: 'allie' }), 'allies');
  assert.equal(campJeton({ type: 'monstre', camp: 'neutre' }), 'neutres');
  assert.ok(hostiles('joueurs', 'ennemis'));
  assert.ok(hostiles('ennemis', 'allies'));
  assert.ok(!hostiles('joueurs', 'allies'));
  assert.ok(!hostiles('neutres', 'ennemis'));
  assert.ok(!hostiles('joueurs', 'neutres'));
});

test('placer : alliés du côté des joueurs, neutres placés sur des cases distinctes', () => {
  const carte = genererCarte({ theme: 'donjon', w: 28, h: 21, graine: 3, n: 8 });
  const eq = [
    { k: 'j1', camp: 'joueurs' }, { k: 'j2', camp: 'joueurs' }, { k: 'a1', camp: 'allies' },
    { k: 'e1', camp: 'ennemis' }, { k: 'e2', camp: 'ennemis' }, { k: 'n1', camp: 'neutres' }, { k: 'n2', camp: 'neutres' },
  ];
  const pos = placer(carte, eq, 'face', 5);
  assert.equal(Object.keys(pos).length, eq.length);
  assert.equal(new Set(Object.values(pos).map((p) => `${p.x},${p.y}`)).size, eq.length);
  const moyX = (l) => l.reduce((s, k) => s + pos[k].x, 0) / l.length;
  assert.ok(pos.a1.x < moyX(['e1', 'e2']), 'allié du côté des joueurs');
});

test('volApres : un trajet fini en vol laisse en l\'air, sans trajet rien ne change', () => {
  assert.equal(volApres([{ x: 0, y: 0 }, { x: 1, y: 0, m: 'vol' }]), true);
  assert.equal(volApres([{ x: 0, y: 0, m: 'vol' }, { x: 1, y: 0 }], true), false);
  assert.equal(volApres([{ x: 0, y: 0 }], true), true);
  assert.equal(volApres(null, false), false);
});

test('couches : sol et altitudes séparés', () => {
  assert.equal(couche({}), 0);
  assert.equal(couche({ vol: true }), 1);
  assert.equal(couche({ vol: true, alt: 3 }), 3);
  assert.equal(coucheEnMode({}, 'vol'), 1);
  assert.equal(coucheEnMode({ vol: true, alt: 2 }, 'vol'), 2);
  assert.equal(coucheEnMode({ vol: true, alt: 2 }, 'marche'), 0);
  assert.equal(coucheTrajet({}, [{ x: 0, y: 0 }, { x: 1, y: 0, m: 'vol' }]), 1);
  assert.equal(coucheTrajet({}, [{ x: 0, y: 0 }, { x: 1, y: 0 }]), 0);
});

test('heurt : premier pas sur une présence invisible', () => {
  const ch = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }];
  assert.equal(heurt(ch, [{ x: 2, y: 0 }]), 2);
  assert.equal(heurt(ch, [{ x: 0, y: 0 }]), -1, 'la case de départ ne compte pas');
  assert.equal(heurt(ch, []), -1);
});

test('distance3D et chute', () => {
  assert.deepEqual(distance3D({ x: 0, y: 0 }, { x: 1, y: 0 }, 0, 6), { metres: 6, horizontal: 1.5, vertical: 6 });
  assert.equal(distance3D({ x: 0, y: 0 }, { x: 4, y: 0 }, 0, 3).metres, 6);
  assert.deepEqual(chute(2), { metres: 6, des: 2 });
  assert.equal(chute(30).des, 20);
});
