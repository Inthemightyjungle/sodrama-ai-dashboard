"""Travel Scanner with Firebase, from start to finish in a real browser: a stranger, two colleagues, another department and HR.

  python3 tests/cloud/e2e.py [part ...]                 on this computer, with the stand-in in fake.js
  BACK=emulator python3 tests/cloud/e2e.py [part ...]   with the real Firebase library, on Firebase's own emulators (see the workflow)
"""
import atexit, base64, functools, http.server, json, os, re, struct, subprocess, sys, tempfile, threading, time, urllib.error, urllib.parse, urllib.request, zlib
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); REAL = os.environ.get('BACK') == 'emulator'; PORT = 8765 if REAL else 8141; BASE = f'http://localhost:{PORT}/'; P = 'demo-travel'; PW = 'trip-to-somewhere'; TMP = tempfile.mkdtemp()
AUTH = 'http://' + os.environ.get('FIREBASE_AUTH_EMULATOR_HOST', '127.0.0.1:9099'); STORE = 'http://' + os.environ.get('FIRESTORE_EMULATOR_HOST', '127.0.0.1:8080'); DOCS = f'{STORE}/v1/projects/{P}/databases/(default)/documents'
OWNER, HR, ANA, BEN, DEE = ('owner@example.com', 'hr@example.com', 'ana@example.com', 'ben@example.com', 'dee@example.com')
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
    def account(self, mail, verified=True): self.ask('account', email=mail, password=PW, verified=verified)
    def put(self, docs): self.ask('put', docs=docs)
    def docs(self): return self.ask('docs')
    def link(self, mail): L = [m for m in self.ask('mails') if m['to'] == mail and m['kind'] == 'verify']; return BASE.rstrip('/') + L[-1]['link'] if L else None
    def resets(self, mail): return len([m for m in self.ask('mails') if m['to'] == mail and m['kind'] == 'reset'])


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
    if k == 'timestampValue': return {'__ts': x}
    return x


class Emulator:
    own = {'Authorization': 'Bearer owner'}
    def reset(self): http_json('DELETE', f'{AUTH}/emulator/v1/projects/{P}/accounts', head=self.own); http_json('DELETE', f'{STORE}/emulator/v1/projects/{P}/databases/(default)/documents', head=self.own)
    def account(self, mail, verified=True):
        r = http_json('POST', f'{AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=x', {'email': mail, 'password': PW, 'returnSecureToken': True})
        if verified: http_json('POST', f'{AUTH}/identitytoolkit.googleapis.com/v1/projects/{P}/accounts:update', {'localId': r['localId'], 'emailVerified': True}, self.own)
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
    def codes(self): return http_json('GET', f'{AUTH}/emulator/v1/projects/{P}/oobCodes').get('oobCodes', [])
    def link(self, mail): L = [c for c in self.codes() if c['email'] == mail and c['requestType'] == 'VERIFY_EMAIL']; return L[-1]['oobLink'] if L else None
    def resets(self, mail): return len([c for c in self.codes() if c['email'] == mail and c['requestType'] == 'PASSWORD_RESET'])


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
def who(mail, role='staff', team='studio', **k): return {'email': mail, 'role': role, 'team': team, 'added': {'__ts': 1798000000000}, 'addedBy': OWNER, **k}
def fill(): back.reset(); [back.account(m) for m in (OWNER, HR, ANA, BEN, DEE)]; q = {k: v for k, v in SETUP.items() if k != 'past'}; back.put({'people/' + OWNER: who(OWNER, 'hr', 'studio', owner=True), 'people/' + HR: who(HR, 'hr', ''), 'people/' + ANA: who(ANA), 'people/' + BEN: who(BEN), 'people/' + DEE: who(DEE, team='design'), 'app/setup': {'j': json.dumps(q), 'at': 1000}, 'past/ibc-26': SETUP['past']['ibc-26']})
def until(g, js, t=9, why=''):
    end = time.time() + t
    while time.time() < end:
        try:
            if g.evaluate(js): return True
        except Exception: pass
        time.sleep(.07)
    return False
# (cleardot: offline, Google's library tries to reach google.com, and the page's own policy blocks that)
def page(b, w=1360, h=860, **k):
    c = b.new_context(viewport={'width': w, 'height': h}, service_workers='block', accept_downloads=True, reduced_motion='reduce', **k); g = c.new_page()
    g.on('console', lambda m: errs.append(m.text[:300]) if m.type == 'error' and not re.search(r'ERR_|status of 40|WebChannel|Could not reach|400 \(Bad|cleardot', m.text) else None); g.on('pageerror', lambda e: errs.append('PAGE ' + str(e)[:400])); g.goto(BASE); g.wait_for_selector('.gc h1, .bar', timeout=15000); return g
