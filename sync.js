import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, doc, onSnapshot, setDoc } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

const $ = s => document.querySelector(s);
const S = window.StillSync;
const status = t => { $('#syncStatus').textContent = t; };
const show = (form, out) => { $('#syncForm').hidden = !form; $('#syncOut').hidden = !out; };

let conf = null;
try { conf = (await import('./firebase-config.js')).firebaseConfig; } catch (e) {}

if (!conf || !conf.apiKey || conf.apiKey.startsWith('COLE')) {
  status('Não configurado. Preencha o arquivo firebase-config.js.');
  show(false, false);
} else {
  const app = initializeApp(conf);
  const auth = getAuth(app);
  const db = initializeFirestore(app, { localCache: persistentLocalCache() });
  let unsub = null, ref = null, email = '';

  const ts = g => parseInt(String(g.id).slice(1), 36) || 0;
  const canon = a => JSON.stringify(a.map(g => [g.id, g.name, g.start, g.u || 0, !!g.del]));
  const merge = (a, b) => {
    const m = new Map();
    [...a, ...b].forEach(g => { const o = m.get(g.id); if (!o || (g.u || 0) > (o.u || 0)) m.set(g.id, g); });
    return [...m.values()].sort((x, y) => ts(y) - ts(x));
  };
  const push = () => {
    if (!ref) return;
    setDoc(ref, { goals: S.getGoals(), updatedAt: Date.now() }).catch(() => status('Não foi possível salvar na nuvem agora.'));
  };
  window.onStillSave = push;

  const errMsg = c => ({
    'auth/invalid-credential': 'E-mail ou senha incorretos.',
    'auth/wrong-password': 'E-mail ou senha incorretos.',
    'auth/user-not-found': 'E-mail ou senha incorretos.',
    'auth/invalid-email': 'E-mail inválido.',
    'auth/email-already-in-use': 'Esse e-mail já tem conta. Toque em Entrar.',
    'auth/weak-password': 'A senha precisa ter pelo menos 6 caracteres.',
    'auth/missing-password': 'Digite a senha.',
    'auth/network-request-failed': 'Sem conexão com a internet.',
    'auth/too-many-requests': 'Muitas tentativas. Tente de novo mais tarde.',
    'auth/operation-not-allowed': 'Login por e-mail/senha desativado no Firebase (Authentication).',
    'auth/configuration-not-found': 'Authentication ainda não foi iniciado no Firebase (botão "Vamos começar").',
    'auth/invalid-api-key': 'apiKey inválida no firebase-config.js.',
    'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'apiKey inválida no firebase-config.js.'
  })[c] || ('Não foi possível entrar (' + (c || 'erro desconhecido') + ').');

  const act = fn => async () => {
    const e = $('#syEmail').value.trim(), p = $('#syPass').value;
    if (!e || !p) { status('Digite e-mail e senha.'); return; }
    status('Conectando...');
    try { await fn(auth, e, p); $('#syPass').value = ''; }
    catch (err) { status(errMsg(err.code)); }
  };
  $('#syIn').onclick = act(signInWithEmailAndPassword);
  $('#syNew').onclick = act(createUserWithEmailAndPassword);
  $('#syOut').onclick = () => signOut(auth);

  onAuthStateChanged(auth, user => {
    if (unsub) { unsub(); unsub = null; }
    ref = null;
    if (!user) { status('Entre para sincronizar entre seus aparelhos.'); show(true, false); return; }
    email = user.email || '';
    ref = doc(db, 'users', user.uid);
    show(false, true);
    status('Conectado: ' + email);
    unsub = onSnapshot(ref, snap => {
      const cloud = snap.exists() ? (snap.data().goals || []) : [];
      const local = S.getGoals();
      const m = merge(local, cloud);
      if (canon(m) !== canon(local)) S.setGoals(m);
      if (canon(m) !== canon(cloud)) push();
      status('Sincronizado · ' + email);
    }, () => status('Sem permissão para sincronizar. Confira as regras do Firestore.'));
  });
}
