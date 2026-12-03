// ─────────────────────────────────────────────────────────────
//  Configuration — copier ce fichier en js/config.js (non versionné) et le remplir
// ─────────────────────────────────────────────────────────────

// 1. Rien à remplir : sur Firebase Hosting, la configuration est lue toute seule
//    (/__/firebase/init.json). En local (python3 -m http.server), l'appli tourne en MODE DÉMO.
//    Ne remplir cet objet que pour tester Firebase en local (Paramètres du projet → Vos applications).
export const firebaseConfig = {
  // apiKey: "…",
  // authDomain: "…",
  // projectId: "…",
  // storageBucket: "…",
  // messagingSenderId: "…",
  // appId: "…",
};

// 2. Adresse(s) Google du ou des MD. Les mêmes doivent figurer dans firestore.rules.
export const MD_EMAILS = [
  "ton.adresse@exemple.fr",
];

export const NOM_CAMPAGNE = 'Les Gardiens du multivers';
