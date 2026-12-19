// Sample data so the dashboard can be tried without Google credentials.
// Run with: npm run demo. The numbers are a snapshot of three real sites from Dec 2026.

const SITES = [
  { id: '564456214', name: 'Kimatu Tuli Portfolio' },
  { id: '567974597', name: 'NairoTech' },
  { id: '567411150', name: 'RealEstateCareers' }
];

const DEMO_END = '2026-12-17';

// date -> [sessions, views]
const DAILY = {
  '564456214': { '2026-11-16':[11,26], '2026-11-17':[1,2], '2026-11-18':[2,2], '2026-11-19':[1,1], '2026-11-22':[1,1], '2026-11-24':[2,2], '2026-11-25':[2,3], '2026-11-26':[4,8], '2026-11-27':[1,2], '2026-11-29':[2,3], '2026-11-30':[3,5], '2026-12-03':[1,1], '2026-12-05':[2,2], '2026-12-06':[3,4], '2026-12-07':[1,3], '2026-12-08':[2,4], '2026-12-09':[4,11], '2026-12-10':[2,3], '2026-12-11':[2,2], '2026-12-14':[2,2], '2026-12-15':[1,3], '2026-12-16':[1,1] },
  '567974597': { '2026-12-08': [8, 15] },
  '567411150': { '2026-12-04':[8,63], '2026-12-07':[1,1], '2026-12-08':[29,129], '2026-12-09':[9,26], '2026-12-10':[4,7], '2026-12-11':[1,1], '2026-12-12':[3,3], '2026-12-13':[1,2], '2026-12-15':[1,2], '2026-12-16':[1,6] }
};

const T = {
  '564456214': { all: { users: 34, newUsers: 34, sessions: 51, views: 91, engaged: 21, keyEvents: 0 }, d7: { users: 5, newUsers: 5, sessions: 6, views: 8, engaged: 1, keyEvents: 0 } },
  '567974597': { all: { users: 5, newUsers: 5, sessions: 8, views: 15, engaged: 6, keyEvents: 0 }, d7: { users: 0, newUsers: 0, sessions: 0, views: 0, engaged: 0, keyEvents: 0 } },
  '567411150': { all: { users: 28, newUsers: 28, sessions: 58, views: 240, engaged: 40, keyEvents: 0 }, d7: { users: 5, newUsers: 2, sessions: 7, views: 14, engaged: 3, keyEvents: 0 } }
};

const BREAK = {
  '564456214': {
    all: { channels: [['Direct',41],['Organic Search',5],['Organic Social',5]], pages: [['/tuli_portfolio/public/index.php',60],['/tuli_portfolio/public/projects.php',24],['/tuli_portfolio/public/about.php',4],['/tuli_portfolio/public/contact.php',2],['/tuli_portfolio/public/skills.php',1]], countries: [['Kenya',30],['United States',6],['Not set',5],['United Kingdom',4],['Norway',3],['Netherlands',2],['Ireland',1],['Saudi Arabia',1]], devices: [['Mobile',40],['Desktop',10],['Tablet',2]] },
    d7: { channels: [['Direct',5],['Organic Social',1]], pages: [['/tuli_portfolio/public/index.php',6],['/tuli_portfolio/public/about.php',1],['/tuli_portfolio/public/projects.php',1]], countries: [['Kenya',3],['Saudi Arabia',1],['United Kingdom',1],['United States',1]], devices: [['Mobile',6]] }
  },
  '567974597': {
    all: { channels: [['Direct',8]], pages: [['/',10],['/pricing',3],['/project/pennsa-perfumes',1],['/projects',1]], countries: [['Not set',2],['Kenya',2],['Netherlands',2],['Norway',1],['United States',1]], devices: [['Mobile',7],['Desktop',1]] },
    d7: { channels: [], pages: [], countries: [], devices: [] }
  },
  '567411150': {
    all: { channels: [['Direct',58]], pages: [['/jobs',127],['/',50],['/jobs/7-property-manager-retail-cbre-excellerate',14],['/jobs/category/valuation',11],['/jobs/category/graduate-internships',7],['/jobs/category/property-management',7],['/jobs/6-valuer-nairobi-kenval-realtors',5],['/jobs/1-estate-operations-portfolio-executive-kinsfolk-limited',3],['/jobs/10-manager-facilities-projects-at-ncba-group-ncba',3],['/jobs/2-property-strategists-mhasibu-housing',3]], countries: [['Kenya',42],['Netherlands',10],['Norway',7],['Not set',3]], devices: [['Mobile',41],['Desktop',17]] },
    d7: { channels: [['Direct',7]], pages: [['/jobs',6],['/',3],['/jobs/7-property-manager-retail-cbre-excellerate',3],['/jobs/category/graduate-internships',1],['/jobs/category/property-management',1]], countries: [['Kenya',6],['Netherlands',1]], devices: [['Desktop',4],['Mobile',3]] }
  }
};

function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function sites() {
  return SITES;
}

async function report(range) {
  const is7 = range === '7d';
  const start = is7 ? addDays(DEMO_END, -6) : '2026-11-16';
  const out = SITES.map((s) => {
    const daily = Object.keys(DAILY[s.id]).sort()
      .filter((d) => d >= start && d <= DEMO_END)
      .map((d) => ({ date: d, sessions: DAILY[s.id][d][0], views: DAILY[s.id][d][1] }));
    const b = BREAK[s.id][is7 ? 'd7' : 'all'];
    return { id: s.id, name: s.name, totals: T[s.id][is7 ? 'd7' : 'all'], daily, channels: b.channels, pages: b.pages, countries: b.countries, devices: b.devices, events: [] };
  });
  return { range, start, end: DEMO_END, generatedAt: new Date().toISOString(), sites: out };
}

// Plausible live numbers that change on every call.
const LIVE = {
  '564456214': { p: 0.35, pages: ['/tuli_portfolio/public/index.php', '/tuli_portfolio/public/projects.php'], countries: ['Kenya', 'United States'] },
  '567974597': { p: 0.08, pages: ['/', '/pricing'], countries: ['Kenya'] },
  '567411150': { p: 0.45, pages: ['/jobs', '/', '/jobs/category/valuation'], countries: ['Kenya', 'Netherlands'] }
};

async function realtime() {
  const out = SITES.map((s) => {
    const cfg = LIVE[s.id];
    const perMinute = [];
    for (let i = 0; i < 30; i++) perMinute.push(Math.random() < cfg.p ? 1 + Math.floor(Math.random() * 2) : 0);
    const active = Math.max(...perMinute.slice(0, 5), 0);
    const share = (list) => list.map((n, i) => [n, Math.max(0, active - i)]).filter((r) => r[1] > 0);
    return { id: s.id, name: s.name, active, perMinute, pages: share(cfg.pages), countries: share(cfg.countries) };
  });
  return { generatedAt: new Date().toISOString(), sites: out };
}

module.exports = { sites, report, realtime };
