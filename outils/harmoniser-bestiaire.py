#!/usr/bin/env python3
"""Harmonise les fiches de monstres du vault Obsidian (format D&D 2024) pour l'appli.

Usage : python3 outils/harmoniser-bestiaire.py ["/chemin/du/vault"] [--appliquer]
Sans --appliquer : simulation (rien n'est écrit), avec un résumé et quelques différences.
Le script est rejouable : une fiche déjà harmonisée ne change plus.

Dans « ## Statistiques » (fiche principale et annexes) :
  - libellés 2024 : CA, Initiative (ajoutée d'après la Dextérité si absente), PV, Vitesse, FP (PX, BM),
    Résistances, Vulnérabilités, Immunités (dégâts ; états) ;
  - vitesses : « 4,5 m », creusement (au lieu de fouissage/fouissement), « (stationnaire) » ;
  - sections « Actions bonus », « Réactions » ; capacités « (Recharge 5-6) », « (Recharge après un repos court) » ;
  - une « Résistance légendaire » collée à un autre paragraphe retrouve le sien.
Propriétés (frontmatter) lues par l'appli : ca, pv, initiative, vitesse (marche), vol, nage, escalade,
creusement, stationnaire, actions_legendaires, resistance_legendaire ; et pour les fiches AideDD : taille,
type_creature, xp, fp_min, fp_max. L'index « Monstres AideDD » reçoit les vraies vitesses.
"""
import difflib
import pathlib
import re
import sys

args = [a for a in sys.argv[1:] if not a.startswith('--')]
APPLIQUER = '--appliquer' in sys.argv
VAULT = pathlib.Path(args[0]) if args else pathlib.Path(__file__).resolve().parents[2] / 'Obsidian Vault'
BEST = VAULT / '05 - Campagne (MD)' / 'Bestiaire'

PX_FP = {'0': 10, '1/8': 25, '1/4': 50, '1/2': 100, '1': 200, '2': 450, '3': 700, '4': 1100, '5': 1800, '6': 2300, '7': 2900,
         '8': 3900, '9': 5000, '10': 5900, '11': 7200, '12': 8400, '13': 10000, '14': 11500, '15': 13000, '16': 15000,
         '17': 18000, '18': 20000, '19': 22000, '20': 25000, '21': 33000, '22': 41000, '23': 50000, '24': 62000,
         '25': 75000, '26': 90000, '27': 105000, '28': 120000, '29': 135000, '30': 155000}


def fp_valeur(fp):
    fp = str(fp).strip()
    if '/' in fp:
        a, b = fp.split('/')
        return int(a) / int(b)
    try:
        return float(fp.replace(',', '.'))
    except ValueError:
        return 0