def enter(g, mail, pw=PW): g.wait_for_selector('[data-form=signin]'); g.fill('#g-email', mail); g.fill('#g-pass', pw); g.click('.gate [type=submit]')
def inside(b, mail, **k): g = page(b, **k); enter(g, mail); g.wait_for_selector('.bar', timeout=15000); until(g, 'TS.store.S.known && TS.store.S.ready'); g.wait_for_timeout(120); return g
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
def out(g): g.click('[data-act=cme]'); g.click('#dlg [data-act=cleave]'); return until(g, "!!document.querySelector('[data-form=signin]')")
def png(w, h): rows = b''.join(b'\0' + bytes((20, 20, 20, 255)) * w for _ in range(h)); part = lambda k, d: struct.pack('>I', len(d)) + k + d + struct.pack('>I', zlib.crc32(k + d)); return 'data:image/png;base64,' + base64.b64encode(b'\x89PNG\r\n\x1a\n' + part(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0)) + part(b'IDAT', zlib.compress(rows)) + part(b'IEND', b'')).decode()
LOGO = png(130, 58); BAR = "[...document.querySelectorAll('.bar .brand img, .bar .brand .i, .bar .brand span, .bar .nav a, .bar .me')].filter(e=>e.getBoundingClientRect().width).map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.right)]})"
def shut(*L): [g.context.close() for g in L]


# ---------- the way in ----------
def gate(b):
    back.reset(); q = {k: v for k, v in SETUP.items() if k != 'past'}; back.put({'app/setup': {'j': json.dumps(q), 'at': 1000}, 'people/' + OWNER: who(OWNER, 'hr', 'studio', owner=True)}); back.account(OWNER)
    g = page(b); seen = g.evaluate('document.body.innerHTML'); chk('a stranger sees only the sign-in page', h1(g) == 'Sign in' and g.locator('.bar').count() == 0, h1(g)); chk('nothing about the company is on it', 'Acme' not in seen and T['studio'] not in g.locator('body').inner_text())
    g.click('.gate [type=submit]'); chk('an empty form says what to do', sees(g, 'Type your email address'), text(g)); g.fill('#g-email', OWNER); g.click('.gate [type=submit]'); chk('and asks for the password', sees(g, 'Type your password'), text(g)); chk('the email stays in the box', g.input_value('#g-email') == OWNER)
    g.fill('#g-pass', 'not-it-at-all'); g.click('.gate [type=submit]'); g.wait_for_selector('.err'); chk('a wrong password is said plainly', 'do not match' in text(g), text(g)); chk('it does not say which one is wrong', 'password is wrong' not in text(g).lower())
    g.click('[data-act=gsee]'); chk('the password can be shown', g.get_attribute('#g-pass', 'type') == 'text' and g.input_value('#g-pass') == 'not-it-at-all'); g.click('[data-act=gsetup]'); chk('first time here', sees(g, 'First time here?', 'h1'), h1(g)); chk('the email comes along', g.input_value('#g-email') == OWNER)
    g.fill('#g-email', 'New.Person@Example.com'); g.fill('#g-new', 'short'); g.click('.gate [type=submit]'); chk('a short password is refused', sees(g, 'at least 8'), text(g)); g.fill('#g-new', PW); g.click('.gate [type=submit]')
    chk('then they confirm the address', until(g, "document.querySelector('h1').innerText==='Check your email'"), h1(g)); chk('it names the address', 'new.person@example.com' in text(g)); link = back.link('new.person@example.com'); chk('an email went out', bool(link))
    g.click('[data-act=gcheck]'); chk('pressing on too early says so', until(g, "/Not confirmed yet/.test(document.body.innerText)"), text(g)); g.click('[data-act=gagain]'); chk('it can be sent again', until(g, "/Sent again/.test(document.body.innerText)"), text(g)); g.reload(); g.wait_for_selector('.gc h1'); chk('a reload picks up where they were', until(g, "document.querySelector('h1').innerText==='Check your email'"), h1(g))
    x = g.context.new_page(); x.goto(back.link('new.person@example.com')); x.close(); g.bring_to_front(); g.click('[data-act=gcheck]'); chk('confirmed, but not on the list', until(g, "/not on the list yet/.test(document.querySelector('h1').innerText)"), h1(g)); chk('nothing is shown to them', 'Acme' not in g.evaluate('document.body.innerHTML'))
    back.put({'people/new.person@example.com': who('new.person@example.com', team='')}); chk('on the list without a department', until(g, "document.querySelector('h1').innerText==='Nearly there'"), h1(g)); back.put({'people/new.person@example.com': who('new.person@example.com')}); g.wait_for_selector('.bar', timeout=12000); chk('it opens by itself when HR sets it', until(g, "document.querySelector('.about')!==null") and T['studio'] in text(g), text(g)[:200])
    chk('and says when they last came', until(g, "true") and bool(back.docs()['people/new.person@example.com'].get('seen')) or (time.sleep(1.2) or bool(back.docs()['people/new.person@example.com'].get('seen'))))
    g.click('[data-act=cme]'); g.wait_for_selector('#dlg[open]'); chk('their account', 'new.person@example.com' in g.locator('#dlg').inner_text() and T['studio'] in g.locator('#dlg').inner_text(), g.locator('#dlg').inner_text()); g.click('[data-act=cleave]'); chk('signing out goes back to the start', until(g, "!!document.querySelector('[data-form=signin]')"), text(g)); left = g.evaluate("Object.keys(localStorage).filter(k=>/^travel-scan/.test(k))"); chk('and leaves nothing of the company behind', not left, left)
    g.click('[data-act=greset]'); g.fill('#g-email', 'new.person@example.com'); g.click('.gate [type=submit]'); chk('a forgotten password', until(g, "document.querySelector('h1').innerText==='Check your email'"), h1(g)); chk('sends a link', back.resets('new.person@example.com') == 1); g.click('[data-act=gback]')
    g.click('[data-act=greset]'); g.fill('#g-email', 'nobody@example.com'); g.click('.gate [type=submit]'); chk('the answer is the same for an address without a sign-in', until(g, "document.querySelector('h1').innerText==='Check your email'"), h1(g)); shut(g)


