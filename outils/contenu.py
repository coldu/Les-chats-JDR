#!/usr/bin/env python3
"""Prépare le contenu sous licence pour la mise en ligne, sous un chemin secret.

Firebase Hosting ne sait pas réserver un fichier aux personnes connectées. Les données de jeu (data/)
et les images (assets/races/, assets/monstres/) sont donc publiées sous contenu/<clé>/, où <clé> est
un identifiant aléatoire de 128 bits impossible à deviner. L'appli ne l'apprend qu'en lisant le
document Firestore config/contenu, lisible seulement une fois connecté (règles Firestore).

Usage : python3 outils/contenu.py          (lancé tout seul avant « firebase deploy », voir firebase.json)
        python3 outils/contenu.py --nouvelle-cle   (si la clé a fuité : en créer une autre)

Produit aussi les vignettes des monstres (144 px de large) pour les listes et le combat.
La clé est gardée dans outils/.cle-contenu (ignoré par git et non publié).
"""
import secrets
import shutil
import sys
from pathlib import Path

APP = Path(__file__).resolve().parent.parent
FICHIER_CLE = APP / 'outils' / '.cle-contenu'
RACINE = APP / 'contenu'
LARGEUR_VIGNETTE = 144

if '--nouvelle-cle' in sys.argv and FICHIER_CLE.exists():
    FICHIER_CLE.unlink()
nouvelle = not FICHIER_CLE.exists()
if nouvelle:
    FICHIER_CLE.write_text(secrets.token_hex(16) + '\n')
    FICHIER_CLE.chmod(0o600)
cle = FICHIER_CLE.read_text().strip()
dest = RACINE / cle

if not (APP / 'data' / 'races.json').exists():
    sys.exit('⚠ data/ est vide : lance d\'abord outils/sync-vault.py (le vault est-il à sa place ?).')

# Les copies faites sous une ancienne clé ne doivent plus être publiées
if RACINE.exists():
    for d in RACINE.iterdir():
        if d.is_dir() and d.name != cle:
            shutil.rmtree(d)


def copier(src: Path, cible: Path) -> bool:
    """Copie si absent ou modifié (taille ou date) ; renvoie True si copié."""
    if cible.exists() and cible.stat().st_size == src.stat().st_size and cible.stat().st_mtime >= src.stat().st_mtime:
        return False
    cible.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, cible)
    return True


def synchroniser(src_dir: Path, dest_dir: Path, motif: str) -> int:
    n = 0
    attendus = set()
    for f in sorted(src_dir.glob(motif)):
        if f.is_file():
            attendus.add(f.name)
            n += copier(f, dest_dir / f.name)
    # fichiers supprimés de la source : retirés de la copie
    if dest_dir.exists():
        for f in dest_dir.glob(motif):
            if f.is_file() and f.name not in attendus:
                f.unlink()
    return n


copies = synchroniser(APP / 'data', dest / 'data', '*.json')
for dossier in ('races', 'monstres'):
    copies += synchroniser(APP / 'assets' / dossier, dest / 'assets' / dossier, '*.*')

# Vignettes des monstres (affichées en 40 à 72 px : 144 px suffisent, même sur écran haute densité)
vignettes = 0
try:
    from PIL import Image
except ImportError:
    Image = None
    print('⚠ Pillow absent (pip install pillow) : pas de vignettes, les images complètes seront utilisées.')
if Image:
    vdir = dest / 'assets' / 'monstres' / 'vignettes'
    vdir.mkdir(parents=True, exist_ok=True)
    sources = sorted((APP / 'assets' / 'monstres').glob('*.webp'))
    for f in sources:
        v = vdir / f.name
        if v.exists() and v.stat().st_mtime >= f.stat().st_mtime:
            continue
        with Image.open(f) as im:
            if im.width > LARGEUR_VIGNETTE:
                im = im.resize((LARGEUR_VIGNETTE, round(im.height * LARGEUR_VIGNETTE / im.width)), Image.LANCZOS)
            im.save(v, 'WEBP', quality=80, method=4)
        vignettes += 1
    noms = {f.name for f in sources}
    for v in vdir.glob('*.webp'):
        if v.name not in noms:
            v.unlink()
    # Les vignettes non .webp (rare) : copie telle quelle
    for f in (APP / 'assets' / 'monstres').glob('*'):
        if f.is_file() and f.suffix != '.webp':
            copier(f, vdir / f.name)

poids = sum(f.stat().st_size for f in dest.rglob('*') if f.is_file()) // 1024
print(f'Contenu prêt sous contenu/{cle[:4]}…/ : {copies} fichier(s) copié(s), {vignettes} vignette(s), {poids} Ko au total.')
if nouvelle:
    print('━' * 60)
    print(f'🔑 NOUVELLE CLÉ DU CONTENU : {cle}')
    print('   Après le déploiement, connecte-toi en MD sur le site et colle-la (une seule fois).')
    print('━' * 60)
