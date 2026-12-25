/* test stand-in: see ../fake.js */
export function initializeApp(options) { return { options, user: null }; }
export async function call(kind, body) { const r = await fetch('/__fake/' + kind, { method: 'POST', body: JSON.stringify(body) }), j = await r.json(); if (j.error) { const e = new Error(j.error); e.code = j.error; throw e; } return j; }