# ---------- the first time ----------
def first(b):
    back.reset(); back.account(OWNER); back.account(ANA); back.put({'people/' + OWNER: who(OWNER, 'hr', '', owner=True), 'people/' + ANA: who(ANA)})
    a = page(b); enter(a, ANA); chk('staff wait while HR sets up', until(a, "document.querySelector('h1').innerText==='Almost ready'"), h1(a)); back.put({'people/' + ANA: who(ANA, 'hr')}); chk('someone made HR while they wait is asked for the file', sees(a, 'Load your company', 'h1'), h1(a)); back.put({'people/' + ANA: None}); chk('and someone taken off the list is told', sees(a, 'not on the list yet', 'h1'), h1(a)); back.put({'people/' + ANA: who(ANA)}); chk('and back again', sees(a, 'Almost ready', 'h1'), h1(a)); g = page(b); enter(g, OWNER); chk('the owner is asked for the setup file', until(g, "/Load your company/.test(document.querySelector('h1').innerText)"), h1(g))
    wrong = os.path.join(TMP, 'x.json'); open(wrong, 'w').write('{"a":1}')
    with g.expect_file_chooser() as f: g.click('[data-act=cload]')
    f.value.set_files(wrong); chk('another file is refused', until(g, "/not a Travel Scanner setup file/.test(document.body.innerText)"), text(g))
    with g.expect_file_chooser() as f: g.click('[data-act=cload]')
    f.value.set_files(FILE); g.wait_for_selector('.bar', timeout=12000); a.wait_for_selector('.bar', timeout=12000); chk('it opens for everyone', until(a, f"document.getElementById('app').innerText.includes('{T['studio']}')"), text(a)[:200]); chk('with the company\u2019s own rates', g.evaluate('TS.app.cfg().rates.hour') == 77 and a.evaluate('TS.app.cfg().rates.hour') == 77)
    chk('past trips got their own place', 'past/ibc-26' in back.docs() and 'IBC' not in json.loads(back.docs()['app/setup']['j']).get('past', '')); chk('HR without a department picks one', until(g, "/Which team are you in/.test(document.body.innerText)"), text(g)[:300]); g.locator('.team', has_text=T['studio']).first.click(); chk('and lands in it', until(g, "TS.net && TS.net.me.team==='studio' && !!document.querySelector('.about')", 14), text(g)[:200]); shut(a, g)


