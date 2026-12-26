// Puts together the folder that goes online: node tools/site.js <where.js of the live project, or its settings as JSON> [folder]
// Only the files named here are published. Tests, tools and notes stay behind.
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process'), R = path.join(__dirname, '..'), OUT = path.resolve(process.argv[3] || path.join(R, 'site'));
const FILES = ['index.html', 'app.webmanifest', 'sw.js', 'CREDITS.md', 'found.json'], FOLDERS = ['css', 'js', 'fonts', 'icons', 'img', 'map', 'vendor'], fail = t => { console.error(t); process.exit(1); };
/* the project's public settings. They are in every copy of the page, so they are not secret */
let t = ''; try { t = fs.readFileSync(process.argv[2], 'utf8'); } catch (e) { fail('Name the file with the project\u2019s settings.'); }
let c = null; try { c = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); if (c.result) c = c.result.sdkConfig || c.result; } catch (e) { fail('Those are not Firebase settings.'); }
const conf = {}; for (const k of ['projectId', 'apiKey', 'authDomain', 'appId']) { if (typeof c[k] !== 'string' || !/^[\w.:-]{5,120}$/.test(c[k])) fail('The settings have no ' + k + '.'); conf[k] = c[k]; }
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
for (const f of FILES) fs.copyFileSync(path.join(R, f), path.join(OUT, f)); for (const f of FOLDERS) fs.cpSync(path.join(R, f), path.join(OUT, f), { recursive: true });
fs.writeFileSync(path.join(OUT, 'js/where.js'), '/* Travel Scanner: the Firebase project this copy uses. These values are not secret: firestore.rules decides who may read what. */\nwindow.TRAVEL_SCAN_CLOUD = ' + JSON.stringify(conf) + ';\n');
fs.writeFileSync(path.join(OUT, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
if (spawnSync(process.execPath, [path.join(__dirname, 'stamp.js'), OUT], { stdio: 'inherit' }).status) process.exit(1); console.log('ready for ' + conf.projectId + ' in ' + OUT);
