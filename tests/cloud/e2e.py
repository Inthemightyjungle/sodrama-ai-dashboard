"""Travel Scanner with Firebase, from start to finish in a real browser: a stranger, someone with only the app link,
two colleagues with their department's key, another department, and HR.

  python3 tests/cloud/e2e.py [part ...]                 on this computer, with the stand-in in fake.js
  BACK=emulator python3 tests/cloud/e2e.py [part ...]   with the real Firebase library, on Firebase's own emulators (see the workflow)
"""
import atexit, base64, calendar, functools, http.server, json, os, re, struct, subprocess, sys, tempfile, threading, time, urllib.error, urllib.parse, urllib.request, zlib
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); REAL = os.environ.get('BACK') == 'emulator'; PORT = 8765 if REAL else 8141; BASE = f'http://localhost:{PORT}/'; P = 'demo-travel'; TMP = tempfile.mkdtemp()
AUTH = 'http://' + os.environ.get('FIREBASE_AUTH_EMULATOR_HOST', '127.0.0.1:9099'); STORE = 'http://' + os.environ.get('FIRESTORE_EMULATOR_HOST', '127.0.0.1:8080'); DOCS = f'{STORE}/v1/projects/{P}/databases/(default)/documents'
STUDIO, DESIGN, HR, LINK, START = ('K7MP4XQD9RTA', 'W3NC8HJK2PVB', 'HR7KQ2M9XD4TPAW3', 'QX5T8RWM3KDN7C4P', 'S2T4V6X8Z3B5D7F9H2K4')
want = [a for a in sys.argv[1:] if not a.startswith('-')]; good = bad = 0; errs = []


def chk(name, yes, info=''):
    global good, bad
    if yes: good += 1
    else: bad += 1; print('FAIL', name, '|', str(info)[:420], flush=True)


# ---------- the two back ends ----------
def http_json(method, url, body=None, head=None):
    r = urllib.request.Request(url, data=None if body is None else json.dumps(body).encode(), method=method, headers={'Content-Type': 'application/json', **(head or {})})
    with urllib.request.urlopen(r) as x: t = x.read().decode(); return json.loads(t) if t else {}


class Fake:
    def ask(self, do, **k): return http_json('POST', BASE + '__fake/admin', {'do': do, **k})
    def reset(self): self.ask('reset')
    def put(self, docs): self.ask('put', docs=docs)
    def docs(self): return self.ask('docs')
    def devices(self): return len(self.ask('devices'))
    def full(self, on): self.ask('full', on=on)


def enc(v):
    if v is None: return {'nullValue': None}
    if isinstance(v, bool): return {'booleanValue': v}
    if isinstance(v, int): return {'integerValue': str(v)}
    if isinstance(v, float): return {'doubleValue': v}
    if isinstance(v, str): return {'stringValue': v}
    if isinstance(v, list): return {'arrayValue': {'values': [enc(x) for x in v]}}
    if '__ts' in v: return {'timestampValue': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(v['__ts'] / 1000))}
    return {'mapValue': {'fields': {k: enc(x) for k, x in v.items()}}}


def dec(v):
    k, x = next(iter(v.items()))
    if k == 'integerValue': return int(x)
    if k == 'arrayValue': return [dec(y) for y in x.get('values', [])]
    if k == 'mapValue': return {a: dec(b) for a, b in x.get('fields', {}).items()}
    if k == 'timestampValue': return {'__ts': int(calendar.timegm(time.strptime(x[:19], '%Y-%m-%dT%H:%M:%S')) * 1000)}
    return x


class Emulator:
    own = {'Authorization': 'Bearer owner'}
    def reset(self): http_json('DELETE', f'{AUTH}/emulator/v1/projects/{P}/accounts', head=self.own); http_json('DELETE', f'{STORE}/emulator/v1/projects/{P}/databases/(default)/documents', head=self.own)
    def put(self, docs):
        for p, d in docs.items():
            u = DOCS + '/' + '/'.join(urllib.parse.quote(x, safe='') for x in p.split('/'))
            if d is None: http_json('DELETE', u, head=self.own)
            else: http_json('PATCH', u, {'fields': {k: enc(v) for k, v in d.items()}}, self.own)
    def docs(self):
        out = {}
        def walk(at):
            ids = http_json('POST', DOCS + at + ':listCollectionIds', {}, self.own).get('collectionIds', [])
            for c in ids:
                page = ''
                while True:
                    r = http_json('GET', f'{DOCS}{at}/{c}?pageSize=300&showMissing=true' + (f'&pageToken={page}' if page else ''), head=self.own)
                    for d in r.get('documents', []):
                        rel = d['name'].split('/documents/')[1]
                        if 'fields' in d or 'createTime' in d: out[urllib.parse.unquote(rel)] = {k: dec(v) for k, v in d.get('fields', {}).items()}
                        walk('/' + '/'.join(urllib.parse.quote(x, safe='') for x in rel.split('/')))
                    page = r.get('nextPageToken')
                    if not page: break
        walk(''); return out


back = Emulator() if REAL else Fake()


HEADS = json.load(open(os.path.join(ROOT, 'firebase.json')))['hosting']['headers'][0]['headers']


class Site(http.server.SimpleHTTPRequestHandler):  # the app as it is published, pointed at the emulators
    def do_GET(self):
        p = self.path.split('?')[0]; body = None
        if p == '/js/where.js': body = ('window.TRAVEL_SCAN_CLOUD = ' + json.dumps({'projectId': P, 'apiKey': 'x', 'authDomain': P + '.firebaseapp.com', 'appId': '1:1:web:1', 'emulator': {'auth': AUTH, 'db': [STORE.split('//')[1].split(':')[0], int(STORE.rsplit(':', 1)[1])]}}) + ';', 'text/javascript')
        if p in ('/', '/index.html'): body = (open(os.path.join(ROOT, 'index.html'), encoding='utf8').read().replace("connect-src 'self'", f"connect-src 'self' {AUTH} {STORE}"), 'text/html; charset=utf-8')
        if not body: return super().do_GET()
        self.send_response(200); self.send_header('Content-Type', body[1]); self.end_headers(); self.wfile.write(body[0].encode())
    def end_headers(self):
        for h in HEADS: self.send_header(h['key'], h['value'])
        super().end_headers()
    def log_message(self, *a): pass


if REAL: threading.Thread(target=http.server.ThreadingHTTPServer(('', PORT), functools.partial(Site, directory=ROOT)).serve_forever, daemon=True).start()
else: srv = subprocess.Popen(['node', os.path.join(ROOT, 'tests/cloud/fake.js'), ROOT, str(PORT)], stdout=subprocess.PIPE, text=True); srv.stdout.readline(); atexit.register(srv.kill)

