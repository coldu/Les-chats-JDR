// Stockage : Firebase (Auth Google + Firestore) si configuré, sinon mode démo local.
import { firebaseConfig, MD_EMAILS } from './config.js';
import { op, estOp, appliquerPatch } from './outils.js';

const SDK = 'https://www.gstatic.com/firebasejs/13.4.0';
const K_EMAIL = 'gardiens-email-lien';
const hasConfig = (c) => !!(c?.apiKey && c.projectId);

// Sur Firebase Hosting, la configuration est servie automatiquement à /__/firebase/init.json :
// pas besoin de la recopier dans js/config.js.
async function trouverConfig() {
  if (hasConfig(firebaseConfig)) return firebaseConfig;
  try {
    const r = await fetch('/__/firebase/init.json', { cache: 'no-store' });
    if (r.ok) { const c = await r.json(); if (hasConfig(c)) return c; }
  } catch { /* pas sur Firebase Hosting */ }
  return null;
}
// Opérations atomiques (op.inc, op.ajoute, op.suppr) : voir js/outils.js
export { op };

const isMDEmail = (email) => !!email && MD_EMAILS.map((e) => e.toLowerCase()).includes(email.toLowerCase());

// ───────────── Firebase ─────────────
function firebaseStore(config) {
  let fb = null; // modules chargés
  let auth, db;
  const st = { emailLinkPending: false };
  // Le SDK (~1 Mo) se télécharge dès maintenant, en parallèle des données de jeu (data/*.json).
  const sdk = Promise.all([
    import(`${SDK}/firebase-app.js`),
    import(`${SDK}/firebase-auth.js`),
    import(`${SDK}/firebase-firestore.js`),
  ]);
  sdk.catch(() => {}); // l'erreur éventuelle est traitée dans load()

  async function load() {
    const [app, a, f] = await sdk;
    fb = { ...app, ...a, ...f };
    const inst = fb.initializeApp(config);
    auth = fb.getAuth(inst);
    auth.languageCode = 'fr';
    // Cache local persistant (IndexedDB) : ouverture plus rapide, fiches lisibles et modifiables
    // même si le réseau flanche à la table ; les écritures partent au retour de la connexion.
    try {
      db = fb.initializeFirestore(inst, { localCache: fb.persistentLocalCache({ tabManager: fb.persistentMultipleTabManager() }) });
    } catch (e) { console.warn(e); db = fb.getFirestore(inst); }
    try { await fb.getRedirectResult(auth); } catch (e) { console.warn(e); }
    // Retour depuis un lien de connexion reçu par e-mail
    if (fb.isSignInWithEmailLink(auth, location.href)) {
      const email = localStorage.getItem(K_EMAIL);
      if (email) await finirLienEmail(email);
      else st.emailLinkPending = true;
    }
  }

  async function finirLienEmail(email) {
    await fb.signInWithEmailLink(auth, email, location.href);
    localStorage.removeItem(K_EMAIL);
    st.emailLinkPending = false;
    history.replaceState(null, '', location.pathname + location.hash);
  }

  const toUser = (u) => u && ({ uid: u.uid, name: u.displayName || (u.email ? u.email.split('@')[0] : 'Joueur'), hasName: !!u.displayName, email: u.email, photo: u.photoURL, isMD: u.emailVerified && isMDEmail(u.email) });
  const col = () => fb.collection(db, 'chats');
  const snapToList = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));

  return {
    mode: 'firebase',
    load,
    get emailLinkPending() { return st.emailLinkPending; },
    async sendEmailLink(email) {
      await fb.sendSignInLinkToEmail(auth, email, { url: location.origin + location.pathname + location.hash, handleCodeInApp: true });
      localStorage.setItem(K_EMAIL, email);
    },
    confirmEmailLink: (email) => finirLienEmail(email),
    async setDisplayName(name) {
      await fb.updateProfile(auth.currentUser, { displayName: name });
      await auth.currentUser.reload();
      return toUser(auth.currentUser);
    },
    onAuth(cb) { return fb.onAuthStateChanged(auth, (u) => cb(toUser(u))); },
    async signIn() {
      const p = new fb.GoogleAuthProvider();
      p.setCustomParameters({ prompt: 'select_account' });
      try { await fb.signInWithPopup(auth, p); }
      catch (e) {
        if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment'].includes(e.code)) await fb.signInWithRedirect(auth, p);
        else if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') throw e;
      }
    },
    async signOut() {
      await fb.signOut(auth);
      // Appareil partagé : on efface la copie locale des fiches (cache Firestore), puis on recharge
      try { await fb.terminate(db); await fb.clearIndexedDbPersistence(db); } catch (e) { console.warn(e); }
      location.replace(location.pathname);
    },
    watchCats(user, cb, onErr) {
      const q = user.isMD ? fb.query(col()) : fb.query(col(), fb.where('ownerUid', '==', user.uid));
      return fb.onSnapshot(q, (s) => cb(snapToList(s)), onErr);
    },
    async saveCat(cat) {
      const { id, ...data } = cat;
      data.majLe = fb.serverTimestamp();
      if (id) { await fb.setDoc(fb.doc(db, 'chats', id), data, { merge: true }); return id; }
      data.creeLe = fb.serverTimestamp();
      const ref = await fb.addDoc(col(), data);
      return ref.id;
    },
    updateCat(id, patch) {
      const conv = (v) => (!estOp(v) ? v
        : v.__op === 'inc' ? fb.increment(v.v) : v.__op === 'ajoute' ? fb.arrayUnion(...v.v) : fb.deleteField());
      const data = Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, conv(v)]));
      return fb.updateDoc(fb.doc(db, 'chats', id), { ...data, majLe: fb.serverTimestamp() });
    },
    deleteCat(id) { return fb.deleteDoc(fb.doc(db, 'chats', id)); },
    // Collections génériques (séances, rencontres, bestiaire, combat)
    watchCol(name, filtre, cb, onErr) {
      const c = fb.collection(db, name);
      const q = filtre ? fb.query(c, fb.where(...filtre)) : fb.query(c);
      return fb.onSnapshot(q, (sn) => cb(snapToList(sn)), onErr);
    },
    // Les n documents les plus récents (champ numérique « champ », décroissant)
    watchRecents(name, champ, n, cb, onErr) {
      const q = fb.query(fb.collection(db, name), fb.orderBy(champ, 'desc'), fb.limit(n));
      return fb.onSnapshot(q, (sn) => cb(snapToList(sn)), onErr);
    },
    watchDocument(name, id, cb, onErr) { return fb.onSnapshot(fb.doc(db, name, id), (d) => cb(d.exists() ? { id: d.id, ...d.data() } : null), onErr); },
    async setDocument(name, id, data) {
      const clean = JSON.parse(JSON.stringify(data));
      if (id) { await fb.setDoc(fb.doc(db, name, id), clean); return id; }
      const ref = await fb.addDoc(fb.collection(db, name), clean); return ref.id;
    },
    patchDocument(name, id, patch) { return fb.updateDoc(fb.doc(db, name, id), JSON.parse(JSON.stringify(patch))); },
    removeDocument(name, id) { return fb.deleteDoc(fb.doc(db, name, id)); },
    // Lecture ponctuelle d'une collection entière (sauvegarde du MD)
    async lireCollection(name) { return snapToList(await fb.getDocs(fb.collection(db, name))); },
    // Dossier du contenu sous licence (contenu/<clé>/) : lisible par les personnes connectées seulement
    async cheminContenu() {
      const d = await fb.getDoc(fb.doc(db, 'config', 'contenu'));
      return d.exists() ? d.data().chemin || null : null;
    },
    definirCheminContenu(chemin) { return fb.setDoc(fb.doc(db, 'config', 'contenu'), { chemin, majLe: fb.serverTimestamp() }); },
    watchNote(id, cb) { return fb.onSnapshot(fb.doc(db, 'notesMD', id), (d) => cb(d.exists() ? d.data().texte || '' : ''), () => cb('')); },
    saveNote(id, texte) { return fb.setDoc(fb.doc(db, 'notesMD', id), { texte, majLe: fb.serverTimestamp() }); },
  };
}