# ---------- one department, one list ----------
def team(b):
    fill(); a = inside(b, ANA); n = inside(b, BEN); d = inside(b, DEE)
    chk('people start in their own department', T['studio'] in text(a) and T['design'] in text(d) and not a.locator('.finder .team').count(), [text(a)[:120], text(d)[:120], a.locator('.finder .team').count()]); chk('and cannot switch', a.locator('[data-act=chteam]').count() == 0); chk('staff have no HR pages', nav(a) == ['Our list', 'Our requests', 'Past trips'], nav(a))
    add(a, 'NAB', 'IBC'); ids = rows(a); chk('two trips on the list', len(ids) == 2, ids); go(n, 'list'); chk('a colleague sees them at once', until(n, f"JSON.stringify(TS.list.rows(TS.st.fy).map(x=>x.id))==='{json.dumps(ids, separators=(',', ':'))}'"), rows(n)); chk('it says who shares it', f'Everyone in {T["studio"]} shares this list' in text(n), text(n)[:300]); go(d, 'list'); chk('another department does not', rows(d) == [] and 'NAB' not in text(d), text(d)[:200])
    # both change the list at the same moment
    a.evaluate("document.querySelector('[data-act=ldown]').click()"); n.fill('#ladd', 'SXSW'); n.wait_for_timeout(120); n.click('.lfi:not([disabled]) >> nth=0'); want_ids = [ids[1], ids[0]]
    same = until(a, "TS.list.rows(TS.st.fy).length===3") and until(n, f"TS.list.rows(TS.st.fy)[0].id==='{ids[1]}'"); chk('a move and an addition at the same moment both count', same and sorted(rows(a)) == sorted(rows(n)) and rows(a) == rows(n) and rows(a)[:2] == want_ids, [rows(a), rows(n)])
    # the case for going, written together
    first_id = rows(a)[0]; reason(a, 0); chk('a colleague sees that it is ready', until(n, f"TS.list.rows(TS.st.fy).find(x=>x.id==='{first_id}').s==='ready'"), n.evaluate("TS.list.rows(TS.st.fy).map(x=>[x.id,x.s,x.lack])"))
    go(a, 'trip-' + first_id); go(n, 'trip-' + first_id); n.wait_for_selector('[data-act=role][data-n="1"]'); before = n.evaluate(f"TS.app.draftOf(TS.app.evGet('{first_id}')).roles")
    a.fill('#why', 'Ana wrote this part, and it is long enough to send.'); n.evaluate("document.querySelectorAll('[data-act=role][data-n=\"1\"]')[1].click()"); js = f"(()=>{{const d=TS.app.draftOf(TS.app.evGet('{first_id}'));return /^Ana wrote/.test(d.why)&&Object.values(d.roles).reduce((s,x)=>s+x,0)===2}})()"
    chk('two people work on one trip, and both changes stay', until(a, js) and until(n, js), [a.evaluate(f"TS.app.draftOf(TS.app.evGet('{first_id}'))"), before]); chk('the words show up on the other screen', until(n, "document.getElementById('why').value.startsWith('Ana wrote')"), n.input_value('#why'))
    # focus is shared too
    go(a, 'search'); a.click('[data-act=focus]'); a.fill('#fadd-s', 'faster 3D set building'); a.click('.fadd [data-act=fadd]'); go(n, 'search'); chk('the focus is shared', until(n, "(TS.store.S.focus.studio||{pts:[]}).pts.length===1"), n.evaluate('TS.store.S.focus')); a.wait_for_timeout(150); chk('it says so', 'Only your department can see this' in text(a), text(a)[:500]); chk('not with others', d.evaluate('JSON.stringify(TS.store.S.focus)') == '{}')
    # to HR
    h = inside(b, HR); go(h, 'hr'); chk('HR sees nothing that is still being planned', h.evaluate('TS.hr.rowsAll().length') == 0 and 'NAB' not in text(h), text(h)[:200]); go(n, 'list'); n.click('[data-act=lsend]'); n.wait_for_selector('#dlg [data-act=sendall]'); n.click('#dlg [data-act=sendall]'); chk('a colleague sends it', until(n, "/sent to HR/.test(document.getElementById('toast').innerText)"), toast(n))
    chk('HR has it at once', until(h, "TS.hr.rowsAll().length===1"), h.evaluate('TS.hr.rowsAll().length')); r = h.evaluate("(()=>{const r=TS.hr.rowsAll()[0];return [r.dept,r.pax,r.why.slice(0,9),r.id]})()"); chk('with the right details', r[:3] == ['studio', 2, 'Ana wrote'], r); chk('and no name or address', not re.search(r'@|ana|ben', json.dumps(back.docs()['teams/studio/trips/' + r[3]]).replace('Ana wrote', ''), re.I) or 'example.com' not in json.dumps(back.docs()['teams/studio/trips/' + r[3]]))
    go(a, 'requests'); chk('the whole department sees that it went', until(a, "/With HR/.test(document.getElementById('app').innerText)"), text(a)[:300]); chk('the finished draft is gone', until(a, f"!TS.store.draft('studio~'+TS.st.fy+'.{first_id}')"))
    go(h, 'hr'); h.click('.hev-h'); h.click('[data-act=decide][data-v=ok]'); chk('HR approves', until(a, "/Approved/.test(document.getElementById('app').innerText)"), text(a)[:300]); chk('another department learns nothing', d.evaluate("TS.store.myRequests().length+Object.keys(TS.store.S.decisions).length") == 0)
    a.click('[data-act=editreq]'); a.wait_for_selector('#why'); a.fill('#why', 'A new reason, written after HR had already answered.'); a.locator('[data-act=submit]').click(); chk('a change after the answer', until(h, "/^A new reason/.test(TS.hr.rowsAll()[0].why)"), h.evaluate('TS.hr.rowsAll()[0].why')); chk('waits for HR again', h.evaluate('TS.hr.rowsAll()[0].st') == 'new' and until(a, "/With HR/.test(document.getElementById('app').innerText)"), text(a)[:300]); chk('it is still one request', h.evaluate('TS.hr.rowsAll().length') == 1)
    go(n, 'requests'); n.click('[data-act=askremove]'); n.click('#dlg [data-act=remove]'); chk('a colleague withdraws it', until(h, "TS.hr.rowsAll().length===0") and until(a, "TS.store.myRequests().length===0")); shut(a, n, d, h)


