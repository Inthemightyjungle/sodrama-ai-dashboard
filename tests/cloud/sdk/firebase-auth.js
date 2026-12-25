/* test stand-in: see ../fake.js. Each device gets a random number, and keeps it */
import { call } from './firebase-app.js';
const KEY = 'fake-auth', subs = []; let now = null, ready;
const user = s => ({ uid: s.uid, isAnonymous: true, token: s.token, getIdToken: async () => s.token }), kept = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } };
function set(auth, s) { now = s ? user(s) : null; auth.currentUser = now; auth.app.user = now; if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); subs.forEach(f => f(now)); }
export const indexedDBLocalPersistence = {}, browserLocalPersistence = {};
export function initializeAuth(app) {
  const auth = { app, currentUser: null, authStateReady: () => ready }; ready = Promise.resolve().then(() => { const s = kept(); now = s ? user(s) : null; auth.currentUser = now; app.user = now; });
  addEventListener('storage', e => { if (e.key !== KEY) return; const n = kept(); if ((n && n.uid) !== (now && now.uid)) { now = n ? user(n) : null; auth.currentUser = now; app.user = now; subs.forEach(f => f(now)); } });
  return auth;
}
export function connectAuthEmulator() {}
export function onAuthStateChanged(auth, f) { subs.push(f); ready.then(() => f(now)); return () => subs.splice(subs.indexOf(f), 1); }
export async function signInAnonymously(auth) { let s; try { s = await call('auth', { do: 'anon' }); } catch (e) { if (!e.code) e.code = 'auth/network-request-failed'; throw e; } set(auth, s); return { user: now }; }
export async function signOut(auth) { set(auth, null); }