// ───────────── Démo locale ─────────────
function demoStore() {
  const K_CATS = 'gardiens-demo-chats', K_NOTES = 'gardiens-demo-notes', K_USER = 'gardiens-demo-user';
  const bus = new EventTarget();
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const write = (k, v) => { localStorage.setItem(k, JSON.stringify(v)); bus.dispatchEvent(new Event(k)); };
  window.addEventListener('storage', (e) => e.key && bus.dispatchEvent(new Event(e.key)));
  const now = () => ({ seconds: Math.floor(Date.now() / 1000) });
  const uid = () => crypto.randomUUID().slice(0, 8);

  // Collection → clé de stockage (les fiches ont la leur, comme dans Firestore « chats »)
  const cle = (name) => (name === 'chats' ? K_CATS : `gardiens-demo-col-${name}`);

  function on(key, fn) { bus.addEventListener(key, fn); return () => bus.removeEventListener(key, fn); }

  return {
    mode: 'demo',
    async load() {},
    onAuth(cb) {
      cb(read(K_USER, null));
      return on(K_USER, () => cb(read(K_USER, null)));
    },
    async signInDemo(name, isMD) {
      const id = `demo-${name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
      write(K_USER, { uid: id, name: name.trim(), email: null, isMD: !!isMD });
    },
    async signOut() { write(K_USER, null); },
    async setDisplayName(name) { const u = { ...read(K_USER, {}), name }; write(K_USER, u); return u; },
    watchCats(user, cb) {
      const emit = () => {
        const all = Object.entries(read(K_CATS, {})).map(([id, c]) => ({ id, ...c }));
        cb(user.isMD ? all : all.filter((c) => c.ownerUid === user.uid));
      };
      emit();
      return on(K_CATS, emit);
    },
    async saveCat(cat) {
      const all = read(K_CATS, {});
      const { id, ...data } = cat;
      const key = id || uid();
      all[key] = { ...(all[key] || { creeLe: now() }), ...data, majLe: now() };
      write(K_CATS, all);
      return key;
    },
    async updateCat(id, patch) {
      const all = read(K_CATS, {});
      if (!all[id]) return;
      const doc = all[id];
      appliquerPatch(doc, patch); // même sens que Firestore : chemins « a.b.c » et opérations atomiques
      doc.majLe = now();
      write(K_CATS, all);
    },
    async deleteCat(id) { const all = read(K_CATS, {}); delete all[id]; write(K_CATS, all); },
    watchCol(name, filtre, cb) {
      const k = cle(name);
      const emit = () => {
        let l = Object.entries(read(k, {})).map(([id, d]) => ({ id, ...d }));
        if (filtre) {
          const [f, op, v] = filtre;
          l = l.filter((d) => (op === 'array-contains' ? (d[f] || []).includes(v) : d[f] === v));
        }
        cb(l);
      };
      emit();
      return on(k, emit);
    },
    watchRecents(name, champ, n, cb) {
      const k = cle(name);
      const emit = () => cb(Object.entries(read(k, {})).map(([id, d]) => ({ id, ...d })).sort((a, b) => (b[champ] || 0) - (a[champ] || 0)).slice(0, n));
      emit();
      return on(k, emit);
    },
    watchDocument(name, id, cb) {
      const k = cle(name);
      const emit = () => { const d = read(k, {})[id]; cb(d ? { id, ...d } : null); };
      emit();
      return on(k, emit);
    },
    async setDocument(name, id, data) {
      const k = cle(name); const all = read(k, {});
      const key = id || uid(); all[key] = JSON.parse(JSON.stringify(data)); write(k, all); return key;
    },
    async patchDocument(name, id, patch) {
      const k = cle(name); const all = read(k, {});
      all[id] = { ...(all[id] || {}), ...JSON.parse(JSON.stringify(patch)) }; write(k, all);
    },
    async removeDocument(name, id) { const k = cle(name); const all = read(k, {}); delete all[id]; write(k, all); },
    async lireCollection(name) {
      const k = name === 'notesMD' ? K_NOTES : cle(name);
      const all = read(k, {});
      return Object.entries(all).map(([id, d]) => ({ id, ...(name === 'notesMD' ? { texte: d } : d) }));
    },
    // En démo, le contenu est dans data/ et assets/ à côté de la page
    async cheminContenu() { return ''; },
    async definirCheminContenu() {},
    watchNote(id, cb) { const emit = () => cb(read(K_NOTES, {})[id] || ''); emit(); return on(K_NOTES, emit); },
    async saveNote(id, texte) { const n = read(K_NOTES, {}); n[id] = texte; write(K_NOTES, n); },
  };
}

const cfg = await trouverConfig();
export const store = cfg ? firebaseStore(cfg) : demoStore();