# two people press Send at the same moment, and someone types while a colleague sends
def race(b):
    fill(); a = inside(b, ANA); n = inside(b, BEN); add(a, 'NAB'); reason(a); go(n, 'list'); until(n, "TS.list.rows(TS.st.fy).some(x=>x.s==='ready')")
    for g in (a, n): g.click('[data-act=lsend]'); g.wait_for_selector('#dlg [data-act=sendall]')
    a.evaluate("document.querySelector('#dlg [data-act=sendall]').click()"); n.evaluate("document.querySelector('#dlg [data-act=sendall]')&&document.querySelector('#dlg [data-act=sendall]').click()"); a.wait_for_timeout(1500); k = [x for x in back.docs() if '/trips/' in x]; chk('two people press Send, one request', len(k) == 1, k); chk('no half-finished draft stays behind', not [x for x in back.docs() if '/drafts/' in x], [x for x in back.docs() if '/drafts/' in x])
    add(a, 'IBC'); reason(a); e = [x for x in rows(a) if x != rows(n)[0]] or rows(a); go(n, 'trip-' + rows(a)[-1]); n.wait_for_selector('#why'); n.click('#why'); n.keyboard.press('End'); n.keyboard.type(' And more from Ben'); a.click('[data-act=lsend]'); a.wait_for_selector('#dlg [data-act=sendall]'); a.click('#dlg [data-act=sendall]'); n.keyboard.type(', still typing'); n.wait_for_timeout(1600); chk('typing while a colleague sends does no harm', 'still typing' in n.input_value('#why') and n.locator('.trip').count() == 1, n.input_value('#why')); go(n, 'list'); chk('the list still opens', n.locator('.tc').count() == 2, text(n)[:300]); shut(a, n)


# ---------- HR ----------
def hr(b):
    fill(); mk = lambda i, dept, ev, city, pax, total: {'id': i, 'ts': 1798000000000, 'on': '2026-12-25', 'dept': dept, 'fy': 2027, 'ev': {'id': ev, 'name': ev.upper(), 'city': city, 'country': 'US', 'region': 'US', 'venue': '', 'from': '2027-04-18', 'to': '2027-04-21', 'a': '2027-04-18', 'd': 2, 'cat': 'broadcast', 'topics': ['broadcast'], 'st': 'ok', 'url': '', 'img': 'vegas', 'sp': False, 'line': ''}, 'roles': [{'r': 'Producer / director', 'n': pax}], 'pax': pax, 'd': 2, 'nights': 4, 'days': 6, 'out': '2027-04-16', 'back': '2027-04-22', 'cur': 'USD', 'amt': {'flight': 1800, 'buffer': 90}, 'per': total / pax, 'total': total, 'conf': 70, 'book': '2027-01-10', 'picks': [], 'gains': ['o1'], 'stays': ['s1'], 'goals': ['g1'], 'why': 'Good enough reason to go to this one.', 'sel': '{}', 'chk': False}
    back.put({'teams/studio/trips/studio-2027-nab': mk('studio-2027-nab', 'studio', 'nab', 'Las Vegas', 2, 9000), 'teams/design/trips/design-2027-nab': mk('design-2027-nab', 'design', 'nab', 'Las Vegas', 3, 12600), 'teams/design/trips/design-2027-ibc': mk('design-2027-ibc', 'design', 'ibc', 'Amsterdam', 1, 5100)})
    h = inside(b, HR); chk('HR has the HR pages', nav(h)[-2:] == ['HR desk', 'Setup'], nav(h)); go(h, 'hr'); chk('every department\u2019s trips are on the desk', h.evaluate('TS.hr.rowsAll().length') == 3, h1(h)); chk('grouped by event first', h.locator('.hev').count() == 2 and '6 people want to go to 2 events' in h1(h), h1(h)); h.select_option('#f-dept', 'design'); h.wait_for_timeout(120); chk('then by department', h.evaluate('TS.hr.rows().length') == 2); chk('no Google Sheet button, which needs Claude', h.locator('[data-act=gsheet]').count() == 0); chk('nothing about files from staff', 'Add files' not in text(h))
    with h.expect_download(timeout=20000) as dl: h.click('[data-act=xlsx]')
    f = os.path.join(TMP, 'hr.xlsx'); dl.value.save_as(f); chk('the workbook has the department in its name', dl.value.suggested_filename.startswith('Acme ' + T['design'].split()[0]), dl.value.suggested_filename)
    import zipfile; z = zipfile.ZipFile(f); xml = ''.join(z.read(n).decode('utf8', 'replace') for n in z.namelist() if n.endswith('.xml')); chk('and the right rows', 'IBC' in xml and 'NAB' in xml and 'Amsterdam' in xml and '>9000<' not in xml and 'example.com' not in xml, ['IBC' in xml, 'NAB' in xml, '>9000<' in xml, 'example.com' in xml]); h.click('[data-act=hclear]')
    a = inside(b, ANA); go(a, 'hr'); chk('staff cannot open the desk', 'for HR' in h1(a), h1(a)); go(a, 'setup'); chk('nor the setup', 'for HR' in h1(a), h1(a))
    # setup, for everyone
    go(h, 'setup'); h.fill('#se-rates_hour', '91'); h.wait_for_timeout(80); h.click('[data-act=ssave]'); chk('a new rate reaches everyone', until(a, 'TS.app.cfg().rates.hour===91'), a.evaluate('TS.app.cfg().rates.hour')); h.click('[data-act=askreset]'); h.click('#dlg [data-act=reset]'); chk('and can be taken back to the setup file', until(a, 'TS.app.cfg().rates.hour===77'), a.evaluate('TS.app.cfg().rates.hour'))
    with h.expect_download() as dl: h.click('[data-act=csave]')
    f = os.path.join(TMP, 'copy.json'); dl.value.save_as(f); c = json.load(open(f)); chk('a copy of the setup', c['org']['name'] == 'Acme' and c['cfg']['rates']['hour'] == 77 and 'ibc-26' in c['past'] and 'example.com' not in json.dumps(c), list(c)); c['cfg']['rates']['hour'] = 55; json.dump(c, open(f, 'w'))
    with h.expect_file_chooser() as fc: h.click('[data-act=cload]')
    fc.value.set_files(f); h.wait_for_selector('#dlg [data-act=cloadyes]'); chk('it asks before it replaces anything', 'for everyone' in h.locator('#dlg').inner_text()); h.click('#dlg [data-act=cloadyes]'); chk('a new setup file reaches everyone without a reload', until(a, 'TS.app.cfg().rates.hour===55'), a.evaluate('TS.app.cfg().rates.hour'))
    # past trips and ratings
    go(a, 'past'); a.click('[data-act=rate]'); a.wait_for_selector('#dlg .stars'); chk('a rating is not anonymous to HR, and it says so', 'your team, not your name' in a.locator('#dlg').inner_text()); [a.locator('#dlg .stars').nth(i).locator('label').nth(3).click() for i in (0, 1)]; a.click('#dlg [data-act=saverate], #dlg [data-act=ratesave], #dlg .btn.solid'); chk('staff rate a past trip', until(h, "TS.store.feedback().length===1"), a.locator('#dlg').inner_text() if a.locator('#dlg[open]').count() else ''); chk('under the department, not the person', 'ana@' not in json.dumps({k: v for k, v in back.docs().items() if k.startswith('feedback')})); shut(a, h)


