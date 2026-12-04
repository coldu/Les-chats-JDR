// Connexion, liste « Mes chats », compte et combat vu par les joueurs.
import { badgeCamp, campJeton, volApres } from './carte.js';
import { carteDe } from './carte-rendu.js';
import { blocCarte, dessinerCartes, sourceCarte } from './carte-interaction.js';
import { store } from './store.js';
import { NOM_CAMPAGNE } from './config.js';
import { etatPV, ETATS_RESUMES, race, statsDe, vignette } from './data.js';
import { actions, barrePV, esc, go, imgRace, nbMorts, nomClasse, render, S, shell, statutBadge, toast } from './ui.js';

export function viewLogin() {
  const demo = store.mode === 'demo';
  return `
  <div class="login">
    <div class="sigil">🐈‍⬛</div>
    <h1>${esc(NOM_CAMPAGNE)}</h1>
    <p class="sous">Bénis par Bast, gardiens des Mondes.<br>Crée ton chat et rejoins la Garde.</p>
    ${demo ? `
      <div class="card">
        <label class="field"><span>Ton prénom ou pseudo</span><input type="text" id="demoName" autocomplete="nickname" placeholder="ex. Camille"></label>
        <label class="row mb-10 pointeur"><input type="checkbox" id="demoMD"> <span>Je suis le MD</span></label>
        <button class="btn primary block" data-act="demoLogin">Entrer</button>
      </div>
      <p class="muted small mt-10 centre">Mode démo : les fiches restent dans ce navigateur.<br>Renseigne Firebase dans <code>js/config.js</code> pour les partager.</p>
    ` : `
      ${store.emailLinkPending ? `
      <div class="card mb-10">
        <p>Confirme l'adresse e-mail à laquelle tu as reçu le lien :</p>
        <label class="field"><span>E-mail</span><input type="email" id="confirmEmail" autocomplete="email" inputmode="email"></label>
        <button class="btn gold block" data-act="confirmEmail">Me connecter</button>
      </div>` : ''}
      <button class="btn primary block" data-act="googleLogin">
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#0a1226" d="M44.5 20H24v8.5h11.8C34.7 33.9 30.1 37 24 37c-7.2 0-13-5.8-13-13s5.8-13 13-13c3.1 0 5.9 1.1 8.1 2.9l6.4-6.4C34.6 4.1 29.6 2 24 2 11.8 2 2 11.8 2 24s9.8 22 22 22c11 0 21-8 21-22 0-1.3-.2-2.7-.5-4z"/></svg>
        Se connecter avec Google
      </button>
      <div class="ou"><span>ou</span></div>
      ${S.emailSent ? `
      <div class="card"><p class="m-0">📬 Un lien de connexion a été envoyé à <b>${esc(S.emailSent)}</b>.<br><span class="muted small">Ouvre-le sur cet appareil. Pense à regarder dans les indésirables.</span></p>
        <button class="btn ghost sm mt-6" data-act="emailAgain">Changer d'adresse</button></div>` : `
      <div class="card">
        <label class="field"><span>Connexion par e-mail, sans mot de passe</span><input type="email" id="loginEmail" autocomplete="email" inputmode="email" placeholder="ton.adresse@exemple.fr"></label>
        <button class="btn block" data-act="emailLogin">✉ Recevoir un lien de connexion</button>
      </div>`}
      <p class="muted small mt-10 centre">Ta fiche est enregistrée en ligne : tu la retrouves sur n'importe quel appareil.</p>
    `}
  </div>`;
}

export function catCard(c, { showJoueur = false } = {}) {
  const r = race(c.race);
  const { max, pv, temp, humain } = etatPV(c);
  const ratio = Math.max(0, Math.min(1, pv / max));
  return `
  <a class="card cat-card" href="#/chat/${c.id}">
    <div class="ava">${r ? `<img loading="lazy" decoding="async" src="${imgRace(r)}" alt="">` : ''}</div>
    <div class="info">
      ${showJoueur ? `<div class="joueur-tag">${esc(c.joueur || 'Joueur')}</div>` : ''}
      <div class="nom">${esc(c.nom || 'Chat sans nom')}</div>
      <div class="meta">${esc(r?.nom || 'Race ?')} · ${esc(nomClasse(c))} niv. ${c.niveau || 1}</div>
      <div class="row" style="margin-top:.35rem;gap:.4rem">${statutBadge(c.statut)} <span class="muted small">${humain ? '🧍 ' : ''}PV ${pv}/${max}${temp ? ` <span class="gold">+${temp}</span>` : ''}</span>${nbMorts(c) ? `<span class="small" style="color:var(--bad)">✝ ${nbMorts(c)}</span>` : ''}${(c.journal || []).length ? `<span class="muted small">📓 ${c.journal.length}</span>` : ''}</div>
      <div class="hpbar ${ratio < .34 ? 'low' : ratio < .67 ? 'mid' : ''}"><i style="width:${ratio * 100}%"></i></div>
    </div>
  </a>`;
}

