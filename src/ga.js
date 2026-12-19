// Reads data from the Google Analytics Data API (GA4) for every property in GA_PROPERTIES.
const { BetaAnalyticsDataClient } = require('@google-analytics/data');

const RANGE_DAYS = { '7d': 7, '30d': 30, '90d': 90 };
const REPORT_TTL = (Number(process.env.REPORT_CACHE_SECONDS) || 60) * 1000;
const TZ = process.env.DASHBOARD_TZ || 'Africa/Nairobi';

let clientInstance = null;
function client() {
  if (clientInstance) return clientInstance;
  const json = process.env.GA_SERVICE_ACCOUNT_JSON;
  if (json) {
    const key = JSON.parse(json);
    clientInstance = new BetaAnalyticsDataClient({
      credentials: { client_email: key.client_email, private_key: key.private_key }
    });
  } else {
    // Uses the file named in GOOGLE_APPLICATION_CREDENTIALS.
    clientInstance = new BetaAnalyticsDataClient();
  }
  return clientInstance;
}

function sites() {
  const raw = process.env.GA_PROPERTIES || '';
  const list = raw.split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
    const i = s.indexOf(':');
    const id = (i < 0 ? s : s.slice(0, i)).trim();
    const name = (i < 0 ? 'Property ' + id : s.slice(i + 1)).trim();
    return { id, name };
  });
  if (!list.length) throw new Error('GA_PROPERTIES is empty. Example: GA_PROPERTIES=123456789:My site');
  if (!process.env.GA_SERVICE_ACCOUNT_JSON && !process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    throw new Error('No credentials. Set GOOGLE_APPLICATION_CREDENTIALS (path to the key file) or GA_SERVICE_ACCOUNT_JSON.');
  }
  return list;
}

// Simple in-memory cache so many open tabs do not multiply the calls to Google.
const cache = new Map();
function cached(key, ttl, fn) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < ttl) return hit.p;
  const p = fn();
  cache.set(key, { t: Date.now(), p });
  p.catch(() => cache.delete(key));
  return p;
}

function todayInTz() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const isoFromGa = (s) => s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8);

function friendly(err) {
  const msg = String((err && err.message) || err);
  if (/PERMISSION_DENIED|permission/i.test(msg) || (err && err.code === 7)) {
    return 'Access denied. Add the service account email as a Viewer on this property in Google Analytics (Admin > Property access management).';
  }
  if (/has not been used|disabled|SERVICE_DISABLED/i.test(msg)) {
    return 'The Google Analytics Data API is not enabled for your Google Cloud project. Enable it and try again.';
  }
  if (/NOT_FOUND|not found/i.test(msg) || (err && err.code === 5)) {
    return 'Property not found. Check the property ID in GA_PROPERTIES.';
  }
  return msg.split('\n')[0];
}

const names = (list) => list.map((name) => ({ name }));
const byMetricDesc = (metricName) => [{ metric: { metricName }, desc: true }];
const pairs = (rows) => rows.map((r) => [r.dimensionValues[0].value, Number(r.metricValues[0].value)]);
const clean = (rows) => rows.map(([n, v]) => [n === '(not set)' ? 'Not set' : n, v]);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

async function siteReport(site, start, end, days) {
  const base = { property: 'properties/' + site.id, dateRanges: [{ startDate: start, endDate: end }] };
  const run = async (o) => {
    const [res] = await client().runReport({ ...base, ...o });
    return res.rows || [];
  };
  // Rolling active users: for each day, the unique users in the 28 (or 7) days ending that day.
  // The previous period is the same number of days straight before the current one.
  const prevStart = addDays(start, -days);
  const prevEnd = addDays(start, -1);
  const runRolling = async () => {
    const [res] = await client().runReport({
      property: base.property,
      dateRanges: [{ startDate: start, endDate: end, name: 'cur' }, { startDate: prevStart, endDate: prevEnd, name: 'prev' }],
      dimensions: names(['date']),
      metrics: names(['active28DayUsers', 'active7DayUsers']),
      orderBys: [{ dimension: { dimensionName: 'date' } }],
      limit: 1000
    });
    const rolling = { cur: [], prev: [] };
    (res.rows || []).forEach((r) => {
      // With several date ranges GA appends a dateRange dimension after "date".
      const which = r.dimensionValues[1] && r.dimensionValues[1].value === 'prev' ? 'prev' : 'cur';
      rolling[which].push({ date: isoFromGa(r.dimensionValues[0].value), d28: Number(r.metricValues[0].value), d7: Number(r.metricValues[1].value) });
    });
    return rolling;
  };
  const [tot, daily, channels, pages, countries, devices, events, rolling] = await Promise.all([
    run({ metrics: names(['activeUsers', 'newUsers', 'sessions', 'screenPageViews', 'engagedSessions', 'keyEvents']) }),
    run({ dimensions: names(['date']), metrics: names(['sessions', 'screenPageViews']), orderBys: [{ dimension: { dimensionName: 'date' } }], limit: 200 }),
    run({ dimensions: names(['sessionDefaultChannelGroup']), metrics: names(['sessions']), orderBys: byMetricDesc('sessions'), limit: 10 }),
    run({ dimensions: names(['pagePath']), metrics: names(['screenPageViews']), orderBys: byMetricDesc('screenPageViews'), limit: 10 }),
    run({ dimensions: names(['country']), metrics: names(['sessions']), orderBys: byMetricDesc('sessions'), limit: 10 }),
    run({ dimensions: names(['deviceCategory']), metrics: names(['sessions']), orderBys: byMetricDesc('sessions'), limit: 10 }),
    run({
      dimensions: names(['eventName']), metrics: names(['keyEvents']), orderBys: byMetricDesc('keyEvents'), limit: 20,
      metricFilter: { filter: { fieldName: 'keyEvents', numericFilter: { operation: 'GREATER_THAN', value: { int64Value: 0 } } } }
    }),
    runRolling()
  ]);
  const m = tot[0] ? tot[0].metricValues.map((v) => Number(v.value)) : [0, 0, 0, 0, 0, 0];
  return {
    id: site.id,
    name: site.name,
    totals: { users: m[0], newUsers: m[1], sessions: m[2], views: m[3], engaged: m[4], keyEvents: m[5] },
    daily: daily.map((r) => ({ date: isoFromGa(r.dimensionValues[0].value), sessions: Number(r.metricValues[0].value), views: Number(r.metricValues[1].value) })),
    channels: pairs(channels),
    pages: pairs(pages),
    countries: clean(pairs(countries)),
    devices: pairs(devices).map(([n, v]) => [cap(n), v]),
    events: pairs(events).map(([name, count]) => ({ name, count })),
    rolling
  };
}

async function report(range) {
  const days = RANGE_DAYS[range] || 30;
  return cached('report:' + range, REPORT_TTL, async () => {
    const end = todayInTz();
    const start = addDays(end, -(days - 1));
    const list = sites();
    const out = await Promise.all(list.map((site) =>
      siteReport(site, start, end, days).catch((err) => ({ id: site.id, name: site.name, error: friendly(err) }))
    ));
    return { range, days, start, end, prevStart: addDays(start, -days), prevEnd: addDays(start, -1), generatedAt: new Date().toISOString(), sites: out };
  });
}

module.exports = { sites, report };