# ---------- people ----------
def people(b):
    fill(); h = inside(b, HR); go(h, 'setup'); h.wait_for_selector('.ppl li'); chk('HR sees the list', h.locator('.ppl li').count() == 5, h.locator('.ppl').inner_text()); chk('and how many', '5 people, 2 in HR' in text(h), h.locator('.phd').inner_text()); me = h.locator(f'[data-k="pp-{HR}"]'); own = h.locator(f'[data-k="pp-{OWNER}"]'); chk('nobody can lock themselves or the owner out', me.locator('[data-act=ppdel]').count() == 0 and own.locator('[data-act=ppdel]').count() == 0 and me.locator('select.pr').is_disabled() and own.locator('select.pr').is_disabled())
    h.click('[data-act=ppadd]'); chk('an empty box says what to do', sees(h, 'at least one email'), text(h)[:300]); h.fill('#pp-new', 'Cat Lim <Cat@Example.com>; joe@example.com, not an address\n' + ANA); h.click('[data-act=ppadd]'); chk('a wrong address is named', sees(h, 'not an address', '.padd .err'), h.locator('.padd').inner_text()); h.fill('#pp-new', 'Cat Lim <Cat@Example.com>; joe@example.com\n' + ANA); h.click('[data-act=ppadd]'); chk('a department is needed', sees(h, 'Choose their department', '.padd'), h.locator('.padd').inner_text()); h.select_option('#pp-team', 'design'); h.click('[data-act=ppadd]')
    chk('several people at once', until(h, "document.querySelectorAll('.ppl li').length===7"), text(h)[:600]); chk('it says what happened', '2 people added to ' + T['design'] in text(h) and '1 on the list already' in text(h), h.locator('.padd').inner_text()); chk('the box is empty again', h.input_value('#pp-new') == ''); d = back.docs(); chk('they are stored in small letters, as staff', d['people/cat@example.com']['role'] == 'staff' and d['people/cat@example.com']['team'] == 'design')
    h.context.grant_permissions(['clipboard-read', 'clipboard-write'], origin=BASE.rstrip('/')); h.click('[data-act=ppinv]'); t = h.evaluate('navigator.clipboard.readText()'); chk('the invite can be copied', BASE in t and 'First time here' in t, t)
    a = inside(b, ANA); go(a, 'list'); h.select_option('[id="pt-ana@example.com"]', 'design'); chk('someone moves department while the app is open', until(a, "TS.net&&TS.net.me.team==='design'", 14), text(a)[:200]); a.wait_for_selector('.bar'); h.select_option('[id="pr-ana@example.com"]', 'hr'); chk('and joins HR', until(a, "TS.net&&TS.net.me.hr", 14), text(a)[:200]); h.select_option('[id="pr-ana@example.com"]', 'staff'); until(a, "TS.net&&!TS.net.me.hr", 14)
    h.locator('[data-k="pp-ana@example.com"] [data-act=ppdel]').click(); h.click('#dlg [data-act=ppgone]'); chk('removed, they are out at once', until(a, "/not on the list yet/.test((document.querySelector('h1')||{}).innerText||'')", 14), text(a)[:200]); chk('nothing is left on their screen', T['design'] not in a.locator('body').inner_text())
    back.put({f'people/p{i}@example.com': who(f'p{i}@example.com', team='studio' if i % 2 else 'design') for i in range(60)}); until(h, "/66 people/.test(document.querySelector('.phd').innerText)"); chk('a long list is cut short', h.locator('.ppl li').count() == 40, h.locator('.ppl li').count()); h.fill('#pp-q', 'p5'); h.wait_for_timeout(150); chk('and can be searched', h.locator('.ppl li').count() == 11, h.locator('.ppl li').count()); h.fill('#pp-q', T['design']); h.wait_for_timeout(150); chk('by department too', h.locator('.ppl li').count() >= 30); shut(a, h)


