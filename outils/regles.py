#!/usr/bin/env python3
"""Produit firestore.rules à partir de firestore.rules.modele et des adresses MD_EMAILS de js/config.js.

Les adresses du MD ne sont ainsi écrites qu'à un seul endroit, hors du dépôt git (js/config.js est ignoré).
Lancé automatiquement avant « firebase deploy » (predeploy de firestore dans firebase.json).
"""
import json, re, sys
from pathlib import Path

APP = Path(__file__).resolve().parent.parent
config = (APP / 'js' / 'config.js').read_text(encoding='utf-8')
m = re.search(r'export const MD_EMAILS\s*=\s*\[(.*?)\]', config, re.S)
emails = [e.strip().lower() for e in re.findall(r'["\']([^"\']+@[^"\']+)["\']', m.group(1))] if m else []
if not emails or any('exemple' in e for e in emails):
    sys.exit('⚠ Renseigne MD_EMAILS dans js/config.js (copie de js/config.exemple.js) : règles non générées.')
modele = (APP / 'firestore.rules.modele').read_text(encoding='utf-8')
assert '/*MD_EMAILS*/' in modele, 'marqueur /*MD_EMAILS*/ absent du modèle'
liste = ',\n        '.join(json.dumps(e).replace('"', "'") for e in emails)
sortie = '// FICHIER GÉNÉRÉ par outils/regles.py depuis firestore.rules.modele : ne pas modifier à la main.\n' + modele.replace('/*MD_EMAILS*/', liste)
(APP / 'firestore.rules').write_text(sortie, encoding='utf-8')
print(f'firestore.rules généré ({len(emails)} adresse(s) MD).')
