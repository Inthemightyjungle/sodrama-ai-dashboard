/* Travel Scanner: night views of the streets around each venue, drawn from OpenStreetMap data (c) OpenStreetMap contributors, ODbL. */
(function (root) {
  'use strict';
  var D = (root.TS && root.TS.data) || (typeof require === 'function' ? require('./data.js') : null);
  var P = {"anaheim":{"map":1,"cap":"Drawn from the real streets around the Anaheim Convention Center","pos":"50% 34%"},
    "barcelona":{"map":1,"cap":"Drawn from the real streets around Fira Gran Via","pos":"50% 34%"},
    "barcelona2":{"map":1,"cap":"Drawn from the real streets around Fira Gran Via","pos":"50% 34%"},
    "busan":{"map":1,"cap":"Drawn from the real streets around BEXCO","pos":"50% 34%"},
    "busan2":{"map":1,"cap":"Drawn from the real streets around BEXCO","pos":"50% 34%"},
    "busan3":{"map":1,"cap":"Drawn from the real streets around BEXCO","pos":"50% 34%"},
    "cannes":{"map":1,"cap":"Drawn from the real streets around the Palais des Festivals","pos":"50% 34%"},
    "cannes2":{"map":1,"cap":"Drawn from the real streets around the Palais des Festivals","pos":"50% 34%"},
    "cologne":{"map":1,"cap":"Drawn from the real streets around Koelnmesse","pos":"50% 34%"},
    "cologne2":{"map":1,"cap":"Drawn from the real streets around Koelnmesse","pos":"50% 34%"},
    "lisbon":{"map":1,"cap":"Drawn from the real streets around MEO Arena and FIL","pos":"50% 34%"},
    "neworleans":{"map":1,"cap":"Drawn from the real streets around the Morial Convention Center","pos":"50% 34%"},
    "orlando":{"map":1,"cap":"Drawn from the real streets around Orange County Convention Center","pos":"50% 34%"},
    "orlando2":{"map":1,"cap":"Drawn from the real streets around Orange County Convention Center","pos":"50% 34%"},
    "paris":{"map":1,"cap":"Drawn from the real streets around Porte de Versailles","pos":"50% 34%"},
    "sanfrancisco":{"map":1,"cap":"Drawn from the real streets around the Moscone Center","pos":"50% 34%"},
    "v-bdc":{"map":1,"cap":"Drawn from the real streets around the Business Design Centre","pos":"50% 34%"},
    "v-bitec":{"map":1,"cap":"Drawn from the real streets around BITEC","pos":"50% 34%"},
    "v-bkk":{"map":1,"cap":"Drawn from the real streets around the Queen Sirikit Center","pos":"50% 34%"},
    "v-excel":{"map":1,"cap":"Drawn from the real streets around ExCeL London","pos":"50% 34%"},
    "v-impact":{"map":1,"cap":"Drawn from the real streets around IMPACT Muang Thong Thani","pos":"50% 34%"},
    "v-mak":{"map":1,"cap":"Drawn from the real streets around Makuhari Messe","pos":"50% 34%"},
    "v-mandalay":{"map":1,"cap":"Drawn from the real streets around Mandalay Bay","pos":"50% 34%"},
    "v-mgm":{"map":1,"cap":"Drawn from the real streets around MGM Grand","pos":"50% 34%"},
    "v-oly":{"map":1,"cap":"Drawn from the real streets around Olympia London","pos":"50% 34%"},
    "v-sel":{"map":1,"cap":"Drawn from the real streets around COEX","pos":"50% 34%"},
    "v-shoreditch":{"map":1,"cap":"Drawn from the real streets around Shoreditch","pos":"50% 34%"},
    "v-tpe":{"map":1,"cap":"Drawn from the real streets around Nangang Exhibition Center","pos":"50% 34%"},
    "v-venetian":{"map":1,"cap":"Drawn from the real streets around The Venetian","pos":"50% 34%"}};
  var E = {"siggraph":"anaheim","mwcb":"barcelona","ise":"barcelona2","acfm":"busan","gstar":"busan2","madstars":"busan3","lions":"cannes","mipcom":"cannes2","gamescom":"cologne","dmexco":"cologne2","gdc":"sanfrancisco","infocomm":"orlando","iitsec":"orlando2","ldi":"neworleans","vivatech":"paris","websummit":"lisbon","gcnext":"v-mandalay","reinvent":"v-venetian","ems":"v-mgm","superailon":"v-oly","dsei":"v-excel","podshow":"v-bdc","sxswldn":"v-shoreditch","dsbkk":"v-impact","money2020":"v-bkk","tpgs":"v-tpe","dseijp":"v-mak","koba":"v-sel","plsbk":"v-bitec"};
  for (var k in P) D.PHOTOS[k] = P[k];
  D.EVENTS.forEach(function (e) { if (E[e.id]) e.img = E[e.id]; });
  if (root.TS && root.TS.blur) root.TS.blur.night = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAoHBwgHBgoICAgLCgoLDhgQDg0NDh0VFhEYIx8lJCIfIiEmKzcvJik0KSEiMEExNDk7Pj4+JS5ESUM8SDc9Pjv/2wBDAQoLCw4NDhwQEBw7KCIoOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozv/wAARCAAoAEADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDzRbJvSpF09j2q4sy1OlwgrXmFyoojTWPapF0pj2rRW4Q9KnimGelDqDUEZY0Zz2oOiv6V0KzoF5FMe7QelZ+1Zfs0c2+kOvaoH05h2rfmvFPaqclwpNUpslwRlqSamRWJoVAKkEipQZ8vcsQREck1pW6xkdaxWvcDApsd+6HrS5Wy1JI2Lttn3TVDzmzyajN8ZOpoJDjijlsHM2TYWQdaqzoUpVdo2qzlZl5pPQa1Mc3BpplJ70UVojNibjS5oopiFVsGp45iKKKGCLAO8VGZTEaKKyNT/9k=';
})(typeof window !== 'undefined' ? window : globalThis);
