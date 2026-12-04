#!/usr/bin/env python3
"""Synchronise l'appli avec le vault Obsidian (le canon de la campagne).

Usage : python3 outils/sync-vault.py ["/chemin/vers/Obsidian Vault"]
Sans argument, cherche le vault à côté du dossier de l'appli (../Obsidian Vault).
Lancé automatiquement avant chaque « firebase deploy » (voir firebase.json).

Génère dans data/ (tout vient du vault, ne rien modifier à la main) :
  competences.json ← 02 - Règles/Compétences.md
  classes.json     ← 02 - Règles/Classes/*.md + Tables D&D/Emplacements de sorts.md
  regles.json      ← 02 - Règles/Tables D&D/*.md
  races.json       ← 03 - Personnages/Races/*.md
  origines.json    ← 03 - Personnages/Origines/Origines des Chats.md
  socle.json       ← Socle commun de « Races des Chats »
  objets.json      ← 06 - Objets/*.md
  sorts.json       ← 02 - Règles/Sorts.md
  options.json     ← 02 - Règles/Dons, Manifestations occultes, Manœuvres
  oneshots.json    ← 05 - Campagne (MD)/One-shots (section « Rencontres prêtes (appli) »)
  mondes.json      ← 01 - Univers/Mondes (fiches categorie: monde + tables de rencontres des lieux)
  bestiaire.json   ← 05 - Campagne (MD)/Bestiaire et Évidés (+ images dans assets/monstres/)
"""
import json, re, sys, unicodedata
from pathlib import Path

APP = Path(__file__).resolve().parent.parent
DATA = APP / 'data'
vault = Path(sys.argv[1]).expanduser() if len(sys.argv) > 1 else APP.parent / 'Obsidian Vault'
if not (vault / '03 - Personnages').exists():
    print(f'⚠ Vault introuvable ({vault}) : données non synchronisées, on garde la version actuelle.')
    sys.exit(0)
DATA.mkdir(exist_ok=True)
try:
    from PIL import Image
except ImportError:
    Image = None

# Identifiants stables déjà utilisés par les fiches enregistrées et par le code
IDS_RACES = {'chat-de-gouttiere': 'gouttiere', 'cornish-rex': 'cornish', 'maine-coon': 'mainecoon', 'scottish-fold': 'scottish'}
IDS_ORIGINES = {'gardien-de-la-fontaine': 'fontaine', 'chat-de-bibliotheque': 'bibliotheque', 'chat-de-ruelle': 'ruelle',
                'familier-de-manoir': 'manoir', 'eclaireur-du-reve': 'eclaireur'}

