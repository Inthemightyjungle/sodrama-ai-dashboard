// every check in this folder: node tests/run.js
const { spawnSync } = require('child_process'), fs = require('fs'), path = require('path'); let bad = 0;
fs.readdirSync(__dirname).filter(f => /\.test\.js$/.test(f)).sort().forEach(f => { if (spawnSync(process.execPath, [path.join(__dirname, f)], { stdio: 'inherit' }).status) bad++; });
if (spawnSync(process.execPath, ['--expose-internals', path.join(__dirname, 'names.js')], { stdio: 'inherit' }).status) bad++;
if (spawnSync(process.execPath, [path.join(__dirname, 'cloud', 'rules.test.js')], { stdio: 'inherit' }).status) bad++;
process.exit(bad ? 1 : 0);