def bm(fp):
    return 2 + max(0, int((fp_valeur(fp) - 1) // 4)) if fp_valeur(fp) >= 1 else 2


signe = lambda n: f'+{n}' if n >= 0 else f'−{-n}'
nombre = lambda s: float(s.replace(',', '.'))
entier = lambda v: int(v) if float(v).is_integer() else v


# ── Une ligne de vitesse ──
def vitesse_normale(v):
    v = re.sub(r'(\d+),50\b', r'\1,5', v)
    v = re.sub(r'(\d+),00\b', r'\1', v)
    v = re.sub(r'\b(fouissage|fouissement)\b', 'creusement', v)
    v = v.replace('(en vol stationnaire)', '(stationnaire)').replace('(vol stationnaire)', '(stationnaire)')
    return v


def vitesses(v):
    """« 12 m, vol 24 m (stationnaire), nage 6 m » → {'vitesse': 12, 'vol': 24, 'nage': 6, 'stationnaire': True}"""
    out = {}
    premier = re.match(r'\s*(\d+(?:,\d+)?)\s*m', v)
    out['vitesse'] = entier(nombre(premier.group(1))) if premier else 0
    for mode in ('vol', 'nage', 'escalade', 'creusement'):
        m = re.search(mode + r'\s*(\d+(?:,\d+)?)\s*m', v)
        if m and nombre(m.group(1)) > 0:
            out[mode] = entier(nombre(m.group(1)))
    if 'stationnaire' in v:
        out['stationnaire'] = True
    return out


# ── Mod. de Dextérité d'après le tableau des caractéristiques ──
def mod_dex(bloc):
    lignes = bloc.split('\n')
    for i, l in enumerate(lignes):
        if re.match(r'^\|\s*(\|\s*)?FOR\s*\|\s*DEX', l.replace('| |', '|')) or re.match(r'^\|\s*\|\s*FOR', l) or re.match(r'^\|\s*FOR\s*\|', l):
            for suite in lignes[i + 1:i + 5]:
                cells = [c.strip() for c in suite.strip().strip('|').split('|')]
                if suite.startswith('|---') or not cells:
                    continue
                if cells[0] in ('**Mod.**', 'Mod.', '**Mod**'):
                    return int(cells[2].replace('−', '-').replace('+', ''))
                m = re.search(r'\(([+\-−]\d+)\)', cells[1] if len(cells) > 1 else '')
                if m and not cells[0].startswith('**'):
                    return int(m.group(1).replace('−', '-'))
    return None


# ── Bloc de statistiques (une liste « - **Libellé** valeur ») ──
def harmoniser_bloc(bloc):
    lignes = bloc.split('\n')
    sortie = []
    imm_deg = imm_etat = None
    pos_imm = None
    for l in lignes:
        m = re.match(r'^- \*\*([^*]+)\*\*\s*(.*)$', l)
        if not m:
            sortie.append(l)
            continue
        lab, val = m.group(1).strip(), m.group(2).strip()
        if lab == "Classe d'armure":
            lab = 'CA'
        elif lab == 'Points de vie':
            lab = 'PV'
        elif lab == 'Vitesse':
            val = vitesse_normale(val)
        elif lab == 'Puissance':
            p = re.match(r'([\d/]+)\s*\(([\d\s.]+)\s*PX\)', val)
            if p:
                fp = p.group(1)
                lab, val = 'FP', f"{fp} (PX {p.group(2).replace(' ', '').replace('.', '')}, BM +{bm(fp)})"
        elif lab in ('Résistances aux dégâts', 'Résistances (dégâts)'):
            lab = 'Résistances'
        elif lab in ('Vulnérabilités aux dégâts', 'Vulnérabilités (dégâts)'):
            lab = 'Vulnérabilités'
        elif lab in ('Immunités aux dégâts', 'Immunités (dégâts)'):
            imm_deg = val
            pos_imm = pos_imm if pos_imm is not None else len(sortie)
            continue
        elif lab in ('Immunités aux états', 'Immunités (états)', 'Immunités (conditions)'):
            imm_etat = val
            pos_imm = pos_imm if pos_imm is not None else len(sortie)
            continue
        if lab == 'Résistances' and val.startswith('(dégât)'):
            val = val[len('(dégât)'):].strip()
        sortie.append(f'- **{lab}** {val}')
    if pos_imm is not None:
        sortie.insert(pos_imm, '- **Immunités** ' + ' ; '.join(x for x in (imm_deg, imm_etat) if x))
    texte = '\n'.join(sortie)
    # Initiative (2024) : d'après la Dextérité, juste après la CA
    if not re.search(r'^- \*\*Initiative\*\*', texte, re.M) and re.search(r'^- \*\*CA\*\*', texte, re.M):
        d = mod_dex(texte)
        if d is not None:
            texte = re.sub(r'^(- \*\*CA\*\*[^\n]*)$', lambda mm: f'{mm.group(1)}\n- **Initiative** {signe(d)} ({10 + d})', texte, count=1, flags=re.M)
    return texte


def harmoniser_capacites(t):
    def detail(m):
        prefixe, nom, d = m.group(1), m.group(2), m.group(3)
        d = re.sub(r'(\d)\s*[–‑−]\s*(\d)', r'\1-\2', d)
        d = re.sub(r'^[Rr]echarges?\b', 'Recharge', d)
        d = d.replace('Repos', 'repos')
        return f'{prefixe}***{nom}({d}).***'
    # seulement un nom de capacité en début de ligne : « ***Nom (détail).*** »
    t = re.sub(r'^([-• \t]*)\*\*\*([^*\n(]+?[ \t]*)\(([^()\n]*)\)[ \t]*\.[ \t]*\*\*\*', detail, t, flags=re.M)
    t = re.sub(r'^### Action bonus[ \t]*$', '### Actions bonus', t, flags=re.M)
    t = re.sub(r'^### Réaction[ \t]*$', '### Réactions', t, flags=re.M)
    # « … Résistance légendaire (3/jour). Si … » collée à un autre paragraphe
    t = re.sub(r'(?<=[^\s*])\s+Résistance légendaire \((\d+)/jour\)\.\s+', r'\n\n***Résistance légendaire (\1/jour).*** ', t)
    return t


# ── Frontmatter (YAML simple : clé: valeur, listes en « - ») ──
def lire_fm(texte):
    m = re.match(r'---\n(.*?)\n---\n', texte, re.S)
    return (m.group(1), texte[m.end():]) if m else ('', texte)


def ecrire_fm(fm, cle, valeur):
    lignes = fm.split('\n')
    i = next((n for n, l in enumerate(lignes) if re.match(rf'^{cle}:', l)), None)
    if valeur is None:
        if i is not None:
            del lignes[i]
        return '\n'.join(lignes)
    v = 'true' if valeur is True else (f'"{valeur}"' if isinstance(valeur, str) and re.search(r'[:/#]|^\d', valeur) else str(valeur))
    if i is None:
        lignes.append(f'{cle}: {v}')
    else:
        lignes[i] = f'{cle}: {v}'
    return '\n'.join(lignes)


CLES = ['ca', 'pv', 'initiative', 'vitesse', 'vol', 'nage', 'escalade', 'creusement', 'stationnaire', 'actions_legendaires', 'resistance_legendaire']


def harmoniser_fiche(texte, aidedd):
    fm, corps = lire_fm(texte)
    if not re.search(r'^type:\s*monstre', fm, re.M):
        return texte, {}
    debut = corps.find('## Statistiques')
    if debut < 0:
        return texte, {}
    fin = re.search(r'^## (?!#)', corps[debut + 3:], re.M)
    fin = debut + 3 + fin.start() if fin else len(corps)
    stats = corps[debut:fin]
    # Chaque bloc « - **…** » (fiche et annexes) est harmonisé séparément
    morceaux = re.split(r'(^### Annexe[^\n]*$)', stats, flags=re.M)
    stats = ''.join(harmoniser_bloc(x) if not x.startswith('### Annexe') else x for x in morceaux)
    stats = harmoniser_capacites(stats)
    corps = corps[:debut] + stats + corps[fin:]
    principal = re.split(r'^### Annexe', stats, flags=re.M)[0]
    g = lambda lab: (re.search(r'^- \*\*' + lab + r'\*\*\s*([^\n]+)', principal, re.M) or [None, None])[1]
    props = {}
    if g('CA') and re.match(r'\d+', g('CA')):
        props['ca'] = int(re.match(r'\d+', g('CA')).group(0))
    if g('PV') and re.match(r'\d+', g('PV')):
        props['pv'] = int(re.match(r'\d+', g('PV')).group(0))
    if g('Initiative'):
        i = re.match(r'([+\-−]?\d+)', g('Initiative'))
        if i:
            props['initiative'] = int(i.group(1).replace('−', '-'))
    if g('Vitesse'):
        props.update(vitesses(g('Vitesse')))
    leg = re.search(r'^### Actions légendaires.*?(?=^### |\Z)', principal, re.M | re.S)
    if leg:
        n = re.search(r'(\d+)\s+actions?\s+légendaires?', leg.group(0), re.I)
        props['actions_legendaires'] = int(n.group(1)) if n else 3
    r = re.search(r'\*\*\*Résistance légendaire \((\d+)\s*/\s*jour', principal)
    if r:
        props['resistance_legendaire'] = int(r.group(1))
    for c in CLES:
        fm = ecrire_fm(fm, c, props.get(c))
    if aidedd:
        ligne = re.search(r'^\*([^*\n]+) de taille (TP|P|M|G|TG|Gig)\b', principal, re.M)
        if ligne:
            fm = ecrire_fm(fm, 'taille', ligne.group(2))
            fm = ecrire_fm(fm, 'type_creature', re.sub(r'\s*\(.*\)', '', ligne.group(1)).strip())
        fp = re.search(r'^fp:\s*"?([^"\n]+)"?', fm, re.M)
        if fp:
            fm = ecrire_fm(fm, 'fp_min', fp.group(1))
            fm = ecrire_fm(fm, 'fp_max', fp.group(1))
            if fp.group(1) in PX_FP:
                fm = ecrire_fm(fm, 'xp', PX_FP[fp.group(1)])
    return f'---\n{fm}\n---\n{corps}', props


def harmoniser_index(texte, vitesses_aidedd):
    """Colonne Vitesse de l'index AideDD : les vraies vitesses de chaque fiche."""
    lignes = texte.split('\n')
    entete = next((i for i, l in enumerate(lignes) if l.startswith('| Nom |')), None)
    if entete is None:
        return texte
    cols = [c.strip() for c in lignes[entete].strip('|').split('|')]
    iv = cols.index('Vitesse')
    for n in range(entete + 2, len(lignes)):
        if not lignes[n].startswith('|'):
            break
        cells = lignes[n].strip().strip('|').split('|')
        nom = re.match(r'\s*\[([^\]]+)\]', cells[0])
        if nom and nom.group(1) in vitesses_aidedd:
            cells[iv] = f' {vitesses_aidedd[nom.group(1)]} '
            lignes[n] = '|' + '|'.join(cells) + '|'
    texte = '\n'.join(lignes)
    return texte.replace('initiative (modificateur de Dextérité) et déplacements spéciaux', 'initiative (modificateur de Dextérité) et vitesses')


def main():
    if not BEST.exists():
        sys.exit(f'Bestiaire introuvable : {BEST}')
    changes, total, exemples, vit_aidedd, sans_vitesse = 0, 0, [], {}, []
    for f in sorted(BEST.rglob('*.md')):
        if 'images' in f.parts or f.name in ('Bestiaire.md', 'Monstres AideDD.md'):
            continue
        total += 1
        avant = f.read_text(encoding='utf-8')
        apres, props = harmoniser_fiche(avant, f.parent.name == 'AideDD')
        if f.parent.name == 'AideDD':
            v = re.search(r'^- \*\*Vitesse\*\*\s*([^\n]+)', apres, re.M)
            if v:
                vit_aidedd[re.search(r'^title:\s*"?([^"\n]+)', apres, re.M).group(1)] = v.group(1).strip()
        if props and not props.get('vitesse') and not any(props.get(k) for k in ('vol', 'nage', 'escalade', 'creusement')):
            sans_vitesse.append(f.name)
        if apres != avant:
            changes += 1
            if len(exemples) < 3 and f.parent.name not in [e[0] for e in exemples]:
                exemples.append((f.parent.name, f, avant, apres))
            if APPLIQUER:
                f.write_text(apres, encoding='utf-8')
    idx = BEST / 'Monstres AideDD.md'
    if idx.exists():
        avant = idx.read_text(encoding='utf-8')
        apres = harmoniser_index(avant, vit_aidedd)
        if apres != avant:
            changes += 1
            if APPLIQUER:
                idx.write_text(apres, encoding='utf-8')
    print(f"{'Écrit' if APPLIQUER else 'Simulation'} : {changes} fichier(s) modifié(s) sur {total + 1}.")
    if sans_vitesse:
        print('Sans vitesse lisible :', ', '.join(sans_vitesse))
    if not APPLIQUER:
        for _, f, a, b in exemples:
            print(f'\n===== {f.relative_to(BEST)} =====')
            print(''.join(difflib.unified_diff(a.splitlines(True), b.splitlines(True), n=0))[:3000])


if __name__ == '__main__':
    main()
