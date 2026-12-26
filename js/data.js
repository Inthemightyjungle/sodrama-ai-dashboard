/* Travel Scanner: starting data, for a made-up company.
   Teams, rates, goals and weights here are samples. A real company lays its own setup over them (setup.js), so nothing
   about it is readable in this file. No staff names, contacts or booking references belong here. */
(function (root) {
  'use strict';

  var CHECKED = '2026-12-24'; // the day these events and prices were looked up

  /* ---------- Colour-coded categories (fixed order, fixed colours) ---------- */
  var CATS = {
    ai:        { label: 'AI and tech', tag: 'AI and tech',         icon: 'chip',      n: 1 },
    film:      { label: 'Film and VFX', tag: 'Film and VFX',        icon: 'clapper',   n: 2 },
    xr:        { label: 'Games and XR', tag: 'Games and XR',        icon: 'headset',   n: 3 },
    live:      { label: 'Live and stage', tag: 'Live',      icon: 'stage',     n: 4 },
    people:    { label: 'People and finance', tag: 'People',  icon: 'people',    n: 5 },
    defence:   { label: 'Defence', tag: 'Defence',             icon: 'shield',    n: 6 },
    broadcast: { label: 'Broadcast and audio', tag: 'Broadcast', icon: 'mic',       n: 7 },
    market:    { label: 'Marketing and media', tag: 'Marketing', icon: 'megaphone', n: 8 }
  };

  var TOPICS = {
    genai: 'Generative AI', agents: 'AI automation', vp: 'Virtual production', mocap: 'Motion capture',
    rt3d: 'Real-time 3D', xr: 'XR and immersive', games: 'Games', film: 'Film and post',
    broadcast: 'Broadcast and streaming', audio: 'Audio and radio', live: 'Live shows', music: 'Music',
    content: 'Storytelling', social: 'Digital and social', marketing: 'Brand and marketing',
    events: 'Experiential events', defence: 'Defence', cloud: 'Cloud and servers', cyber: 'Cybersecurity',
    data: 'Data', finance: 'Finance', hr: 'HR and talent', learning: 'Learning', business: 'New business',
    strategy: 'Strategy and trends'
  };

  /* ---------- Sample teams: structure only ---------- */
  var DEPTS = [
    { id: 'content', name: 'Content', full: 'Content', icon: 'pen',
      duty: 'Writes and plans our stories, scripts and posts.',
      roles: ['Content producer', 'Writer', 'Editor'],
      topics: ['content', 'social', 'film', 'audio'] },
    { id: 'studio', name: 'Studio', full: 'Studio', icon: 'camera',
      duty: 'Films, edits and finishes our videos.',
      roles: ['Producer', 'Camera operator', 'Video editor', 'Sound designer'],
      topics: ['film', 'broadcast', 'vp', 'audio', 'genai'] },
    { id: 'design', name: 'Design and 3D', full: 'Design and 3D', icon: 'spark',
      duty: 'Makes graphics, 3D and interactive work.',
      roles: ['Designer', '3D artist', 'Technical artist', 'Team lead'],
      topics: ['rt3d', 'xr', 'genai', 'vp', 'games', 'mocap'] },
    { id: 'live', name: 'Live Events', full: 'Live Events', icon: 'stage',
      duty: 'Plans and runs shows, launches and exhibitions.',
      roles: ['Event producer', 'Stage manager', 'Technical crew'],
      topics: ['live', 'events', 'audio', 'music'] },
    { id: 'brand', name: 'Marketing', full: 'Marketing', icon: 'megaphone',
      duty: 'Grows our brand and brings in audiences.',
      roles: ['Marketing lead', 'Campaign manager', 'Social media executive'],
      topics: ['marketing', 'social', 'events', 'content'] },
    { id: 'sales', name: 'Sales', full: 'Sales', icon: 'handshake',
      duty: 'Finds new business and looks after accounts.',
      roles: ['Sales manager', 'Account executive'],
      topics: ['business', 'marketing', 'strategy', 'events'] },
    { id: 'it', name: 'IT', full: 'Information Technology', icon: 'server',
      duty: 'Keeps our systems, cloud and data safe and running.',
      roles: ['Systems engineer', 'Security analyst', 'Data analyst'],
      topics: ['cloud', 'cyber', 'data', 'agents'] },
    { id: 'people', name: 'People', full: 'People and Learning', icon: 'people',
      duty: 'Hires, trains and supports our teams.',
      roles: ['People partner', 'Learning lead'],
      topics: ['hr', 'learning', 'agents'] },
    { id: 'money', name: 'Finance', full: 'Finance', icon: 'coins',
      duty: 'Looks after budgets, buying and reports.',
      roles: ['Finance manager', 'Accountant'],
      topics: ['finance', 'data', 'agents'] }
  ];

  /* ---------- Goals, outcomes and what stays (used for scoring) ---------- */
  var GOALS = [
    { id: 'g1', label: 'Reach new audiences',         topics: ['xr', 'games', 'social', 'audio', 'music', 'marketing'] },
    { id: 'g2', label: 'Win more business',           topics: ['business', 'marketing', 'events', 'finance'] },
    { id: 'g3', label: 'Tell better stories',         topics: ['content', 'film', 'broadcast', 'vp', 'live'] },
    { id: 'g4', label: 'Work faster with new tools',  topics: ['genai', 'agents', 'rt3d', 'mocap', 'cloud', 'cyber', 'data'] },
    { id: 'g5', label: 'Teach each other what we learn', topics: ['learning', 'hr', 'strategy'] }
  ];
  var GAINS = [
    { id: 'o1', label: 'A skill we can use in 3 months', pts: 30 },
    { id: 'o2', label: 'A tool or vendor to trial',      pts: 25 },
    { id: 'o3', label: 'New client or job leads',        pts: 35 },
    { id: 'o4', label: 'A cost we can cut',              pts: 35 },
    { id: 'o5', label: 'A show or content idea',         pts: 25 },
    { id: 'o6', label: 'A benchmark against others',     pts: 15 }
  ];
  var STAYS = [
    { id: 's1', label: 'Team training session', todo: 'run a team training session', pts: 30 },
    { id: 's2', label: 'Written playbook', todo: 'write a playbook',      pts: 30 },
    { id: 's3', label: 'Pilot project', todo: 'start a pilot project',         pts: 40 },
    { id: 's4', label: 'Partner or vendor link', todo: 'keep a partner or vendor link', pts: 25 },
    { id: 's5', label: 'Content we publish', todo: 'publish content from the trip',    pts: 20 }
  ];

  /* ---------- Rates. S$ unless stated. ---------- */
  /* per = daily allowance in S$. draft = an estimate, shown as one until HR sets it. */
  var COUNTRY = {
    'Singapore':     { region: 'Singapore', cur: 'SGD', per: 0,   loc: 20, long: false, home: true },
    'China':         { region: 'China',     cur: 'CNY', per: 90,  loc: 10, long: false, draft: true },
    'Hong Kong':     { region: 'Asia',      cur: 'HKD', per: 130, loc: 10, long: false, draft: true },
    'Taiwan':        { region: 'Asia',      cur: 'TWD', per: 100, loc: 10, long: false, draft: true },
    'Japan':         { region: 'Asia',      cur: 'JPY', per: 130, loc: 15, long: false, draft: true },
    'South Korea':   { region: 'Asia',      cur: 'KRW', per: 120, loc: 12, long: false, draft: true },
    'Thailand':      { region: 'Asia',      cur: 'THB', per: 90,  loc: 10, long: false, draft: true },
    'Malaysia':      { region: 'Asia',      cur: 'MYR', per: 80,  loc: 10, long: false, draft: true },
    'Indonesia':     { region: 'Asia',      cur: 'IDR', per: 80,  loc: 10, long: false, draft: true },
    'Vietnam':       { region: 'Asia',      cur: 'VND', per: 80,  loc: 10, long: false, draft: true },
    'Philippines':   { region: 'Asia',      cur: 'PHP', per: 80,  loc: 10, long: false, draft: true },
    'India':         { region: 'Asia',      cur: 'INR', per: 90,  loc: 12, long: false, draft: true },
    'Australia':     { region: 'Asia',      cur: 'AUD', per: 150, loc: 20, long: false, draft: true },
    'United Arab Emirates': { region: 'Asia', cur: 'AED', per: 140, loc: 20, long: false, draft: true },
    'United Kingdom': { region: 'Europe',   cur: 'GBP', per: 150, loc: 20, long: true, draft: true },
    'Netherlands':   { region: 'Europe',    cur: 'EUR', per: 130, loc: 20, long: true, draft: true },
    'Belgium':       { region: 'Europe',    cur: 'EUR', per: 130, loc: 20, long: true, draft: true },
    'Germany':       { region: 'Europe',    cur: 'EUR', per: 130, loc: 20, long: true, draft: true },
    'France':        { region: 'Europe',    cur: 'EUR', per: 130, loc: 20, long: true, draft: true },
    'Spain':         { region: 'Europe',    cur: 'EUR', per: 130, loc: 20, long: true, draft: true },
    'Italy':         { region: 'Europe',    cur: 'EUR', per: 130, loc: 20, long: true, draft: true },
    'United States': { region: 'US',        cur: 'USD', per: 150, loc: 30, long: true, draft: true },
    'Other':         { region: 'Asia',      cur: 'USD', per: 130, loc: 20, long: true, draft: true }
  };

  var SC = 'https://www.flyscoot.com/flights';
  /* fl = full-service economy return, hotel = 3-star per night with tax, air = airport to hotel, both ways.
     b = where the figure comes from: est (estimate), or sheet and trip in a company's own setup. */
  var CITY = {
    'Singapore':   { country: 'Singapore',      iata: 'SIN', img: 'singapore-bay' },
    'Shanghai':    { country: 'China',          iata: 'PVG', img: 'shanghai-bund', fl: 750,  b: 'est', hotel: 110, hb: 'est', air: 70,  ab: 'est' },
    'Hangzhou':    { country: 'China',          iata: 'HGH', img: 'hangzhou',      hotel: 120, hb: 'est', air: 70,  ab: 'est',
                     lcc: { lo: 331, hi: 411, url: SC + '/en-sg/flights-from-singapore-to-hangzhou' },
                     alt: { label: 'Singapore Airlines to Shanghai, then train', s: 750, b: 'est', to: 'PVG', train: 'tr1' } },
    'Beijing':     { country: 'China',          iata: 'PEK', img: 'beijing',       fl: 750,  b: 'est', hotel: 140, hb: 'est', air: 80,  ab: 'est' },
    'Shenzhen':    { country: 'China',          iata: 'SZX',     fl: 550,  b: 'est', hotel: 130, hb: 'est', air: 70,  ab: 'est' },
    'Guangzhou':   { country: 'China',          iata: 'CAN', img: 'guangzhou',     fl: 600,  b: 'est', hotel: 110, hb: 'est', air: 60,  ab: 'est',
                     lcc: { lo: 335, hi: 376, url: SC + '/en/flights-from-singapore-to-guangzhou' } },
    'Hong Kong':   { country: 'Hong Kong',      iata: 'HKG', img: 'hongkong',      fl: 550,  b: 'est', hotel: 230, hb: 'est', air: 70,  ab: 'est',
                     lcc: { lo: 383, hi: 418, url: SC + '/en-sg/flights-from-singapore-to-hong-kong' } },
    'Taipei':      { country: 'Taiwan',         iata: 'TPE', img: 'taipei',        fl: 650,  b: 'est', hotel: 160, hb: 'est', air: 60,  ab: 'est',
                     lcc: { lo: 263, hi: 288, url: SC + '/en/flights-from-singapore-to-taipei' } },
    'Tokyo':       { country: 'Japan',          iata: 'TYO', img: 'tokyo-tower',   fl: 950,  b: 'est', hotel: 200, hb: 'est', air: 90,  ab: 'est',
                     lcc: { lo: 542, hi: 621, url: SC + '/en-sg/flights-from-singapore-to-tokyo' } },
    'Osaka':       { country: 'Japan',          iata: 'KIX',   fl: 900,  b: 'est', hotel: 180, hb: 'est', air: 80,  ab: 'est' },
    'Seoul':       { country: 'South Korea',    iata: 'ICN', img: 'seoul',         fl: 850,  b: 'est', hotel: 170, hb: 'est', air: 60,  ab: 'est' },
    'Busan':       { country: 'South Korea',    iata: 'PUS',         fl: 800,  b: 'est', hotel: 150, hb: 'est', air: 50,  ab: 'est' },
    'Bangkok':     { country: 'Thailand',       iata: 'BKK', img: 'bangkok',       fl: 420,  b: 'est', hotel: 130, hb: 'est', air: 60,  ab: 'est',
                     lcc: { lo: 235, hi: 235, url: SC + '//en/flights-from-singapore-to-bangkok' } },
    'Kuala Lumpur': { country: 'Malaysia',      iata: 'KUL', img: 'kualalumpur',   fl: 220,  b: 'est', hotel: 130, hb: 'est', air: 60,  ab: 'est' },
    'Jakarta':     { country: 'Indonesia',      iata: 'CGK',   fl: 320,  b: 'est', hotel: 110, hb: 'est', air: 60,  ab: 'est' },
    'Sydney':      { country: 'Australia',      iata: 'SYD', img: 'sydney',        fl: 900,  b: 'est', hotel: 240, hb: 'est', air: 100, ab: 'est' },
    'Melbourne':   { country: 'Australia',      iata: 'MEL',        fl: 900,  b: 'est', hotel: 220, hb: 'est', air: 90,  ab: 'est' },
    'Dubai':       { country: 'United Arab Emirates', iata: 'DXB',   fl: 1000, b: 'est', hotel: 220, hb: 'est', air: 80,  ab: 'est' },
    'London':      { country: 'United Kingdom', iata: 'LON', img: 'london',        fl: 1500, b: 'est', hotel: 240, hb: 'est', air: 220, ab: 'est' },
    'Amsterdam':   { country: 'Netherlands',    iata: 'AMS', img: 'amsterdam-canal', fl: 1450, b: 'est', hotel: 230, hb: 'est', air: 160, ab: 'est' },
    'Rotterdam':   { country: 'Netherlands',    iata: 'AMS', img: 'rotterdam',     fl: 1450, b: 'est', hotel: 160, hb: 'est', air: 30,  ab: 'est' },
    'Brussels':    { country: 'Belgium',        iata: 'BRU', img: 'brussels',      fl: 1550, b: 'est', hotel: 170, hb: 'est', air: 140, ab: 'est' },
    'Berlin':      { country: 'Germany',        iata: 'BER',      fl: 1600, b: 'est', hotel: 200, hb: 'est', air: 120, ab: 'est' },
    'Cologne':     { country: 'Germany',        iata: 'CGN',      fl: 1600, b: 'est', hotel: 220, hb: 'est', air: 120, ab: 'est' },
    'Paris':       { country: 'France',         iata: 'PAR',      fl: 1600, b: 'est', hotel: 260, hb: 'est', air: 150, ab: 'est' },
    'Cannes':      { country: 'France',         iata: 'NCE',      fl: 1700, b: 'est', hotel: 320, hb: 'est', air: 150, ab: 'est' },
    'Barcelona':   { country: 'Spain',          iata: 'BCN',      fl: 1600, b: 'est', hotel: 230, hb: 'est', air: 100, ab: 'est' },
    'Las Vegas':   { country: 'United States',  iata: 'LAS', img: 'lasvegas',      fl: 1800, b: 'est', hotel: 300, hb: 'est', air: 65,  ab: 'est' },
    'Long Beach':  { country: 'United States',  iata: 'LAX', img: 'longbeach',     fl: 1550, b: 'est', hotel: 290, hb: 'est', air: 190, ab: 'est' },
    'Los Angeles': { country: 'United States',  iata: 'LAX',     fl: 1500, b: 'est', hotel: 320, hb: 'est', air: 180, ab: 'est' },
    'San Jose':    { country: 'United States',  iata: 'SFO', img: 'sanjose',       fl: 1550, b: 'est', hotel: 320, hb: 'est', air: 260, ab: 'est' },
    'San Francisco': { country: 'United States', iata: 'SFO',      fl: 1500, b: 'est', hotel: 340, hb: 'est', air: 160, ab: 'est' },
    'Chicago':     { country: 'United States',  iata: 'CHI', img: 'chicago',       fl: 1850, b: 'est', hotel: 220, hb: 'est', air: 160, ab: 'est' },
    'New York':    { country: 'United States',  iata: 'NYC',       fl: 1900, b: 'est', hotel: 380, hb: 'est', air: 180, ab: 'est' },
    'Austin':      { country: 'United States',  iata: 'AUS', img: 'austin',        fl: 1950, b: 'est', hotel: 580, hb: 'est', air: 90,  ab: 'est' }
  };
  /* used when a city is not in the list above */
  var REGION_FALLBACK = {
    'Singapore': {}, 'China': { fl: 700, hotel: 130, air: 80 }, 'Asia': { fl: 750, hotel: 180, air: 80 },
    'Europe': { fl: 1600, hotel: 230, air: 150 }, 'US': { fl: 1900, hotel: 320, air: 170 }
  };

  /* ---------- Events checked on 24 December 2026 ----------
     d = days attended. st: ok (dates published) | exp (expected from past years) | chk (listings differ)
     every = 1 yearly, 2 every two years. tk = ticket choices. */
  var EVENTS = [
    { id: 'nab', name: 'NAB Show', city: 'Las Vegas', venue: 'Las Vegas Convention Center', from: '2027-04-03', to: '2027-04-07', a: '2027-04-04', d: 4, st: 'ok', cat: 'broadcast',
      topics: ['broadcast', 'film', 'vp', 'genai', 'audio'], img: 'nab-floor',
      line: 'Trade show for broadcast, streaming and content creation.',
      covers: ['Cameras and live production', 'AI tools for video teams', 'Virtual production stages', 'Audio and radio gear'],
      gains: ['Compare cameras, LED walls and edit tools side by side', 'Shortlist vendors before our next gear refresh', 'See how other broadcasters use AI in daily work'],
      url: 'https://www.nabshow.com/las-vegas/plan-your-show/', note: 'Exhibits run 4 to 7 April.',
      deal: { text: 'Early bird saves US$200 or more', until: '2027-01-31' },
      tk: [ { id: 't1', label: 'Show floor pass', p: 100, cur: 'USD', lo: 100, hi: 100, b: 'web', src: 'Luminik listing', url: 'https://www.luminik.io/events/nab-show-las-vegas-5b0c85f590c4/' },
            { id: 't2', label: 'Full pass', p: 799, cur: 'USD', lo: 799, hi: 799, b: 'web', src: 'Luminik listing', url: 'https://www.luminik.io/events/nab-show-las-vegas-5b0c85f590c4/' } ] },

    { id: 'ems', name: 'Experiential Marketing Summit', city: 'Las Vegas', venue: 'MGM Grand', from: '2027-04-27', to: '2027-04-29', d: 3, st: 'ok', cat: 'market',
      topics: ['events', 'marketing', 'live', 'business'], img: 'lasvegas',
      line: 'Conference on brand events and live experiences.',
      covers: ['Brand activations and case studies', 'Event design and staging', 'Measuring event results', 'Sponsorship and partnerships'],
      gains: ['Bring back formats we can pitch to clients', 'Learn how others prove event results', 'Meet agencies and suppliers we could work with'],
      url: 'https://www.eventmarketer.com/event/experiential-marketing-summit-2027',
      deal: { text: 'US$1,700 rate ends soon', until: '2026-12-31' },
      tk: [ { id: 't1', label: '3-day pass', p: 2300, cur: 'USD', lo: 1700, hi: 2300, b: 'web', src: 'Event Marketer', url: 'https://www.eventmarketer.com/event/experiential-marketing-summit-2027',
              tiers: [['2026-12-31', 1700], ['2027-02-12', 1925], ['2027-03-19', 2075], [null, 2300]] } ] },

    { id: 'imdex', name: 'IMDEX Asia', city: 'Singapore', venue: 'Changi Exhibition Centre', from: '2027-05-04', to: '2027-05-06', d: 3, st: 'chk', every: 2, cat: 'defence',
      topics: ['defence', 'content', 'business'], img: 'changi-naval',
      line: 'Naval and maritime defence exhibition.',
      covers: ['Warship displays', 'Maritime defence technology', 'Visiting navies and delegations', 'Industry briefings'],
      gains: ['Gather stories and footage close to home', 'Meet defence communicators from the region', 'Spot new naval tech worth explaining'],
      url: 'https://www.imdexasia.com/', note: 'Listings differ: 4 to 6 May or 5 to 7 May. Check the organiser before you book.',
      also: [{ t: 'SGInnovate listing', u: 'https://sginnovate.com/event/imdex-asia-2027' }] },

    { id: 'hrtech', name: 'HR Tech Asia', city: 'Singapore', venue: 'Suntec Singapore', from: '2027-05-10', to: '2027-05-13', a: '2027-05-11', d: 2, st: 'ok', cat: 'people',
      topics: ['hr', 'learning', 'agents', 'data'], img: 'singapore-bay',
      line: 'Conference and expo on HR, talent and work technology.',
      covers: ['AI in HR', 'Hiring and talent tools', 'Skills and learning', 'Employee experience'],
      gains: ['Compare HR tools without leaving Singapore', 'See how others build AI skills across teams', 'Benchmark our learning plans'],
      url: 'https://hrmasia.com/events/', note: 'Main days are 11 and 12 May.',
      tk: [ { id: 't0', label: 'Conference pass', p: null },
            { id: 't1', label: 'Expo visit, free in 2026', p: 0, cur: 'SGD', lo: 0, hi: 0, b: 'web', src: 'HRM Asia', url: 'https://hrmasia.com/events/' } ] },

    { id: 'bcasia', name: 'BroadcastAsia', city: 'Singapore', venue: 'Singapore EXPO', from: '2027-05-26', to: '2027-05-28', d: 3, st: 'ok', cat: 'broadcast',
      topics: ['broadcast', 'audio', 'vp', 'cloud'], img: 'studio',
      line: 'Broadcast and media tech show, part of Asia Tech x Singapore.',
      covers: ['Studio and live production', 'Streaming platforms', 'Audio gear', 'Cloud and AI for media'],
      gains: ['See new gear without a flight', 'Send more of the crew for less', 'Meet regional suppliers face to face'],
      url: 'https://asiatechxsg.com/broadcastasia' },

    { id: 'plsgz', name: 'Prolight + Sound Guangzhou', city: 'Guangzhou', venue: 'Canton Fair Complex', from: '2027-05-27', to: '2027-05-30', d: 3, st: 'ok', cat: 'live',
      topics: ['live', 'audio', 'music', 'events'], img: 'concert',
      line: 'Stage lighting, sound and event technology fair.',
      covers: ['Stage lighting', 'Pro audio', 'LED screens and stage design', 'Show control systems'],
      gains: ['Compare stage gear direct from makers', 'Find lower-cost options for our shows', 'Bring back staging ideas for new productions'],
      url: 'https://prolight-sound-guangzhou.hk.messefrankfurt.com/' },

    { id: 'aweusa', name: 'AWE USA', city: 'Long Beach', venue: 'Long Beach Convention Center', from: '2027-06-14', to: '2027-06-17', d: 4, st: 'ok', cat: 'xr',
      topics: ['xr', 'rt3d', 'genai', 'mocap', 'games'], img: 'longbeach',
      line: 'Conference and expo on AR, VR and smart glasses.',
      covers: ['AR, VR and smart glasses', 'XR for training and work', 'AI for 3D content', 'Tracking and haptics'],
      gains: ['Try headsets and capture tools before we buy', 'Bring back training and storytelling formats', 'Meet XR studios and tool makers'],
      url: 'https://www.awexr.com/usa-2027',
      deal: { text: 'US$595, listed at US$1,495', until: null },
      tk: [ { id: 't1', label: 'General pass', p: 595, cur: 'USD', lo: 595, hi: 1495, b: 'web', src: 'AWE ticket page', url: 'https://events.awexr.com/usa-2027/begin' } ] },

    { id: 'unreal', name: 'Unreal Fest', city: 'Chicago', venue: 'To be announced', from: '2027-06-15', to: '2027-06-17', d: 3, st: 'exp', cat: 'film',
      topics: ['rt3d', 'vp', 'film', 'games', 'mocap'], img: 'virtual-production',
      line: 'Conference for people who build with Unreal Engine.',
      covers: ['Virtual production', 'Real-time animation', 'Motion capture workflows', 'Hands-on training'],
      gains: ['Train directly with engine experts', 'Fix problems our stage team already has', 'Bring back templates the crew can reuse'],
      url: 'https://www.google.com/search?q=Unreal+Fest+2027+dates+venue', note: 'No 2027 dates yet. This follows the 2026 show: Chicago, 16 to 18 June.' },

    { id: 'techexna', name: 'TechEx North America', city: 'San Jose', venue: 'San Jose', from: '2027-06-16', to: '2027-06-17', d: 2, st: 'ok', cat: 'ai',
      topics: ['genai', 'agents', 'cloud', 'cyber', 'data'], img: 'sanjose',
      line: 'Enterprise tech show: AI, cloud, cyber and automation.',
      covers: ['AI and big data', 'Cloud and cybersecurity', 'Data centres', 'Automation at work'],
      gains: ['See which AI tools other companies really use', 'Compare cloud and security vendors', 'Bring back two or three workflows to test'],
      url: 'https://techexevent.com/northamerica' },

    { id: 'itw', name: 'Immersive Tech Week', city: 'Rotterdam', venue: 'Rotterdam', from: '2027-06-22', to: '2027-06-24', d: 3, st: 'exp', cat: 'xr',
      topics: ['xr', 'rt3d', 'content', 'events'], img: 'rotterdam',
      line: 'European gathering on immersive technology.',
      covers: ['Immersive storytelling', 'XR for culture and training', 'Creator showcases', 'Start-up pitches'],
      gains: ['See immersive shows aimed at the public', 'Meet European XR creators', 'Bring back formats for exhibitions and roadshows'],
      url: 'https://www.immersivetechweek.co/ticketing', note: 'No 2027 dates yet. This follows the 2026 show: 23 to 25 June.',
      train: [ { id: 'tr1', label: 'Schiphol to Rotterdam, return', s: 60, b: 'est', url: 'https://www.ns.nl/en' } ],
      tk: [ { id: 't1', label: '3-day pass with 21% VAT', p: 361.79, cur: 'EUR', lo: 361.79, hi: 361.79, b: 'web', src: 'Immersive Tech Week', url: 'https://www.immersivetechweek.co/ticketing' } ] },

    { id: 'aweasia', name: 'AWE Asia', city: 'Shanghai', venue: 'Shanghai', from: '2027-07-14', to: '2027-07-16', d: 3, st: 'ok', cat: 'xr',
      topics: ['xr', 'rt3d', 'genai', 'games'], img: 'shanghai-dusk',
      line: 'Asia edition of AWE, for AR, VR and spatial computing.',
      covers: ['AR, VR and smart glasses', 'AI for 3D content', 'XR for training and work', 'Asian hardware makers'],
      gains: ['Same subject as AWE USA for about half the cost', 'Meet Asian headset and capture makers', 'Bring back tools we can trial in our studio'],
      url: 'https://www.aweasia.com/' },

    { id: 'waic', name: 'World AI Conference', city: 'Shanghai', venue: 'Shanghai Expo area', from: '2027-07-16', to: '2027-07-19', d: 3, st: 'exp', cat: 'ai',
      topics: ['genai', 'agents', 'data', 'strategy'], img: 'shanghai-night',
      line: 'Shanghai conference and expo on artificial intelligence.',
      covers: ['Large AI models', 'Robots and devices', 'AI policy forums', 'Company case studies'],
      gains: ['See Chinese AI tools early', 'Understand where AI rules are heading', 'Pair it with AWE Asia in the same week'],
      url: 'https://english.shanghai.gov.cn/en-Events/20260624/9cc202d708504b56ba32f70fbd61ef79.html', note: 'No 2027 dates yet. The 2026 show ran 17 to 20 July.' },

    { id: 'chinajoy', name: 'ChinaJoy', city: 'Shanghai', venue: 'Shanghai New International Expo Centre', from: '2027-07-30', to: '2027-08-02', d: 3, st: 'exp', cat: 'xr',
      topics: ['games', 'rt3d', 'content', 'social'], img: 'chinajoy',
      line: 'Digital entertainment expo covering games, IP and fan culture.',
      covers: ['Games and esports', 'Business hall', 'Animation and IP', 'Fan events and stages'],
      gains: ['See how game brands hold a young audience', 'Study booth and stage design at scale', 'Meet animation and IP partners'],
      url: 'https://www.jufair.com/information/248007.html', note: 'Dates come from a listing site. Confirm with the organiser.' },

    { id: 'radiodays', name: 'Radiodays Asia', city: 'Taipei', venue: 'Taipei', from: '2027-08-31', to: '2027-09-02', d: 3, st: 'ok', cat: 'broadcast',
      topics: ['audio', 'content', 'social', 'marketing', 'music'], img: 'taipei',
      line: 'Conference for radio, podcast and audio teams in Asia.',
      covers: ['Radio and podcast trends', 'Growing younger audiences', 'AI in audio', 'Selling digital audio'],
      gains: ['Learn what keeps young listeners tuned in', 'Bring back show and podcast ideas', 'Compare ad models with other stations'],
      url: 'https://www.cantonfair.net/event/37649-radiodays-asia', note: 'Dates come from a listing site. Confirm with the organiser.' },

    { id: 'ibc', name: 'IBC', city: 'Amsterdam', venue: 'RAI Amsterdam', from: '2027-09-10', to: '2027-09-13', d: 4, st: 'ok', cat: 'broadcast',
      topics: ['broadcast', 'film', 'vp', 'genai', 'cloud'], img: 'amsterdam-canal',
      line: 'Media and broadcast technology show, in its 60th year.',
      covers: ['Production and post tools', 'Streaming and delivery', 'AI in media', 'Accelerator projects'],
      gains: ['Compare European broadcast vendors', 'See working AI pipelines for media', 'An option if NAB dates do not suit'],
      url: 'https://show.ibc.org', also: [{ t: 'I amsterdam listing', u: 'https://www.iamsterdam.com/en/business/calendar/events/all/international-broadcasting-conference-2027' }],
      tk: [ { id: 't1', label: 'Visitor pass', p: 145, cur: 'EUR', lo: 145, hi: 145, b: 'web', src: 'IBC', url: 'https://show.ibc.org' },
            { id: 't2', label: 'Top conference pass', p: 1599, cur: 'EUR', lo: 145, hi: 1599, b: 'web', src: 'IBC', url: 'https://show.ibc.org' } ] },

    { id: 'tgs', name: 'Tokyo Game Show', city: 'Tokyo', venue: 'Makuhari Messe, Chiba', from: '2027-09-16', to: '2027-09-20', d: 3, st: 'ok', cat: 'xr',
      topics: ['games', 'rt3d', 'content', 'xr'], img: 'makuhari',
      line: 'Games expo with two business days and three public days.',
      covers: ['New games and hardware', 'Business meeting days', 'Indie games', 'Stage and creator events'],
      gains: ['See new interactive formats first-hand', 'Meet studios on the business days', 'Study how launches are staged'],
      url: 'https://tgs.cesa.or.jp/2026/en', note: 'Business days are 16 and 17 September.',
      tk: [ { id: 't0', label: 'Business day pass', p: null },
            { id: 't1', label: 'Public day ticket, 2026 price', p: 3000, cur: 'JPY', lo: 3000, hi: 3000, b: 'web', src: 'Tokyo Game Show', url: 'https://tgs.cesa.or.jp/2026/en' } ] },

    { id: 'apsara', name: 'Apsara Conference', city: 'Hangzhou', venue: 'Hangzhou International Expo Center', from: '2027-09-21', to: '2027-09-23', d: 3, st: 'exp', cat: 'ai',
      topics: ['cloud', 'genai', 'agents', 'data'], img: 'hangzhou',
      line: 'Alibaba Cloud’s yearly conference on cloud and AI.',
      covers: ['Cloud and AI launches', 'Open AI models', 'Data centre technology', 'Developer sessions'],
      gains: ['Compare cloud options and prices', 'See AI models we could run ourselves', 'Meet engineers behind the tools'],
      url: 'https://www.alibabacloud.com/en/apsara-conference/2026-guide', note: 'No 2027 dates yet. The 2026 show ran 22 to 24 September.',
      train: [ { id: 'tr1', label: 'Shanghai to Hangzhou high-speed train, return', s: 35, b: 'est', opt: true, url: 'https://www.google.com/search?q=Shanghai+to+Hangzhou+high+speed+train+price' } ] },

    { id: 'twsg', name: 'Tech Week Singapore', city: 'Singapore', venue: 'Marina Bay Sands', from: '2027-10-13', to: '2027-10-14', d: 2, st: 'ok', cat: 'ai',
      topics: ['cloud', 'cyber', 'data', 'agents', 'genai'], img: 'singapore-dusk',
      line: 'Cloud, cyber, data centre and AI shows under one roof.',
      covers: ['Cloud and AI infrastructure', 'Cyber security', 'Big data and AI', 'Data centres'],
      gains: ['Meet most cloud vendors in one day', 'Send a bigger team at low cost', 'Compare security tools side by side'],
      url: 'https://www.singaporetechnologyweek.com/',
      tk: [ { id: 't1', label: 'Conference pass', p: 199, cur: 'SGD', lo: 99, hi: 199, b: 'web', src: 'Tech Week Singapore', url: 'https://www.singaporetechnologyweek.com/' },
            { id: 't2', label: 'Early pass', p: 99, cur: 'SGD', lo: 99, hi: 199, b: 'web', src: 'Tech Week Singapore', url: 'https://www.singaporetechnologyweek.com/' } ] },

    { id: 'techexeu', name: 'TechEx Europe', city: 'Amsterdam', venue: 'RAI Amsterdam', from: '2027-10-19', to: '2027-10-20', d: 2, st: 'ok', cat: 'ai',
      topics: ['genai', 'agents', 'cyber', 'cloud', 'data'], img: 'amsterdam-dusk',
      line: 'European edition of the TechEx enterprise tech show.',
      covers: ['AI and big data', 'Cybersecurity', 'Cloud and data centres', 'Digital transformation'],
      gains: ['See enterprise AI under European rules', 'Compare vendors not active in Asia', 'Bring back workflows to test'],
      url: 'https://techexevent.com/event-information' },

    { id: 'gcasia', name: 'gamescom asia x Thailand Game Show', city: 'Bangkok', venue: 'Queen Sirikit National Convention Center', from: '2027-10-21', to: '2027-10-24', d: 3, st: 'ok', cat: 'xr',
      topics: ['games', 'rt3d', 'content', 'business'], img: 'bangkok',
      line: 'Southeast Asian games show with a trade area.',
      covers: ['Trade and business area', 'Developer talks', 'Public games hall', 'Regional studios'],
      gains: ['Lowest-cost games event in the region', 'Meet Southeast Asian studios', 'Find partners for interactive projects'],
      url: 'https://www.gamespress.com/gamescom-asia-x-Thailand-Game-Show-2026-The-Most-International-Edition',
      tk: [ { id: 't1', label: 'Trade pass, 2025 price', p: 295, cur: 'USD', lo: 295, hi: 295, b: 'web', src: 'Games Press', url: 'https://www.gamespress.com/gamescom-asia-x-Thailand-Game-Show-2026-The-Most-International-Edition' } ] },

    { id: 'sff', name: 'Singapore FinTech Festival', city: 'Singapore', venue: 'Singapore EXPO', from: '2027-11-10', to: '2027-11-12', d: 3, st: 'ok', cat: 'people',
      topics: ['finance', 'data', 'agents', 'business'], img: 'singapore-expo',
      line: 'Finance and technology festival in Singapore.',
      covers: ['Payments and digital money', 'AI in finance', 'Rules and risk', 'Start-up showcase'],
      gains: ['See finance automation we could adopt', 'Hear directly from regulators', 'Meet possible sponsors and partners'],
      url: 'https://www.fintechfestival.sg/',
      deal: { text: 'Super early bird S$499', until: '2027-01-15' },
      tk: [ { id: 't1', label: 'Delegate pass, super early bird', p: 499, cur: 'SGD', lo: 385, hi: 499, b: 'web', until: '2027-01-15', src: 'Singapore FinTech Festival', url: 'https://www.fintechfestival.sg/' } ] },

    { id: 'unitedxr', name: 'UnitedXR Europe', city: 'Brussels', venue: 'Brussels', from: '2027-11-30', to: '2027-12-02', d: 3, st: 'exp', cat: 'xr',
      topics: ['xr', 'rt3d', 'games', 'content'], img: 'brussels',
      line: 'European XR conference and expo.',
      covers: ['XR for business and training', 'Art and storytelling in XR', 'New headsets', 'Developer sessions'],
      gains: ['See public-sector XR projects', 'Meet European studios and funders', 'Bring back training formats'],
      url: 'https://unitedxr.eu/about-us', note: 'The organiser shows two dates. Its ticket page says 30 November to 2 December, its home page says 7 to 9 December. Check before you book.' },

    { id: 'siga', name: 'SIGGRAPH Asia', city: 'Tokyo', venue: 'Tokyo International Forum', from: '2027-11-30', to: '2027-12-03', d: 4, st: 'ok', cat: 'film',
      topics: ['rt3d', 'film', 'genai', 'mocap', 'vp'], img: 'tokyo-forum',
      line: 'Conference on computer graphics and interactive techniques.',
      covers: ['Animation and VFX', 'Generative AI for images', 'Real-time graphics', 'Research demos'],
      gains: ['See production tools a year or two early', 'Meet studios and researchers in Asia', 'Bring back techniques for our 3D team'],
      url: 'https://asia.siggraph.org/2026/about-the-event/siggraph-asia-2027/' },

    { id: 'techexgl', name: 'TechEx Global', city: 'London', venue: 'London', from: '2027-02-03', to: '2027-02-04', d: 2, st: 'ok', cat: 'ai',
      topics: ['genai', 'agents', 'cloud', 'cyber', 'data'], img: 'london',
      line: 'London edition of the TechEx enterprise tech show.',
      covers: ['AI and big data', 'Cybersecurity and cloud', 'Digital transformation', 'Data centres'],
      gains: ['See which AI tools other companies really use', 'Compare security and cloud vendors', 'Bring back workflows to test'],
      url: 'https://techexevent.com/event-information' },

    { id: 'airshow', name: 'Singapore Airshow', city: 'Singapore', venue: 'Changi Exhibition Centre', from: '2028-02-15', to: '2028-02-18', all: ['2028-02-15', '2028-02-20'], d: 2, st: 'ok', every: 2, cat: 'defence',
      topics: ['defence', 'content', 'events', 'business'], img: 'airshow',
      line: 'Aerospace and defence show held every two years.',
      covers: ['Aircraft and flying displays', 'Defence industry halls', 'Trade delegations', 'Media days'],
      gains: ['Capture footage and stories in one place', 'Meet defence and aerospace companies', 'Study large-scale event staging'],
      url: 'https://www.singaporeairshow.com', note: 'Trade days only. Public days are 19 and 20 February.',
      tk: [ { id: 't1', label: 'Trade day pass, from', p: 50, cur: 'SGD', lo: 50, hi: 50, b: 'web', src: 'Third-party listing', url: 'https://www.singaporeairshow.com' } ] },

    { id: 'filmart', name: 'Hong Kong FILMART', city: 'Hong Kong', venue: 'Hong Kong Convention and Exhibition Centre', from: '2028-03-14', to: '2028-03-17', d: 3, st: 'exp', cat: 'film',
      topics: ['content', 'film', 'business', 'marketing'], img: 'hongkong',
      line: 'Film and TV content market.',
      covers: ['Buying and selling content', 'Co-production meetings', 'Streaming and formats', 'Animation and digital content'],
      gains: ['Find co-production and licensing partners', 'See which formats sell in Asia', 'Pitch our projects to buyers'],
      url: 'https://hkfilmart.hktdc.com', note: 'No 2028 dates yet. The 2026 market ran 17 to 20 March.' },

    { id: 'sxsw', name: 'SXSW', city: 'Austin', venue: 'Austin', from: '2027-03-15', to: '2027-03-21', d: 5, st: 'ok', cat: 'market',
      topics: ['content', 'marketing', 'film', 'music', 'strategy', 'genai'], img: 'austin',
      line: 'Conference and festivals on tech, film, music and culture.',
      covers: ['Tech and culture talks', 'Film and TV premieres', 'Music showcases', 'Brand experiences'],
      gains: ['Spot audience trends early', 'Study brand houses and activations', 'Bring back formats for new shows'],
      url: 'https://www.sxsw.com/', note: 'Hotels cost far more than usual during the festival.' }
  ];

  /* ---------- Things HR can change on the Setup page ---------- */
  var CONFIG = {
    v: 1,
    depts: DEPTS,
    goals: GOALS,
    priority: ['genai', 'content', 'business'],
    weights: { rel: 30, roi: 25, leg: 15, str: 15, goal: 15 },
    fx: { SGD: 1, USD: 1.30, EUR: 1.50, GBP: 1.72, CNY: 0.195, JPY: 0.0081, HKD: 0.165, THB: 0.039, TWD: 0.041, KRW: 0.00098,
          MYR: 0.315, AUD: 0.86, AED: 0.354, INR: 0.015, IDR: 0.00008, VND: 0.00005, PHP: 0.022 },
    per: {}, // allowance per day by country, only where HR has changed it
    to: '',  // where staff send their file: an email address or a link to a shared folder
    rates: {
      changi: 50,          // home to Changi, both ways
      insNear: 40, insLong: 80,
      ticket: 500,         // stand-in when the price is not out yet
      driftFlight: 1.2, driftHotel: 0.8, driftOther: 0.25, // % a month after the quote date
      late: 15,            // % added to flights booked less than 2 months out
      afterEarly: 20,      // % added to a ticket once its early price has ended
      lead: 3,             // months before the event we expect to book
      hour: 50, margin: 20 // used only for the "pays for itself if" lines
    }
  };

  /* ---------- Photo credits. All from Wikimedia Commons. ---------- */
  var PHOTOS = {
    'sky':               { pos: '60% 100%', cap: 'Aircraft after sunset', by: 'Bill Abbott', lic: 'CC BY-SA 2.0', f: 'Boeing 757 climbing after the sunset. Beautiful sky. Stars! (7256174454).jpg', ed: 'sky cleaned, aircraft redrawn' },
    'shanghai-dusk':     { cap: 'Pudong, Shanghai', by: 'King of Hearts', lic: 'CC BY-SA 4.0', f: 'Pudong Shanghai November 2017.jpg' },
    'shanghai-night':    { cap: 'Pudong at night, Shanghai', by: 'King of Hearts', lic: 'CC BY-SA 4.0', f: 'Pudong Shanghai November 2017 HDR panorama.jpg' },
    'shanghai-bund':     { cap: 'Lujiazui from the Bund, Shanghai', by: 'kallerna', lic: 'CC BY-SA 4.0', f: 'Lujiazui from The Bund.jpg' },
    'chinajoy':          { pos: '50% 85%', cap: 'Entrance queue at ChinaJoy 2013', by: 'JuneAugust', lic: 'CC BY-SA 4.0', f: '2013 ChinaJoy Entrance queue.JPG' },
    'tokyo-forum':       { cap: 'Tokyo International Forum', by: 'Basile Morin', lic: 'CC BY-SA 4.0', f: 'Interior of the Tokyo International Forum glass building with roller shades in Japan.jpg' },
    'tokyo-tower':       { cap: 'Tokyo at night', by: 'David Kernan', lic: 'CC BY 4.0', f: 'Tokyo Tower, Minato City.jpg' },
    'makuhari':          { pos: '40% 50%', cap: 'Makuhari Messe, Chiba', by: '掬茶', lic: 'CC BY-SA 3.0', f: 'Makuhari Messe, North hall 2.jpg' },
    'taipei':            { cap: 'Taipei at sunrise', by: 'Chensiyuan, DXR', lic: 'CC BY-SA 4.0', f: '1 taipei sunrise panorama dxr edit pangen 141215 1.jpg' },
    'hongkong':          { cap: 'Hong Kong harbour', by: 'Benh LIEU SONG', lic: 'CC BY-SA 4.0', f: 'Hong Kong Harbour Night 2019-06-11.jpg' },
    'bangkok':           { cap: 'Skytrain, Bangkok', by: 'Diliff', lic: 'CC BY-SA 3.0', f: 'Bangkok skytrain sunset.jpg' },
    'hangzhou':          { pos: '42% 60%', cap: 'Qianjiang Century City, Hangzhou', by: 'DvTor8303', lic: 'CC0', f: 'Qianjiang Century City at night 20260413 (2).jpg' },
    'guangzhou':         { cap: 'Canton Tower, Guangzhou', by: 'Tim Wu', lic: 'CC BY-SA 4.0', f: 'Canton Tower at Night 20230722.jpg' },
    'beijing':           { cap: 'Beijing business district', by: 'N509FZ', lic: 'CC BY-SA 4.0', f: 'Skyline of Beijing CBD from the southeast (20210907074131).jpg' },
    'seoul':             { cap: 'Seoul from N Seoul Tower', by: 'kallerna', lic: 'CC BY-SA 4.0', f: 'N Seoul Tower view 2.jpg' },
    'kualalumpur':       { cap: 'Kuala Lumpur', by: 'James Kerwin', lic: 'CC BY 2.0', f: 'The Twins SE Asia 2019 (49171985716).jpg' },
    'sydney':            { cap: 'Sydney Harbour', by: 'Benh LIEU SONG', lic: 'CC BY-SA 4.0', f: 'Sydney Opera House and Harbour Bridge Dusk (3) 2019-06-21.jpg' },
    'singapore-dusk':    { cap: 'Marina Bay, Singapore', by: 'Basile Morin', lic: 'CC BY-SA 4.0', f: 'Skylines of the Central Business District, Singapore at dusk.jpg' },
    'singapore-bay':     { cap: 'Marina Bay, Singapore', by: 'Benh LIEU SONG', lic: 'CC BY-SA 4.0', f: 'Singapore Marina Bay Dusk 2018-02-27.jpg' },
    'singapore-expo':    { pos: '26% 60%', cap: 'Singapore EXPO', by: 'Choo Yut Shing', lic: 'CC BY 2.0', f: 'Singapore Expo 2023.jpg' },
    'jewel':             { cap: 'Jewel Changi Airport', by: 'Supanut Arunoprayote', lic: 'CC BY 4.0', f: 'Jewel Changi (II).jpg' },
    'changi-naval':      { pos: '50% 55%', cap: 'Changi Naval Base during IMDEX Asia 2011', by: 'Jiv', lic: 'CC BY-SA 3.0', f: 'McCampbell (DDG-85) at Changi Naval Base, Singapore during IMDEX Asia 2011.jpg' },
    'airshow':           { pos: '14% 100%', cap: 'Singapore Airshow 2026', by: 'JohnLim99', lic: 'CC BY-SA 4.0', f: 'Airbus A350-1000 - Singapore Airshow 2026.jpg' },
    'amsterdam-canal':   { cap: 'Keizersgracht, Amsterdam', by: 'Massimo Catarinella', lic: 'CC BY-SA 3.0', f: 'KeizersgrachtReguliersgrachtAmsterdam.jpg' },
    'amsterdam-dusk':    { cap: 'Amsterdam canal at dusk', by: 'Aforaseem', lic: 'CC BY-SA 4.0', f: 'Prinsengracht Amsterdam.jpg' },
    'rotterdam':         { pos: '72% 60%', cap: 'Erasmus Bridge, Rotterdam', by: 'Martin Falbisoner', lic: 'CC BY-SA 4.0', f: 'Erasmusbrug, September 2019.jpg' },
    'brussels':          { cap: 'Grand-Place, Brussels', by: 'Diego Delso', lic: 'CC BY-SA 4.0', f: 'Edificios en la Grand-Place, Bruselas, Bélgica, 2021-12-15, DD 184-186 HDR.jpg' },
    'london':            { cap: 'London from the Shard', by: 'Colin', lic: 'CC BY-SA 4.0', f: 'Tower Bridge from the Shard London Bridge. Evening 2019-09-22.jpg' },
    'lasvegas':          { cap: 'Las Vegas Strip', by: 'King of Hearts', lic: 'CC BY-SA 4.0', f: 'Las Vegas Strip from Resorts World February 2023 HDR 1.jpg' },
    'nab-floor':         { pos: '50% 62%', cap: 'NAB Show floor, 2010', by: 'Pattymooney', lic: 'CC BY-SA 3.0', f: 'NAB Convention Floor Las Vegas 2010.jpg' },
    'longbeach':         { cap: 'Long Beach', by: 'Christophe.Finot', lic: 'CC BY-SA 2.5', f: 'Long Beach 05.jpg' },
    'sanjose':           { cap: 'San Jose', by: 'Ben Loomis', lic: 'CC BY 2.0', f: 'San Jose CA skyline at night 2014.jpg' },
    'austin':            { cap: 'Austin', by: 'ajay_suresh', lic: 'CC BY 4.0', f: 'Downtown Austin Skyline - Lady Bird Lake (54987239041).jpg' },
    'chicago':           { cap: 'Chicago', by: 'Diego Delso', lic: 'CC BY-SA 3.0', f: 'Skyline de Chicago desde el Aquario, Chicago, Illinois, Estados Unidos, 2012-10-20, DD 01.jpg' },
    'virtual-production': { pos: '50% 62%', cap: 'Virtual production booth at BIRTV 2025', by: 'TurnOnTheNight', lic: 'CC BY-SA 4.0', f: 'Virtual Production at BIRTV 2025 20250726120438.jpg' },
    'studio':            { cap: 'A virtual news studio', by: 'Medea7', lic: 'CC BY-SA 4.0', f: 'Virtual Studio of Tagesschau.jpg' },
    'concert':           { cap: 'A concert light show', by: 'veeterzy', lic: 'CC0', f: 'Recording a concert (Unsplash).jpg' }
  };

  /* what a company's own setup can add: its name and logo, trips already taken, and words that must not go into a search or a comment */
  var ORG = { id: '', name: '', full: '', logo: '' }, PAST = {}, WORDS = [];

  root.TS = root.TS || {};
  root.TS.data = { ORG: ORG, PAST: PAST, WORDS: WORDS, CHECKED: CHECKED, CATS: CATS, TOPICS: TOPICS, GAINS: GAINS, STAYS: STAYS, COUNTRY: COUNTRY, CITY: CITY,
    REGION_FALLBACK: REGION_FALLBACK, EVENTS: EVENTS, CONFIG: CONFIG, PHOTOS: PHOTOS };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.TS.data;
})(typeof window !== 'undefined' ? window : globalThis);
