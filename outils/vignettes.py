#!/usr/bin/env python3
"""Vignettes des monstres (144 px de large) pour les listes et le combat : assets/monstres/vignettes/.

Lancé tout seul avant « firebase deploy » (voir firebase.json), après sync-vault.py.
Seules les images nouvelles ou modifiées sont refaites. Sans Pillow, l'image d'origine est copiée.
"""
import shutil
from pathlib import Path

SOURCE = Path(__file__).resolve().parent.parent / 'assets' / 'monstres'
DEST = SOURCE / 'vignettes'
LARGEUR = 144

try:
    from PIL import Image
except ImportError:
    Image = None
    print('⚠ Pillow absent (pip install pillow) : images copiées en taille réelle.')

DEST.mkdir(parents=True, exist_ok=True)
sources = [f for f in SOURCE.glob('*') if f.is_file()]
faites = 0
for f in sources:
    v = DEST / f.name
    if v.exists() and v.stat().st_mtime >= f.stat().st_mtime:
        continue
    if Image and f.suffix == '.webp':
        with Image.open(f) as im:
            if im.width > LARGEUR:
                im = im.resize((LARGEUR, round(im.height * LARGEUR / im.width)), Image.LANCZOS)
            im.save(v, 'WEBP', quality=80, method=4)
    else:
        shutil.copy2(f, v)
    faites += 1

noms = {f.name for f in sources}
for v in DEST.glob('*'):
    if v.name not in noms:
        v.unlink()
print(f'Vignettes : {faites} refaite(s) sur {len(sources)}.')
