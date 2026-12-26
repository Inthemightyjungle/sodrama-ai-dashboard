/* Travel Scanner: more events, how long each has run, and where it happens on the map.
   since = first year held. sq 1 = checked against the page in su, 0 = general knowledge, shown as "about".
   sz = size, 1 (under 5,000 people) to 4 (100,000 or more). v = venue map. hf = how much hotels rise that week. */
(function (root) {
  'use strict';
  var D = (root.TS && root.TS.data) || (typeof require === 'function' ? require('./data.js') : null);
  var W = 'https://en.wikipedia.org/wiki/';

  /* ---------- cities added ---------- */
  var C = D.CITY;
  C['Orlando'] = { country: 'United States', iata: 'ORL', img: 'orlando', fl: 2050, b: 'est', hotel: 260, hb: 'est', air: 110, ab: 'est' };
  C['Seattle'] = { country: 'United States', iata: 'SEA', fl: 1650, b: 'est', hotel: 270, hb: 'est', air: 130, ab: 'est' };
  C['New Orleans'] = { country: 'United States', iata: 'MSY', img: 'neworleans', fl: 2100, b: 'est', hotel: 230, hb: 'est', air: 110, ab: 'est' };
  C['Anaheim'] = { country: 'United States', iata: 'LAX', img: 'anaheim', fl: 1500, b: 'est', hotel: 260, hb: 'est', air: 190, ab: 'est' };
  C['Lisbon'] = { country: 'Portugal', iata: 'LIS', img: 'lisbon', hotel: 230, hb: 'est', air: 50, ab: 'est' };
  C['Cologne'].iata = 'FRA'; C['Cologne'].fl = 0; C['Cologne'].air = 0; C['Cologne'].img = 'cologne';
  C['Cannes'].air = 230; C['Cannes'].fl = 0; C['Cannes'].img = 'cannes';
  C['Barcelona'].img = 'barcelona'; C['Paris'].img = 'paris'; C['San Francisco'].img = 'sanfrancisco'; C['Busan'].img = 'busan';
  C['Brighton'] = { country: 'United Kingdom', iata: 'LON', hotel: 230, hb: 'est', air: 160, ab: 'est' };
  C['Laval'] = { country: 'France', iata: 'PAR', hotel: 160, hb: 'est', air: 0, ab: 'est' };
  C['Yokohama'] = { country: 'Japan', iata: 'TYO', img: 'tokyo-tower', hotel: 190, hb: 'est', air: 90, ab: 'est' };
  D.COUNTRY['Portugal'] = { region: 'Europe', cur: 'EUR', per: 130, loc: 20, long: true, draft: true };

  /* ---------- history and place for the first 27 ---------- */
  var X = {
    nab: { since: 1923, sq: 1, su: W + 'NAB_Show', sz: 3, v: 'lvcc' },
    ems: { sz: 1, v: 'mgm' },
    imdex: { since: 1997, sq: 1, su: 'https://www.imdexasia.com/the-show/about-the-show', sz: 2, ppl: 12500, st: 'ok', note: '', also: [] },
    hrtech: { sz: 2 },
    bcasia: { sz: 2, hist: 'Runs beside CommunicAsia, held since 1979' },
    plsgz: { since: 2003, sq: 1, su: 'https://prolight-sound-guangzhou.hk.messefrankfurt.com/guangzhou/en/press/press-releases/2026/plsg26-fr.html', sz: 3, v: 'gz', ed: 25 },
    aweusa: { since: 2010, sz: 2, v: 'lbc' },
    unreal: { sz: 1, v: 'chi' },
    techexna: { since: 2016, sz: 2, v: 'sj' },
    itw: { since: 2022, sz: 1, v: 'rtm' },
    aweasia: { since: 2015, sz: 1, v: 'expo' },
    waic: { since: 2018, sq: 1, su: W + 'World_Artificial_Intelligence_Conference', sz: 4, v: 'expo' },
    chinajoy: { since: 2004, sq: 1, su: W + 'ChinaJoy', sz: 4, v: 'sniec' },
    radiodays: { since: 2019, sz: 1, v: 'tpe' },
    ibc: { since: 1967, sq: 1, su: W + 'International_Broadcasting_Convention', sz: 3, ppl: 45000, v: 'ams' },
    tgs: { since: 1996, sq: 1, su: W + 'Tokyo_Game_Show', sz: 4, v: 'mak', hf: 1.25 },
    apsara: { since: 2009, sz: 3, v: 'hz' },
    twsg: { since: 2015, sz: 2 },
    techexeu: { since: 2016, sz: 2, v: 'ams' },
    gcasia: { since: 2021, sq: 1, su: W + 'Gamescom', sz: 3, v: 'bkk' },
    sff: { since: 2016, sq: 1, su: W + 'Singapore_FinTech_Festival', sz: 3, ppl: 60000, py: 2019 },
    unitedxr: { since: 2025, sz: 1, v: 'bru' },
    siga: { since: 2008, sq: 1, su: W + 'SIGGRAPH', sz: 2, v: 'tif' },
    techexgl: { since: 2016, sz: 2, v: 'oly' },
    airshow: { since: 2008, sq: 1, su: W + 'Singapore_Airshow', sz: 3, ppl: 50000, py: 2020 },
    filmart: { since: 1997, sz: 2, v: 'hk' },
    sxsw: { since: 1987, sq: 1, su: W + 'South_by_Southwest', sz: 4, v: 'aus', hf: 1.25 }
  };
  D.EVENTS.forEach(function (e) { var x = X[e.id]; if (x) for (var k in x) e[k] = x[k]; if (e.note === '') delete e.note; if (e.also && !e.also.length) delete e.also; });

  var NEW = [
    /* ===== AI and tech ===== */
    { id: 'hqtw', name: 'Hongqiao Tech Week', city: 'Shanghai', venue: 'National Exhibition and Convention Center', from: '2027-11-16', to: '2027-11-18', d: 3, st: 'ok', cat: 'ai', v: 'necc',
      topics: ['genai', 'agents', 'cloud', 'data', 'strategy'], img: 'shanghai-dusk', since: 2026, sq: 1, su: 'https://www.hongqiaotechweek.com/hongqiao-tech-week-2026-concludes-successfully-three', sz: 2, ppl: 26199, py: 2026,
      line: 'Shanghai tech week on AI, cloud and smart business.', covers: ['AI and big data', 'Cloud and data centres', 'Smart manufacturing', 'China and overseas buyers'],
      gains: ['Meet Chinese AI and cloud makers in one place', 'Compare tools before they reach Singapore', 'See what has changed since the first show'],
      url: 'https://www.hongqiaotechweek.com/' },
    { id: 'computex', name: 'COMPUTEX', city: 'Taipei', venue: 'Taipei Nangang Exhibition Center', from: '2027-06-01', to: '2027-06-04', d: 3, st: 'ok', cat: 'ai', v: 'tpe', hf: 1.25,
      topics: ['genai', 'cloud', 'data', 'rt3d', 'games'], img: 'taipei', since: 1981, sq: 1, su: W + 'Computex', sz: 3,
      line: 'Computer and AI hardware show.', covers: ['AI computers and chips', 'Servers and storage', 'Graphics cards', 'Robots and smart devices'],
      gains: ['See the next render and AI machines before we buy', 'Compare server makers side by side', 'Plan the next hardware refresh with real prices'], url: 'https://www.computextaipei.com.tw/en/index.html' },
    { id: 'gitexasia', name: 'GITEX AI Asia', city: 'Singapore', venue: 'Marina Bay Sands', from: '2027-05-26', to: '2027-05-28', d: 2, st: 'ok', cat: 'ai',
      topics: ['genai', 'agents', 'cloud', 'cyber', 'business'], img: 'singapore-dusk', since: 2025, sz: 2,
      line: 'AI and start-up show from the makers of GITEX.', covers: ['AI companies', 'Start-ups and investors', 'Cloud and cyber', 'Digital government'],
      gains: ['Meet AI vendors without a flight', 'Send a bigger team at low cost', 'Spot start-ups worth a pilot'], url: 'https://www.gitexasia.com/' },
    { id: 'superai', name: 'SuperAI Singapore', city: 'Singapore', venue: 'Marina Bay Sands', from: '2027-09-08', to: '2027-09-09', d: 2, st: 'ok', cat: 'ai',
      topics: ['genai', 'agents', 'strategy', 'business'], img: 'singapore-bay', since: 2024, sz: 2,
      line: 'AI conference with builders, founders and buyers.', covers: ['New AI models', 'AI agents at work', 'Robots and hardware', 'Start-up demos'],
      gains: ['Hear what AI builders plan next', 'See working agents, not slides', 'No flight or hotel needed'], url: 'https://www.superai.com/' },
    { id: 'superailon', name: 'SuperAI London', city: 'London', venue: 'Olympia London', from: '2027-05-26', to: '2027-05-27', d: 2, st: 'ok', cat: 'ai', v: 'oly',
      topics: ['genai', 'agents', 'strategy', 'business'], img: 'london', since: 2027, sz: 1, isNew: 'New London edition',
      line: 'The London edition of Singapore’s SuperAI conference.', covers: ['New AI models', 'AI agents at work', 'European AI companies', 'Start-up demos'],
      gains: ['Meet European AI companies', 'Pair it with SXSW London in the same week', 'Compare with the Singapore edition'], url: 'https://www.superai.com/', note: 'The Singapore edition in September covers the same subject with no flight.' },
    { id: 'gcnext', name: 'Google Cloud Next', city: 'Las Vegas', venue: 'Mandalay Bay', from: '2027-04-13', to: '2027-04-15', d: 3, st: 'ok', cat: 'ai', v: 'mandalay',
      topics: ['cloud', 'genai', 'agents', 'data', 'cyber'], img: 'lasvegas', since: 2016, sz: 3,
      line: 'Google’s yearly cloud and AI conference.', covers: ['Gemini and AI agents', 'Cloud and servers', 'Data tools', 'Hands-on labs'],
      gains: ['Train on tools our teams already use', 'Compare cloud options and prices', 'Meet Google engineers directly'], url: 'https://www.googlecloudevents.com/next-vegas',
      deal: { text: 'US$1,099 early price', until: '2027-01-28' },
      tk: [{ id: 't1', label: 'Conference pass, early price', p: 1099, cur: 'USD', lo: 1099, hi: 1099, b: 'web', src: 'Google Cloud blog', until: '2027-01-28', url: 'https://cloud.google.com/blog/topics/google-cloud-next/google-cloud-next-27-registration-is-open' }] },
    { id: 'mwcsh', name: 'MWC Shanghai', city: 'Shanghai', venue: 'Shanghai New International Expo Centre', from: '2027-06-23', to: '2027-06-25', d: 3, st: 'ok', cat: 'ai', v: 'sniec',
      topics: ['cloud', 'data', 'genai', 'social'], img: 'shanghai-night', since: 2012, sz: 3, ppl: 37300, py: 2026,
      line: 'Asia’s mobile and connected technology show.', covers: ['5G and mobile AI', 'Smart devices', 'Cloud networks', 'Asian phone makers'],
      gains: ['See where mobile viewing is heading', 'Meet Chinese device makers', 'Bring back ideas for mobile-first content'], url: 'https://www.mwcshanghai.com/' },
    { id: 'vivatech', name: 'VivaTech', city: 'Paris', venue: 'Paris Expo Porte de Versailles', from: '2027-06-16', to: '2027-06-19', d: 3, st: 'ok', cat: 'ai', v: 'par', hf: 1.15,
      topics: ['genai', 'strategy', 'business', 'marketing'], img: 'paris', since: 2016, sq: 1, su: W + 'Viva_Technology', sz: 4, ppl: 200000, py: 2026,
      line: 'Europe’s big start-up and technology show.', covers: ['Start-ups', 'AI for business', 'Brand technology', 'Green tech'],
      gains: ['See how big brands test new tech', 'Meet European start-ups', 'Bring back pilot ideas for clients'], url: 'https://vivatech.com/' },
    { id: 'ltw', name: 'London Tech Week', city: 'London', venue: 'Olympia London', from: '2027-06-07', to: '2027-06-11', d: 3, st: 'ok', cat: 'ai', v: 'oly',
      topics: ['genai', 'strategy', 'business', 'data'], img: 'london', since: 2014, sz: 3,
      line: 'A week of technology talks and shows across London.', covers: ['AI and deep tech', 'Start-ups', 'Investors', 'Government and tech'],
      gains: ['See UK AI projects up close', 'Meet possible partners', 'Benchmark our AI plans'], url: 'https://londontechweek.com/', note: 'The expo at Olympia runs 7 to 9 June.' },
    { id: 'websummit', name: 'Web Summit', city: 'Lisbon', venue: 'MEO Arena and FIL', from: '2027-11-08', to: '2027-11-11', d: 4, st: 'ok', cat: 'ai', v: 'lis', hf: 1.35,
      topics: ['strategy', 'social', 'marketing', 'genai', 'business'], img: 'lisbon', since: 2009, sq: 1, su: W + 'Web_Summit', sz: 3, ppl: 70000, py: 2022,
      line: 'Large conference on internet, media and start-ups.', covers: ['Media and creators', 'AI companies', 'Marketing', 'Start-up pitches'],
      gains: ['Hear how media companies use AI', 'Track creator and platform trends', 'Meet start-ups looking for partners'], url: 'https://websummit.com/' },
    { id: 'ces', name: 'CES', city: 'Las Vegas', venue: 'Las Vegas Convention Center', from: '2027-01-06', to: '2027-01-09', d: 3, st: 'ok', cat: 'ai', v: 'lvcc', hf: 2.3,
      topics: ['genai', 'xr', 'strategy', 'data'], img: 'lasvegas', since: 1967, sq: 1, su: W + 'Consumer_Electronics_Show', sz: 4, ppl: 141000, py: 2025,
      line: 'The world’s largest consumer technology show.', covers: ['AI devices', 'Screens and cameras', 'XR headsets', 'Content creation'],
      gains: ['See the year’s new devices first', 'Test screens and headsets for our stages', 'Plan content for new devices'], url: 'https://www.ces.tech/', note: 'Hotels cost far more than usual this week.' },
    { id: 'mwcb', name: 'MWC Barcelona', city: 'Barcelona', venue: 'Fira Gran Via', from: '2027-03-01', to: '2027-03-04', d: 3, st: 'ok', cat: 'ai', v: 'bcn', hf: 1.7,
      topics: ['cloud', 'data', 'genai', 'strategy'], img: 'barcelona', since: 1987, sq: 1, su: W + 'MWC_Barcelona', sz: 4, ppl: 105000, py: 2026,
      line: 'The main mobile and connected technology show.', covers: ['Mobile AI', '5G broadcast', 'Cloud networks', 'Smart devices'],
      gains: ['See mobile video and 5G broadcast tools', 'Meet network and device makers', 'Spot new viewing habits early'], url: 'https://www.mwcbarcelona.com/', note: 'Hotels cost far more than usual this week.' },
    { id: 'gtc', name: 'NVIDIA GTC', city: 'San Jose', venue: 'San Jose Convention Center', from: '2027-03-15', to: '2027-03-18', d: 4, st: 'ok', cat: 'ai', v: 'sj', hf: 1.2,
      topics: ['genai', 'rt3d', 'agents', 'vp', 'cloud'], img: 'sanjose', since: 2009, sq: 1, su: W + 'Nvidia_GTC', sz: 2, ppl: 25000,
      line: 'NVIDIA’s conference on AI, graphics and simulation.', covers: ['AI models and agents', 'Real-time graphics', 'Digital humans', 'Hands-on training'],
      gains: ['Train on the tools behind our 3D and AI work', 'See digital humans and virtual sets early', 'Plan our next graphics hardware'], url: 'https://www.nvidia.com/gtc/',
      deal: { text: 'Early price saves up to US$350', until: '2027-01-15' },
      tk: [{ id: 't1', label: 'Conference pass, 4 days', p: 2525, cur: 'USD', lo: 2172, hi: 2525, b: 'web', src: 'NVIDIA', url: 'https://www.nvidia.com/gtc/', tiers: [['2027-01-15', 2172], [null, 2525]] },
           { id: 't2', label: 'Exhibits only, 4 days', p: 930, cur: 'USD', lo: 820, hi: 930, b: 'web', src: 'NVIDIA', url: 'https://www.nvidia.com/gtc/', tiers: [['2027-01-15', 820], [null, 930]] }] },
    { id: 'reinvent', name: 'AWS re:Invent', city: 'Las Vegas', venue: 'The Venetian', from: '2027-11-29', to: '2027-12-03', d: 4, st: 'exp', cat: 'ai', v: 'venetian', hf: 1.25,
      topics: ['cloud', 'genai', 'agents', 'data', 'cyber'], img: 'lasvegas', since: 2012, sq: 1, su: W + 'Amazon_Web_Services', sz: 3,
      line: 'Amazon’s yearly cloud conference.', covers: ['Cloud and servers', 'AI agents', 'Security', 'Hands-on labs'],
      gains: ['Train on the cloud tools our clients use', 'Find ways to cut hosting costs', 'Compare with Google and Alibaba Cloud'], url: 'https://reinvent.awsevents.com/', note: 'No 2027 dates yet. It usually runs the week after US Thanksgiving.' },

    /* ===== Film and VFX ===== */
    { id: 'siggraph', name: 'SIGGRAPH', city: 'Anaheim', venue: 'Anaheim Convention Center', from: '2027-08-08', to: '2027-08-12', d: 4, st: 'ok', cat: 'film', v: 'ana',
      topics: ['rt3d', 'film', 'genai', 'vp', 'mocap'], img: 'anaheim', since: 1974, sq: 1, su: W + 'SIGGRAPH', sz: 2,
      line: 'The main conference on computer graphics.', covers: ['Animation and VFX', 'Virtual production', 'AI for images', 'Research demos'],
      gains: ['See production tools a year or two early', 'Train our 3D and post teams', 'Compare with the Asian edition in Tokyo'], url: 'https://s2027.siggraph.org/' },
    { id: 'atf', name: 'Asia TV Forum', city: 'Singapore', venue: 'Marina Bay Sands', from: '2027-11-30', to: '2027-12-03', d: 3, st: 'exp', cat: 'film',
      topics: ['content', 'film', 'business', 'broadcast'], img: 'singapore-bay', since: 2000, sz: 2,
      line: 'Asia’s market for TV shows, films and formats.', covers: ['Buying and selling shows', 'Co-production', 'Streaming platforms', 'Pitch sessions'],
      gains: ['Pitch our shows to buyers at home', 'Find co-production partners', 'See which formats sell in Asia'], url: 'https://www.asiatvforum.com/', note: 'No 2027 dates yet. It runs in the first days of December.' },
    { id: 'mipcom', name: 'MIPCOM Cannes', city: 'Cannes', venue: 'Palais des Festivals', from: '2027-10-11', to: '2027-10-14', d: 4, st: 'exp', cat: 'film', v: 'can', hf: 1.2,
      topics: ['content', 'film', 'business', 'broadcast'], img: 'cannes', since: 1985, sz: 2,
      line: 'Global market for TV and streaming content.', covers: ['Show and format sales', 'Streaming buyers', 'Co-production', 'Trend talks'],
      gains: ['Meet global buyers in one week', 'Learn which formats travel', 'Compare with FILMART and ATF nearer home'], url: 'https://www.mipcom.com/', note: 'No 2027 dates yet. It runs each October.' },
    { id: 'acfm', name: 'Asian Contents & Film Market', city: 'Busan', venue: 'BEXCO', from: '2027-10-09', to: '2027-10-12', d: 3, st: 'exp', cat: 'film', v: 'pus',
      topics: ['content', 'film', 'business'], img: 'busan', since: 2006, sq: 1, su: W + 'Busan_International_Film_Festival', sz: 2,
      line: 'Film and story market beside the Busan film festival.', covers: ['Story and rights market', 'Korean studios', 'AI in film', 'Project pitches'],
      gains: ['Meet Korean studios and producers', 'Find stories and rights to adapt', 'See how Korea uses AI in film'], url: 'https://www.acfm.kr/', note: 'No 2027 dates yet. It runs during the Busan film festival.' },

    /* ===== Games and XR ===== */
    { id: 'gamescom', name: 'gamescom', city: 'Cologne', venue: 'Koelnmesse', from: '2027-08-23', to: '2027-08-29', a: '2027-08-25', d: 3, st: 'ok', cat: 'xr', v: 'cgn', hf: 1.35,
      topics: ['games', 'rt3d', 'content', 'marketing'], img: 'cologne', since: 2009, sq: 1, su: W + 'Gamescom', sz: 4, ppl: 357000, py: 2025,
      line: 'The world’s largest games show.', covers: ['Game launches', 'Business area', 'Indie studios', 'Fan and creator events'],
      gains: ['See how games hold a young audience', 'Meet studios in the business area', 'Study large-scale booth design'], url: 'https://www.gamescom.global/en', deal: { text: 'Early bird prices', until: '2027-02-17' },
      train: [{ id: 'tr1', label: 'Frankfurt Airport to Cologne by ICE train, return', s: 130, b: 'est', url: 'https://int.bahn.de/en' }] },
    { id: 'gdc', name: 'Game Developers Conference', city: 'San Francisco', venue: 'Moscone Center', from: '2028-03-06', to: '2028-03-10', d: 4, st: 'exp', cat: 'xr', v: 'sf',
      topics: ['games', 'rt3d', 'mocap', 'audio'], img: 'sanfrancisco', since: 1988, sq: 1, su: W + 'Game_Developers_Conference', sz: 2, ppl: 20000, py: 2026,
      line: 'Conference for people who make games.', covers: ['Game design', 'Real-time art', 'Audio and motion capture', 'Business meetings'],
      gains: ['Train our game and 3D team', 'Learn methods we can use in training games', 'Meet engine and tool makers'], url: 'https://gdconf.com/', note: 'No 2028 dates yet. It runs each March.' },
    { id: 'gstar', name: 'G-STAR', city: 'Busan', venue: 'BEXCO', from: '2027-11-11', to: '2027-11-14', d: 3, st: 'exp', cat: 'xr', v: 'pus',
      topics: ['games', 'rt3d', 'content', 'business'], img: 'busan', since: 2005, sq: 1, su: W + 'G-Star', sz: 4,
      line: 'Korea’s main games show.', covers: ['Korean game launches', 'Business meetings', 'Indie games', 'Developer talks'],
      gains: ['Meet Korean studios on business days', 'See new interactive formats', 'Lower cost than the US and Europe shows'], url: 'https://www.gstar.or.kr/eng/', note: 'No 2027 dates yet. It runs each November.' },
    { id: 'tpgs', name: 'Taipei Game Show', city: 'Taipei', venue: 'Taipei Nangang Exhibition Center', from: '2028-01-27', to: '2028-01-30', d: 3, st: 'exp', cat: 'xr', v: 'tpe',
      topics: ['games', 'content', 'business'], img: 'taipei', since: 2003, sq: 1, su: W + 'Taipei_Game_Show', sz: 4, ppl: 370000, py: 2025,
      line: 'Games show with a business area.', covers: ['New games', 'Business area', 'Indie studios', 'Fan events'],
      gains: ['Low-cost way to meet Asian studios', 'See what Chinese-speaking players like', 'Study show and stage design'], url: 'https://tgs.tca.org.tw/', note: 'No 2028 dates yet. It runs in late January or February.' },

    /* ===== Live and stage ===== */
    { id: 'infocomm', name: 'InfoComm', city: 'Orlando', venue: 'Orange County Convention Center', from: '2027-06-12', to: '2027-06-18', a: '2027-06-16', d: 3, st: 'ok', cat: 'live', v: 'orl',
      topics: ['live', 'audio', 'events', 'vp', 'broadcast'], img: 'orlando', since: 1946, sq: 1, su: W + 'AVIXA', sz: 2, ppl: 28000,
      line: 'North America’s largest pro AV show.', covers: ['LED walls', 'Projection and sound', 'Studios and streaming', 'AV control'],
      gains: ['Compare LED and sound systems for our stages', 'Train our AV crew', 'Compare with the Kuala Lumpur edition'], url: 'https://www.infocommshow.org/', note: 'Exhibits run 16 to 18 June.' },
    { id: 'icasia', name: 'InfoComm Asia', city: 'Kuala Lumpur', venue: 'MITEC', from: '2027-07-28', to: '2027-07-30', d: 3, st: 'ok', cat: 'live', v: 'kl',
      topics: ['live', 'audio', 'events', 'vp', 'broadcast'], img: 'kualalumpur', since: 2019, sz: 2,
      line: 'Southeast Asia’s pro AV show.', covers: ['LED walls', 'Projection and sound', 'Studios and streaming', 'Smart spaces'],
      gains: ['See LED and sound systems an hour from home', 'Send more of the crew for less', 'Meet regional AV suppliers'], url: 'https://www.infocomm-asia.com/', note: 'New place for 2027. Earlier shows were in Bangkok.' },
    { id: 'icchina', name: 'Beijing InfoComm China', city: 'Beijing', venue: 'China National Convention Center', from: '2027-04-14', to: '2027-04-16', d: 3, st: 'ok', cat: 'live', v: 'bj',
      topics: ['live', 'audio', 'events', 'vp'], img: 'beijing', since: 2005, sz: 2,
      line: 'China’s pro AV and display show.', covers: ['LED and displays', 'Virtual production screens', 'Sound systems', 'Smart meeting rooms'],
      gains: ['Meet LED makers at the source', 'Compare virtual production walls and prices', 'Bring back supplier quotes'], url: 'https://www.infocomm-china.com/en/' },
    { id: 'ldi', name: 'LDI Show', city: 'New Orleans', venue: 'Morial Convention Center', from: '2027-10-15', to: '2027-10-21', a: '2027-10-19', d: 3, st: 'ok', cat: 'live', v: 'nola',
      topics: ['live', 'events', 'audio', 'music', 'xr'], img: 'neworleans', since: 1988, sq: 1, su: 'https://www.ldishow.com/ldishowcom/show-overview', sz: 2, ppl: 14000, py: 2026,
      line: 'Trade show for live design: light, sound and staging.', covers: ['Stage lighting', 'Sound and video', 'Staging and effects', 'Pro training'],
      gains: ['Train our stage and lighting crew', 'See new show effects working', 'Bring back staging ideas for our productions'], url: 'https://www.ldishow.com/', note: 'New city for 2027. The expo runs 19 to 21 October.' },
    { id: 'plasa', name: 'PLASA Show', city: 'London', venue: 'Olympia London', from: '2027-09-05', to: '2027-09-07', d: 3, st: 'ok', cat: 'live', v: 'oly',
      topics: ['live', 'audio', 'events', 'music'], img: 'concert', since: 1977, sq: 1, su: 'https://www.plasashow.com/', sz: 2, ed: null,
      line: 'UK show for stage and event technology, 50 years on.', covers: ['Stage lighting', 'Pro audio', 'Rigging and safety', 'Live demos'],
      gains: ['See West End-level stage gear', 'Learn rigging and safety practice', 'Pair it with DSEI in the same week'], url: 'https://www.plasashow.com/' },
    { id: 'ise', name: 'ISE', city: 'Barcelona', venue: 'Fira Gran Via', from: '2027-02-02', to: '2027-02-05', d: 3, st: 'ok', cat: 'live', v: 'bcn', hf: 1.3,
      topics: ['live', 'audio', 'events', 'vp', 'broadcast'], img: 'barcelona', since: 2004, sq: 1, su: 'https://www.iseurope.org/about-us', sz: 3, ppl: 92176, py: 2026,
      line: 'The world’s largest audio-visual show.', covers: ['LED and projection', 'Broadcast AV', 'Sound systems', 'Immersive rooms'],
      gains: ['Compare every major AV maker in one place', 'See immersive rooms we could build', 'Shortlist LED suppliers'], url: 'https://www.iseurope.org/' },
    { id: 'plsbk', name: 'Prolight + Sound Bangkok', city: 'Bangkok', venue: 'BITEC', from: '2027-09-29', to: '2027-10-01', d: 3, st: 'ok', cat: 'live', v: 'bitec',
      topics: ['live', 'audio', 'music', 'events'], img: 'concert', sz: 1,
      line: 'Stage lighting and sound show for Southeast Asia.', covers: ['Stage lighting', 'Pro audio', 'LED screens', 'Event production'],
      gains: ['Compare stage gear two hours from home', 'Meet Thai show producers', 'Lower cost than Guangzhou or London'], url: 'https://prolight-sound-bangkok.hk.messefrankfurt.com/bangkok/en.html', note: 'The long-running Frankfurt show has ended.' },

    /* ===== People and finance ===== */
    { id: 'money2020', name: 'Money20/20 Asia', city: 'Bangkok', venue: 'Queen Sirikit National Convention Center', from: '2027-04-27', to: '2027-04-29', d: 3, st: 'ok', cat: 'people', v: 'bkk',
      topics: ['finance', 'data', 'agents', 'business'], img: 'bangkok', since: 2018, sq: 1, su: W + 'Money20/20', sz: 2, ppl: 5000,
      line: 'Conference on payments and money technology.', covers: ['Payments', 'AI in finance', 'Fraud and risk', 'Start-ups'],
      gains: ['See finance automation working', 'Learn how others cut payment costs', 'Meet possible sponsors'], url: 'https://asia.money2020.com/',
      tk: [{ id: 't1', label: 'Standard pass', p: 699, cur: 'USD', lo: 699, hi: 699, b: 'web', src: 'Money20/20', url: 'https://asia.money2020.com/' }, { id: 't2', label: 'Qualifying country pass', p: 299, cur: 'USD', lo: 299, hi: 299, b: 'web', src: 'Money20/20', url: 'https://asia.money2020.com/' }] },
    { id: 'hrtechlv', name: 'HR Technology Conference', city: 'Las Vegas', venue: 'Mandalay Bay', from: '2027-10-19', to: '2027-10-21', d: 3, st: 'exp', cat: 'people', v: 'mandalay',
      topics: ['hr', 'learning', 'agents', 'data'], img: 'lasvegas', since: 1998, sz: 2,
      line: 'The main US show for HR technology.', covers: ['AI in HR', 'Hiring tools', 'Skills and learning', 'Pay and workforce data'],
      gains: ['Compare every major HR system', 'See how large firms use AI in HR', 'Compare with HR Tech Asia at home'], url: 'https://www.hrtechconference.com/', note: 'No 2027 dates yet. Dates and venue follow past shows, so check first.' },
    { id: 'edutech', name: 'EDUtech Asia', city: 'Singapore', venue: 'Marina Bay Sands', from: '2027-11-03', to: '2027-11-04', d: 2, st: 'exp', cat: 'people',
      topics: ['learning', 'hr', 'xr', 'agents'], img: 'singapore-bay', since: 2016, sz: 2,
      line: 'Asia’s show for learning technology.', covers: ['Learning tools', 'AI in training', 'XR in class', 'Skills'],
      gains: ['Find tools for team training', 'See XR learning we could produce', 'No flight or hotel needed'], url: 'https://www.terrapinn.com/exhibition/edutech-asia/', note: 'No 2027 dates yet. It runs each November.' },

    /* ===== Defence ===== */
    { id: 'dseijp', name: 'DSEI Japan', city: 'Tokyo', venue: 'Makuhari Messe, Chiba', from: '2027-04-28', to: '2027-04-30', d: 3, st: 'ok', every: 2, cat: 'defence', v: 'mak',
      topics: ['defence', 'content', 'business'], img: 'makuhari', since: 2019, sz: 2,
      line: 'Japan’s defence exhibition.', covers: ['Land, sea and air systems', 'Cyber and space', 'Simulation', 'Industry talks'],
      gains: ['Gather defence stories from the region', 'See training and simulation content', 'Meet defence communicators in Japan'], url: 'https://www.dsei-japan.com/' },
    { id: 'dsei', name: 'DSEI UK', city: 'London', venue: 'ExCeL London', from: '2027-09-07', to: '2027-09-10', d: 3, st: 'ok', every: 2, cat: 'defence', v: 'excel',
      topics: ['defence', 'content', 'cyber', 'business'], img: 'dsei', since: 1999, sq: 1, su: W + 'DSEI', sz: 3, ppl: 45000, py: 2025,
      line: 'One of the world’s largest defence shows.', covers: ['Land, sea and air systems', 'Medical and training', 'Cyber and space', 'Live displays'],
      gains: ['Study how others explain defence to the public', 'See training and simulation content', 'Meet defence clients and media'], url: 'https://www.dsei.co.uk/' },
    { id: 'adex', name: 'Seoul ADEX', city: 'Seoul', venue: 'Seoul Airport', from: '2027-10-19', to: '2027-10-24', d: 3, st: 'ok', every: 2, cat: 'defence', v: 'sel',
      topics: ['defence', 'content', 'events'], img: 'seoul', since: 1996, sz: 3,
      line: 'Korea’s aerospace and defence show.', covers: ['Aircraft displays', 'Land systems', 'Drones', 'Trade delegations'],
      gains: ['Capture footage and stories in one place', 'Study how Korea stages public shows', 'Meet Korean defence makers'], url: 'https://seouladex.com/', note: 'Trade days are 19 to 22 October. The map shows hotels around COEX.' },
    { id: 'indopac', name: 'Indo Pacific Expo', city: 'Sydney', venue: 'ICC Sydney', from: '2027-11-02', to: '2027-11-04', d: 3, st: 'ok', every: 2, cat: 'defence', v: 'syd',
      topics: ['defence', 'content', 'business'], img: 'sydney', since: 2000, sz: 2,
      line: 'Naval and maritime defence expo.', covers: ['Warships and submarines', 'Drones at sea', 'Navy delegations', 'Conferences'],
      gains: ['Compare with IMDEX at home', 'Gather maritime defence stories', 'Meet Australian defence media'], url: 'https://www.indopacificexpo.com.au/' },
    { id: 'dsbkk', name: 'Defense & Security', city: 'Bangkok', venue: 'IMPACT Muang Thong Thani', from: '2027-11-08', to: '2027-11-11', d: 3, st: 'exp', every: 2, cat: 'defence', v: 'impact',
      topics: ['defence', 'content', 'cyber', 'business'], img: 'bangkok', since: 2003, sz: 2, ppl: 20000, py: 2025,
      line: 'Southeast Asian defence exhibition.', covers: ['Land and air systems', 'Cyber security', 'Delegations', 'Live displays'],
      gains: ['Meet regional defence media and clients', 'Gather stories at low cost', 'See what neighbours are buying'], url: 'https://www.asiandefense.com/', note: 'No 2027 dates yet. It runs every two years in November.' },
    { id: 'iitsec', name: 'I/ITSEC', city: 'Orlando', venue: 'Orange County Convention Center', from: '2027-11-29', to: '2027-12-02', d: 4, st: 'ok', cat: 'defence', v: 'orl',
      topics: ['defence', 'xr', 'rt3d', 'games', 'learning'], img: 'orlando', since: 1966, sq: 1, su: W + 'I/ITSEC', sz: 2, ppl: 17400, py: 2019,
      line: 'The main show for military training and simulation.', covers: ['Training simulators', 'XR for soldiers', 'Serious games', 'Research papers'],
      gains: ['See XR training that armed forces really use', 'Bring back formats for client training', 'Meet simulation studios'], url: 'https://www.iitsec.org/' },

    /* ===== Broadcast and audio ===== */
    { id: 'koba', name: 'KOBA', city: 'Seoul', venue: 'COEX', from: '2027-05-11', to: '2027-05-14', d: 3, st: 'ok', cat: 'broadcast', v: 'sel',
      topics: ['broadcast', 'audio', 'vp', 'live'], img: 'studio', since: 1991, sq: 1, su: 'https://kobashow.com/eng/', sz: 2, ed: 35,
      line: 'Korean broadcast, media, sound and lighting show.', covers: ['Cameras and studios', 'Virtual production', 'Audio gear', 'Streaming'],
      gains: ['See how K-content studios work', 'Compare Korean gear and prices', 'Closer and cheaper than NAB'], url: 'https://kobashow.com/eng/' },
    { id: 'podshow', name: 'The Podcast Show London', city: 'London', venue: 'Business Design Centre', from: '2027-05-19', to: '2027-05-20', d: 2, st: 'ok', cat: 'broadcast', v: 'bdc',
      topics: ['audio', 'content', 'social', 'marketing'], img: 'london', since: 2022, sq: 1, su: 'https://www.thepodcastshowlondon.com/', sz: 2, ed: 6,
      line: 'Festival and trade show for podcasting.', covers: ['Podcast growth', 'Selling ads', 'Video podcasts', 'Studio gear'],
      gains: ['Learn how stations turn shows into podcasts', 'See new ways to earn from audio', 'Meet podcast platforms'], url: 'https://www.thepodcastshowlondon.com/', deal: { text: 'First release passes save up to 30%', until: null } },
    { id: 'birtv', name: 'BIRTV', city: 'Beijing', venue: 'Beijing', from: '2027-07-21', to: '2027-07-24', d: 3, st: 'exp', cat: 'broadcast', v: 'bj',
      topics: ['broadcast', 'vp', 'film', 'audio', 'genai'], img: 'virtual-production', since: 1987, sz: 3,
      line: 'China’s main broadcast and film technology show.', covers: ['Cameras and lenses', 'Virtual production', 'AI video tools', 'Studio systems'],
      gains: ['See Chinese virtual production makers', 'Compare camera and LED prices', 'Try AI video tools early'], url: 'https://www.birtv.com/', note: 'No 2027 dates yet. The 2025 show ran in late July. The map shows the usual convention area.' },
    { id: 'interbee', name: 'Inter BEE', city: 'Tokyo', venue: 'Makuhari Messe, Chiba', from: '2027-11-17', to: '2027-11-19', d: 3, st: 'ok', cat: 'broadcast', v: 'mak',
      topics: ['broadcast', 'audio', 'vp', 'live', 'film'], img: 'studio', since: 1965, sq: 1, su: 'https://ja.wikipedia.org/wiki/Inter_BEE', sz: 3,
      line: 'Japan’s broadcast and media technology show.', covers: ['Cameras and studios', 'Audio and lighting', 'Virtual production', 'Streaming'],
      gains: ['See Sony, Canon and Panasonic at home', 'Compare virtual production tools', 'Shorter trip than NAB or IBC'], url: 'https://www.inter-bee.com/en/' },

    /* ===== Marketing and media ===== */
    { id: 'sxswldn', name: 'SXSW London', city: 'London', venue: 'Shoreditch', from: '2027-05-24', to: '2027-05-29', d: 4, st: 'ok', cat: 'market', v: 'shoreditch',
      topics: ['content', 'marketing', 'music', 'film', 'genai'], img: 'london', since: 2025, sz: 2,
      line: 'The European edition of SXSW.', covers: ['Tech and culture talks', 'Music showcases', 'Screen premieres', 'Brand houses'],
      gains: ['Same ideas as Austin with lower hotel costs', 'Study brand houses up close', 'Pair it with SuperAI London'], url: 'https://www.sxswlondon.com/',
      deal: { text: 'Save £600 on the top pass', until: '2027-01-31' },
      tk: [{ id: 't1', label: 'Conference pass, with VAT', p: 900, cur: 'GBP', lo: 900, hi: 900, b: 'web', src: 'SXSW London', until: '2027-01-31', url: 'https://www.sxswlondon.com/' }, { id: 't2', label: 'Platinum pass, with VAT', p: 1500, cur: 'GBP', lo: 1500, hi: 2100, b: 'web', src: 'SXSW London', until: '2027-01-31', url: 'https://www.sxswlondon.com/' }] },
    { id: 'lions', name: 'Cannes Lions', city: 'Cannes', venue: 'Palais des Festivals', from: '2027-06-21', to: '2027-06-25', d: 4, st: 'ok', cat: 'market', v: 'can', hf: 1.5,
      topics: ['marketing', 'content', 'social', 'business'], img: 'cannes', since: 1954, sq: 1, su: W + 'Cannes_Lions_International_Festival_of_Creativity', sz: 2,
      line: 'The advertising industry’s main festival and awards.', covers: ['Award-winning campaigns', 'Creative effectiveness', 'Creators and social', 'Brand talks'],
      gains: ['Study the work that wins and why', 'Raise the level of our pitches', 'Meet agencies and brands'], url: 'https://www.canneslions.com/', note: 'Hotels cost far more than usual this week.' },
    { id: 'dmexco', name: 'DMEXCO', city: 'Cologne', venue: 'Koelnmesse', from: '2027-09-22', to: '2027-09-23', d: 2, st: 'ok', cat: 'market', v: 'cgn',
      topics: ['marketing', 'social', 'data', 'agents'], img: 'cologne', since: 2009, sq: 1, su: 'https://de.wikipedia.org/wiki/Dmexco', sz: 3,
      line: 'Europe’s digital marketing show.', covers: ['Digital ads', 'AI for marketing', 'Data and measuring', 'Creators and commerce'],
      gains: ['Compare ad and data tools', 'Learn how others measure results', 'Bring back AI marketing workflows'], url: 'https://dmexco.com/',
      train: [{ id: 'tr1', label: 'Frankfurt Airport to Cologne by ICE train, return', s: 130, b: 'est', url: 'https://int.bahn.de/en' }] },
    { id: 'madstars', name: 'MAD STARS', city: 'Busan', venue: 'Haeundae area', from: '2027-08-25', to: '2027-08-27', d: 3, st: 'exp', cat: 'market', v: 'pus',
      topics: ['marketing', 'content', 'social', 'genai'], img: 'busan', since: 2008, sz: 1,
      line: 'Asian festival for advertising, marketing and digital.', covers: ['Asian campaigns', 'AI in creative work', 'Awards', 'Workshops'],
      gains: ['See the best Asian campaigns', 'A lower-cost option than Cannes Lions', 'Enter our work for awards'], url: 'https://www.madstars.org/', note: 'No 2027 dates yet. The 2026 festival ran 26 to 28 August.' }
  ];
  var have = {}; D.EVENTS.forEach(function (e) { have[e.id] = 1; });
  NEW.forEach(function (e) { if (!have[e.id]) D.EVENTS.push(e); });

  /* the words a web search understands best, for each topic */
  D.SEEK = { genai: 'generative AI media', agents: 'AI agents automation', vp: 'virtual production LED', mocap: 'motion capture animation', rt3d: 'real-time 3D Unreal', xr: 'XR VR AR', games: 'games industry', film: 'film post-production VFX', broadcast: 'broadcast streaming technology', audio: 'pro audio radio podcast',
    live: 'live entertainment stage technology', music: 'music industry', content: 'TV film content market', social: 'social media creator', marketing: 'brand marketing advertising', events: 'experiential event industry', defence: 'defence security', cloud: 'cloud data centre', cyber: 'cybersecurity', data: 'data analytics', finance: 'finance accounting CFO', hr: 'HR talent', learning: 'corporate learning training', business: 'business development sales', strategy: 'media trends strategy' };

  /* live finds that are now built in, so they do not show twice */
  D.ALIAS = [[/computex/i, 'computex'], [/gamescom(?! asia| latam)/i, 'gamescom'], [/g-?star/i, 'gstar'], [/web summit(?! vancouver| rio| qatar)/i, 'websummit'], [/cannes lions/i, 'lions']];

  /* ---------- found by web search and not checked by hand yet. Shown with "please check", and anyone can remove them ---------- */
  D.FOUND = [
    { id: 'f-asia-tech-x-singapore-2027', name: 'Asia Tech x Singapore', city: 'Singapore', country: 'Singapore', venue: 'Singapore EXPO', from: '2027-05-26', to: '2027-05-28', d: 3, st: 'ok', cat: 'ai', topics: ['genai', 'agents', 'data', 'business', 'strategy'],
      line: 'Singapore tech week on AI, media and digital business', covers: ['Generative AI at work', 'Digital media and telecom', 'AI rules and trust', 'Buyer meetings'], gains: ['Meet regional tech and media buyers close to home', 'See where AI rules are heading, in one week', 'Use the buyer meetings to find partners'], url: 'https://asiatechxsg.com/', at: '2026-12-24' },
    { id: 'f-cedec-2027', name: 'CEDEC', city: 'Yokohama', country: 'Japan', venue: 'Pacifico Yokohama', from: '2027-08-24', to: '2027-08-26', d: 3, st: 'exp', cat: 'market', topics: ['games', 'rt3d', 'genai', 'mocap'],
      line: 'Japanese conference for people who make games', covers: ['Game programming and art', 'Motion capture and animation', 'AI in game production', 'Sound and production'], gains: ['Learn how top Japanese studios work', 'Meet Japanese developers and tool makers', 'See how Japanese teams use AI in production'], url: 'https://cedec.cesa.or.jp/', at: '2026-12-24' },
    { id: 'f-develop-brighton-2027', name: 'Develop:Brighton', city: 'Brighton', country: 'United Kingdom', venue: 'Hilton Brighton Metropole', from: '2027-07-13', to: '2027-07-15', d: 3, st: 'exp', cat: 'market', topics: ['games', 'rt3d', 'genai', 'business'],
      line: 'European conference for game developers', covers: ['Game design and production', 'AI in game making', 'Games business', 'Art and audio'], gains: ['Learn how European studios run projects', 'Meet publishers and possible partners', 'Hear how studios use generative AI'], url: 'https://developbrighton.com/', at: '2026-12-24' },
    { id: 'f-laval-virtual-2027', name: 'Laval Virtual', city: 'Laval', country: 'France', venue: 'Espace Mayenne', from: '2027-04-07', to: '2027-04-09', d: 3, st: 'ok', cat: 'xr', topics: ['xr', 'rt3d', 'mocap', 'vp'],
      line: 'European trade show for XR professionals', covers: ['VR, AR and mixed reality', 'Spatial computing', 'Haptics and motion capture', 'Simulation'], gains: ['See many XR makers and start-ups in three days', 'Meet European XR researchers and partners', 'Test tools against our own projects'], url: 'https://laval-virtual.com/en/', at: '2026-12-24' },
    { id: 'f-all-that-matters-music-matters-live-2026', name: 'All That Matters + Music Matters Live', city: 'Singapore', country: 'Singapore', venue: 'Hilton Singapore Orchard and Clarke Quay', from: '2026-10-02', to: '2026-10-07', d: 4, st: 'ok', cat: 'live', topics: ['music', 'live', 'business', 'marketing', 'games'], since: 2006,
      line: 'Asia-Pacific music and entertainment conference with live shows', covers: ['Music business', 'New artists live', 'Sports, gaming and media', 'Brand partnerships'], gains: ['Meet labels, platforms and brands from the region', 'Find new Asian artists at the free festival', 'Learn how music works with games, sport and media'], url: 'https://www.branded.live/mml-2026', at: '2026-12-25' },
    { id: 'f-indo-defence-2027-expo-forum-2027', name: 'Indo Defence Expo & Forum', city: 'Jakarta', country: 'Indonesia', venue: 'NICE PIK 2, Tangerang', from: '2027-05-12', to: '2027-05-15', d: 4, st: 'ok', cat: 'defence', topics: ['defence', 'business', 'strategy'], since: 2004, sz: 3,
      line: 'Indonesian defence, aerospace and maritime expo', covers: ['Land, air and naval technology', 'Aerospace and maritime security', 'Seminars and forums', 'National pavilions'], gains: ['A large regional defence show, close to Singapore', 'Trade entry is free if you register early', 'Meet delegations from across the region'], url: 'https://indodefence.com/', at: '2026-12-25' },
    { id: 'f-sea-air-space-2027', name: 'Sea-Air-Space', city: 'National Harbor', country: 'United States', venue: 'Gaylord National Resort', from: '2027-04-04', to: '2027-04-07', d: 4, st: 'ok', cat: 'defence', topics: ['defence', 'strategy', 'business'], since: 1965, sz: 2,
      line: 'Maritime defence expo near Washington, DC', covers: ['Naval and maritime defence', 'Unmanned and seabed systems', 'Policy talks', 'Industry networking'], gains: ['See new naval technology in one place', 'Hear where maritime policy is heading', 'See how the industry explains itself'], url: 'https://seaairspace.org/', tk: [{ id: 't1', label: 'Standard pass', p: 300, cur: 'USD', lo: 300, hi: 300, b: 'live', src: 'Live search', url: 'https://seaairspace.org/' }], at: '2026-12-25' }
  ];
  D.FOUND.forEach(function (e) { e.live = true; });

  if (typeof module !== 'undefined' && module.exports) module.exports = D;
})(typeof window !== 'undefined' ? window : globalThis);