export function viewList() {
  const mine = S.cats.filter((c) => c.ownerUid === S.user.uid);
  const body = !S.loaded ? '<p class="empty">Chargement…</p>' : `
    ${store.mode === 'firebase' && !S.user.hasName ? nameCard('Comment veux-tu qu\'on t\'appelle ?') : ''}
    ${S.combatPub?.actif ? `<a class="card combat-bandeau" href="#/combat">⚔ <b>Combat en cours</b> · round ${S.combatPub.round} — voir l'initiative ›</a>` : ''}
    <div class="section-title" style="margin-top:.25rem"><h2>Bonjour ${esc(S.user.name.split(' ')[0])}</h2></div>
    ${mine.length ? `<div class="stack">${mine.map((c) => catCard(c)).join('')}</div>` : `
      <div class="card empty"><div class="big">🐾</div><p>Tu n'as pas encore de chat.<br>Bast attend son nouveau Gardien.</p></div>`}
    <button class="btn primary block mt-10" data-act="nouveau">＋ Créer un chat</button>`;
  return shell({ title: 'Mes chats', body });
}

export const nameCard = (titre) => `
  <div class="card mb-10">
    <label class="field"><span>${titre}</span><input type="text" id="displayName" value="${esc(S.user.hasName === false ? '' : S.user.name)}" placeholder="Prénom ou pseudo" autocomplete="nickname"></label>
    <button class="btn sm primary" data-act="saveName">Enregistrer</button>
  </div>`;

export function viewCombatJoueur() {
  const cb = S.combatPub;
  if (!cb?.actif) return shell({ title: 'Combat', back: S.user?.isMD ? '#/panel' : undefined, body: '<div class="card empty"><div class="big">🕊</div><p>Pas de combat en cours.</p></div>' });
  const mes = new Set(S.cats.filter((c) => c.ownerUid === S.user.uid).map((c) => c.id));
  const body = `<div class="combat-joueur ${cb.carte ? 'avec-carte' : ''}"><div class="cj-carte">
    <div class="combat-head card">
      <div><span class="muted small">Round</span><div class="round">${cb.round}</div></div>
      <div class="grow"><span class="muted small">Au tour de</span><div class="tour-de">${esc(cb.combattants[cb.tour]?.nom || '—')}</div></div>
      ${cb.combattants[cb.tour]?.type === 'chat' && mes.has(cb.combattants[cb.tour].catId) ? '<button class="btn gold" data-act="finirTour">✅ Finir mon tour</button>' : ''}
    </div>
    ${cb.carte ? `<div class="card mt-6">${blocCarte('public', '', '', { partage: true })}</div>` : cb.carteMasquee ? '<div class="card mt-6 empty"><div class="big">🗺</div><p>Le MD prépare la carte…</p></div>' : ''}
    ${(cb.compteurs || []).map((x) => `<div class="card cpt ${x.val >= x.max ? 'plein' : ''}" style="margin-top:.6rem"><span class="grow"><b>⏳ ${esc(x.nom)}</b><div class="cpt-cases">${Array.from({ length: x.max }, (_, i) => `<span class="${i < x.val ? 'on' : ''}"></span>`).join('')}</div></span><b>${x.val}/${x.max}</b></div>`).join('')}
    </div><aside class="cj-liste stack" aria-label="Ordre d'initiative">${cb.combattants.map((k, i) => {
      const moi = k.type === 'chat' && mes.has(k.catId);
      const ratio = k.type === 'chat' ? Math.max(0, k.pv / (k.max || 1)) : null;
      return `<div class="card combattant ${k.type} camp-${campJeton(k)} ${i === cb.tour ? 'actif' : ''} ${moi ? 'moi' : ''} ${k.type === 'monstre' && k.etat === 'Hors de combat' ? 'ko' : ''}">
        <div class="row nowrap gap-7">
          <span class="cbt-init" title="Ordre de passage">${i + 1}</span>
          <img loading="lazy" decoding="async" class="cbt-portrait" src="${esc(vignette(k.img) || 'assets/inconnu.svg')}" alt="">
          <span class="grow"><b>${esc(k.nom)}</b>${moi ? ' <span class="badge chat">toi</span>' : ''}${badgeCamp(k)}${k.vol ? ` <span class="badge" title="En vol">🕊 ${(k.alt || 1) * 3} m</span>` : ''}<br>
            <span class="muted small">${k.type === 'chat' ? `PV ${k.pv}/${k.max}${k.temp ? ` <span class="gold">+${k.temp} temp.</span>` : ''}${k.humain ? ' · 🧍' : ' · 🐈'}` : esc(k.etat)}</span></span>
          ${moi ? `<a class="btn sm" href="#/chat/${k.catId}">Ma fiche</a>` : ''}
        </div>
        ${ratio != null ? barrePV(k.max || 1, Math.max(0, k.pv), k.temp || 0) : ''}
        ${(k.etats || []).length ? `<div class="chips mt-4">${k.etats.map((x) => `<span class="chip on" title="${esc(ETATS_RESUMES[x] || '')}">${esc(x)}</span>`).join('')}</div>` : ''}
      </div>`;
    }).join('')}</aside></div>`;
  return shell({ title: '⚔ Combat', back: S.user?.isMD ? '#/panel' : undefined, body, wide: cb.carte ? 'full' : false });
}

export function viewCompte() {
  const body = `
    <div class="card">
      <h2>${esc(S.user.name)}</h2>
      <p class="muted">${esc(S.user.email || 'Compte de démonstration')}${S.user.isMD ? ' · <span class="gold">MD</span>' : ''}</p>
      <button class="btn block" data-act="logout">Se déconnecter</button>
    </div>
    ${nameCard('Nom affiché (pour le MD et sur tes fiches)')}
    ${S.user.isMD ? `<div class="card"><h3>Panneau du MD</h3><p class="muted small m-4-8">Lien direct : <code>${esc(location.origin)}/md</code></p><a class="btn block gold" href="#/panel">Ouvrir le panneau</a></div>` : ''}
    <div class="card">
      <h3>À propos</h3>
      <p class="muted small mt-4">${esc(NOM_CAMPAGNE)} — création de Gardiens félins pour D&D 2024 (règles maison de la campagne).
      ${store.mode === 'demo' ? '<br><br><b class="gold">Mode démo</b> : les fiches sont stockées dans ce navigateur uniquement.' : ''}</p>
      <p class="muted small m-0">Astuce : ajoute l'appli à ton écran d'accueil depuis le menu du navigateur.</p>
    </div>`;
  return shell({ title: 'Compte', body });
}

// Erreurs Firebase Auth expliquées (la plupart viennent de la configuration de la console Firebase)
export const MSG_AUTH = {
  'auth/operation-not-allowed': 'connexion par lien e-mail non activée (console Firebase › Authentication › Méthodes de connexion › E-mail/Mot de passe › « Lien envoyé par e-mail »)',
  'auth/unauthorized-continue-uri': 'domaine non autorisé (console Firebase › Authentication › Paramètres › Domaines autorisés)',
  'auth/unauthorized-domain': 'domaine non autorisé (console Firebase › Authentication › Paramètres › Domaines autorisés)',
  'auth/invalid-email': 'adresse e-mail invalide',
  'auth/quota-exceeded': "quota d'e-mails du jour dépassé, réessaie demain",
  'auth/too-many-requests': 'trop de tentatives, patiente un peu',
  'auth/invalid-action-code': 'lien déjà utilisé ou expiré : redemande un lien',
  'auth/expired-action-code': 'lien expiré : redemande un lien',
};

export const msgAuth = (e) => MSG_AUTH[e?.code] ? `${MSG_AUTH[e.code]} (${e.code})` : (e?.code || e?.message || 'erreur inconnue');

Object.assign(actions, {
  async googleLogin() { try { await store.signIn(); } catch (e) { console.error(e); toast(`Connexion impossible : ${e.code || e.message}`); } },
  async demoLogin() {
    const n = document.getElementById('demoName').value.trim();
    if (!n) return toast('Indique un prénom.');
    await store.signInDemo(n, document.getElementById('demoMD').checked);
  },
  async logout() {
    await store.signOut();
    go('#/');
  },
  async emailLogin() {
    const email = document.getElementById('loginEmail').value.trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) return toast('Adresse e-mail invalide.');
    try { await store.sendEmailLink(email); S.emailSent = email; render(); }
    catch (e) { console.error(e); toast(`Envoi impossible : ${msgAuth(e)}`); }
  },
  emailAgain() { S.emailSent = null; render(); },
  async confirmEmail() {
    const email = document.getElementById('confirmEmail').value.trim();
    try { await store.confirmEmailLink(email); } catch (e) { console.error(e); toast(`Lien invalide ou expiré : ${msgAuth(e)}`); }
  },
  async saveName() {
    const n = document.getElementById('displayName').value.trim();
    if (!n) return toast('Indique un nom.');
    try { const u = await store.setDisplayName(n); S.user = { ...S.user, ...u, isMD: S.user.isMD }; toast('Nom enregistré.'); render(); }
    catch (e) { console.error(e); toast('Échec.'); }
  },
  nouveau() { S.draft = null; S.draftFor = null; go('#/creer'); },
});

// Battle map vue par les joueurs : adversaires masqués selon le choix du MD ; zone de déplacement de ses chats seulement
sourceCarte('public', () => {
  const cb = S.combatPub; if (!cb?.carte) return null;
  const mes = new Set(S.cats.filter((c) => c.ownerUid === S.user?.uid).map((c) => c.id));
  const actif = cb.combattants[cb.tour];
  const stats = (j) => statsDe(S.cats.find((c) => c.id === j.catId) || {});
  const vitesse = (j) => stats(j).vitesse;
  return {
    carte: carteDe(cb.carte),
    jetons: cb.combattants.map((k, i) => ({ k, i })).filter(({ k }) => k.pos).map(({ k, i }) => ({
      k: k.k, x: k.pos.x, y: k.pos.y, nom: k.nom, camp: campJeton(k), vol: !!k.vol, alt: k.alt, img: vignette(k.img) || null, catId: k.catId,
      chemin: k.chemin?.length ? k.chemin : [k.depart || k.pos],
      actif: i === cb.tour, ko: k.type === 'chat' ? k.pv <= 0 : k.etat === 'Hors de combat', etats: k.etats || [],
      lettre: (k.nom || '?').slice(0, 2).toUpperCase(), num: (k.nom || '').match(/(\d+)$/)?.[1] || '',
    })),
    combat: String(cb.debut || 0),
    traces: () => cb.traces || [],
    vitesse,
    cercle: (j) => mes.has(j.catId),
    // Son chat est sélectionné d'office pendant son tour : zone restante en bleu, un clic sur une case le déplace
    auto: () => (actif?.type === 'chat' && mes.has(actif.catId) && actif.pos ? actif.k : null),
    fil: () => (actif?.chemin?.length > 1 ? actif.chemin : null),
    deplacable: (j) => (!mes.has(j.catId) ? 'Tu ne peux déplacer que ton chat.' : actif?.k !== j.k ? 'Tu pourras déplacer ton chat pendant son tour.' : true),
    parcours: (j) => {
      if (actif?.k !== j.k || !mes.has(j.catId)) return null;
      const s = stats(j);
      return { chemin: j.chemin, vitesses: { marche: s.vitesse, vol: s.vol, nage: s.nage, escalade: s.escalade }, ignore: actif.ignoreDifficile, bonus: actif.bonusDep };
    },
    // Le MD reçoit le trajet, le vérifie et l'applique ; en attendant, le jeton bouge tout de suite ici
    deplacer: (k, x, y, chemin) => {
      const z = cb.combattants.find((v) => v.k === k); if (!z) return;
      z.pos = { x, y }; z.chemin = chemin; z.vol = volApres(chemin, z.vol); dessinerCartes();
      envoyerTour(z, {});
    },
  };
});

// Un de mes chats a heurté quelque chose d'invisible (trace posée par le MD) : on le dit une seule fois
const heurtsVus = new Set();
export function signalerHeurts() {
  const cb = S.combatPub; if (!cb?.actif) return;
  const mes = new Set(S.cats.filter((c) => c.ownerUid === S.user?.uid).map((c) => c.id));
  for (const x of cb.traces || []) {
    const cle = `${x.catId}:${x.t}`;
    if (heurtsVus.has(cle)) continue;
    heurtsVus.add(cle);
    if (mes.has(x.catId)) toast('Quelque chose vous barre le passage…');
  }
}

// Demande au MD (collection « deplacements ») : trajet du tour, et éventuellement fin du tour
function envoyerTour(z, plus) {
  const cb = S.combatPub;
  const chemin = z.chemin?.length ? z.chemin : z.pos ? [z.pos] : []; // sans carte : seulement la fin du tour
  return store.setDocument('deplacements', z.catId, { x: z.pos?.x ?? 0, y: z.pos?.y ?? 0, k: z.k, chemin, tour: `${cb.debut || 0}:${cb.round}:${z.k}`, t: Date.now(), ownerUid: S.user.uid, ...plus })
    .then(() => true, (e) => { console.warn(e); toast(e?.code === 'permission-denied' ? 'Refusé par Firestore : les règles doivent être redéployées.' : 'Demande non transmise au MD (connexion ?).'); return false; });
}
actions.finirTour = () => {
  const cb = S.combatPub; const z = cb?.combattants[cb.tour];
  if (z?.type !== 'chat' || !S.cats.some((c) => c.id === z.catId && c.ownerUid === S.user?.uid)) return;
  envoyerTour(z, { fin: true }).then((ok) => { if (ok) toast('Tour terminé : le MD passe au suivant.'); });
};
