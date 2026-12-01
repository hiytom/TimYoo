import { importPKCS8, SignJWT } from 'jose';
import { siteClickEvents } from '../../shared/site-actions.mjs';

const timeZone = 'Asia/Shanghai';
const tokenUrl = 'https://oauth2.googleapis.com/token';
const metrics = ['activeUsers', 'sessions', 'screenPageViews', 'userEngagementDuration'];

export function dateWindow(days, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(now);
  const part = type => Number(parts.find(item => item.type === type).value);
  const today = Date.UTC(part('year'), part('month') - 1, part('day'));
  const dates = Array.from({ length: days }, (_, i) =>
    new Date(today - (days - i) * 86400000).toISOString().slice(0, 10));
  return { dates, startDate: dates[0], endDate: dates.at(-1) };
}

function filter(fieldName, values) {
  return { filter: { fieldName, inListFilter: { values, caseSensitive: true } } };
}

function buildReports({ startDate, endDate }) {
  const tracked = filter('eventName', ['email_click', ...siteClickEvents]);
  const report = (dimensions, metricNames, extra = {}) => ({
    dateRanges: [{ startDate, endDate }],
    dimensions: dimensions.map(name => ({ name })),
    metrics: metricNames.map(name => ({ name })),
    ...extra,
  });
  const top = metricName => ({ limit: '12', orderBys: [{ metric: { metricName }, desc: true }] });
  return {
    overview: report([], metrics),
    daily: report(['date'], metrics),
    sources: report(['sessionSourceMedium'], ['sessions', 'activeUsers'], top('sessions')),
    pages: report(['pagePath'], ['screenPageViews'], top('screenPageViews')),
    countries: report(['country'], ['activeUsers'], top('activeUsers')),
    actions: report(['eventName'], ['eventCount', 'totalUsers'], {
      dimensionFilter: tracked,
    }),
    actionsBySource: report(['eventName', 'sessionSourceMedium'], ['eventCount'], {
      dimensionFilter: tracked, ...top('eventCount'),
    }),
    linkedin: report([], ['eventCount', 'totalUsers'], {
      dimensionFilter: { andGroup: { expressions: [
        filter('eventName', ['click']),
        filter('linkDomain', ['linkedin.com', 'www.linkedin.com']),
      ] } },
    }),
  };
}

function parseRows(report) {
  return (report.rows ?? []).map(row => Object.fromEntries([
    ...(report.dimensionHeaders ?? []).map(({ name }, index) => [name, row.dimensionValues[index].value]),
    ...(report.metricHeaders ?? []).map(({ name }, index) => [name, Number(row.metricValues[index].value)]),
  ]));
}

async function post(url, body, contentType, fetcher, token) {
  const response = await fetcher(url, {
    method: 'POST',
    body,
    headers: { 'Content-Type': contentType, ...(token && { Authorization: `Bearer ${token}` }) },
    signal: AbortSignal.timeout(8000),
    redirect: 'error',
  });
  if (!response.ok) throw new Error(`Analytics API returned ${response.status}`);
  return response.json();
}

export async function readDashboard(env, days, fetcher = fetch, now = new Date()) {
  const key = JSON.parse(env.GA4_SERVICE_ACCOUNT_JSON ?? '{}');
  const property = env.GA4_PROPERTY_ID ?? '543672900';
  if (key.type !== 'service_account' || !key.client_email || !key.private_key || !/^\d+$/.test(property)) {
    throw new Error('Analytics configuration is missing or invalid');
  }

  const signingKey = await importPKCS8(key.private_key, 'RS256');
  const assertion = await new SignJWT({ scope: 'https://www.googleapis.com/auth/analytics.readonly' })
    .setProtectedHeader({ alg: 'RS256' })
    .setIssuer(key.client_email)
    .setAudience(tokenUrl)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(signingKey);
  const { access_token: token } = await post(tokenUrl, new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion,
  }), 'application/x-www-form-urlencoded', fetcher);
  if (typeof token !== 'string' || !token) throw new Error('Analytics token missing');
  const period = dateWindow(days, now);
  const entries = Object.entries(buildReports(period));
  const endpoint = `https://analyticsdata.googleapis.com/v1beta/properties/${property}:batchRunReports`;
  const batches = await Promise.all([entries.slice(0, 5), entries.slice(5)].map(async batch => {
    const response = await post(endpoint, JSON.stringify({ requests: batch.map(([, report]) => report) }),
      'application/json', fetcher, token);
    if (response.reports?.length !== batch.length) throw new Error('Incomplete analytics reports');
    return response.reports;
  }));
  const result = batches.flat();
  const values = Object.fromEntries(entries.map(([name], index) => [name, parseRows(result[index])]));
  const overview = values.overview[0] ?? {};
  const byDate = new Map(values.daily.map(row => [row.date, row]));
  return {
    period,
    overview,
    daily: period.dates.map(date => ({ ...byDate.get(date.replaceAll('-', '')), date })),
    actions: [...values.actions, ...values.linkedin.map(row => ({ ...row, eventName: 'linkedin_click' }))],
    actionsBySource: values.actionsBySource,
    sources: values.sources,
    pages: values.pages,
    countries: values.countries,
    partial: result.some(report => report.metadata?.subjectToThresholding || report.metadata?.samplingMetadatas?.length),
  };
}