# ---------- a bad connection ----------
def offline(b):
    fill(); a = inside(b, ANA); n = inside(b, BEN); add(a, 'NAB'); reason(a); go(n, 'list'); until(n, "TS.list.rows(TS.st.fy).length===1"); a.context.set_offline(True); a.evaluate("dispatchEvent(new Event('offline'))"); a.wait_for_timeout(200); chk('it says the connection is gone', 'No connection' in text(a), text(a)[:200])
    a.fill('#ladd', 'IBC'); a.wait_for_timeout(140); a.click('.lfi:not([disabled]) >> nth=0'); a.wait_for_timeout(300); chk('work goes on', len(rows(a)) == 2, rows(a)); a.click('[data-act=lsend]'); a.wait_for_selector('#dlg [data-act=sendall]'); a.click('#dlg [data-act=sendall]'); chk('sending says that it cannot', until(a, "/no connection/i.test(document.getElementById('dlg').innerText)"), a.locator('#dlg').inner_text()); a.click('#dlg [data-act=close] >> nth=0'); chk('the colleague has not seen the new trip', len(rows(n)) == 1)
    a.context.set_offline(False); a.evaluate("dispatchEvent(new Event('online'))"); chk('back online, the change arrives', until(n, "TS.list.rows(TS.st.fy).length===2", 25), rows(n)); chk('and the line is gone', until(a, "!document.querySelector('.cline')")); a.click('[data-act=lsend]'); a.wait_for_selector('#dlg [data-act=sendall]'); a.click('#dlg [data-act=sendall]'); chk('now it sends', until(a, "/sent to HR/.test(document.getElementById('toast').innerText)", 15), toast(a)); shut(a, n)


# ---------- someone tries to go around the screens ----------
def tricks(b):
    fill(); back.put({'teams/design/drafts/2027.nab': {'why': 'Secret plan', 't': 1}, 'teams/design/lists/2027': {'items': {'nab': {'o': 1, 'at': 1}}}}); a = inside(b, ANA)
    tries = {"another department's list": ("list", "teams/design/lists"), "its drafts": ("list", "teams/design/drafts"), "every request": ("list", "*/trips"), "the people list": ("list", "people")}
    for n, (k, p) in tries.items():
        r = a.evaluate("([k,p])=>new Promise(ok=>{let got=[];TS.net[k](p,o=>{got=Object.keys(o)},e=>ok([e.code,got]));setTimeout(()=>ok(['no refusal',got]),5000)})", [k, p]); chk('staff cannot read ' + n + ' from the console', r[0] == 'permission-denied' and set(r[1]) <= {ANA}, r)
    for n, p, d in (('make themselves HR', 'people/' + ANA, {'role': 'hr'}), ('answer their own request', 'teams/studio/answers/x', {'dept': 'studio', 's': 'ok', 'at': 1}), ('send in another department\u2019s name', 'teams/design/trips/x', {'id': 'x', 'dept': 'design'}), ('change the setup', 'app/config', {'j': '{}', 'at': 1})):
        r = a.evaluate("([p,d])=>TS.net.set(p,d).then(()=>'done',e=>e.code)", [p, d]); chk('staff cannot ' + n, r == 'permission-denied', r)
    a.evaluate("TS.store.S.admin=true;TS.app.paint()"); go(a, 'hr'); a.wait_for_timeout(200); chk('switching the HR pages on by hand shows nothing', a.evaluate('TS.hr.rowsAll().length') == 0); chk('signing out closes every line', out(a)); shut(a)


