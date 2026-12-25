// Writes CREDITS.md from the photo list in js/data.js and js/covers.js: node tools/credits.js
globalThis.window = globalThis; const path = require('path'), fs = require('fs'), J = path.join(__dirname, '../js/');
['data', 'events', 'options', 'covers'].forEach(n => require(J + n + '.js')); const P = TS.data.PHOTOS, K = Object.keys(P).filter(k => !P[k].map).sort((a, b) => P[a].cap < P[b].cap ? -1 : 1);
const N = Object.keys(P).filter(k => P[k].map && !/^v-/.test(k)).sort();
const LIC = { 'CC0': 'https://creativecommons.org/publicdomain/zero/1.0/' }, lic = l => LIC[l] || 'https://creativecommons.org/licenses/' + l.replace(/^CC /, '').toLowerCase().replace(' ', '/') + '/';
const row = k => { const p = P[k]; return `| [${p.cap}](https://commons.wikimedia.org/wiki/File:${encodeURIComponent(p.f.replace(/ /g, '_')).replace(/[()]/g, c => '%' + c.charCodeAt(0).toString(16))}) | \`${k}.jpg\` | ${p.by} | [${p.lic}](${lic(p.lic)}) |${p.ed ? ' ' + p.ed : ''} |`; };
fs.writeFileSync(path.join(__dirname, '../CREDITS.md'), `# Credits

## Photos

All photos come from Wikimedia Commons. They were cropped and made smaller. Any other change is listed. Each one keeps the licence of the original, including the changed copies in \`img\` and \`img/t\`.

| Photo | File | By | Licence | Other changes |
| --- | --- | --- | --- | --- |
${K.map(row).join('\n')}

## Maps

The street maps in the itinerary (\`map\`) and the night views of city streets (every \`img\` file that starts with \`v-\`, and ${N.map(k => '\`' + k + '\`').join(', ')}) are drawn from OpenStreetMap data, © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The street data in \`map\` is available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/).

## Font

Archivo, copyright The Archivo Project Authors, under the SIL Open Font License 1.1. The licence text is in \`fonts/OFL.txt\`.

## Code from others

[JSZip](https://stuk.github.io/jszip/) 3.10.1 by Stuart Knightley and contributors, used under the MIT licence. It includes [pako](https://github.com/nodeca/pako), also under the MIT licence. Their notices are at the top of \`js/jszip.min.js\`.

## Prices and dates

Event dates, ticket prices, hotel prices and fares were read from public pages in December 2026. They are planning figures only. Check the source before booking.
`);
console.log(K.length, 'photos credited,', Object.keys(P).length - K.length, 'maps');
