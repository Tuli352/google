require('dotenv').config();
const path = require('path');
const crypto = require('crypto');
const express = require('express');

const PORT = Number(process.env.PORT) || 3000;
const RANGES = ['7d', '30d', '90d'];

let source;
try {
  source = require('./src/ga');
  source.sites(); // fail early with a clear message if setup is incomplete
} catch (err) {
  console.error('\nSetup problem: ' + err.message + '\n');
  console.error('Fix .env (see README.md).\n');
  process.exit(1);
}

const app = express();
app.disable('x-powered-by');

// Optional password. Any username works; the password must match DASHBOARD_PASSWORD.
const password = process.env.DASHBOARD_PASSWORD;
if (password) {
  app.use((req, res, next) => {
    const header = req.headers.authorization || '';
    const [scheme, encoded] = header.split(' ');
    if (scheme === 'Basic' && encoded) {
      const given = Buffer.from(encoded, 'base64').toString().split(':').slice(1).join(':');
      const a = Buffer.from(given);
      const b = Buffer.from(password);
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) return next();
    }
    res.set('WWW-Authenticate', 'Basic realm="Analytics"');
    res.status(401).send('Password required');
  });
}

app.get('/api/config', (req, res) => {
  res.json({ sites: source.sites(), reportSeconds: 60 });
});

app.get('/api/report', async (req, res) => {
  const range = RANGES.includes(req.query.range) ? req.query.range : '30d';
  try {
    res.set('Cache-Control', 'no-store');
    res.json(await source.report(range));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.use(express.static(path.join(__dirname, 'public')));

app.listen(PORT, () => {
  console.log(`Dashboard running at http://localhost:${PORT}`);
});