# ---------- phones ----------
def phone(b):
    fill(); k = {'w': 390, 'h': 780, 'is_mobile': True, 'has_touch': True, 'device_scale_factor': 2}; g = page(b, **k); wide = lambda x: x.evaluate('document.documentElement.scrollWidth-innerWidth'); chk('sign-in fits a phone', wide(g) == 0); chk('the keyboard stays down until someone taps', g.evaluate("document.activeElement.tagName") != 'INPUT'); enter(g, HR); g.wait_for_selector('.bar'); until(g, 'TS.store.S.ready')
    box = g.evaluate("[...document.querySelectorAll('.bar .nav a, .bar .me')].map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.right),Math.round(r.height)]})"); chk('six buttons fit the bar without touching each other', all(x[1] <= y[0] + 1 for x, y in zip(box, box[1:])) and box[-1][1] <= 390 and all(x[2] >= 40 for x in box), box); [go(g, r) or chk('no sideways scroll on ' + r, wide(g) == 0, wide(g)) for r in ('search', 'list', 'requests', 'past', 'hr', 'setup')]; g.wait_for_selector('.ppl li'); chk('people fit too', wide(g) == 0, wide(g))
    # the same with numbers on the buttons: an HR person who also plans trips, with one to rate
    mk = lambda i, a, z: {'id': i, 'ts': 1, 'on': '2026-10-01', 'dept': 'studio', 'fy': 2027, 'ev': {'id': 'nab', 'name': 'NAB', 'city': 'Las Vegas', 'country': 'US', 'region': 'US', 'from': a, 'to': z, 'a': a, 'd': 2, 'cat': 'broadcast', 'topics': [], 'st': 'ok', 'url': '', 'img': 'vegas'}, 'roles': [{'r': 'Producer', 'n': 1}], 'pax': 1, 'd': 2, 'nights': 3, 'days': 4, 'out': a, 'back': z, 'cur': 'USD', 'amt': {}, 'per': 1, 'total': 1, 'conf': 50, 'picks': [], 'gains': [], 'stays': [], 'goals': [], 'why': 'x', 'sel': '{}'}
    back.put({'people/' + HR: who(HR, 'hr', 'studio'), 'teams/studio/lists/2027': {'items': {f'e{i}': {'o': i, 'at': 1} for i in range(1)} | {'nab': {'o': 1, 'at': 1}, 'ibc': {'o': 2, 'at': 1}}}, 'teams/studio/trips/a': mk('a', '2026-10-02', '2026-10-04'), 'teams/studio/answers/a': {'dept': 'studio', 's': 'ok', 'at': 1}}); until(g, "TS.net&&TS.net.me.team==='studio'&&TS.store.S.ready", 14); g.wait_for_timeout(500)
    for w in (390, 360, 320): g.set_viewport_size({'width': w, 'height': 700}); g.wait_for_timeout(80); box = g.evaluate("[...document.querySelectorAll('.bar .brand, .bar .nav a, .bar .me')].map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.right)]})"); chk(f'nor at {w} px, with numbers on the buttons', all(x[1] <= y[0] + 1 for x, y in zip(box, box[1:])) and box[-1][1] <= w and wide(g) == 0, box)
    g.set_viewport_size({'width': 390, 'height': 780}); g.screenshot(path=os.path.join(TMP, 'phone.png')); os.environ.get('SHOTS') and g.screenshot(path=os.path.join(os.environ['SHOTS'], 'phone-hr.png'))
    back.put({'people/' + ANA: who(ANA)}); s = page(b, **k); enter(s, ANA); s.wait_for_selector('.bar'); until(s, 'TS.store.S.ready'); s.wait_for_timeout(300)
    for logo in ('', LOGO):  # with the app's own sign, and with a company's wide logo next to the name
        if logo: q = {k: v for k, v in SETUP.items() if k != 'past'}; back.put({'app/setup': {'j': json.dumps({**q, 'at': 2000, 'org': {**q['org'], 'logo': logo}}), 'at': 2000}}); chk('a logo shows up', until(s, "!!document.querySelector('.brand img')")); g.wait_for_timeout(200)
        for x, n, L in ((s, 'staff', (640, 500, 461, 460, 430, 390, 360, 320)), (g, 'HR', (640, 500, 461, 460, 390, 360, 320))):
            for w in L: x.set_viewport_size({'width': w, 'height': 700}); x.wait_for_timeout(60); box = x.evaluate(BAR); chk(f'the {n} bar fits {w} px, ' + ('with' if logo else 'without') + ' a logo', all(p[1] <= q[0] + 1 for p, q in zip(box, box[1:])) and box[-1][1] <= w and wide(x) == 0, box)
    small = g.evaluate("[...document.querySelectorAll('.padd .in,.ppl select')].filter(e=>parseFloat(getComputedStyle(e).fontSize)<16).length"); chk('nothing an iPhone would zoom in on', small == 0, small); shut(g)


PARTS = {f.__name__: f for f in (gate, first, team, race, hr, people, offline, tricks, phone)}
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
print('page errors:', errs[:6]); print(f'with sign-in: {good} of {good + bad} checks pass' + (', real Firebase library and emulators' if REAL else '')); sys.exit(1 if bad or errs else 0)
