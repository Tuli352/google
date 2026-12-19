# GA live dashboard

One dashboard for several Google Analytics 4 properties that updates by itself.

- **Period views** (7, 30 or 90 days): sessions, users, page views, engagement, daily chart, channels, top pages, countries, devices and key events. Refreshes every 60 seconds.
- Switch between all sites combined or any single site.
- Refreshing pauses while the browser tab is hidden and catches up when you return.

A small Node server calls the Google Analytics Data API and the page reads from that server. The Google key never reaches the browser.

## Connect your real data

### 1. Create a Google service account

1. Go to https://console.cloud.google.com and create or pick a project.
2. Open **APIs & Services > Library**, search for **Google Analytics Data API** and click **Enable**.
3. Open **IAM & Admin > Service accounts > Create service account**. Give it any name, finish the wizard.
4. Open the new service account, go to **Keys > Add key > Create new key > JSON**. A file downloads.
5. Copy the service account's email address (it ends in `.iam.gserviceaccount.com`).

### 2. Let it read your properties

In Google Analytics (analytics.google.com), for each website:
**Admin > Property access management > + > Add users**, paste the service account email, role **Viewer**.

Tip: if all your properties sit in one Analytics account, add the email once at **Account access management** instead.

### 3. Configure

```
cp .env.example .env
```

Edit `.env`:

- `GA_PROPERTIES`: your property IDs and names. Find an ID under **Admin > Property details**. The three IDs already in the file are the ones found for your sites, so check they match.
- `GOOGLE_APPLICATION_CREDENTIALS`: path to the downloaded JSON key (put the file in this folder, for example `service-account.json`).

### 4. Run

```
npm install
npm start
```

Open http://localhost:3000.

If a site shows a red message at the top, the text says what to fix (usually: the service account is not added to that property yet).

## Put it online

Any host that runs Node 18 or newer works (Render, Railway, Fly.io, a VPS).

- Set the same values from `.env` as environment variables on the host.
- Hosts without files cannot hold the key file, so paste the whole JSON on one line into `GA_SERVICE_ACCOUNT_JSON` instead.
- Set `DASHBOARD_PASSWORD` so only people with the password can see your analytics. The browser will ask for it (any username works).

## Files

```
server.js        web server and the API routes
src/ga.js        talks to Google Analytics (reports), with caching
public/          the page: index.html, styles.css, app.js
.env.example     settings template
```

## Good to know

- **Reports are GA4's normal reports.** Google can take hours to finish processing a day, so today's totals may rise after you first see them.
- **Users in the all-sites view are a sum.** GA4 cannot count one person across separate properties, so a visitor to two of your sites counts twice there.
- **Quotas.** The server keeps each report for 60 seconds, so many open browser tabs share one call to Google. Change this with `REPORT_CACHE_SECONDS`.
- **"Today"** follows the time zone in `DASHBOARD_TZ` (default Africa/Nairobi). Set it to your Analytics property's time zone if they differ.
- Up to 8 sites get their own colour.
