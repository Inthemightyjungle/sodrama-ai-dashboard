/* test stand-in: see ../fake.js */
import { call } from './firebase-app.js';
const KEY = 'fake-auth', subs = []; let now, ready;
const net = async (body) => { try { return await call('auth', body); } catch (e) { if (!e.code) e.code = 'auth/network-request-failed'; throw e; } };
const user = s => ({ uid: s.uid, email: s.email, emailVerified: s.emailVerified, token: s.token });
function set(auth, s) { now = s ? user(s) : null; auth.currentUser = now; auth.app.user = now; if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); subs.forEach(f => f(now)); }
export const indexedDBLocalPersistence = {}, browserLocalPersistence = {};
export function initializeAuth(app) {
  const auth = { app, currentUser: null }; let s = null; try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* none */ }
  ready = Promise.resolve().then(() => { now = s ? user(s) : null; auth.currentUser = now; app.user = now; });
  addEventListener('storage', e => { if (e.key !== KEY) return; let n = null; try { n = JSON.parse(e.newValue); } catch (x) { /* none */ } if ((n && n.uid) !== (now && now.uid)) { now = n ? user(n) : null; auth.currentUser = now; app.user = now; subs.forEach(f => f(now)); } });
  return auth;
}
export function connectAuthEmulator() {}
export function onAuthStateChanged(auth, f) { subs.push(f); ready.then(() => f(now)); return () => subs.splice(subs.indexOf(f), 1); }
export async function signInWithEmailAndPassword(auth, email, password) { const s = await net({ do: 'signIn', email, password }); set(auth, s); return { user: now }; }
export async function createUserWithEmailAndPassword(auth, email, password) { const s = await net({ do: 'signUp', email, password }); set(auth, s); return { user: now }; }
export async function sendEmailVerification(u) { await net({ do: 'verifyMail', token: u.token }); }
export async function sendPasswordResetEmail(auth, email) { await net({ do: 'resetMail', email }); }
export async function signOut(auth) { set(auth, null); }
export async function reload(u) { const s = await net({ do: 'look', token: u.token }); u.emailVerified = s.emailVerified; }
export async function getIdToken(u, force) { if (force) { const s = await net({ do: 'look', token: u.token }); u.token = s.token; u.emailVerified = s.emailVerified; localStorage.setItem(KEY, JSON.stringify(s)); } return u.token; }
export async function getIdTokenResult(u, force) { const t = await getIdToken(u, force); return { claims: JSON.parse(atob(t.replace(/-/g, '+').replace(/_/g, '/'))) }; }
