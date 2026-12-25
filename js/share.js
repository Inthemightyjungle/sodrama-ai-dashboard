/* Travel Scanner: colleagues working in one space. What to save when something changes, and how two people's changes
   come together. Plain data in, plain data out. Used with a shared database (cloud.js, store.js). */
(function (root) {
  'use strict';
  /* the same content, whatever order the parts are in */
  function flat(v) { return Array.isArray(v) ? '[' + v.map(flat).join() + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).filter(function (k) { return v[k] !== undefined; }).sort().map(function (k) { return JSON.stringify(k) + ':' + flat(v[k]); }).join() + '}' : JSON.stringify(v === undefined ? null : v); }
  /* the parts of a document that changed. null means the part is gone */
  function diff(was, now) {
    var o = {}, k; was = was || {};
    for (k in now) if (now[k] != null && flat(now[k]) !== flat(was[k])) o[k] = now[k];
    for (k in was) if (was[k] != null && now[k] == null) o[k] = null;
    return o;
  }
  /* changes laid over a copy. The copy itself stays as it was */
  function lay(doc, part) { var o = {}, k; for (k in doc) o[k] = doc[k]; for (k in part) if (part[k] == null) delete o[k]; else o[k] = part[k]; return o; }
  /* one trip of one department has one request, so two colleagues who press Send at the same moment do not send it twice */
  function reqId(team, fy, ev) { return (team + '-' + fy + '-' + ev).replace(/[^A-Za-z0-9_.-]+/g, '_').slice(0, 120); }
  /* the time for a change that has to count as later than another, even when this device's clock is behind */
  function after(now, at) { return Math.max(now, (+at || 0) + 1); }
  var MAIL = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;
  /* addresses out of whatever someone pasted: a list, a column, or the To line of an email */
  function emails(text) {
    var good = [], bad = [];
    String(text || '').replace(/"[^"]*"/g, ' ').split(/[;,\n\r\t]+/).forEach(function (p) {
      var m = /<([^<>]*)>/.exec(p), one = (m ? m[1] : p).trim(), L = !m && /\s/.test(one) && one.split(/\s+/).every(function (x) { return x.indexOf('@') > 0; }) ? one.split(/\s+/) : [one];
      L.forEach(function (x) { x = x.replace(/^mailto:/i, '').toLowerCase(); if (!x) return; var to = MAIL.test(x) ? good : bad; if (to.indexOf(x) < 0) to.push(x); });
    });
    return { good: good, bad: bad };
  }
  var api = { diff: diff, lay: lay, reqId: reqId, after: after, emails: emails };
  root.TS = root.TS || {}; root.TS.share = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