# ---------- helpers ----------
cfg = json.loads(subprocess.run(['node', '-e', "globalThis.window=globalThis;require('./js/data.js');console.log(JSON.stringify(TS.data.CONFIG))"], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
cfg['rates']['hour'] = 77; SETUP = {'v': 1, 'id': 'acme', 'at': 1000, 'org': {'name': 'Acme', 'full': 'Acme Pte Ltd', 'logo': ''}, 'cfg': cfg, 'words': ['project falcon'], 'past': {'ibc-26': {'id': 'ibc-26', 'name': 'IBC', 'ev': 'ibc', 'city': 'Amsterdam', 'country': 'Netherlands', 'cat': 'broadcast', 'from': '2026-09-11', 'to': '2026-09-14', 'd': [{'id': 'design'}], 'n': 2, 'at': 1}}}
FILE = os.path.join(TMP, 'acme-setup.json'); json.dump(SETUP, open(FILE, 'w')); T = {d['id']: d['name'] for d in cfg['depts']}
MS = lambda: int(time.time() * 1000); DAY = 86400000; SET = {k: v for k, v in SETUP.items() if k != 'past'}
def door(kind, team='', ago=DAY, **k): return {'kind': kind, 'team': team, 'at': {'__ts': MS() - ago}, **k}
DOORS = {'app/keys': {'at': {}, 'hr': 1}, 'doors/' + STUDIO: door('team', 'studio'), 'doors/' + DESIGN: door('team', 'design'), 'doors/' + HR: door('hr', gen=1), 'doors/' + LINK: door('link')}
def fill(): back.reset(); back.put({**DOORS, 'app/setup': {'j': json.dumps(SET), 'at': 1000}, 'past/ibc-26': SETUP['past']['ibc-26']})
def mk(dept, ev, city='Las Vegas', pax=2, per=4500, day='2027-04-18', **k): return {'id': f'{dept}-2027-{ev}', 'ts': MS() - 60000, 'on': '2026-12-25', 'dept': dept, 'fy': 2027, 'ev': {'id': ev, 'name': ev.upper(), 'city': city, 'country': 'US', 'region': 'US', 'venue': '', 'from': day, 'to': day, 'a': day, 'd': 2, 'cat': 'broadcast', 'topics': ['broadcast'], 'st': 'ok', 'url': '', 'img': 'vegas', 'sp': False, 'line': ''}, 'roles': [{'r': 'Producer / director', 'n': pax}], 'pax': pax, 'd': 2, 'nights': 4, 'days': 6, 'out': day, 'back': day, 'cur': 'USD', 'amt': {'flight': per - 90, 'buffer': 90}, 'per': per, 'total': per * pax, 'conf': 70, 'book': '2027-01-10', 'picks': [], 'gains': ['o1'], 'stays': ['s1'], 'goals': ['g1'], 'why': 'Good enough reason to go to this one.', 'sel': '{}', 'chk': False, **k}
def trips(*L): return {f"teams/{r['dept']}/trips/{r['id']}": r for r in L}
def until(g, js, t=9, why=''):
    end = time.time() + t
    while time.time() < end:
        try:
            if g.evaluate(js): return True
        except Exception: pass
        time.sleep(.07)
    return False
def stored(ok, t=8):  # wait until the database holds it: the screen is often a moment ahead
    end = time.time() + t
    while time.time() < end:
        if ok(back.docs()): return True
        time.sleep(.15)
    return ok(back.docs())
# (cleardot: offline, Google's library tries to reach google.com, and the page's own policy blocks that)
def page(b, at='', w=1360, h=860, **k):
    c = b.new_context(viewport={'width': w, 'height': h}, service_workers='block', accept_downloads=True, reduced_motion='reduce', **k); g = c.new_page()
    g.on('console', lambda m: errs.append(m.text[:300]) if m.type == 'error' and not re.search(r'ERR_|status of 4(0|29)|WebChannel|Could not reach|400 \(Bad|cleardot', m.text) else None); g.on('pageerror', lambda e: errs.append('PAGE ' + str(e)[:400])); g.goto(BASE + at); g.wait_for_selector('.gc h1, .bar', timeout=15000); return g
def enter(g, key): g.wait_for_selector('[data-form=key]'); g.fill('#g-key', key); g.click('.gate [type=submit]')
def ready(g): g.wait_for_selector('.bar', timeout=15000); until(g, 'TS.store.S.known && TS.store.S.ready'); g.wait_for_timeout(120); return g
def inside(b, key, **k): g = page(b, **k); enter(g, key); return ready(g)
def around(b, team='studio', **k): g = page(b, '#go=' + LINK, **k); g.click('[data-act=glook]'); ready(g); g.locator('.team', has_text=T[team]).first.click(); g.wait_for_timeout(120); return g
def uid(g): return g.evaluate('TS.net.me.uid')
def send(g, key=None): g.wait_for_selector('#dlg [data-act=sendall]'); key and g.fill('#s-key', key); g.click('#dlg [data-act=' + ('sendall' if key else 'sendtemp') + ']')
def again(g):  # the page may already be starting again by itself
    try: g.reload()
    except Exception: g.wait_for_timeout(400)
    g.wait_for_selector('.gc h1, .bar', timeout=15000)
def lose(g):  # the next change that carries a key reaches the database, but the answer gets lost on the way back
    n = []
    def f(r): n.append(1); (r.fetch(), r.abort()) if len(n) == 1 else r.continue_()
    g.route('**/documents:commit', f)
def hold(g):  # the next change that carries a key waits until it is let go
    L = []; g.route('**/documents:commit', lambda r: L.append(r) if not L else r.continue_()); return L
def stale(g, field='team', mins=20): p = 'passes/' + uid(g); d = back.docs()[p]; d[field]['at'] = {'__ts': MS() - mins * 60000}; back.put({p: d})  # as if the key had been typed a while ago
def dlg(g): return g.locator('#dlg').inner_text()
def h1(g): return g.locator('h1').first.inner_text()
def go(g, h): g.evaluate(f"location.hash='#{h}'"); g.wait_for_timeout(220)
def text(g): return g.locator('#app').inner_text()
def sees(g, words, at='#app', t=6): return until(g, f"(document.querySelector({json.dumps(at)})||{{innerText:''}}).innerText.includes({json.dumps(words)})", t)
def toast(g): return g.locator('#toast').inner_text().replace('\n', ' ')
def nav(g): return [x.strip() for x in re.split(r'[\n|]+', g.locator('.nav').inner_text()) if x.strip() and not x.strip().isdigit()]
def add(g, *names):
    go(g, 'list')
    for n in names: g.fill('#ladd', n); g.wait_for_timeout(140); g.click('.lfi:not([disabled]) >> nth=0'); g.wait_for_timeout(140)
def rows(g): return g.evaluate("TS.list.rows(TS.st.fy).map(x=>x.id)")
def reason(g, i=0, why='Seeing the new tools side by side saves us weeks of calls and demos.'):
    g.locator('.tc [data-act=why]').nth(i).click(); g.wait_for_selector('#why'); g.click('#dlg [data-key=gains] >> nth=0'); g.fill('#why', why); g.wait_for_timeout(100); g.click('#dlg [data-act=close]:has-text("Done")'); g.wait_for_timeout(150)
def lock(g): g.click('[data-act=cme]'); g.click('#dlg [data-act=cleave]'); return until(g, "!!document.querySelector('[data-form=key]')")
def png(w, h): rows = b''.join(b'\0' + bytes((20, 20, 20, 255)) * w for _ in range(h)); part = lambda k, d: struct.pack('>I', len(d)) + k + d + struct.pack('>I', zlib.crc32(k + d)); return 'data:image/png;base64,' + base64.b64encode(b'\x89PNG\r\n\x1a\n' + part(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0)) + part(b'IDAT', zlib.compress(rows)) + part(b'IEND', b'')).decode()
LOGO = png(130, 58); BAR = "[...document.querySelectorAll('.bar .brand img, .bar .brand .i, .bar .brand span, .bar .nav a, .bar .rs, .bar .me')].filter(e=>e.getBoundingClientRect().width).map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.right)]})"
def shut(*L): [g.context.close() for g in L]


# ---------- the way in ----------
def gate(b):
    fill(); g = page(b); seen = g.evaluate('document.body.innerHTML'); chk('a stranger sees only the page for the key', h1(g) == 'Enter your access key' and g.locator('.bar').count() == 0, h1(g)); chk('nothing about the company is on it', 'Acme' not in seen and T['studio'] not in g.locator('body').inner_text()); chk('and no way around it', g.locator('[data-act=glook]').count() == 0 and 'HR' in text(g), text(g))
    if not REAL: g.wait_for_timeout(500); chk('a visitor who types nothing leaves nothing behind', back.devices() == 0, back.devices())
    g.click('.gate [type=submit]'); chk('an empty box says what to do', sees(g, 'Type your access key'), text(g)); enter(g, 'hello'); chk('half a key too', sees(g, 'not a whole key'), text(g)); enter(g, 'K7MP-4XQD-9RTB'); chk('a wrong key is said plainly', sees(g, 'does not work'), text(g)); chk('and stays there to be corrected', g.input_value('#g-key') == 'K7MP-4XQD-9RTB')
    mask = "getComputedStyle(document.getElementById('g-key')).webkitTextSecurity"; chk('the key is hidden while it is typed', g.evaluate(mask) == 'disc', g.evaluate(mask)); g.click('[data-act=gsee]'); chk('and can be shown', g.evaluate(mask) == 'none' and g.input_value('#g-key') == 'K7MP-4XQD-9RTB'); chk('no browser offers to save it', g.get_attribute('#g-key', 'type') == 'text' and g.get_attribute('#g-key', 'autocomplete') == 'off')
    enter(g, ' k7mp 4xqd\u20139rta. '); ready(g); chk('any way of writing it opens the department', T['studio'] in text(g) and g.locator('.about').count() == 1, text(g)[:200]); chk('and only that one', g.locator('[data-act=chteam]').count() == 0 and g.locator('.finder .team').count() == 0)
    kept = g.evaluate("JSON.stringify(localStorage)+JSON.stringify(sessionStorage)+location.href+document.documentElement.outerHTML+JSON.stringify([...document.querySelectorAll('input')].map(x=>x.value))"); chk('the key is kept nowhere on the device', not re.search(r'k7mp|9rta', kept, re.I), re.findall(r'.{30}(?:k7mp|9rta).{10}', kept, re.I)[:2])
    r = g.evaluate("new Promise(ok=>{TS.net.doc('passes/'+TS.net.me.uid,()=>ok('read'),e=>ok(e.code));setTimeout(()=>ok('nothing'),4000)})"); chk('nor can the device ask for it back', r == 'permission-denied', r); g.reload(); g.wait_for_selector('.gc h1, .bar'); ready(g); chk('the next visit opens by itself', T['studio'] in text(g), text(g)[:200])
    d = back.docs(); p = [k for k in d if k.startswith('passes/')]; chk('what the database holds about the device is a number and the key', len(p) == 1 and set(d[p[0]]) == {'team'} and set(d[p[0]]['team']) == {'k', 'n', 'p', 'at'}, [d[x] for x in p])
    g.click('[data-act=cme]'); g.wait_for_selector('#dlg[open]'); chk('the key button says what is open', T['studio'] in dlg(g) and 'Lock this device' in dlg(g), dlg(g)); g.click('[data-act=cleave]'); chk('locking the device goes back to the start', until(g, "!!document.querySelector('[data-form=key]')"), text(g)); left = g.evaluate("Object.keys(localStorage).filter(k=>/^travel-scan/.test(k))"); chk('and leaves nothing behind', not left and stored(lambda d: not [k for k in d if k.startswith(('passes/', 'seen/'))]), left); g.reload(); g.wait_for_selector('.gc h1'); chk('it stays locked', h1(g) == 'Enter your access key'); shut(g)
    # the app link from HR
    g = page(b, '#go=' + LINK); chk('the code leaves the address bar at once', LINK not in g.url and '#' not in g.url, g.url); chk('the app link offers to look around', until(g, "!!document.querySelector('[data-act=glook]')") and h1(g) == 'Enter your access key', text(g)); enter(g, DESIGN); ready(g); chk('a key works there too', T['design'] in text(g), text(g)[:200]); shut(g)
    g = page(b, '#go=AAAA8RWM3KDN7C4P'); chk('an old link says so', sees(g, 'That link does not work'), text(g)); chk('and asks for the key', h1(g) == 'Enter your access key' and g.locator('[data-act=glook]').count() == 0); g.context.set_offline(True); enter(g, STUDIO); chk('no connection is said plainly', sees(g, 'No connection', t=20), text(g)); g.context.set_offline(False); enter(g, STUDIO); ready(g); chk('and it works once it is back', T['studio'] in text(g)); shut(g)
    if not REAL: back.full(True); g = page(b); enter(g, STUDIO); chk('when the free daily limit is used up, it says when it starts again', sees(g, 'free limit'), text(g)); back.full(False); shut(g)


# ---------- the first time ----------
def first(b):
    back.reset(); back.put({'doors/' + START: door('start'), 'doors/' + LINK: door('link'), 'app/keys': {'at': {}, 'hr': 0}}); a = page(b, '#go=' + LINK); a.click('[data-act=glook]'); chk('others wait while HR sets up', sees(a, 'Almost ready', 'h1'), h1(a))
    g = page(b, '#start=' + START.lower()); chk('the start link makes the HR key', until(g, "document.querySelector('h1').innerText==='Make the HR key'"), h1(g)); chk('and leaves the address bar', '#' not in g.url, g.url); g.click('[data-act=gmake]'); chk('it is shown', until(g, "document.querySelector('h1').innerText==='This is the HR key'"), h1(g)); key = g.locator('.bigkey').inner_text().replace('\n', ''); chk('in groups that are easy to copy', bool(re.fullmatch(r'([A-Z2-9]{4}-){3}[A-Z2-9]{4}', key)), key)
    d = back.docs(); chk('it does not count before someone has saved it', 'doors/' + START in d and d['app/keys']['hr'] == 0 and not [k for k in d if d[k].get('kind') == 'hr'], list(d)); x = page(b, '#start=' + START); chk('so the link still works for someone who closed the page', until(x, "!!document.querySelector('[data-act=gmake]')"), text(x)); x.click('[data-act=gmake]')
    lose(g); g.click('[data-act=gsaved]'); chk('a lost answer is said plainly', sees(g, 'No connection') and key in g.locator('.bigkey').inner_text(), text(g)); d = back.docs(); hr = [k for k in d if d[k].get('kind') == 'hr']; chk('one HR key, and the start link is used up', len(hr) == 1 and hr[0] == 'doors/' + key.replace('-', '') and 'doors/' + START not in d and d['app/keys']['hr'] == d[hr[0]]['gen'] == 1, [d.get('app/keys'), list(d)])
    x.click('[data-act=gsaved]'); chk('nobody makes a second one with it', sees(x, 'used already') and len([1 for v in back.docs().values() if v.get('kind') == 'hr']) == 1, text(x)); shut(x); x = page(b, '#start=' + START); chk('and it does not open again', sees(x, 'used already'), text(x)); shut(x)
    g.click('[data-act=gsaved]'); chk('pressing once more is enough. Then it asks for the setup file', until(g, "/Load your company/.test(document.querySelector('h1').innerText)"), h1(g)); chk('and shows the key no more', key not in g.content() and key.replace('-', '') not in g.evaluate('JSON.stringify(localStorage)+JSON.stringify(sessionStorage)'))
    wrong = os.path.join(TMP, 'x.json'); open(wrong, 'w').write('{"a":1}')
    with g.expect_file_chooser() as f: g.click('[data-act=cload]')
    f.value.set_files(wrong); chk('another file is refused', until(g, "/not a Travel Scanner setup file/.test(document.body.innerText)"), text(g))
    many = json.loads(json.dumps(SETUP)); many['past'].update({f'old-{i}': {**SETUP['past']['ibc-26'], 'id': f'old-{i}'} for i in range(24)}); big = os.path.join(TMP, 'many.json'); json.dump(many, open(big, 'w'))
    with g.expect_file_chooser() as f: g.click('[data-act=cload]')
    f.value.set_files(big); ready(g); chk('it opens on Setup, where the keys are', until(g, "!!document.querySelector('[data-k=keys]')"), h1(g)); a.wait_for_selector('.bar', timeout=12000); chk('and for everyone who was waiting', a.evaluate('TS.app.cfg().rates.hour') == 77, text(a)[:200]); chk('past trips got their own place, however many', until(g, "Object.keys(TS.store.S.past).length===25") and 'IBC' not in json.dumps(json.loads(back.docs()['app/setup']['j']).get('past', '')), g.evaluate('Object.keys(TS.store.S.past).length'))
    chk('no department has a key yet', 'No key yet' in g.locator('[data-k=keys]').inner_text(), g.locator('[data-k=keys]').inner_text()[:300]); g.click('[data-act=kall]'); chk('one press makes a key for each', until(g, f"document.querySelectorAll('[data-k=keys] [data-act=kcopy]').length==={len(T)}"), g.locator('[data-k=keys]').inner_text()[:400]); chk('every department has its own', stored(lambda d: sorted(v['team'] for v in d.values() if v.get('kind') == 'team') == sorted(T)), [v.get('team') for v in back.docs().values() if v.get('kind') == 'team'])
    g.context.grant_permissions(['clipboard-read', 'clipboard-write'], origin=BASE.rstrip('/')); g.click('[data-k="ky-design"] [data-act=kcopy]'); t = g.evaluate('navigator.clipboard.readText()'); m = re.search(r'([A-Z2-9]{4}-){2}[A-Z2-9]{4}', t); chk('the message for a department has the address and its key', BASE in t and T['design'] in t and bool(m) and '#go=' not in t, t); n = inside(b, t); chk('and a colleague gets in with it, even pasted whole', T['design'] in text(n) and n.locator('.about').count() == 1, text(n)[:200])
    g.click('[data-act=klink]'); t = g.evaluate('navigator.clipboard.readText()'); y = page(b, t.split(BASE)[1]); chk('the app link works', until(y, "!!document.querySelector('[data-act=glook]')"), t); shut(a, g, n, y)


# ---------- with the app link only ----------
def guest(b):
    fill(); a = page(b, '#go=' + LINK); a.click('[data-act=glook]'); ready(a); chk('without a key, people pick their team', a.locator('.finder .team').count() == len(T) and 'stays on this device' in text(a), text(a)[:300]); a.locator('.team', has_text=T['studio']).first.click(); a.wait_for_timeout(120); chk('and see their own list and requests, nothing else', nav(a) == ['My list', 'My requests'], nav(a)); chk('they can change team', a.locator('[data-act=chteam]').count() == 1)
    go(a, 'past'); chk('past trips need a key', a.locator('[data-act=ckey]').count() > 0 and 'IBC' not in text(a), text(a)[:300]); add(a, 'NAB', 'IBC'); chk('the list says where it is kept', 'on this device only' in text(a), text(a)[:300]); reason(a, 0); ids = rows(a); a.click('[data-act=lsend]'); a.wait_for_selector('#dlg [data-act=sendtemp]'); chk('sending asks for the key', 'Access key for ' + T['studio'] in dlg(a) and 'Temp' in dlg(a), dlg(a)); send(a); chk('without it, the trip goes as Temp', until(a, "/as Temp/.test(document.getElementById('toast').innerText)"), toast(a)); me = uid(a); d = back.docs()
    chk('into HR\u2019s Temp box, not into the department\u2019s space', list(d['guests/' + me]['items']) == ['studio-2027-' + ids[0]] and not [k for k in d if k.startswith('teams/')], [k for k in d if 'teams' in k or 'guests' in k]); go(a, 'requests'); chk('it is marked Temp for the sender', a.locator('.ev .stat', has_text='Temp').count() == 1 and '14 days' in text(a), text(a)[:400]); a.reload(); a.wait_for_selector('.gc h1, .bar'); ready(a); chk('the next visit opens where they were', a.evaluate('TS.st.dept') == 'studio' and len(rows(a)) == 2 and a.evaluate('TS.store.myRequests().length') == 1, [a.evaluate('TS.st.dept'), rows(a)])
    h = inside(b, HR); chk('the HR key opens on the HR desk', until(h, "location.hash==='#hr'") and h.locator('.tmpb').count() == 1, [h.url, text(h)[:200]]); chk('a Temp trip is not in the budget', h.evaluate('TS.hr.rowsAll().length') == 0 and 'No requests' in h1(h), h1(h)); chk('it waits in its own box', h.locator('.tmpr').count() == 1 and 'NAB' in h.locator('.tmpb').inner_text() and T['studio'] in h.locator('.tmpb').inner_text() and 'Nobody typed a key' in h.locator('.tmpb').inner_text(), h.locator('.tmpb').inner_text())
    h.click('.tmpr [data-act=sheet]'); chk('HR can read it first', sees(h, 'Seeing the new tools', '#dlg'), dlg(h)[:300]); h.click('#dlg [data-act=close]'); h.click('.tmpr [data-act=taccept]'); chk('HR takes it in', until(h, "TS.hr.rowsAll().length===1 && !document.querySelector('.tmpr')"), [h.evaluate('TS.hr.rowsAll().length'), text(h)[:200]]); chk('as a real request of that department', back.docs().get('teams/studio/trips/studio-2027-' + ids[0], {'temp': 1}).get('temp') is None); chk('the sender sees that it counts now', until(a, "TS.app.reqTag(TS.store.myRequests()[0]).includes('With HR')"), a.evaluate('TS.store.myRequests()[0]'))
    go(a, 'list'); reason(a, 0); a.click('[data-act=lsend]'); send(a); chk('another one', until(h, "document.querySelectorAll('.tmpr').length===1")); h.click('.tmpr [data-act=trefuse]'); h.click('#dlg [data-act=tgone]'); chk('HR can say no', until(h, "!document.querySelector('.tmpr')") and h.evaluate('TS.hr.rowsAll().length') == 1); go(a, 'requests'); chk('and the sender sees that too', until(a, "/Declined/.test(document.getElementById('app').innerText)"), text(a)[:300])
    # the same trip, sent twice: HR chooses
    c = around(b); add(c, 'NAB'); reason(c, 0, 'We already know this show well, and want to go with three people this time.'); c.click('[data-act=lsend]'); send(c); chk('HR is told when the department sent this trip already', until(h, "/sent this trip already/.test((document.querySelector('.tmpb')||{}).innerText||'')"), h.locator('.tmpb').inner_text() if h.locator('.tmpb').count() else ''); h.click('.tmpr [data-act=taccept]'); h.click('#dlg [data-act=tswap]'); chk('and can take the new one instead', until(h, "TS.hr.rowsAll().length===1 && /^We already know/.test(TS.hr.rowsAll()[0].why) && !document.querySelector('.tmpr')"), h.evaluate('TS.hr.rowsAll().map(r=>r.why)'))
    # old and broken ones
    back.put({'guests/old': {'at': {'__ts': MS() - 15 * DAY}, 'items': {'design-2027-mwc': mk('design', 'mwc')}}, 'guests/odd': {'at': {'__ts': MS()}, 'items': {'design-2027-nab': {'a': 1}, 'design-2027-ibc': mk('studio', 'ibc'), 'x': 5}}, 'guests/new': {'at': {'__ts': MS()}, 'items': {'design-2027-sxsw': mk('design', 'sxsw')}}, **trips(mk('design', 'ces', temp=True, ts=MS() - 15 * DAY))}); h.reload(); h.wait_for_selector('.bar'); chk('only sound trips get into the box', until(h, "document.querySelectorAll('.tmpr').length===1") and 'SXSW' in h.locator('.tmpb').inner_text(), h.locator('.tmpb').inner_text() if h.locator('.tmpb').count() else ''); chk('and what is older than 14 days is cleared', stored(lambda d: 'guests/old' not in d and 'teams/design/trips/design-2027-ces' not in d and 'guests/new' in d), [k for k in back.docs() if 'guests' in k or 'ces' in k]); shut(a, c, h)


# someone who looked around types the key while sending
def joins(b):
    fill(); n = inside(b, STUDIO); add(n, 'SXSW'); a = around(b); add(a, 'NAB', 'IBC'); reason(a, 0); go(a, 'search'); a.click('[data-act=focus]'); a.fill('#fadd-s', 'faster 3D set building'); a.click('.fadd [data-act=fadd]'); go(a, 'list'); ids = rows(a); a.click('[data-act=lsend]'); a.wait_for_selector('#s-key'); a.click('#dlg [data-act=sendall]'); chk('Send needs the key', sees(a, 'Type your access key', '#dlg'), dlg(a)); send(a, 'K7MP-4XQD-9RTB'); chk('a wrong one is refused', sees(a, 'does not work', '#dlg'), dlg(a)); send(a, DESIGN); chk('another department\u2019s key does not fit', sees(a, 'That key is for ' + T['design'], '#dlg'), dlg(a)); chk('and changes nothing', not [k for k in back.docs() if '/trips/' in k or k.startswith('guests/')])
    send(a, STUDIO); chk('with the key it goes for real', until(a, "TS.net && TS.net.me.team==='studio' && TS.store.myRequests().length===1 && !TS.store.myRequests()[0].temp", 15), text(a)[:300]); chk('and it says so', until(a, "/1 trip sent to HR/.test(document.getElementById('toast').innerText)"), toast(a)); ready(a); chk('and what became of the rest', until(a, "/sent to HR.*joined the shared list/.test(document.getElementById('toast').innerText)"), toast(a)); chk('now they are in the department\u2019s space', nav(a) == ['Our list', 'Our requests', 'Past trips'], nav(a)); go(a, 'list'); chk('what they planned joined the shared list', until(a, "TS.list.rows(TS.st.fy).length===3") and until(n, "TS.list.rows(TS.st.fy).length===3"), [rows(a), rows(n)]); chk('and their focus', until(n, "((TS.store.S.focus.studio||{}).pts||[]).length===1"), n.evaluate('TS.store.S.focus')); left = a.evaluate("JSON.stringify(localStorage)"); chk('nothing of it stays on the device', 'faster 3D' not in left and 'nab' not in left.lower(), left[:300]); shut(a, n)
    # trips that waited as Temp become real when the key is typed, but never over one the department sent
    fill(); back.put(trips(mk('studio', 'nab', why='The one the department sent itself.'))); a = around(b); me = uid(a); back.put({'guests/' + me: {'at': {'__ts': MS()}, 'items': {'studio-2027-ibc': mk('studio', 'ibc'), 'studio-2027-nab': mk('studio', 'nab', why='The one from this device.'), 'design-2027-ibc': mk('design', 'ibc')}}}); until(a, 'TS.store.myRequests().length===2 || TS.store.myRequests().length===3'); a.click('[data-act=ckey]'); a.fill('#c-key', STUDIO); a.click('#dlg [type=submit]'); chk('typing the key elsewhere does the same', until(a, "TS.net && TS.net.me.team==='studio' && TS.store.myRequests().length===2", 15), text(a)[:300]); d = back.docs()
    chk('the waiting trip is real now', d.get('teams/studio/trips/studio-2027-ibc', {'temp': 1}).get('temp') is None, d.get('teams/studio/trips/studio-2027-ibc')); chk('the department\u2019s own one is untouched', d['teams/studio/trips/studio-2027-nab']['why'].startswith('The one the department')); chk('trips for others stay Temp', list(d['guests/' + me]['items']) == ['design-2027-ibc'], d['guests/' + me]['items'].keys()); shut(a)


# what happens on a device over time
def later(b):
    fill(); a = around(b); me = uid(a); old = MS() - 15 * DAY; back.put({'guests/' + me: {'at': {'__ts': old}, 'items': {'studio-2027-ibc': mk('studio', 'ibc', ts=old), 'studio-2027-nab': mk('studio', 'nab', ts=old, s='in')}}, **trips(mk('studio', 'ces', temp=True, ts=old), mk('studio', 'mwc', temp=True), mk('studio', 'isc'))}); a.reload(); a.wait_for_selector('.gc h1, .bar'); ready(a); chk('a Temp trip leaves the sender after 14 days, an accepted one stays', stored(lambda d: list(d['guests/' + me]['items']) == ['studio-2027-nab']) and until(a, "TS.store.myRequests().length===1"), back.docs()['guests/' + me]['items'].keys())
    n = inside(b, STUDIO); chk('the same in a department\u2019s space, even when HR never looks', stored(lambda d: 'teams/studio/trips/studio-2027-ces' not in d) and until(n, "TS.store.myRequests().length===2"), [k for k in back.docs() if '/trips/' in k]); shut(n)
    t = a.context.new_page(); t.goto(BASE + '#list'); ready(t); add(t, 'SXSW'); chk('without a key, two tabs share one list', until(a, "TS.app.entries(TS.st.fy).length>=1 && Object.keys(TS.store.S.lists['studio-2027']||{}).length===1"), a.evaluate('TS.store.S.lists')); add(a, 'FILMART'); chk('and neither loses what the other added', until(t, "Object.keys(TS.store.S.lists['studio-2027']||{}).length===2") and len(json.loads(a.evaluate("localStorage.getItem('travel-scan.acme')"))['lists']['studio-2027']) == 2, t.evaluate('TS.store.S.lists')); t.click('[data-act=cme]'); t.fill('#c-key', STUDIO); t.click('#dlg [type=submit]'); chk('a key typed in one tab opens the other as well', until(a, "TS.net && TS.net.me.team==='studio'", 15), text(a)[:200]); shut(a)


# ---------- one department, one list ----------
def team(b):
    fill(); a = inside(b, STUDIO); n = inside(b, STUDIO); d = inside(b, DESIGN)
    chk('people start in their own department', T['studio'] in text(a) and T['design'] in text(d) and not a.locator('.finder .team').count(), [text(a)[:120], text(d)[:120]]); chk('staff have no HR pages', nav(a) == ['Our list', 'Our requests', 'Past trips'], nav(a))
    add(a, 'NAB', 'IBC'); ids = rows(a); chk('two trips on the list', len(ids) == 2, ids); go(n, 'list'); chk('a colleague sees them at once', until(n, f"JSON.stringify(TS.list.rows(TS.st.fy).map(x=>x.id))==='{json.dumps(ids, separators=(',', ':'))}'"), rows(n)); chk('it says who shares it', f'Everyone with {T["studio"]}\u2019s key shares this list' in text(n), text(n)[:300]); go(d, 'list'); chk('another department does not', rows(d) == [] and 'NAB' not in text(d), text(d)[:200])
    # both change the list at the same moment
    a.evaluate("document.querySelector('[data-act=ldown]').click()"); n.fill('#ladd', 'SXSW'); n.wait_for_timeout(120); n.click('.lfi:not([disabled]) >> nth=0'); want_ids = [ids[1], ids[0]]
    same = until(a, "TS.list.rows(TS.st.fy).length===3") and until(n, f"TS.list.rows(TS.st.fy)[0].id==='{ids[1]}'"); chk('a move and an addition at the same moment both count', same and rows(a) == rows(n) and rows(a)[:2] == want_ids, [rows(a), rows(n)])
    # the case for going, written together
    first_id = rows(a)[0]; reason(a, 0); chk('a colleague sees that it is ready', until(n, f"TS.list.rows(TS.st.fy).find(x=>x.id==='{first_id}').s==='ready'"), n.evaluate("TS.list.rows(TS.st.fy).map(x=>[x.id,x.s,x.lack])"))
    go(a, 'trip-' + first_id); go(n, 'trip-' + first_id); n.wait_for_selector('[data-act=role][data-n="1"]'); before = n.evaluate(f"TS.app.draftOf(TS.app.evGet('{first_id}')).roles")
    a.fill('#why', 'Ana wrote this part, and it is long enough to send.'); n.evaluate("document.querySelectorAll('[data-act=role][data-n=\"1\"]')[1].click()"); js = f"(()=>{{const d=TS.app.draftOf(TS.app.evGet('{first_id}'));return /^Ana wrote/.test(d.why)&&Object.values(d.roles).reduce((s,x)=>s+x,0)===2}})()"
    chk('two people work on one trip, and both changes stay', until(a, js) and until(n, js), [a.evaluate(f"TS.app.draftOf(TS.app.evGet('{first_id}'))"), before]); chk('the words show up on the other screen', until(n, "document.getElementById('why').value.startsWith('Ana wrote')"), n.input_value('#why'))
    go(a, 'search'); a.click('[data-act=focus]'); a.fill('#fadd-s', 'faster 3D set building'); a.click('.fadd [data-act=fadd]'); go(n, 'search'); chk('the focus is shared', until(n, "(TS.store.S.focus.studio||{pts:[]}).pts.length===1"), n.evaluate('TS.store.S.focus')); a.wait_for_timeout(150); chk('it says so', 'Only your department can see this' in text(a), text(a)[:500]); chk('not with others', d.evaluate('JSON.stringify(TS.store.S.focus)') == '{}')
    # to HR, with the key
    h = inside(b, HR); go(h, 'hr'); chk('HR sees nothing that is still being planned', h.evaluate('TS.hr.rowsAll().length') == 0 and 'NAB' not in text(h), text(h)[:200]); go(n, 'list'); n.click('[data-act=lsend]'); n.wait_for_selector('#s-key'); chk('the key is asked for again, even minutes after it opened the app', n.locator('#dlg [data-act=sendtemp]').count() == 1, dlg(n)); send(n, 'k7mp-4xqd-9rta'); chk('a colleague sends it', until(n, "/sent to HR/.test(document.getElementById('toast').innerText)"), toast(n)); chk('and the app stays where it is', until(n, "!document.querySelector('#dlg[open]')") and '#list' in n.url, n.url)
    chk('HR has it at once', until(h, "TS.hr.rowsAll().length===1"), h.evaluate('TS.hr.rowsAll().length')); r = h.evaluate("(()=>{const r=TS.hr.rowsAll()[0];return [r.dept,r.pax,r.why.slice(0,9),r.id]})()"); chk('with the right details', r[:3] == ['studio', 2, 'Ana wrote'], r); rec = json.dumps(back.docs()['teams/studio/trips/' + r[3]]); chk('without a key, a device or an address in it', not re.search('K7MP|' + uid(n) + '|@', rec), rec[:300])
    go(a, 'requests'); chk('the whole department sees that it went', until(a, "/With HR/.test(document.getElementById('app').innerText)"), text(a)[:300]); chk('the finished draft is gone', until(a, f"!TS.store.draft('studio~'+TS.st.fy+'.{first_id}')"))
    reason(n, 0) if n.locator('.tc [data-act=why]').count() else None; n.click('[data-act=lsend]'); n.wait_for_selector('#dlg [data-act=sendall]'); chk('the next trip needs no typing for a few minutes', n.locator('#s-key').count() == 0 and 'more minutes' in dlg(n), dlg(n)); stale(n); n.click('#dlg [data-act=sendall]'); chk('the database keeps the time itself, so an old key asks again', until(n, "!!document.getElementById('s-key')") and until(h, "TS.hr.rowsAll().length===1"), dlg(n)); send(n); chk('without the key it goes as Temp', until(n, "/as Temp/.test(document.getElementById('toast').innerText)"), toast(n))
    chk('HR sees it in the Temp box', until(h, "document.querySelectorAll('.tmpr').length===1") and h.evaluate('TS.hr.rowsAll().length') == 1 and T['studio'] + '\u2019s key' in h.locator('.tmpb').inner_text(), h.locator('.tmpb').inner_text() if h.locator('.tmpb').count() else ''); go(a, 'requests'); chk('and colleagues see the mark', until(a, "[...document.querySelectorAll('.ev .stat')].some(x=>/Temp/.test(x.innerText))"), text(a)[:400]); a.click('[data-act=creal]'); a.wait_for_selector('#s-key'); chk('one of them can confirm it', 'Access key for ' + T['studio'] in dlg(a) and a.locator('#dlg [data-act=sendtemp]').count() == 0, dlg(a)); send(a, STUDIO); chk('with the key', until(h, "TS.hr.rowsAll().length===2 && !document.querySelector('.tmpr')"), h.evaluate('TS.hr.rowsAll().length')); chk('and the mark is gone', until(a, "![...document.querySelectorAll('.ev .stat')].some(x=>/Temp/.test(x.innerText))"))
    h.click('.hev-h'); h.click('[data-act=decide][data-v=ok]'); chk('HR approves', until(a, "/Approved/.test(document.getElementById('app').innerText)"), text(a)[:300]); chk('another department learns nothing', d.evaluate("TS.store.myRequests().length+Object.keys(TS.store.S.decisions).length") == 0)
    ok = a.evaluate("TS.store.myRequests().find(r=>TS.store.status(r)==='ok').id"); a.locator(f'[data-act=editreq][data-id="{ok}"]').click(); a.wait_for_selector('#why'); a.fill('#why', 'A new reason, written after HR had already answered.'); a.locator('[data-act=submit]').click(); a.wait_for_selector('#dlg [data-act=sendall]'); chk('a change to a real request cannot go as Temp', a.locator('#dlg [data-act=sendtemp]').count() == 0, dlg(a)); a.click('#dlg [data-act=sendall]') if not a.locator('#s-key').count() else send(a, STUDIO); chk('a change after the answer', until(h, "TS.hr.rowsAll().some(r=>/^A new reason/.test(r.why))"), h.evaluate('TS.hr.rowsAll().map(r=>r.why)')); chk('waits for HR again', until(h, f"TS.hr.rowsAll().find(r=>r.id==='{ok}').st==='new'") and until(a, "location.hash==='#requests'"), a.url); chk('it is still one request', h.evaluate('TS.hr.rowsAll().length') == 2)
    go(n, 'requests'); n.locator(f'[data-act=askremove][data-id="{ok}"]').click(); n.click('#dlg [data-act=remove]'); chk('a colleague withdraws it', until(h, "TS.hr.rowsAll().length===1") and until(a, "TS.store.myRequests().length===1")); shut(a, n, d, h)


# two people press Send at the same moment, and someone types while a colleague sends
def race(b):
    fill(); a = inside(b, STUDIO); n = inside(b, STUDIO); add(a, 'NAB'); reason(a); go(n, 'list'); until(n, "TS.list.rows(TS.st.fy).some(x=>x.s==='ready')")
    for g in (a, n): g.click('[data-act=lsend]'); g.wait_for_selector('#s-key'); g.fill('#s-key', STUDIO)
    a.evaluate("document.querySelector('#dlg [data-act=sendall]').click()"); n.evaluate("document.querySelector('#dlg [data-act=sendall]')&&document.querySelector('#dlg [data-act=sendall]').click()"); a.wait_for_timeout(1800); k = [x for x in back.docs() if '/trips/' in x]; chk('two people press Send, one request', len(k) == 1, k); chk('no half-finished draft stays behind', not [x for x in back.docs() if '/drafts/' in x], [x for x in back.docs() if '/drafts/' in x]); [g.evaluate("TS.st.modal=null;TS.app.draw()") for g in (a, n)]
    add(a, 'IBC'); reason(a); go(n, 'trip-' + rows(a)[-1]); n.wait_for_selector('#why'); n.click('#why'); n.keyboard.press('End'); n.keyboard.type(' And more from Ben'); a.click('[data-act=lsend]'); a.wait_for_selector('#dlg [data-act=sendall]'); a.locator('#s-key').count() and a.fill('#s-key', STUDIO); a.click('#dlg [data-act=sendall]'); n.keyboard.type(', still typing'); n.wait_for_timeout(1600); chk('typing while a colleague sends does no harm', 'still typing' in n.input_value('#why') and n.locator('.trip').count() == 1, n.input_value('#why')); go(n, 'list'); chk('the list still opens', n.locator('.tc').count() == 2, text(n)[:300]); shut(a, n)


# ---------- HR ----------
def hr(b):
    fill(); back.put(trips(mk('studio', 'nab'), mk('design', 'nab', pax=3, per=4200), mk('design', 'ibc', 'Amsterdam', 1, 5100)))
    h = inside(b, HR); chk('HR has the HR pages, and no lists until it picks a department', nav(h) == ['Past trips', 'HR desk', 'Setup'], nav(h)); go(h, 'hr'); chk('every department\u2019s trips are on the desk', until(h, 'TS.hr.rowsAll().length===3'), h1(h)); chk('grouped by event first', h.locator('.hev').count() == 2 and '6 people want to go to 2 events' in h1(h), h1(h)); chk('no Temp box when there is nothing in it', h.locator('.tmpb').count() == 0); h.select_option('#f-dept', 'design'); h.wait_for_timeout(120); chk('then by department', h.evaluate('TS.hr.rows().length') == 2); chk('no Google Sheet button, which needs Claude', h.locator('[data-act=gsheet]').count() == 0); chk('nothing about files from staff', 'Add files' not in text(h))
    with h.expect_download(timeout=20000) as dl: h.click('[data-act=xlsx]')
    f = os.path.join(TMP, 'hr.xlsx'); dl.value.save_as(f); chk('the workbook has the department in its name', dl.value.suggested_filename.startswith('Acme ' + T['design'].split()[0]), dl.value.suggested_filename)
    import zipfile; z = zipfile.ZipFile(f); xml = ''.join(z.read(n).decode('utf8', 'replace') for n in z.namelist() if n.endswith('.xml')); chk('and the right rows', 'IBC' in xml and 'NAB' in xml and 'Amsterdam' in xml and '>9000<' not in xml and not any(k in xml for k in (STUDIO, DESIGN, HR)), ['IBC' in xml, 'NAB' in xml, '>9000<' in xml]); h.click('[data-act=hclear]')
    a = inside(b, STUDIO); go(a, 'hr'); chk('a department\u2019s key does not open the desk', 'HR key' in text(a) and a.locator('.hev').count() == 0 and a.locator('[data-act=ckey]').count() == 1, text(a)[:300]); go(a, 'setup'); chk('nor the setup', 'HR key' in text(a) and a.locator('.setup').count() == 0, text(a)[:300])
    # setup, for everyone
    go(h, 'setup'); h.fill('#se-rates_hour', '91'); h.wait_for_timeout(80); h.click('[data-act=ssave]'); chk('a new rate reaches everyone', until(a, 'TS.app.cfg().rates.hour===91'), a.evaluate('TS.app.cfg().rates.hour')); h.click('[data-act=askreset]'); h.click('#dlg [data-act=reset]'); chk('and can be taken back to the setup file', until(a, 'TS.app.cfg().rates.hour===77'), a.evaluate('TS.app.cfg().rates.hour'))
    with h.expect_download() as dl: h.click('[data-act=csave]')
    f = os.path.join(TMP, 'copy.json'); dl.value.save_as(f); c = json.load(open(f)); chk('a copy of the setup, without any key', c['org']['name'] == 'Acme' and c['cfg']['rates']['hour'] == 77 and 'ibc-26' in c['past'] and not any(k in json.dumps(c) for k in (STUDIO, DESIGN, HR, LINK)), list(c)); c['cfg']['rates']['hour'] = 55; json.dump(c, open(f, 'w'))
    with h.expect_file_chooser() as fc: h.click('[data-act=cload]')
    fc.value.set_files(f); h.wait_for_selector('#dlg [data-act=cloadyes]'); chk('it asks before it replaces anything', 'for everyone' in dlg(h)); h.click('#dlg [data-act=cloadyes]'); chk('a new setup file reaches everyone without a reload', until(a, 'TS.app.cfg().rates.hour===55'), a.evaluate('TS.app.cfg().rates.hour'))
    # past trips and ratings
    go(a, 'past'); a.click('[data-act=rate]'); a.wait_for_selector('#dlg .stars'); chk('a rating is not anonymous to HR, and it says so', 'your team, not your name' in dlg(a)); [a.locator('#dlg .stars').nth(i).locator('label').nth(3).click() for i in (0, 1)]; a.click('#dlg [data-act=saverate], #dlg [data-act=ratesave], #dlg .btn.solid'); chk('staff rate a past trip', until(h, "TS.store.feedback().length===1"), dlg(a) if a.locator('#dlg[open]').count() else ''); go(h, 'past'); chk('HR sees it, and is not asked to rate', h.locator('.pt, .past, article').count() >= 1 and h.locator('[data-act=rate]').count() == 0, text(h)[:300])
    # HR plans for its own department with that department's key
    h.click('[data-act=cme]'); h.fill('#c-key', DESIGN); h.click('#dlg [type=submit]'); chk('HR can add a department\u2019s key', until(h, "TS.net && TS.net.me.hr && TS.net.me.team==='design'", 15), text(h)[:200]); ready(h); chk('and has every page then', nav(h) == ['Our list', 'Our requests', 'Past trips', 'HR desk', 'Setup'], nav(h)); shut(a, h)


# ---------- HR says yes: the trip goes into a calendar. And what others thought of a trip, where people choose ----------
def answers(b):
    fill(); a = inside(b, STUDIO); n = inside(b, STUDIO); d = inside(b, DESIGN); h = inside(b, HR); add(a, 'NAB'); reason(a, 0); a.click('[data-act=lsend]'); send(a, STUDIO); chk('a trip is sent', stored(lambda x: any('/trips/' in k for k in x))); go(a, 'requests')
    chk('nothing for the calendar before HR answers', sees(a, 'With HR') and a.locator('.calb, .calask').count() == 0, text(a)[:300]); go(h, 'hr'); until(h, 'TS.hr.rowsAll().length===1'); h.click('.hev-h'); h.click('[data-act=decide][data-v=ok]'); chk('HR reads what happens next', sees(h, 'can add it to their calendar now', '#toast'), toast(h))
    chk('the person sees the yes at once', sees(a, 'HR approved NAB Show'), text(a)[:300]); chk('so does a colleague, on another device', until(n, "document.querySelectorAll('.nav .due.yes').length===1"), nav(n)); chk('another department does not', d.locator('.nav .due.yes').count() == 0 and d.evaluate('TS.remind.fresh().length') == 0)
    team_docs = lambda: json.dumps({k: v for k, v in back.docs().items() if k.startswith('teams/')}, sort_keys=True); was = team_docs(); a.click('.calask [data-act=cal]'); a.wait_for_selector('.crs')
    with a.expect_download() as dl: a.click('[data-act=calsave]')
    f = os.path.join(TMP, 'trip.ics'); dl.value.save_as(f); t = open(f, encoding='utf8', newline='').read(); flat = t.replace('\r\n ', ''); chk('a calendar file with a plain name', dl.value.suggested_filename == 'NAB Show.ics', dl.value.suggested_filename); chk('with the days away and the reminders', t.count('BEGIN:VEVENT') >= 4 and 'SUMMARY:NAB Show\\, Las Vegas' in flat and 'BEGIN:VALARM' in t, t[:500])
    chk('without a price, a reason, a key or a device', not re.search('S\\$|side by side saves|K7MP|' + uid(a), flat), re.findall('S\\$|side by side saves|K7MP', flat)); chk('it says what to do with the file', sees(a, 'press Import', '#dlg'), dlg(a)); a.click('#dlg .dlg-f [data-act=close]'); chk('the note is gone, the button says so', a.locator('.calask').count() == 0 and 'Reminders saved' in text(a), text(a)[:300]); go(n, 'requests'); chk('the colleague can still add it', sees(n, 'HR approved NAB Show') and n.locator('.reqs .calb').count() == 1); chk('who added what stays on the device', team_docs() == was)
    h.click('[data-act=decide][data-v=hold]'); chk('HR takes the yes back: nothing to add any more', until(n, "!document.querySelector('.calb') && !document.querySelector('.calask')"), text(n)[:300])
    # what a trip was like
    go(a, 'results'); a.wait_for_selector('.shot'); chk('no ratings yet, no empty strip', a.locator('.rated').count() == 0); go(d, 'past'); d.click('[data-act=rate]'); d.wait_for_selector('#dlg .stars'); [d.locator('#dlg .stars').nth(i).locator('label').nth(k).click() for i, k in ((0, 4), (1, 3))]; d.fill('#fb-note', 'Go for the two big halls.'); d.click('#dlg [data-act=fbsave]')
    chk('one department rates, the other sees it in its scan', until(a, "document.querySelectorAll('.rcd').length===1"), text(a)[:300]); x = a.locator('.rcd').inner_text().replace('\n', ' ') if a.locator('.rcd').count() else ''; chk('with stars, the department, a word and the next date', all(k in x for k in ('IBC', '4.5', T['design'] + ' went, Sep 2026', 'two big halls', 'Next: ')), x); chk('never who it was', uid(d) not in a.evaluate('document.body.innerHTML'))
    row = a.locator('[data-k="r-ibc"], [data-k="s-ibc"]'); chk('and on the event itself', row.count() == 1 and 'Rated by ' + T['design'] in row.inner_text(), row.inner_text() if row.count() else 'not on the page'); g = around(b); go(g, 'results'); g.wait_for_selector('.shot'); chk('with only the link, nobody reads what a department thought', g.locator('.rated, .rl').count() == 0 and 'two big halls' not in g.evaluate('document.body.innerHTML')); shut(a, n, d, h, g)


# ---------- Rescan: the newest shared list, for everyone, without any AI ----------
def rescan(b):
    fill(); now = json.load(open(os.path.join(ROOT, 'found.json'), encoding='utf8')); net = {'j': now, 'n': 0, 'off': False}; new = json.loads(json.dumps(now)); fx = [f for f in now['fix'] if f['fy'] == 2027 and f['set'].get('from') and not f['id'].startswith('f-')][0]
    new['found'].append({'id': 'f-test-maker-expo-2027', 'name': 'Test Maker Expo', 'city': 'Singapore', 'country': 'Singapore', 'venue': 'Suntec', 'from': '2027-09-01', 'to': '2027-09-03', 'd': 3, 'st': 'ok', 'cat': 'broadcast', 'topics': ['broadcast', 'film'], 'line': 'A show for this test', 'covers': ['Tests'], 'gains': ['Learn'], 'url': 'https://example.com/', 'live': True, 'at': time.strftime('%Y-%m-%d')})
    new['fix'] = [f for f in new['fix'] if not (f['id'] == 'nab' and f['fy'] == 2027)] + [{'fix': 1, 'id': 'nab', 'fy': 2027, 'at': time.strftime('%Y-%m-%d'), 'set': {'from': '2027-04-10', 'to': '2027-04-14', 'd': 4, 'st': 'ok'}, 'was': {'from': '2027-04-03', 'to': '2027-04-07'}, 'url': 'https://www.nabshow.com/'}]
    def serve(r): net['n'] += 1; r.abort() if net['off'] else r.fulfill(status=200, content_type='application/json', body=json.dumps(net['j']))
    def press(g): g.evaluate("TS.ui.hush && TS.ui.hush()"); g.locator('.bar [data-act=rescan]').click(); until(g, "TS.st.news.s==='done'"); g.wait_for_timeout(120); return toast(g)
    a = inside(b, STUDIO); chk('the shared list is in from the start', until(a, f"(TS.app.evAt(2027,'{fx['id']}')||{{}}).from==='{fx['set']['from']}'"), a.evaluate(f"TS.app.evAt(2027,'{fx['id']}')")); miss = []
    for h in ('search', 'list', 'requests', 'past', 'trip-nab', 'plan-nab'): go(a, h); miss += [] if a.locator('.bar [data-act=rescan]').is_visible() else [h]
    chk('Rescan is on every page', not miss, miss); add(a, 'NAB'); reason(a, 0); a.click('[data-act=lsend]'); send(a, STUDIO); chk('a trip is sent before anything changes', stored(lambda d: any(k.startswith('teams/studio/trips/') for k in d)))
    h = inside(b, HR); chk('HR has the button too', h.locator('.bar [data-act=rescan]').is_visible()); [g.context.route('**/found.json*', serve) for g in (a, h)]; docs = set(back.docs())
    t = press(a); chk('nothing new: it says so, and that no AI was used', 'up to date' in t and 'No AI used' in t and net['n'] == 1, [t, net['n']]); net['j'] = new; t = press(a); chk('what is new is added, what changed is updated', '1 changed and 1 new since you opened the app' in t, t); a.click('#toast [data-act=news]'); sees(a, 'What changed', '#dlg'); d = dlg(a); chk('and people can see what', 'Test Maker Expo' in d and 'NAB Show' in d and '10\u201314 Apr 2027' in d and '3\u20137 Apr 2027' in d, d[:600]); a.click('#dlg [data-act=close]')
    go(a, 'requests'); chk('the trip that was sent says its dates changed', sees(a, 'Dates changed since you sent it') and '10\u201314 Apr 2027' in text(a), text(a)[:400]); go(h, 'hr'); chk('HR still sees the trip as it was sent', 'Now 10' not in text(h)); press(h); chk('until HR presses Rescan', sees(h, 'Now 10\u201314 Apr 2027') or h.evaluate("document.body.innerHTML.includes('Now 10')"), text(h)[:400])
    net['off'] = True; t = press(a); chk('no connection: it keeps the list and says so', 'No connection' in t and a.evaluate("!!TS.app.evAt(2027,'f-test-maker-expo-2027')"), t); chk('nothing of it goes into the database', set(back.docs()) == docs, sorted(set(back.docs()) - docs)); shut(a, h)


# ---------- HR's page for the keys ----------
def keys(b):
    fill(); a = inside(b, STUDIO); n = inside(b, STUDIO); d = inside(b, DESIGN); s = around(b); h = inside(b, HR); go(h, 'setup'); h.wait_for_selector('[data-k="ky-studio"]'); row = lambda t: h.locator(f'[data-k="ky-{t}"]'); chk('a key is hidden until someone asks', until(h, "/K7MP/.test(document.querySelector('[data-k=ky-studio]').innerText)") and '9RTA' not in row('studio').inner_text(), row('studio').inner_text()); chk('HR sees how much it is used', until(h, "/2 devices/.test(document.querySelector('[data-k=ky-studio]').innerText)"), row('studio').inner_text()); row('studio').locator('[data-act=kshow]').click(); h.wait_for_timeout(100); chk('and can read it', 'K7MP-4XQD-9RTA' in row('studio').inner_text(), row('studio').inner_text()); chk('departments without one are named', 'No key yet' in row('sales').inner_text() if 'sales' in T else True)
    # a key got out
    add(a, 'NAB'); row('studio').locator('[data-act=knew]').click(); h.wait_for_selector('#dlg [data-act=knewyes]'); chk('it says what a new key does', '2 devices' in dlg(h) and 'stops working' in dlg(h), dlg(h)); h.click('#dlg [data-act=knewyes]'); chk('open apps are told at once', until(a, "/new access key/.test((document.querySelector('.gate')||{}).innerText||'')", 15) and until(n, "!!document.querySelector('.gate')", 15), text(a)[:300]); chk('other departments notice nothing', d.locator('.bar').count() == 1); chk('nothing is left on their screen', T['studio'] not in a.locator('.gc form').inner_text() and a.locator('.bar').count() == 0)
    enter(a, STUDIO); chk('the old key is dead', sees(a, 'does not work'), text(a)); new = re.search(r'([A-Z2-9]{4}-){2}[A-Z2-9]{4}', row('studio').inner_text()); chk('HR sees the new one', until(h, "/([A-Z2-9]{4}-){2}[A-Z2-9]{4}/.test(document.querySelector('[data-k=ky-studio]').innerText)"), row('studio').inner_text()); new = re.search(r'([A-Z2-9]{4}-){2}[A-Z2-9]{4}', row('studio').inner_text()).group(0); enter(a, new); ready(a); go(a, 'list'); chk('with the new key, everything is still there', len(rows(a)) == 1, rows(a)); chk('one key per department', len([1 for v in back.docs().values() if v.get('kind') == 'team' and v['team'] == 'studio']) == 1)
    # a new app link
    h.click('[data-act=klinknew]'); h.click('#dlg [data-act=klinkyes]'); chk('a new app link shuts the old one', until(s, "/link no longer works/.test((document.querySelector('.gate')||{}).innerText||'')", 15), text(s)[:200]); chk('people with a key keep working', d.locator('.bar').count() == 1 and a.locator('.bar').count() == 1)
    # a new HR key
    h2 = inside(b, HR); go(h, 'setup'); h.click('[data-act=khr]'); h.wait_for_selector('#dlg .bigkey'); key = h.locator('#dlg .bigkey').inner_text(); chk('a new HR key is shown first', bool(re.fullmatch(r'([A-Z2-9]{4}-){3}[A-Z2-9]{4}', key)) and back.docs()['app/keys']['hr'] == 1, key); h.click('#dlg [data-act=khryes]'); chk('then the old one stops', until(h2, "!!document.querySelector('.gate')", 15) and back.docs()['app/keys']['hr'] == 2, text(h2)[:200]); h.wait_for_selector('.bar'); ready(h); enter(h2, HR); chk('for good', sees(h2, 'does not work'), text(h2)); enter(h2, key); ready(h2); chk('and the new one opens the desk', nav(h2)[-1] == 'Setup', nav(h2)); go(h, 'hr'); chk('the device that made it stays in', h.locator('.bar').count() == 1 and h.evaluate('TS.net.me.hr') and until(h, 'TS.store.S.ready'), text(h)[:200])
    # two people in HR make a new one at the same moment, and then one whose answer gets lost
    two = {}
    for g in (h, h2): go(g, 'setup'); g.click('[data-act=khr]'); g.wait_for_selector('#dlg .bigkey'); two[g] = g.locator('#dlg .bigkey').inner_text()
    L = hold(h2); h2.click('#dlg [data-act=khryes]'); until(h2, "!!document.querySelector('#dlg .spin')"); h2.wait_for_timeout(300); h.click('#dlg [data-act=khryes]'); h.wait_for_timeout(200); until(h, "!TS.st.modal && !!document.querySelector('.bar')", 15); ready(h); chk('the first one counts', back.docs()['app/keys']['hr'] == 3 and h.evaluate('TS.net.me.hr'), back.docs()['app/keys']); [r.continue_() for r in L]; chk('the other hears that there is a new key', sees(h2, 'There is a new HR key', t=15) and back.docs()['app/keys']['hr'] == 3, [len(L), text(h2)[:300]]); enter(h2, two[h2]); chk('and the key it had made opens nothing', sees(h2, 'does not work'), text(h2)); enter(h2, two[h]); ready(h2)
    go(h2, 'setup'); h2.click('[data-act=khr]'); h2.wait_for_selector('#dlg .bigkey'); key = h2.locator('#dlg .bigkey').inner_text(); lose(h2); h2.click('#dlg [data-act=khryes]'); chk('when the answer gets lost, it asks for the new key', sees(h2, 'There is a new HR key', t=15) and back.docs()['app/keys']['hr'] == 4, [back.docs()['app/keys'], text(h2)[:300]]); enter(h2, key); ready(h2); chk('and that one works', until(h2, 'TS.net.me.hr')); chk('while the other device is out', sees(h, 'There is a new HR key', t=15), text(h)[:200]); enter(h, key); ready(h); shut(h2)
    # the HR desk closes by itself
    h.evaluate("(()=>{const k='travel-scan.open',o=JSON.parse(localStorage.getItem(k));o.desk=Date.now()-13*36e5;localStorage.setItem(k,JSON.stringify(o))})()"); stale(h, 'desk', 13 * 60); again(h); chk('after 12 hours the HR key is needed again', sees(h, '12 hours') and h1(h) == 'Enter your access key', text(h)[:300]); enter(h, key); ready(h); chk('and opens the desk again', until(h, 'TS.net.me.hr'))
    # HR lost its key: a new start link makes another one, and that shuts out whoever has the old one
    back.put({'doors/' + START: door('start')}); o = page(b, '#start=' + START); o.click('[data-act=gmake]'); o.wait_for_selector('.bigkey'); o.click('[data-act=gsaved]'); ready(o); chk('a lost HR key is replaced', back.docs()['app/keys']['hr'] == 5, back.docs()['app/keys']); chk('and whoever used the old one is out', until(h, "!!document.querySelector('.gate')", 15), text(h)[:200]); chk('HR lands on its desk', '#hr' in o.url, o.url); h, o = o, h; shut(o)
    # a department that is gone
    c = json.loads(json.dumps(cfg)); c['depts'] = [x for x in c['depts'] if x['id'] != 'design']; back.put({'app/config': {'j': json.dumps(c), 'at': MS()}}); go(h, 'setup'); chk('the key of a department that is gone can be removed', until(h, "!!document.querySelector('[data-act=kdrop]')"), h.locator('[data-k=keys]').inner_text()[-400:]); h.click('[data-act=kdrop]'); chk('and then opens nothing', until(d, "!!document.querySelector('.gate')", 15) and 'doors/' + DESIGN not in back.docs()); shut(a, n, d, s, h)


# ---------- a bad connection ----------
def offline(b):
    fill(); a = inside(b, STUDIO); n = inside(b, STUDIO); add(a, 'NAB'); reason(a); go(n, 'list'); until(n, "TS.list.rows(TS.st.fy).length===1"); a.context.set_offline(True); a.evaluate("dispatchEvent(new Event('offline'))"); a.wait_for_timeout(200); chk('it says the connection is gone', 'No connection' in text(a), text(a)[:200])
    a.fill('#ladd', 'IBC'); a.wait_for_timeout(140); a.click('.lfi:not([disabled]) >> nth=0'); a.wait_for_timeout(300); chk('work goes on', len(rows(a)) == 2, rows(a)); a.click('[data-act=lsend]'); send(a, STUDIO); chk('sending says that it cannot', until(a, "/no connection/i.test(document.getElementById('dlg').innerText)", 20), dlg(a)); a.click('#dlg [data-act=close] >> nth=0'); chk('the colleague has not seen the new trip', len(rows(n)) == 1)
    a.context.set_offline(False); a.evaluate("dispatchEvent(new Event('online'))"); chk('back online, the change arrives', until(n, "TS.list.rows(TS.st.fy).length===2", 25), rows(n)); chk('and the line is gone', until(a, "!document.querySelector('.cline')")); a.click('[data-act=lsend]'); send(a, STUDIO); chk('now it sends', until(a, "/sent to HR/.test(document.getElementById('toast').innerText)", 15), toast(a)); shut(a, n)


# ---------- someone tries to go around the screens ----------
def tricks(b):
    fill(); back.put({'teams/design/drafts/2027.nab': {'why': 'Secret plan', 't': 1}, 'teams/design/lists/2027': {'items': {'nab': {'o': 1, 'at': 1}}}}); a = inside(b, STUDIO); s = around(b)
    read = "([k,p])=>new Promise(ok=>{let got=[];TS.net[k](p,o=>{got=Object.keys(o||{})},e=>ok([e.code,got]));setTimeout(()=>ok(['no refusal',got]),5000)})"; put = "([p,d])=>TS.net.set(p,d).then(()=>'done',e=>e.code)"
    for n, g, L in (('a department\u2019s key', a, ('teams/design/lists', 'teams/design/drafts', '*/trips', 'doors', 'passes', 'guests')), ('the app link', s, ('teams/studio/lists', 'teams/studio/trips', 'past', 'feedback', '*/trips', 'doors', 'passes', 'guests'))):
        for p in L: r = g.evaluate(read, ['list', p]); chk(f'{n} cannot read {p} from the console', r[0] == 'permission-denied' and not r[1], r)
    real = mk('studio', 'nab'); stale(a)
    for n, g, p, d in (('make a key', a, 'doors/CCCC4XQD9RTA', {'kind': 'hr', 'team': '', 'at': 1}), ('answer its own request', a, 'teams/studio/answers/studio-2027-nab', {'dept': 'studio', 's': 'ok', 'at': 1}), ('send in another department\u2019s name', a, 'teams/design/trips/design-2027-nab', mk('design', 'nab')), ('hide another department\u2019s trip', a, 'teams/studio/trips/design-2027-nab', {**mk('studio', 'nab'), 'id': 'design-2027-nab'}), ('change the setup', a, 'app/config', {'j': '{}', 'at': 1}), ('send for real without typing the key again', a, 'teams/studio/trips/studio-2027-nab', real), ('send into a department\u2019s space with only the app link', s, 'teams/studio/trips/studio-2027-nab', {**real, 'temp': True})):
        r = g.evaluate(put, [p, d]); chk('nobody can ' + n, r == 'permission-denied', r)
    r = a.evaluate(put, ['teams/studio/trips/studio-2027-nab', {**real, 'temp': True}]); chk('as Temp it is fine', r == 'done', r); r = a.evaluate("TS.net.put('passes/'+TS.net.me.uid,[[['team','at'],TS.net.now()]]).then(()=>'done',e=>e.code)"); chk('the key cannot be made fresh without typing it', r == 'permission-denied', r)
    a.evaluate("TS.store.S.admin=true;TS.app.paint()"); go(a, 'hr'); a.wait_for_timeout(200); chk('switching the HR pages on by hand shows nothing', a.evaluate('TS.hr.rowsAll().length') == 0); a.click('[data-act=cme]'); a.fill('#c-key', STUDIO); a.click('#dlg [type=submit]'); until(a, "!document.querySelector('#dlg[open]')"); r = a.evaluate(read, ['list', 'doors']); chk('a key that was just typed is not left behind in the page', r == ['permission-denied', []], r); r = a.evaluate("performance.getEntriesByType('resource').map(e=>e.name).join()"); chk('nor in the addresses it called', STUDIO not in r, r[-300:])
    h = inside(b, HR); go(h, 'setup'); h.wait_for_selector('[data-k="ky-studio"]'); r = [h.evaluate(read, ['list', p]) for p in ('doors', 'doors?hr', 'passes')]; chk('not even HR\u2019s own browser can read the HR key back', all(x[0] == 'permission-denied' for x in r) and set(r[0][1]) <= {STUDIO, DESIGN, LINK} and not r[1][1] and not r[2][1], r); kept = h.evaluate("JSON.stringify(localStorage)+JSON.stringify(sessionStorage)+document.documentElement.outerHTML"); chk('and it is nowhere in the page', HR not in kept and 'HR7K' not in kept); shut(h)
    chk('locking the device closes every line', lock(a)); shut(a, s)


# ---------- phones ----------
def phone(b):
    fill(); k = {'w': 390, 'h': 780, 'is_mobile': True, 'has_touch': True, 'device_scale_factor': 2}; g = page(b, **k); wide = lambda x: x.evaluate('document.documentElement.scrollWidth-innerWidth'); chk('the page for the key fits a phone', wide(g) == 0); chk('the keyboard stays down until someone taps', g.evaluate("document.activeElement.tagName") != 'INPUT'); zoom = "[...document.querySelectorAll('input:not([type=range]):not([type=checkbox]):not([type=radio]):not([hidden]),select,textarea')].filter(e=>e.getBoundingClientRect().width&&parseFloat(getComputedStyle(e).fontSize)<16).length"; chk('and does not zoom in on the box', g.evaluate(zoom) == 0); enter(g, HR); ready(g)
    SPOT = "[...document.querySelectorAll('.bar .nav a, .bar .rs, .bar .me')].map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.right),Math.round(r.height)]})"; box = g.evaluate(SPOT); chk('the buttons fit the bar without touching each other', all(x[1] <= y[0] + 1 for x, y in zip(box, box[1:])) and box[-1][1] <= 390 and all(x[2] >= 40 for x in box), box); back.put({'guests/z': {'at': {'__ts': MS()}, 'items': {'studio-2027-nab': mk('studio', 'nab')}}}); [go(g, r) or chk('no sideways scroll on ' + r, wide(g) == 0, wide(g)) for r in ('search', 'past', 'hr', 'setup')]; g.wait_for_selector('[data-k="ky-studio"]'); chk('the keys fit too', wide(g) == 0 and g.evaluate(zoom) == 0, [wide(g), g.evaluate(zoom)]); go(g, 'hr'); g.wait_for_selector('.tmpr'); chk('and the Temp box', wide(g) == 0, wide(g))
    small = g.evaluate("[...document.querySelectorAll('.tmpb button,.bar a,.bar button')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&(r.height<38||r.width<38)}).map(e=>e.outerHTML.slice(0,80))"); chk('every button is big enough for a thumb', not small, small)
    # the same with numbers on the buttons: an HR person who also plans trips, with one to rate
    back.put({'teams/studio/lists/2027': {'items': {'nab': {'o': 1, 'at': 1}, 'ibc': {'o': 2, 'at': 1}}}, **trips({**mk('studio', 'nab', day='2026-10-02'), 'id': 'studio-2026-nab', 'fy': 2026}), 'teams/studio/answers/studio-2026-nab': {'dept': 'studio', 's': 'ok', 'at': MS()}}); g.click('[data-act=cme]'); chk('the window for a key fits', wide(g) == 0 and g.evaluate(zoom) == 0); g.fill('#c-key', STUDIO); g.click('#dlg [type=submit]'); until(g, "TS.net&&TS.net.me.team==='studio'&&TS.store.S.ready", 14); ready(g); g.wait_for_timeout(500)
    for w in (390, 360, 320): g.set_viewport_size({'width': w, 'height': 700}); g.wait_for_timeout(80); box = g.evaluate("[...document.querySelectorAll('.bar .brand, .bar .nav a, .bar .rs, .bar .me')].map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.right)]})"); chk(f'nor at {w} px, with seven buttons and numbers', len(box) == 8 and all(x[1] <= y[0] + 1 for x, y in zip(box, box[1:])) and box[-1][1] <= w and wide(g) == 0, box); [go(g, r) or chk(f'no sideways scroll on {r} at {w} px', wide(g) == 0, wide(g)) for r in ('list', 'requests', 'hr', 'setup')]
    s = inside(b, STUDIO, **k); v = around(b, **k)
    for logo in ('', LOGO):  # with the app's own sign, and with a company's wide logo next to the name
        if logo: back.put({'app/setup': {'j': json.dumps({**SET, 'at': 2000, 'org': {**SET['org'], 'logo': logo}}), 'at': 2000}}); chk('a logo shows up', until(s, "!!document.querySelector('.brand img')")); g.wait_for_timeout(200)
        for x, n, L in ((v, 'link', (640, 460, 390, 360, 320)), (s, 'staff', (640, 500, 461, 460, 430, 390, 360, 320)), (g, 'HR', (640, 500, 461, 460, 390, 360, 320))):
            for w in L: x.set_viewport_size({'width': w, 'height': 700}); x.wait_for_timeout(60); box = x.evaluate(BAR); chk(f'the {n} bar fits {w} px, ' + ('with' if logo else 'without') + ' a logo', all(p[1] <= q[0] + 1 for p, q in zip(box, box[1:])) and box[-1][1] <= w and wide(x) == 0, box)
    add(v, 'NAB'); reason(v, 0); v.click('[data-act=lsend]'); v.wait_for_selector('#s-key'); chk('the Send window fits the smallest phone', wide(v) == 0 and v.evaluate(zoom) == 0 and v.evaluate("document.querySelector('#dlg .dlg').scrollWidth-document.querySelector('#dlg .dlg').clientWidth") <= 0, [wide(v), v.evaluate(zoom)]); shut(g, s, v)


PARTS = {f.__name__: f for f in (gate, first, guest, joins, later, team, race, hr, answers, rescan, keys, offline, tricks, phone)}
with sync_playwright() as p:
    br = p.chromium.launch()
    for n, f in PARTS.items():
        if want and n not in want: continue
        t = time.time(); had = good + bad
        try: f(br)
        except Exception as e: import traceback; bad += 1; print('FAIL', n, 'stopped |', traceback.format_exc()[-900:], flush=True)
        for c in br.contexts: c.close()
        print(f'  {n}: {good + bad - had} checks, {time.time() - t:.0f} s', flush=True)
    br.close()
print('page errors:', errs[:6]); print(f'with keys: {good} of {good + bad} checks pass' + (', real Firebase library and emulators' if REAL else '')); sys.exit(1 if bad or errs else 0)
