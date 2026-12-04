# Gardiens du multivers — appli de création de chats

Appli web mobile-first (thème sombre bleu nuit) : les joueurs créent leur Gardien félin, le MD supervise toutes les fiches en direct.

## Ce qu'elle fait

**Joueurs** (connexion Google ou lien par e-mail)
- Assistant en 7 étapes : race, origine, classe et sous-classe, caractéristiques (achat de points, 27 pts) + bonus d'origine, compétences, identité, récapitulatif.
- Sous-classes : les 48 du Manuel des joueurs 2024 en français (noms AideDD), puis les autres de dnd5e.wikidot (en anglais), plus saisie libre. Liens vers AideDD (VF) et wikidot.
- Fiche de jeu : bouton **Forme de chat / Forme humaine** ; PV (moitié en chat) et **PV temporaires** (compteur libre ; la forme humaine en donne l'autre moitié, perdus au retour en chat) ; réserve de forme humaine (1 min par niveau) ; Ronron ; pouvoirs de race ; **ressources de classe** personnalisées (ki, rage…, repos court ou long) ; boutons Repos court / Repos long.
- **Onglet Sorts** : caractéristique d'incantation, DD et attaque de sort calculés ; **points de magie** (voir plus bas) ; liste des sorts par niveau (préparés ★, concentration, rituel) avec bouton **Lancer** qui consomme l'emplacement et suit la concentration ; lien vers les sorts 2024 d'AideDD.
- **Onglet Compétences** : jets de sauvegarde (maîtrises par défaut selon la classe), compétences avec maîtrise ● ou expertise ◆, capacités de classe et dons avec description et usages.
- **Combat** : CA (armure légère / intermédiaire / lourde, bouclier, bonus magique ; en chat, seule une armure ajustée protège), Initiative, Vitesse, Perception passive, DD du Ronron ; **armes** avec attaque et dégâts calculés (Griffes incluses) ; **résistances / immunités / vulnérabilités**.
- Retours de Bast : compteur de morts qui ne fait que monter, **tenu par le MD seul** (le joueur le voit sans pouvoir le changer).
- Inventaire : objets ajustés (restent portés au changement de forme) et autres objets.
- Carnet de mission : une note par one-shot (titre, date, texte).
- **Jets de dés** : un clic sur un bonus de la fiche (initiative, tests, sauvegardes, compétences, attaque magique, attaque et dégâts des armes) lance le dé ; **Avantage / Désavantage** ajoutent le second d20 ; champ **jet libre** (`2d6+3`).
- **Initiative depuis le téléphone** : quand le MD ouvre l'initiative, un bandeau « Le MD demande l'initiative de … » apparaît ; le jet (bonus et avantage de la fiche) remplit la case du MD.
- **C'est ton tour** : bandeau, vibration et annonce quand le tour arrive sur ton chat.
- **↶ Annuler** les derniers changements de PV, forme, Ronron, points de magie, pouvoirs (10 par chat, champ par champ).
- **🖨 Imprimer** la fiche (onglet affiché, accordéons dépliés, fond blanc).
- Accessibilité : boutons-symboles nommés pour les lecteurs d'écran, fenêtres fermées par Échap, focus conservé, messages annoncés.

**MD** — lien direct : `https://<ton-projet>.web.app/md`
- **Table** : tous les chats en direct (CA, Initiative, Perception passive, DD du Ronron, PV ±1/±5, forme humaine, Ronron, pouvoirs, morts), case « présent ce soir », PV du groupe, repos long.
- **Combat** (préparation et suivi dans un seul panneau) : range tes préparations en **sur-groupes** (one-shot, lieu…), liste avec recherche ; chacun contient des **groupes** en accordéons, avec autant de monstres que tu veux (nombre, FP, butin, compteurs). Importer un one-shot crée son sur-groupe, et pendant un combat fais entrer un autre groupe en **renforts**. Les joueurs suivent sur l'onglet ⚔ : pour chaque adversaire tu choisis ce qu'ils voient (vrai nom, « ??? » ou faux nom, image ou tache d'encre) ; ils ne voient que son état. 🎲 lance l'initiative de tous, round, « Tour suivant », PV, états, PX des vaincus à la fin.
- **Battle map** préparée **dans chaque groupe de monstres** (accordéon 🗺) : thème (donjon, grotte, cave en arène, forêt, forêt en arène, ville, taverne, sous-sol, sous-sol en arène ; une arène = une seule pièce carrée ou ronde avec peu d'obstacles), disposition (face à face, tortue, joueurs encerclés ou encerclants, embuscade, mêlée), taille suggérée selon le nombre de combattants ou choisie, aperçu et « 🎲 Autre carte » ; c'est cette carte qui sert au lancement du combat. Échelle : **1 case = 1,5 m**, déplacement moyen 9 m = 6 cases ; cartes d'au moins 24×18 cases (36×27 m). Chaque thème a son algorithme (salles et couloirs pour le donjon et le sous-sol, caverne par automate cellulaire, clairière et sentier, pâtés de maisons autour d'une place, taverne avec salle, tables, comptoir, cheminée et cuisine, arènes avec quelques piliers, rochers, arbres ou tonneaux) ; toute la carte reste accessible. Rappel d'échelle sur la carte, **📏 règle de mesure**, et **double-clic sur un jeton** : sa zone de déplacement (cases réellement atteignables en bleu, murs, coins, eau et terrain difficile compris ; vitesse de la fiche du chat ou du monstre). **Terrain difficile** (éboulis, broussailles : déplacement ×2) généré sur chaque carte, et retouchable case par case par le MD (outil 🪨). **⭕ Cercles** (auras, zones de sort) : un clic sur une case ou un jeton (le cercle suit alors le jeton), rayon en mètres, visible **pour soi** (gardé dans le navigateur) ou **pour tous** (collection `auras`, un document par personne et par combat). Les **états** (à terre, empoisonné, concentration…) apparaissent en petites icônes sur les jetons. **Relief** : des niveaux de 3 m (estrades, corniches, buttes, sommets à +6 m, fosses à −3 m) générés selon le thème, avec escaliers (constructions) ou pentes (nature) ; falaises dessinées avec leur ombre, hauteur de chaque zone et de chaque jeton (▲3 m). Changer d'un niveau par un escalier ou une pente ne coûte rien de plus ; sinon on escalade : 3 m de paroi coûtent 2 cases avec une vitesse d'escalade, 4 sans (en montant comme en descendant) ; le vol ignore le relief. Le MD retouche le relief en combat avec l'outil ⛰ (−3 m, sol, +3 m, +6 m, 🪜 escalier). Zoom (boutons − / 1:1 / ＋ ou Ctrl + molette) et plein écran ⛶. Une fois le combat lancé, la carte ne se régénère plus (thème et carte se choisissent dans le groupe) ; le MD peut encore replacer les jetons et retoucher le terrain difficile et le relief. Au lancement d'un combat, la carte est **masquée aux joueurs** (« Le MD prépare la carte… ») : le MD place ses pions puis clique « 👁 Montrer la carte aux joueurs » (et peut la masquer à nouveau). Les joueurs voient la même carte (sur grand écran : carte à gauche, initiative à droite), mesurent, affichent la zone de leurs chats et **déplacent leur jeton pendant le tour de leur chat** : il est sélectionné d'office et la zone encore atteignable reste affichée (bleu ; jaune pour le terrain difficile et l'eau, qui coûtent double). Chaque clic prolonge le trajet du tour par le plus court chemin avec le déplacement restant ; un **fil d'Ariane** montre ce trajet à tout le monde, et recliquer sur une case du fil revient en arrière en rendant le mouvement. Le trajet suit des lignes droites (pas de zigzag) ; les **ennemis ne se traversent pas** (les alliés et les créatures hors de combat, si, sans s'y arrêter). Selon ses vitesses, le combattant choisit son mode : **🚶 marche, 🕊 vol** (survole terrain difficile, eau, mobilier et arbres), **🏊 nage** (l'eau ne compte plus double), **🧗 escalade** (franchit mobilier et rochers) ; en changeant de mode, ce qui est déjà parcouru est décompté. Vitesses des chats : ajustements Vol, Nage, Escalade sur la fiche (⚙ du MD) ; des monstres : texte du bestiaire (« 12 m, vol 24 m »). Un compteur sous la carte affiche le déplacement parcouru et restant ; le MD y accorde **＋1,5 m** (ou retire) pour ce tour et coche **🪶 Ignore terrain difficile** (objet, sort : pour tout le combat). Le joueur termine avec **« ✅ Finir mon tour »**, qui fait passer le MD au combattant suivant. Chaque demande (collection `deplacements` : trajet complet, fin de tour) est revérifiée par l'appli du MD (bon tour, trajet continu depuis la case de départ, dans la vitesse) avant d'être appliquée. Côté MD, le combattant dont c'est le tour a la même zone et le même fil ; le MD peut aussi poser un jeton hors de portée. L'appli du MD doit donc être ouverte pendant le combat.
- **Compteurs** (rituel, horloge…) : rattachables à n'importe quel monstre d'un groupe ou combattant ; ils avancent au début de son tour (chance en %, 100 = chaque tour, 0 = à la main), avec un effet affiché quand ils sont pleins et une option « visible des joueurs ».
- **Capacités limitées** : attaques à recharge (d6 relancé au début du tour du monstre, ou nombre de tours), utilisations par jour, **résistances** et **actions légendaires** (réserve rendue au début de son tour, rappel entre les tours). Elles sont **lues dans les fiches du bestiaire** et modifiables par groupe ou en combat.
- **Séances** : un one-shot joué ou prévu (Monde, date, participants, rencontres) avec une **note de mission** que les Gardiens participants lisent sur leur fiche ; suivi de participation par chat. « Table de ce soir » coche les participants comme présents.
- **Bestiaire** : les fiches du vault, avec un **lisseur de FP** qui donne PV, CA, attaque, DD et multiplicateur de dégâts à chaque FP (tables de « Mise à l'échelle des monstres »).
- **Fiches** : colonnes À valider / À corriger / Validés / Brouillons, validation en un clic.
- **Carnets** : toutes les notes de mission regroupées par one-shot, avec recherche.
- **Outils** : liens à partager, repos long général, **sauvegarde complète** (fiches, séances, rencontres, Mondes, notes privées, combat) en JSON et **restauration** depuis ce fichier (les documents du même identifiant sont remplacés, les autres ne sont pas touchés).
- Un clic sur un chat ouvre sa fiche complète à côté : message au joueur, notes privées, compteur de morts, et une **⚙ sur chaque stat ou ressource** pour poser un bonus/malus avec un libellé (ex. « +1 Anneau de protection »), visible par le joueur mais modifiable par le MD seul.

## Essayer tout de suite (mode démo)

Sans configuration, l'appli tourne en **mode démo** : tout reste dans le navigateur.
Depuis une copie du dépôt git, il faut d'abord la config et les données (voir « Dépôt git et contenu sous licence ») :

```bash
cd "Les chats - web"
cp js/config.exemple.js js/config.js          # première fois seulement
python3 outils/sync-vault.py "/chemin/du/vault"  # crée data/ et les images
python3 -m http.server 8080
# puis ouvrir http://localhost:8080
```

Coche « Je suis le MD » à la connexion pour voir l'espace de supervision.

## Mise en ligne avec Firebase

Sur Firebase Hosting, **la configuration est détectée toute seule** (l'appli lit `/__/firebase/init.json`) : inutile de remplir `firebaseConfig`.

1. **Connexions** : console Firebase → *Authentication → Sign-in method* :
   - activer **Google** ;
   - activer **E-mail/Mot de passe**, puis cocher **« Lien envoyé par e-mail (connexion sans mot de passe) »**.
2. **Ton adresse MD**, à un seul endroit : `js/config.js` → `MD_EMAILS = ["ton.adresse@gmail.com"]`.
   `firestore.rules` en est tiré tout seul au déploiement (`outils/regles.py`, depuis `firestore.rules.modele`).
   Pour changer les règles de sécurité, modifie **`firestore.rules.modele`**, jamais `firestore.rules`.
3. **Redéployer** (site + règles) :
   ```bash
   cd "Les chats - web"
   firebase deploy
   ```
4. Ouvre `https://<ton-projet>.web.app/md`, connecte-toi avec l'adresse MD : le panneau s'affiche.
   Envoie `https://<ton-projet>.web.app` à tes joueurs.


## Données (dossier `data/`)

Toutes les données de jeu sont des fichiers JSON, un par catégorie, **tous générés depuis le vault** par `outils/sync-vault.py` (la liste complète, avec la note source de chaque fichier, est en tête du script). L'appli les charge **après la connexion** ; les descriptions de sorts (`sorts-desc.json`) et le bestiaire ne sont chargés qu'à la demande.

Pourquoi JSON plutôt que CSV : les données sont imbriquées (une race a des traits et des options, un monstre a des tables d'échelle) et contiennent des textes longs ; le CSV obligerait à tout aplatir.

## Synchronisation avec le vault

Le vault Obsidian est la bible de la campagne ; l'appli doit toujours le refléter.

- **Automatique** : `firebase deploy` lance d'abord `outils/sync-vault.py` puis `outils/vignettes.py` (étapes `predeploy` de `firebase.json`) : le premier régénère tout `data/` et les images (`assets/races/`, `assets/monstres/`), le second les vignettes des monstres. Le vault est cherché à côté du dossier de l'appli (`../Obsidian Vault`). À la main : `python3 outils/sync-vault.py ["/chemin/du/vault"]`.
- **Fiches de monstres** : format D&D 2024 harmonisé (`CA`, `Initiative`, `PV`, `Vitesse`, `FP (PX, BM)`, `Résistances`, `Immunités dégâts ; états`, sections `Actions bonus` / `Réactions`, capacités `***Nom (Recharge 5-6).***`, `(3/jour)`) et propriétés lues en priorité par la synchro : `ca`, `pv`, `initiative`, `vitesse` (marche), `vol`, `nage`, `escalade`, `creusement`, `stationnaire`, `actions_legendaires`, `resistance_legendaire`. Modèle : `99 - Modèles/Modèle de monstre.md`. `python3 outils/harmoniser-bestiaire.py` simule la mise en forme de tout le bestiaire (fiches maison, dragons, AideDD et l'index AideDD) ; `--appliquer` l'écrit, et le script est rejouable. Le bestiaire de l'appli reçoit `vitesses` (marche, vol, nage, escalade, creusement, stationnaire) et `legendaire` (actions, résistance) ; une créature décrite en « ### Annexe : … » d'une fiche devient une entrée à part. Les fiches AideDD hors SRD ont le texte complet du *Manuel des monstres* (2014), transcrit depuis l'exemplaire du MD avec sa page, et une mention de licence ; 194 fiches AideDD ont une illustration tirée du Manuel (`Bestiaire/AideDD/images/mm-*.webp`, intégrée sous le titre de la fiche). Quand deux livres décrivent une créature du même nom, les deux restent dans l'appli avec le livre entre parenthèses (« Chevalier (Dragons) », « Chevalier (Manuel des monstres) ») ; les fiches maison du Bestiaire gardent leur nom.
- **Ne modifie pas** ces fichiers à la main : corrige la note du vault puis resynchronise.
- Les règles calculées par l'appli (PV des deux formes, Réflexes félins, Bond de chat, Ronron…) sont codées dans `js/data.js` : toute modification de ces règles dans le vault doit y être reportée.

## Dépôt git et contenu sous licence

Le code peut être publié ; **le contenu de jeu, non** (Manuel des joueurs, Manuel des monstres, Dragons, AideDD… : licence pour un usage privé à la table, rappelée en bas du Glossaire et dans chaque fiche de monstre). Le `.gitignore` garde donc hors du dépôt :

- `data/` (races, classes, sorts, objets, bestiaire…) et les illustrations `assets/races/`, `assets/monstres/` : tout se régénère depuis le vault avec `outils/sync-vault.py` ;
- `js/config.js` (tes adresses e-mail de MD) : une copie de `js/config.exemple.js` ;
- `firestore.rules`, produit par `outils/regles.py`.

Restent publiables : le code, le style, les icônes de l'appli et les polices (`assets/polices/`, licence SIL OFL jointe), ainsi que les tuiles de battle map (`assets/tuiles/`, Kenney *Scribble Dungeons*, CC0 : licence jointe, crédit facultatif).

⚠ Le **site** publié sur Firebase, lui, contient ces données : elles ne sont liées nulle part, mais quiconque connaît l'adresse (`…/data/sorts.json`, une image…) peut les lire, même sans compte. Ne partage le lien qu'avec ta table.

## FP du groupe

- **FP du groupe** = niveau moyen des Gardiens, +1 par Gardien au-delà de 4, −1 par Gardien en moins (règle de « Mise à l'échelle des monstres »).
- **FP équivalent** d'une rencontre : on additionne les PX officiels des monstres et on cherche le FP qui vaut autant (interpolé). Les PX ne servent qu'à ce calcul.
- Difficulté : FP équivalent ≤ FP du groupe − 2 : facile ; jusqu'à +0,5 : équilibrée ; jusqu'à +1,5 : difficile ; au-delà : mortelle (règle maison à tester).

## Sécurité (règles Firestore)

- Le MD est reconnu par son adresse **vérifiée** (`email_verified`) : sans cette vérification, n'importe qui pourrait créer un compte « E-mail/Mot de passe » non vérifié à l'adresse du MD.
- Un joueur ne voit et ne modifie **que ses chats**. Il ne peut ni se valider lui-même, ni écrire le message du MD, ni changer son nombre de morts ou les ajustements ⚙ du MD.
- Le MD (adresse dans les règles) voit et modifie tout.
- Les notes privées du MD sont dans une collection à part (`notesMD`), lisible par le MD seul.
- Séances : lisibles par les joueurs qui y participent. Rencontres et combat complet : MD seul. Combat public (noms masqués, états) : tous les joueurs connectés.
- Initiatives (`initiatives`) : un joueur n'écrit que pour ses propres chats (vérifié sur la fiche) ; le MD lit tout.
- Forme des données écrites par les joueurs : textes et listes de taille bornée, types vérifiés (seuls les champs modifiés, pour ne jamais bloquer une ancienne fiche).
- **Déconnexion** : la copie locale des fiches (cache hors ligne de Firestore) est effacée de l'appareil.

## Structure

```
index.html            page unique
md.html               lien direct vers le panneau du MD (/md)
manifest.webmanifest  appli installable (icônes dans assets/)
css/style.css         thème bleu nuit (+ polices locales, assets/polices/)
js/config.js          adresse(s) MD — non versionné, copie de js/config.exemple.js
js/store.js           stockage Firebase ou démo locale
js/data.js            chargement des données et calculs (PV, maîtrise, CA, FP…)
js/app.js             point d'entrée : aiguillage des pages, événements, démarrage
js/ui.js              socle partagé : état, utilitaires, gabarit, registres d'actions
js/accueil.js         connexion, « Mes chats », compte, combat vu par les joueurs
js/creation.js        assistant de création et montée de niveau
js/fiche.js           fiche de jeu : PV, combat, armes, XP, outils du MD
js/fiche-sorts.js     onglet Sorts
js/fiche-competences.js onglet Compétences
js/fiche-inventaire.js inventaire, bourse, carnet
js/jets.js            lanceur de dés et appel d'initiative (côté joueur)
js/a11y.js            accessibilité (noms des boutons, fenêtres, focus, annonces)
js/carte.js           battle map : génération par thème et placement (fonctions pures, testées)
js/carte-rendu.js     battle map : dessin sur canvas, teinte par thème, échelle, zone, règle
js/carte-interaction.js battle map : mesure, double-clic, déplacement (commun MD et joueurs)
js/capacites.js       recharges et capacités légendaires (fonctions pures, testées)
js/outils.js          fonctions pures : écritures champ par champ, dés (testées)
js/glossaire.js       glossaire
js/md/                panneau du MD, chargé seulement pour le MD :
  panneau.js            onglets Table, Fiches, Carnets, Outils
  preparation.js        séances, Mondes, rencontres, bestiaire, butin
  combat.js             suivi de combat et projection pour les joueurs
  carte-ui.js           battle map (réglages, carte du combat, déplacement des jetons)
  capacites-ui.js       capacités des monstres (préparation et combat)
  groupe.js             groupe de la soirée
  sauvegarde.js         sauvegarde complète et restauration
tests/                tests des calculs (node --test), données FACTICES dans tests/donnees/
data/                 données de jeu en JSON — non versionné (sous licence)
outils/sync-vault.py  synchronisation vault → appli (data/ et images)
outils/regles.py      firestore.rules.modele + adresses MD → firestore.rules
outils/vignettes.py   vignettes des monstres (assets/monstres/vignettes/)
outils/harmoniser-bestiaire.py  mise en forme des fiches de monstres du vault (format 2024, propriétés)
sw.js                 service worker : ouverture hors ligne
assets/               icônes et polices ; races/ et monstres/ non versionnés
firestore.rules.modele règles de sécurité (modèle versionné)
firebase.json         hébergement (en-têtes, cache, predeploy)
```

Chaque module ajoute ses actions à `actions` / `changeActions` / `inputActions` (dans `js/ui.js`) : un bouton `data-act="xxx"` appelle `actions.xxx`, où qu'elle soit définie.

## Hors ligne

Le service worker (`sw.js`) garde le code et le contenu : l'appli s'ouvre sans réseau, et le cache local de Firestore affiche les fiches et enregistre les modifications, envoyées au retour de la connexion. Le code est toujours repris du réseau quand il est disponible (pas de version figée).

## Développement

```bash
npm install          # une fois : installe Biome (lint)
npm run verifier     # lint + tests ; aussi lancé par GitHub Actions à chaque push
npm run demo         # mode démo sur http://localhost:8080
```

- **Tests** (`tests/*.test.js`) : calculs de `js/data.js` (PV, CA, sauvegardes, FP, points de magie, XP…) et outils de `js/outils.js`. Ils tournent sur des **données factices** (`tests/donnees/`), jamais sur `data/` (sous licence, hors dépôt).
- **Lint** : Biome (`biome.json`), règles recommandées, sans reformatage.
- **Styles** : classes utilitaires en fin de `css/style.css` (`mt-6` = `margin-top:.6rem`, `m-4-0` = `margin:.4rem 0 0`, `nowrap`, `between`, `gap-4`…) ; les styles en ligne restants sont calculés (largeurs de barres…).
- **Écritures Firestore** : toujours champ par champ (`ressources.pv`) ou par opération atomique (`op.inc`, `op.ajoute` de `js/outils.js`), jamais « relire, modifier, tout réécrire » : le MD et les joueurs écrivent en même temps.

## Points en attente (cf. vault, `Questions ouvertes`)

- **Origines** : les 3 caractéristiques de chaque origine ne sont pas fixées ; le joueur répartit librement +2/+1 ou +1/+1/+1.
- **Progression** : le niveau est saisi par le joueur (1 à 20).

## Sorts, prix et bourse

- **Sorts** : les 391 sorts du Manuel des joueurs 2024 (pas d'Unearthed Arcana), avec leurs classes, viennent de `02 - Règles/Sorts.md` → `data/sorts.json`. « ＋ Sort » ouvre une recherche dans la liste de la classe du chat, jusqu'à son niveau de sort maximal ; le MD voit toutes les listes et tous les niveaux. Pas de sort inventé dans l'appli (un sort maison s'ajoute dans le vault). Chaque sort est préparé ★ ou non ☆.
- **Points de magie** : remplacent les emplacements (`02 - Règles/Points de magie.md`). Réserve et niveau de sort max selon le niveau de lanceur (complet ×1, semi ×1/2, sous-classe lanceuse ×1/3, autres ×1/5). « Lancer » retire le coût (choix du niveau possible), tout revient au repos long. ⚙ MD : `pm` et `nivSort`.
- **Prix des objets magiques** : colonne Prix de `06 - Objets/Objets magiques.md` (fourchettes par rareté, consommables à moitié prix). Affiché dans le catalogue et le butin.
- **Bourse** : chaque chat a des pièces d'or **sur lui** et **à Ulthar** (Temple de Bast), avec transfert → / ←. Les pièces données depuis le butin vont dans la bourse sur le chat. Chaque objet est aussi soit sur le chat, soit à Ulthar (champ « Où ? »).
- **Forme humaine (décompte)** : la réserve (1 min par niveau) ne fait que baisser : −1 rd / −1 min sur la fiche, et −1 round automatique pour chaque chat en humain à chaque nouveau round du suivi de combat. Se transformer demande une confirmation ; les PV temporaires de la forme humaine s'ajoutent aux PV temporaires existants.
- **Points de magie pour tous** : arrondis au supérieur, donc chaque chat a au moins 4 PM dès le niveau 1. Compteur sur la fiche et sur la vue d'ensemble du MD. Le Ronron est passé dans Capacités.
- **Expérience (XP)** : champ `xp` sur chaque chat, modifiable par le MD seulement (règle Firestore). Panneau MD > Table : « XP aux chats affichés », à chacun ou partagé. Fiche d'un chat (panneau MD) : XP individuel, négatif possible. Le joueur voit sa jauge et un ⭐ quand le seuil du niveau suivant est atteint ; il monte de niveau lui-même. Seuils : `02 - Règles/Points d'expérience.md` → `regles.json`. **Pense à redéployer les règles** (`firebase deploy`).
- **Fiche validée** : plus de « Modifier » ni de « Supprimer » pour le joueur (règles Firestore : `monteeDeNiveauSeulement`). Écran `#/niveau/ID` : niveau +1 si l'XP suffit, sous-classe si vide, augmentation de caractéristique (`ameliorations`) ou don aux niveaux 4/8/12/16/19, historique dans `niveaux`. Barre XP du MD : choix « Nom seul » pour un seul chat.
- **Sorts du Grimoire et Artificier** : `02 - Règles/Sorts du Grimoire.md` → `data/sorts-desc.json` (descriptions, chargées à la demande à l'ouverture de l'onglet Sorts). `Sorts.md` a une colonne Source (Manuel des joueurs 2024, Grimoire (Dragons), 2014 (Xanathar / Tasha)) ; badges « Grimoire » et « 2014 » dans l'appli. L'Artificier a sa liste 2014.
- **Glossaire** (`#/glossaire`, onglet 📖 en bas) : tous les sorts (filtres classe, niveau, source ; description du Grimoire et lien AideDD) et tous les objets par catégorie (magiques filtrables par rareté). Prix visibles pour le MD seulement.
- **Bestiaire étendu** : `Bestiaire/Dragons/*.md` (catégorie Dragons, ids `dr-…`) et `Bestiaire/Monstres AideDD.md` (catégorie AideDD, ids `aidedd-…`, profil complet en lien). Filtres Dragons / AideDD dans l'onglet Bestiaire du panneau MD, liste limitée à 150 résultats (chercher pour affiner).
