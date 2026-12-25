// Gives this version of the app its own name, so every device picks up the change. Run after editing anything: node tools/stamp.js [folder]
// It writes the version and the file list into sw.js, and ?v= behind each script and style in index.html.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), R = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const list = d => fs.readdirSync(path.join(R, d)).filter(f => !f.startsWith('.')).sort().map(f => d + '/' + f).filter(f => fs.statSync(path.join(R, f)).isFile());
/* css/old.css: the same styles for phones that do not know light-dark() yet (before iOS 17.5 and Chrome 123) */
function pickSide(s, n) {
  let o = '', i; while ((i = s.indexOf('light-dark(')) >= 0) { let d = 0, k = i + 11, a = [''], q = k; for (; ; q++) { const c = s[q]; if (c === '(') d++; if (c === ')') { if (!d) break; d--; } if (c === ',' && !d) a.push(''); else a[a.length - 1] += c; } o += s.slice(0, i) + a[n].trim(); s = s.slice(q + 1); } return o + s;
}
function older(css) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, ''); const dark = [], walk = (s, wrap) => { let i = 0; while (i < s.length) { const b = s.indexOf('{', i); if (b < 0) break; let head = s.slice(i, b); head = head.slice(head.lastIndexOf(';') + 1).trim(); let d = 1, e = b + 1; while (d) { if (s[e] === '{') d++; if (s[e] === '}') d--; e++; } const body = s.slice(b + 1, e - 1);
    if (/^@(media|supports)/.test(head)) walk(body, wrap.concat(head)); else if (body.includes('light-dark(')) { const L = body.split(/;(?![^(]*\))/).filter(x => x.includes('light-dark(')).map(x => pickSide(x.trim(), 1)); dark.push(wrap.map(w => w + ' { ').join('') + head + ' { ' + L.join('; ') + '; }' + wrap.map(() => ' }').join('')); } i = e; } };
  walk(css, []); return '/* Made from app.css by tools/stamp.js. Do not edit. */\n' + pickSide(css, 0).trim() + '\n@media (prefers-color-scheme: dark) {\n' + dark.join('\n') + '\n}\n';
}
fs.writeFileSync(path.join(R, 'css/old.css'), older(fs.readFileSync(path.join(R, 'css/app.css'), 'utf8')));
const strip = s => s.replace(/(\.(?:js|css|webmanifest))\?v=[0-9a-z]+/g, '$1');
const code = ['app.webmanifest', ...list('css'), ...list('js')], other = [...list('fonts').filter(f => !/\.txt$/.test(f)), 'icons/icon.svg', 'icons/icon-192.png', 'img/sky.jpg', ...(fs.existsSync(path.join(R, 'vendor')) ? list('vendor/firebase-' + fs.readFileSync(path.join(R, 'vendor/FIREBASE'), 'utf8').trim()).filter(f => /\.js$/.test(f)) : [])]; // the other pictures are kept once someone has seen them
const html = strip(fs.readFileSync(path.join(R, 'index.html'), 'utf8')), sw = fs.readFileSync(path.join(R, 'sw.js'), 'utf8').replace(/const VERSION = '[^']*';/, "const VERSION = '';").replace(/const FILES = \[[\s\S]*?\];/, 'const FILES = [];');
const h = crypto.createHash('sha256'); h.update(html); h.update(sw); for (const f of [...code, ...other]) { h.update(f); h.update(f === 'js/last.js' ? strip(fs.readFileSync(path.join(R, f), 'utf8')) : fs.readFileSync(path.join(R, f))); }
const v = h.digest('hex').slice(0, 10), mark = s => s.replace(/((?:src|href)="(?:js|css)\/[\w.-]+\.(?:js|css))"/g, `$1?v=${v}"`).replace('href="app.webmanifest"', `href="app.webmanifest?v=${v}"`);
fs.writeFileSync(path.join(R, 'index.html'), mark(html));
const last = path.join(R, 'js/last.js'); fs.writeFileSync(last, strip(fs.readFileSync(last, 'utf8')).replace("'js/jszip.min.js'", `'js/jszip.min.js?v=${v}'`));
const files = ['index.html', ...code.map(f => `${f}?v=${v}`), ...other];
fs.writeFileSync(path.join(R, 'sw.js'), sw.replace("const VERSION = '';", `const VERSION = '${v}';`).replace('const FILES = [];', 'const FILES = [\n  ' + files.map(f => `'${f}'`).join(',\n  ') + '\n];'));
console.log('version', v + ',', files.length, 'files,', Math.round([...code, ...other].reduce((s, f) => s + fs.statSync(path.join(R, f)).size, 0) / 1024), 'KB kept on each device');