def slug(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode()
    return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')

def nettoie(md):
    md = re.sub(r'!\[\[[^\]]*\]\]', '', md)
    md = re.sub(r'\[\[([^\]|#]*)(?:#[^\]|]*)?\|([^\]]*)\]\]', r'\2', md)
    md = re.sub(r'\[\[([^\]|#]*)(?:#[^\]]*)?\]\]', r'\1', md)
    return md.strip()

def sans_md(t):
    return re.sub(r'\*+([^*]+)\*+', r'\1', nettoie(t)).strip()

def frontmatter(txt):
    fm = {}
    m = re.match(r'^---\n(.*?)\n---\n', txt, re.S)
    if m:
        for line in m.group(1).splitlines():
            mm = re.match(r'^(\w+):\s*"?([^"]*)"?\s*$', line)
            if mm: fm[mm.group(1)] = mm.group(2)
    return fm, (txt[m.end():] if m else txt)

def section(corps, titre, niveau='##'):
    m = re.search(rf'^{niveau} {re.escape(titre)}[^\n]*\n(.*?)(?=^{niveau} |\Z)', corps, re.S | re.M)
    return m.group(1) if m else ''

def exporter_image(nom_fichier, dossier, ident, taille=480):
    trouve = next(iter(vault.rglob(nom_fichier)), None)
    if not trouve: return None
    out = APP / 'assets' / dossier
    out.mkdir(parents=True, exist_ok=True)
    if Image:
        dest = out / (ident + '.webp')
        if not dest.exists() or dest.stat().st_mtime < trouve.stat().st_mtime:
            im = Image.open(trouve).convert('RGBA')
            im.thumbnail((taille, taille))
            im.save(dest, 'WEBP', quality=80)  # transparence conservée
    else:
        dest = out / (ident + trouve.suffix.lower())
        if not dest.exists(): dest.write_bytes(trouve.read_bytes())
    return f'assets/{dossier}/{dest.name}'

def tables(md):
    """Tous les tableaux Markdown d'un texte : liste de listes de dicts (clés = en-têtes)."""
    res, cur = [], None
    for ligne in md.split('\n'):
        l = ligne.strip()
        if l.startswith('|') and l.endswith('|'):
            cells = [c.strip().replace('\\|', '|') for c in re.split(r'(?<!\\)\|', l.strip().strip('|'))]
            if cur is None: cur = {'head': cells, 'rows': []}
            elif set(''.join(cells)) <= set('-: '): continue
            else: cur['rows'].append(dict(zip(cur['head'], cells)))
        elif cur is not None:
            res.append(cur['rows']); cur = None
    if cur is not None: res.append(cur['rows'])
    return res

def liste(md):
    return [sans_md(x) for x in re.findall(r'^- (.+)$', md, re.M)]

def note(rel):
    return frontmatter((vault / rel).read_text(encoding='utf-8'))

def num(x):
    x = str(x).replace('\u202f', '').replace(' ', '').replace(',', '.')
    m = re.match(r'^(\d+)/(\d+)$', x)
    if m: return int(m.group(1)) / int(m.group(2))
    try: return float(x) if '.' in x else int(x)
    except ValueError: return None

def usages(t):
    m = re.search(r'Utilisations[^:*]*:\s*([^,.*]+)', t)
    if not m: return None
    u = m.group(1).strip().lower()
    if 'bonus de maîtrise' in u: return 'bm'
    n = re.match(r'\d+', u)
    return int(n.group(0)) if n else None

def maj(t):
    return t[:1].upper() + t[1:] if t else t

def forme(t):
    return 'chat' if re.search(r'forme de chat uniquement', t, re.I) else 'deux'

# ───────── Compétences ─────────
_, comp_md = note('02 - Règles/Compétences.md')
t_car, t_comp = tables(section(comp_md, 'Caractéristiques')), tables(section(comp_md, 'Compétences'))
caracs = [{'id': r['Abréviation'].lower(), 'nom': r['Caractéristique'], 'court': r['Abréviation']} for r in t_car[0]]
car_id = {c['nom']: c['id'] for c in caracs}
competences = [{'id': slug(r['Compétence']), 'nom': r['Compétence'], 'carac': car_id[r['Caractéristique']]} for r in t_comp[0]]
COMPETENCES = {c['nom']: c['id'] for c in competences}

# ───────── Classes ─────────
SOURCES = {'N': 'Manuel des joueurs 2024', 'P': 'Autres publiées (2014, en anglais)', 'M': 'Plan : Amonkhet (2014)',
           'K': 'Plan : Kaladesh (2014)', 'U': 'Unearthed Arcana', 'H': 'Homebrew (wikidot)'}
code_source = {v: k for k, v in SOURCES.items()}
classes, sous_classes, carac_sorts, sauvegardes, lanceurs = [], {}, {}, {}, {}
for f in sorted((vault / '02 - Règles' / 'Classes').glob('*.md')):
    fm, corps = frontmatter(f.read_text(encoding='utf-8'))
    if fm.get('type') != 'classe': continue
    cid = fm.get('id') or slug(fm.get('title', f.stem))
    classes.append({'id': cid, 'nom': fm.get('title', f.stem), 'en': fm.get('nom_en', ''), 'wiki': fm.get('wiki', ''), 'de': int(fm.get('de_vie') or 8)})
    t_prog = tables(section(corps, 'Progression'))
    if t_prog and t_prog[0]:
        cols = [k for k in t_prog[0][0].keys() if k not in ('Niveau', 'Maîtrise', 'Capacités')]
        classes[-1]['progression'] = {'cols': cols, 'rows': [[r['Capacités']] + [r[k] for k in cols] for r in t_prog[0]]}
    if fm.get('carac_sorts'): carac_sorts[cid] = fm['carac_sorts']
    sv = [x.strip() for x in fm.get('sauvegardes', '').split(',') if x.strip()]
    if sv: sauvegardes[cid] = sv
    lanceurs[cid] = fm.get('lanceur', 'aucun')
    groupes = {}
    for t in tables(section(corps, 'Sous-classes')):
        for r in t:
            groupes.setdefault(code_source.get(r.get('Source', ''), 'H'), []).append(r['Sous-classe'])
    sous_classes[cid] = groupes
classes.sort(key=lambda c: c['nom'])
classes.append({'id': 'autre', 'nom': 'Autre (extension)', 'de': 8, 'libre': True})
_, emp_md = note('02 - Règles/Tables D&D/Emplacements de sorts.md')
t_emp, t_pac = tables(section(emp_md, 'Lanceurs complets')), tables(section(emp_md, 'Magie de pacte'))
magie = {
    'lanceursComplets': [k for k, v in lanceurs.items() if v == 'complet'],
    'demiLanceurs': [k for k, v in lanceurs.items() if v == 'demi'],
    'emplacementsComplets': [[int(r[str(i)]) for i in range(1, 10) if r[str(i)].isdigit()] for r in t_emp[0]],
    'pacte': [[int(r['Emplacements']), int(r['Niveau des emplacements'])] for r in t_pac[0]],
}
# Points de magie (remplacent les emplacements)
_, pm_md = note('02 - Règles/Points de magie.md')
id_classe = {c['nom']: c['id'] for c in classes}
magie['lanceurs'] = {k: ('complet' if v == 'pacte' else v) for k, v in lanceurs.items()}
magie['pm'] = [[int(r['PM max']), int(r['Niveau de sort max'])] for r in tables(section(pm_md, 'Réserve et niveau de sort maximal'))[0]]
magie['coutPm'] = {int(r['Niveau du sort']): int(r['Coût (PM)']) for r in tables(section(pm_md, "Coût d'un sort"))[0]}
magie['sousClassesLanceuses'] = [[id_classe.get(r['Classe'], slug(r['Classe'])), r['Sous-classe']] for r in tables(section(pm_md, 'Sous-classes lanceuses', '###'))[0]]

# ───────── Tables D&D ─────────
fm_pts, pts_md = note('02 - Règles/Tables D&D/Achat de points.md')
_, fp_md = note('02 - Règles/Tables D&D/FP et PX.md')
_, xp_md = note("02 - Règles/Points d'expérience.md")
_, etats_md = note('02 - Règles/Tables D&D/États.md')
_, listes_md = note('02 - Règles/Tables D&D/Listes de référence.md')
regles = {
    'coutPoints': {r['Valeur']: int(r['Coût']) for r in tables(pts_md)[0]},
    'budgetPoints': int(fm_pts.get('budget', 27)),
    'tableFp': [[num(r['FP']), int(r['PX'])] for r in tables(fp_md)[0]],
    'niveauxXp': [[int(r['Niveau']), int(re.sub(r'\D', '', r['PX']))] for r in tables(section(xp_md, 'Seuils par niveau'))[0]],
    'etats': [r['État'] for r in tables(etats_md)[0]],
    'etatsResumes': {r['État']: r.get('Résumé', '') for r in tables(etats_md)[0]},
    'typesDegats': liste(section(listes_md, 'Types de dégâts')),
    'typesArmure': {r['Identifiant']: {'nom': r['Catégorie'], 'dexMax': 99 if not r['Dextérité max'].isdigit() else int(r['Dextérité max'])}
                    for r in tables(section(listes_md, "Catégories d'armure"))[0]},
    'ecoles': liste(section(listes_md, 'Écoles de magie')),
    'presetsRessources': [[r['Ressource'], 'court' if 'court' in r['Recharge'] else 'long'] for r in tables(section(listes_md, 'Ressources de classe'))[0]],
}

# ───────── Objets ─────────
OBJ = '06 - Objets/'
_, oc_md = note(OBJ + 'Objets courants.md')
_, om_md = note(OBJ + 'Objets magiques.md')
_, oh_md = note(OBJ + 'Herbes.md')
_, ocp_md = note(OBJ + 'Objets de la campagne.md')
_, ob_md = note(OBJ + 'Tables de butin.md')
def prix_po(p):
    m = re.match(r'([\d\s\u202f]+)\s*(pc|pa|po|pp)', p or '')
    if not m: return None
    v = int(re.sub(r'\D', '', m.group(1)))
    return v * {'pc': 0.01, 'pa': 0.1, 'po': 1, 'pp': 10}[m.group(2)]
armes = [{'id': slug(r['Nom']), 'nom': r['Nom'], 'categorie': r['Catégorie'], 'des': r['Dégâts'], 'type': r['Type'], 'proprietes': r['Propriétés'],
          'poids': num(r['Poids (kg)']), 'prix': r['Prix']} for r in tables(section(oc_md, 'Armes'))[0]]
armures = [{'id': slug(r['Nom']), 'nom': r['Nom'], 'type': r['Catégorie'], 'ca': r['CA'], 'base': num(re.match(r'[+]?(\d+)', r['CA']).group(1)),
            'force': r['Force'], 'discretion': r['Discrétion'], 'poids': num(r['Poids (kg)']), 'prix': r['Prix']} for r in tables(section(oc_md, 'Armures'))[0]]
equipement = [{'id': slug(r['Nom']), 'nom': r['Nom'], 'poids': num(r['Poids (kg)']), 'prix': r['Prix'], 'note': r.get('Note', '')} for r in tables(section(oc_md, "Équipement d'aventurier"))[0]]
outils = [{'id': slug(r['Nom']), 'nom': r['Nom'], 'poids': num(r['Poids (kg)']), 'prix': r['Prix']} for r in tables(section(oc_md, 'Outils et jeux'))[0]]
t_mag = [t for t in tables(section(om_md, 'Liste') or om_md) if t and 'Nom' in t[0]]
magiques = [{'id': slug(r['Nom']), 'nom': r['Nom'], 'type': r['Type'], 'rarete': r['Rareté'], 'harmonisation': r['Harmonisation'].lower().startswith('o'),
             'prix': r.get('Prix', ''), 'prixPo': prix_po(r.get('Prix', '')), 'resume': r['Résumé']} for r in t_mag[0]]
prix_rarete = [{'rarete': r['Rareté'], 'fourchette': r['Fourchette'], 'permanent': r['Permanent (campagne)'], 'consommable': r['Consommable (campagne)']}
               for t in tables(section(om_md, 'Prix selon la rareté')) for r in t]
herbes = [{'id': slug(r['Herbe']), 'nom': r['Herbe'], 'lieu': r['Lieu'], 'prix': r['Prix'], 'prixPo': prix_po(r['Prix']), 'preparation': r['Préparation'], 'type': r['Type']}
          for r in tables(oh_md)[0]]
campagne = [{'id': slug(r['Nom']), 'nom': r['Nom'], 'type': r['Type'], 'rarete': r['Rareté'], 'ajuste': r['Ajusté'].lower().startswith('o'),
             'resume': r['Résumé'], 'note': sans_md(r.get('Note', ''))} for r in tables(ocp_md)[0]]
butin_rarete = []
for r in tables(section(ob_md, 'Rareté des objets magiques selon le FP'))[0]:
    a, _, b = r['FP'].partition('-')
    butin_rarete.append({'min': num(a), 'max': num(b or a), 'poids': {k: int(r[k]) for k in ['Courant', 'Peu courant', 'Rare', 'Très rare', 'Légendaire']}})
objets = {'armes': armes, 'armures': armures, 'equipement': equipement, 'outils': outils, 'magiques': magiques, 'herbes': herbes,
          'campagne': campagne, 'butin': {'rarete': butin_rarete}, 'prixRarete': prix_rarete,
          'liens': {'magiques': 'https://www.aidedd.org/magic-item/fr/', 'herbes': 'https://www.aidedd.org/herb-dnd5/fr/'}}

# ───────── Sorts ─────────
_, sorts_md = note('02 - Règles/Sorts.md')
sorts = []
for r in tables(sorts_md)[0]:
    m = re.match(r'\[([^\]]+)\]\(([^)]+)\)', r['Sort'])
    mw = re.match(r'\[\[[^|\]]*\|([^\]]+)\]\]', r['Sort'])
    nom, lien = (m.group(1), m.group(2)) if m else ((mw.group(1), '') if mw else (sans_md(r['Sort']), ''))
    sorts.append({'id': slug(nom), 'nom': nom, 'niv': int(r['Niv']), 'ecole': r['École'], 'temps': r['Incantation'], 'portee': r['Portée'],
                  'duree': r['Durée'], 'comp': r['Composantes'], 'conc': r['Concentration'].lower() == 'oui', 'rituel': r['Rituel'].lower() == 'oui',
                  'vo': r.get('VO', ''), 'lien': lien,
                  'classes': [id_classe.get(x.strip(), slug(x.strip())) for x in r.get('Classes', '').split(',') if x.strip()],
                  'source': r.get('Source', 'Manuel des joueurs 2024')})

# Descriptions du Grimoire (chargées à la demande par l'appli)
desc_sorts = {}
_, grim_md = note('02 - Règles/Sorts du Grimoire.md')
for bloc in re.split(r'\n## ', grim_md)[1:]:
    titre, _, corps = bloc.partition('\n')
    eq = re.search(r'^Équivalent 2024 : \*\*(.+?)\*\*\s*$', corps, re.M)
    pg = re.search(r'· p\. (\d+)', corps)
    texte = '\n'.join(l for l in corps.strip().split('\n') if not l.startswith('*') and not l.startswith('Équivalent 2024 :')).strip()
    desc_sorts[(eq.group(1) if eq else titre.strip())] = {'g': titre.strip(), 'p': int(pg.group(1)) if pg else None, 'd': texte.replace('\\#', '#')}

# ───────── Races ─────────
races = []
for f in sorted((vault / '03 - Personnages' / 'Races').glob('*.md')):
    fm, corps = frontmatter(f.read_text(encoding='utf-8'))
    if fm.get('type') != 'espece': continue
    titre = fm.get('title', f.stem)
    rid = IDS_RACES.get(slug(titre), slug(titre))
    fiche = re.search(r'> \[!abstract\] Fiche rapide\n((?:>.*\n?)*)', corps)
    fiche = fiche.group(1) if fiche else ''
    champ = lambda lab: (re.search(r'\*\*' + lab + r'[^*]*:\*\*\s*([^\n]+)', fiche) or [None, ''])[1].strip()
    img = re.search(r'!\[\[([^\]|]+\.(?:png|jpe?g|webp))', corps, re.I)
    univers = sans_md(section(corps, 'Univers')).split('\n\n')[0]
    traits_md = section(corps, 'Traits spéciaux')
    blocs = re.split(r'^### ', traits_md, flags=re.M)[1:]
    traits, options, unique = [], [], None
    for b in blocs:
        nom, _, reste = b.partition('\n')
        nom = nom.strip()
        reste = re.split(r'\n> \[!', reste)[0]
        opts = re.findall(r'^- \*\*Option\s*[—-]\s*([^*]+?)\.\*\*\s*(.+)$', reste, re.M)
        if opts:
            unique = {'nom': nom, 'forme': forme(reste)}
            for onom, otxt in opts:
                options.append({'id': slug(onom), 'nom': onom.strip(), 'usages': usages(otxt),
                                'texte': sans_md(re.sub(r'\*Utilisations[^*]*\*', '', otxt))})
        else:
            paras = [p.strip() for p in reste.strip().split('\n\n') if p.strip()]
            texte = ' '.join(sans_md(p) for p in paras if not re.match(r'^\*(Utilisable|Forme de chat|Utilisations)', p))
            traits.append({'id': slug(nom), 'nom': nom, 'forme': forme(reste), 'usages': usages(reste), 'texte': texte})
    r = {
        'id': rid, 'nom': titre, 'puissance': int(fm.get('puissance') or 1), 'taille': fm.get('taille', 'TP'),
        'img': exporter_image(img.group(1), 'races', slug(Path(img.group(1)).stem), 400) if img else None,
        'conseil': maj(champ('Caractéristiques conseillées')), 'marque': maj(champ('Marque féline')),
        'univers': univers, 'source': str(f.relative_to(vault)),
    }
    if 'caractéristique d\'incantation' in traits_md.lower(): r['choixIncantation'] = True
    if unique: r['traitUnique'] = unique; r['options'] = options
    else: r['traits'] = traits
    races.append(r)

# ───────── Socle commun ─────────
index_races = (vault / '03 - Personnages' / 'Races' / 'Races des Chats.md').read_text(encoding='utf-8')
socle = []
for ligne in re.findall(r'^- (.+)$', section(index_races, 'Socle commun'), re.M):
    m = re.match(r'\*\*(.+?)\*\*\s*(.*)$', ligne)
    if not m: continue
    lab, txt = sans_md(m.group(1)).rstrip(' :.'), sans_md(m.group(2)).lstrip(':. ').strip()
    txt = re.sub(r'^\(([^)]*)\)\s*[:.]?\s*(.)', lambda x: x.group(1)[0].upper() + x.group(1)[1:] + ' : ' + x.group(2).lower(), txt)
    socle.append([lab, txt[:1].upper() + txt[1:]])

# ───────── Origines ─────────
orig_md = (vault / '03 - Personnages' / 'Origines' / 'Origines des Chats.md').read_text(encoding='utf-8')
origines, races_par_origine = [], {}
noms_races = {r['nom']: r['id'] for r in races}
for row in re.findall(r'^\|(.+)\|\s*$', orig_md, re.M):
    cells = [c.strip() for c in row.split('|')]
    if len(cells) < 5 or cells[0] in ('Origine', '') or set(cells[0]) <= set('-: '): continue
    nom = sans_md(cells[0])
    oid = IDS_ORIGINES.get(slug(nom), slug(nom))
    comps = [COMPETENCES.get(c.strip()) for c in sans_md(cells[2]).split(',')]
    origines.append({'id': oid, 'nom': nom, 'don': sans_md(cells[1]), 'competences': [c for c in comps if c], 'outil': sans_md(cells[3])})
    races_par_origine[oid] = [noms_races[n.strip()] for n in sans_md(cells[4]).split(',') if n.strip() in noms_races]
origines.append({'id': 'autre', 'nom': 'Autre origine (D&D 2024)', 'don': '', 'competences': [], 'outil': '', 'libre': True})

# ───────── Bestiaire ─────────
def nombre(s):
    m = re.search(r'-?\d+(?:[.,]\d+)?', str(s).replace('−', '-').replace(' ', ''))
    return float(m.group(0).replace(',', '.')) if m else None

def fp_num(s):
    s = str(s).strip().replace(',', '.')
    m = re.match(r'(\d+)\s*/\s*(\d+)', s)
    if m: return int(m.group(1)) / int(m.group(2))
    m = re.match(r'[\d.]+', s)
    return float(m.group(0)) if m else None

# Statistiques d'une fiche harmonisée (outils/harmoniser-bestiaire.py) : propriétés d'abord, texte à défaut
MODES_VITESSE = ('vol', 'nage', 'escalade', 'creusement')
def stats_monstre(fm, bloc):
    g = lambda *labs: next((m.group(1) for lab in labs for m in [re.search(r'\*\*' + lab + r'\*\*\s*([^\n]+)', bloc)] if m), None)
    prop = lambda k: nombre(fm[k]) if fm.get(k) not in (None, '') else None
    ca = prop('ca'); ca = ca if ca is not None else nombre(g('CA', "Classe d'armure") or '')
    pv = prop('pv'); pv = pv if pv is not None else nombre(g('PV', 'Points de vie') or '')
    init = prop('initiative'); init = init if init is not None else nombre(g('Initiative') or '')
    texte = (g('Vitesse', 'Déplacements') or '').strip()
    if fm.get('vitesse') not in (None, ''):
        vit = {'marche': prop('vitesse') or 0, **{m: prop(m) for m in MODES_VITESSE if prop(m)}}
    else:  # fiche pas encore harmonisée : lecture du texte
        t = texte.replace(',', '.')
        premier = re.match(r'\s*([\d.]+)\s*m', t)
        vit = {'marche': float(premier.group(1)) if premier else (0 if re.search(r'\d', t) else 9)}
        for m in MODES_VITESSE + ('fouissage',):
            x = re.search(m + r'[^\d]*([\d.]+)\s*m', t)
            if x and float(x.group(1)): vit['creusement' if m == 'fouissage' else m] = float(x.group(1))
    if fm.get('stationnaire') == 'true' or 'stationnaire' in texte: vit['stationnaire'] = True
    leg = {}
    if prop('actions_legendaires'): leg['actions'] = int(prop('actions_legendaires'))
    if prop('resistance_legendaire'): leg['resistance'] = int(prop('resistance_legendaire'))
    return {'ca': ca, 'init': init or 0, 'pv': pv, 'vitesse': texte, 'vitesses': vit, **({'legendaire': leg} if leg else {})}

# Créatures décrites en annexe d'une fiche (« ### Annexe : Rejeton d'Abhoth ») : entrées à part dans le bestiaire
def annexes(parent, bloc):
    for m in re.finditer(r'^### Annexe\s*:\s*([^\n]+)\n(.*?)(?=^### Annexe|\Z)', bloc, re.S | re.M):
        nom, sous = m.group(1).strip(), m.group(2).strip()
        if not re.search(r'\*\*(CA|PV)\*\*', sous): continue
        fp = (re.search(r'\*\*FP\*\*\s*([\d/]+)', sous) or [None, parent['fp']])[1]
        t = re.match(r'\*([^*\n]+)\*', sous)
        yield {**parent, 'id': parent['id'] + '-' + slug(nom), 'nom': nom, 'fp': fp, 'fpMin': fp, 'fpMax': fp, 'fpNum': fp_num(fp),
               'px': px_fp.get(fp_num(fp)), 'type': t.group(1) if t else parent['type'], 'taille': '', **stats_monstre({}, sous),
               'accroche': '', 'auJeu': '', 'echelles': [], 'bloc': sous, 'annexeDe': parent['id']}

px_fp = {v: p for v, p in regles['tableFp']}
monstres = []
for d in [vault / '05 - Campagne (MD)' / 'Bestiaire', vault / '05 - Campagne (MD)' / 'Évidés', vault / '05 - Campagne (MD)' / 'Bestiaire' / 'Dragons']:
    if not d.exists(): continue
    for f in sorted(d.glob('*.md')):
        fm, corps = frontmatter(f.read_text(encoding='utf-8'))
        if fm.get('type') != 'monstre': continue
        stats = re.search(r'## Statistiques.*?\n(.*?)(?=\n## )', corps, re.S)
        bloc = nettoie(stats.group(1)) if stats else ''
        echelles = []
        for bm in re.finditer(r'> \[!example\]-?\s*([^\n]*)\n((?:>.*\n?)*)', corps):
            titre, contenu = bm.group(1).strip(), bm.group(2)
            lignes = []
            for row in re.findall(r'^> \|(.+)\|\s*$', contenu, re.M):
                cells = [c.strip() for c in row.split('|')]
                if len(cells) < 9 or not re.match(r'^\d', cells[0]): continue
                lignes.append({'fp': re.sub(r'\s*\((réf|min|max)\.?\)', '', cells[0]).strip(), 'ref': 'réf' in cells[0],
                               'px': nombre(cells[1]), 'bm': nombre(cells[2]), 'pv': nombre(cells[3]), 'ca': nombre(cells[4]),
                               'atk': nombre(cells[5]), 'dd': nombre(cells[6]), 'deg': nombre(cells[7]), 'mult': nombre(cells[8])})
            if lignes: echelles.append({'titre': titre.rstrip(' :'), 'lignes': lignes})
        im = re.search(r'!\[\[([^\]|]+\.(?:png|jpe?g|webp))', corps, re.I)
        mid = ('dr-' if d.name == 'Dragons' else '') + slug(fm.get('title', f.stem))
        accroche = re.search(r'> \[!quote\][^\n]*\n> ([^\n]+)', corps)
        au_jeu = re.search(r'## Au jeu\n(.*?)(?=\n## |\n> \[!tip\]|\n---|\Z)', corps, re.S)
        monstres.append({
            'id': mid, 'nom': fm.get('title', f.stem), 'categorie': {'Évidés': 'Évidés', 'Dragons': 'Dragons'}.get(d.name, 'Bestiaire'),
            'fp': fm.get('fp'), 'fpMin': fm.get('fp_min') or fm.get('fp'), 'fpMax': fm.get('fp_max') or fm.get('fp'),
            'fpNum': fp_num(fm.get('fp', '0')), 'px': nombre(fm.get('xp', '')),
            'taille': fm.get('taille', ''), 'type': fm.get('type_creature', ''),
            **stats_monstre(fm, bloc),
            'accroche': accroche.group(1).strip() if accroche else '', 'bloc': bloc,
            'auJeu': nettoie(au_jeu.group(1)) if au_jeu else '', 'echelles': echelles,
            'img': exporter_image(im.group(1), 'monstres', mid) if im else None,
            'source': str(f.relative_to(vault)),
        })
        monstres.extend(annexes(monstres[-1], bloc))

# Monstres AideDD (index : stats de base + lien vers le profil complet)
# Fiche détaillée (Bestiaire/AideDD/<nom>.md) : texte SRD complet, ou chiffres seuls hors SRD
def fiche_aidedd(nom):
    f = vault / '05 - Campagne (MD)' / 'Bestiaire' / 'AideDD' / (nom.replace('/', '-') + '.md')
    if not f.exists(): return {}, ''
    fm, corps = frontmatter(f.read_text(encoding='utf-8'))
    im = re.search(r'!\[\[([^\]|]+\.(?:png|jpe?g|webp))', corps, re.I)
    fm['_image'] = im.group(1) if im else None  # illustration du Manuel (exemplaire du MD)
    m = re.search(r'## Statistiques\n(.*)', corps, re.S)
    lic = re.search(r'> \[!info\][^\n]*\n> ([^\n]+)', corps)
    return fm, ((nettoie(m.group(1)) + ('\n\n*' + sans_md(lic.group(1)) + '*' if lic else '')) if m else '')
_, aid_md = note('05 - Campagne (MD)/Bestiaire/Monstres AideDD.md')
for r in (tables(aid_md)[0] if aid_md else []):
    mm = re.match(r'\[([^\]]+)\]\(([^)]+)\)', r['Nom'])
    if not mm: continue
    nom, lien = mm.group(1), mm.group(2)
    fpn = fp_num(r['FP'])
    ffm, fbloc = fiche_aidedd(nom)
    st = stats_monstre(ffm, fbloc) if fbloc else {'ca': nombre(r['CA']), 'init': nombre(r['Init']) or 0, 'pv': nombre(r['PV']), 'vitesse': r['Vitesse'], 'vitesses': {'marche': 9}}
    monstres.append({
        'id': 'aidedd-' + slug(nom), 'nom': nom, 'categorie': 'AideDD',
        'fp': r['FP'], 'fpMin': r['FP'], 'fpMax': r['FP'], 'fpNum': fpn, 'px': px_fp.get(fpn),
        'taille': r['Taille'], 'type': r['Type'], **st, 'accroche': '', 'auJeu': '', 'echelles': [], 'img': exporter_image(ffm['_image'], 'monstres', 'aidedd-' + slug(nom)) if ffm.get('_image') else None, 'lien': lien,
        'bloc': fbloc or f"*{r['Type']} de taille {r['Taille']}, {r['Alignement'].lower()}*{' · légendaire' if r['Légendaire'] else ''}\n\n- **CA** {r['CA']}\n- **PV** {r['PV']}\n- **Initiative** {r['Init']}\n- **Déplacements** {r['Vitesse']}\n- **FP** {r['FP']}\n\n[Profil complet sur AideDD]({lien}) · VO : {r['VO']} · {r['Source']}",
        'source': '05 - Campagne (MD)/Bestiaire/Monstres AideDD.md',
    })

# ───────── Dons, manifestations occultes, manœuvres ─────────
def options(rel, col):
    f = vault / rel
    if not f.exists(): return []
    res = []
    for r in tables(frontmatter(f.read_text(encoding='utf-8'))[1])[0]:
        m = re.match(r'\[([^\]]+)\]\(([^)]+)\)', r[col])
        nom, lien = (m.group(1), m.group(2)) if m else (sans_md(r[col]), '')
        x = {'id': slug(nom), 'nom': nom, 'vo': r.get('VO', ''), 'lien': lien, 'source': r.get('Source', '')}
        for k, c in (('cat', 'Catégorie'), ('prereq', 'Prérequis'), ('rep', 'Répétable'), ('desc', 'Résumé')):
            if c in r: x[k] = '' if r[c] == '-' else r[c]
        res.append(x)
    return res
opt_dons = options('02 - Règles/Dons.md', 'Don')
opt_inv = options('02 - Règles/Manifestations occultes.md', 'Manifestation')
opt_man = options('02 - Règles/Manœuvres.md', 'Manœuvre')

# ───────── Mondes : fiche d'entrée + monstres des tables de rencontres de leurs lieux ─────────
mondes = []
ids_best = {m['id'] for m in monstres}
noms_best = {m['nom'].lower(): m['id'] for m in monstres}
def id_monstre(nom):
    nom = nom.split('|')[0].split('#')[0].strip()
    return slug(nom) if slug(nom) in ids_best else noms_best.get(nom.lower())
dossier_mondes = vault / '01 - Univers' / 'Mondes'
for f in sorted(dossier_mondes.glob('*/*.md')) if dossier_mondes.exists() else []:
    fm, corps = frontmatter(f.read_text(encoding='utf-8'))
    if fm.get('categorie') != 'monde': continue
    nature = re.search(r'\*\*Nature :\*\*\s*([^\n]+)', corps)
    lieux, inconnus = [], set()
    for g in sorted(f.parent.rglob('*.md')):
        gfm, gcorps = frontmatter(g.read_text(encoding='utf-8'))
        ms = []
        for t in tables(gcorps):
            for r in t:
                cell = r.get('Rencontre')
                if cell is None: continue
                for nom in re.findall(r'\[\[([^\]]+)\]\]', cell):
                    mid = id_monstre(nom)
                    if mid and mid not in ms: ms.append(mid)
                    elif not mid: inconnus.add(nom.split('|')[0])
        if ms: lieux.append({'nom': gfm.get('title', g.stem), 'monstres': ms})
    mondes.append({
        'id': slug(fm.get('title', f.stem)), 'nom': fm.get('title', f.stem), 'epoque': fm.get('epoque', ''),
        'tolerance': fm.get('tolerance', ''), 'fissures': int(num(fm.get('fissures', 0)) or 0), 'rumeurs': int(num(fm.get('rumeurs', 0)) or 0),
        'nature': sans_md(nature.group(1)) if nature else '', 'lieux': lieux,
        'monstres': list(dict.fromkeys(m for l in lieux for m in l['monstres'])), 'inconnus': sorted(inconnus),
        'source': str(f.relative_to(vault)),
    })

# ───────── One-shots : rencontres prêtes (monstres, compteur, butin avec documents) ─────────
oneshots = []
noms_objets = {**{o['nom'].lower(): {**o, 'cat': 'equipement'} for o in equipement}, **{o['nom'].lower(): {**o, 'cat': 'arme'} for o in armes}, **{o['nom'].lower(): {**o, 'cat': 'magique'} for o in magiques}}
for f in sorted((vault / '05 - Campagne (MD)' / 'One-shots').rglob('*.md')) if (vault / '05 - Campagne (MD)' / 'One-shots').exists() else []:
    fm, corps = frontmatter(f.read_text(encoding='utf-8'))
    if fm.get('type') != 'oneshot': continue
    sec = re.search(r'## Rencontres prêtes \(appli\)\n(.*?)(?=\n## |\Z)', corps, re.S)
    if not sec: continue
    docs = {sans_md(m.group(1)).replace('📜', '').strip(): '\n'.join(l.lstrip('> ').rstrip() for l in m.group(2).strip().splitlines())
            for m in re.finditer(r'#### ([^\n]+)\n+((?:>[^\n]*\n?)+)', sec.group(1))}
    rens = []
    for t in tables(sec.group(1)):
        for r in t:
            if 'Rencontre' not in r: continue
            ms = []
            for nb, nom, fp in re.findall(r'(\d+)\s*[×x]\s*\[\[([^\]|]+)[^\]]*\]\](?:\s*\(FP\s*([^)]+)\))?', r.get('Monstres', '')):
                mid = id_monstre(nom)
                if mid: ms.append({'mid': mid, 'nom': nom.strip(), 'nombre': int(nb), 'fp': fp.strip() if fp else ''})
            cpt = None
            mc = re.match(r'\s*([^:]+):\s*(\d+)(?:,\s*(\d+)\s*%\s*au tour de\s*\[\[([^\]|]+))?', r.get('Compteur', ''))
            if mc and mc.group(1).strip():
                cpt = {'nom': mc.group(1).strip(), 'max': int(mc.group(2)), 'chance': int(mc.group(3)) if mc.group(3) else 0,
                       'lie': id_monstre(mc.group(4)) if mc.group(4) else None}
            butin = []
            for it in [x.strip() for x in r.get('Butin', '').split(';') if x.strip()]:
                if it.startswith('📜'):
                    n = it.replace('📜', '').strip(); butin.append({'cat': 'lettre', 'nom': n, 'qte': 1, 'texte': docs.get(n, '')})
                elif it.startswith('🗝'):
                    butin.append({'cat': 'quete', 'nom': it.replace('🗝', '').strip(), 'qte': 1})
                else:
                    o = noms_objets.get(it.lower()); butin.append({'cat': o['cat'] if o else 'equipement', 'nom': it, 'qte': 1, **({'rarete': o.get('rarete')} if o and o.get('rarete') else {})})
            rens.append({'nom': sans_md(r['Rencontre']), 'monstres': ms, 'compteur': cpt, 'butin': butin})
    if rens:
        oneshots.append({'id': slug(fm.get('title', f.stem)), 'titre': fm.get('title', f.stem), 'monde': sans_md(str(fm.get('monde', ''))).strip('"'), 'rencontres': rens})

def ecrire(nom, obj):
    (DATA / nom).write_text(json.dumps(obj, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')

ecrire('competences.json', {'_source': 'Généré depuis le vault (02 - Règles/Compétences). Ne pas modifier à la main.', 'caracs': caracs, 'competences': competences})
ecrire('classes.json', {'_source': 'Généré depuis le vault (02 - Règles/Classes, Emplacements de sorts). Ne pas modifier à la main.',
                        'classes': classes, 'sources': SOURCES, 'sousClasses': sous_classes, 'caracSorts': carac_sorts, 'sauvegardes': sauvegardes, 'magie': magie})
ecrire('regles.json', {'_source': 'Généré depuis le vault (02 - Règles/Tables D&D). Ne pas modifier à la main.', **regles})
ecrire('objets.json', {'_source': 'Généré depuis le vault (06 - Objets). Ne pas modifier à la main.', **objets})
ecrire('sorts-desc.json', {'_source': 'Généré depuis le vault (02 - Règles/Sorts du Grimoire). Ne pas modifier à la main.', 'desc': desc_sorts})
ecrire('sorts.json', {'_source': 'Généré depuis le vault (02 - Règles/Sorts). Ne pas modifier à la main.', 'sorts': sorts})
ecrire('options.json', {'_source': 'Généré depuis le vault (02 - Règles/Dons, Manifestations occultes, Manœuvres). Ne pas modifier à la main.',
                       'dons': opt_dons, 'manifestations': opt_inv, 'manoeuvres': opt_man})
ecrire('races.json', {'_source': 'Généré depuis le vault (03 - Personnages/Races) par outils/sync-vault.py. Ne pas modifier à la main.', 'races': races})
ecrire('origines.json', {'_source': 'Généré depuis le vault (Origines des Chats). Ne pas modifier à la main.', 'origines': origines, 'racesParOrigine': races_par_origine})
ecrire('socle.json', {'_source': 'Généré depuis le vault (Races des Chats, Socle commun). Ne pas modifier à la main.', 'socle': socle})
ecrire('oneshots.json', {'_source': 'Généré depuis le vault (One-shots, section Rencontres prêtes). Ne pas modifier à la main.', 'oneshots': oneshots})
ecrire('mondes.json', {'_source': 'Généré depuis le vault (01 - Univers/Mondes). Ne pas modifier à la main.', 'mondes': mondes})
# Homonymes (même créature décrite par deux livres) : on garde les deux, le nom du livre entre parenthèses.
# Les fiches maison du Bestiaire gardent leur nom : ce sont les versions de référence de la campagne.
LIVRES = {'Dragons': 'Dragons', 'AideDD': 'Manuel des monstres', 'Évidés': 'Évidés', 'Bestiaire': 'Bestiaire'}
cle_nom = lambda n: re.sub(r'[^a-z]', '', unicodedata.normalize('NFKD', n.lower()).encode('ascii', 'ignore').decode())
groupes_noms = {}
for m in monstres: groupes_noms.setdefault(cle_nom(m['nom']), []).append(m)
for g in groupes_noms.values():
    if len({m['categorie'] for m in g}) < 2: continue
    maison = any(m['categorie'] == 'Bestiaire' for m in g)
    for m in g:
        if maison and m['categorie'] == 'Bestiaire': continue
        m['nom'] = f"{m['nom']} ({LIVRES.get(m['categorie'], m['categorie'])})"
ecrire('bestiaire.json', {'_source': 'Généré depuis le vault (Bestiaire et Évidés). Ne pas modifier à la main.', 'monstres': monstres})
print(f'Vault synchronisé : {len(classes) - 1} classes, {len(competences)} compétences, {len(armes) + len(armures) + len(equipement) + len(outils)} objets courants, '
      f'{len(magiques)} objets magiques, {len(herbes)} herbes, {len(sorts)} sorts, {len(races)} races, {len(origines) - 1} origines, {len(socle)} traits du socle, '
      f'{len(opt_dons)} dons, {len(opt_inv)} manifestations, {len(opt_man)} manœuvres, {len(monstres)} monstres ({sum(1 for x in monstres if x["img"])} images).')
