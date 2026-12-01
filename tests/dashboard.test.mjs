import assert from 'node:assert/strict';
import test from 'node:test';
import { exportPKCS8, generateKeyPair, SignJWT, jwtVerify } from 'jose';
import { onRequest } from '../functions/dashboard.js';
import { dashboardAuthorized } from '../functions/_lib/access.mjs';
import { dateWindow, readDashboard } from '../functions/_lib/ga4.mjs';
import { renderDashboard } from '../functions/_lib/dashboard-view.mjs';

const dashboardUrl = 'https://www.timyooapparel.com/dashboard/';
const env = {
  ACCESS_TEAM_URL: 'https://test-team.cloudflareaccess.com',
  ACCESS_AUD: 'test-audience',
  DASHBOARD_ALLOWED_EMAIL: 'owner@example.com',
};

test('dashboard rejects anonymous, spoofed, preview, and unsupported requests before contacting GA4', async () => {
  for (const [request, status] of [
    [new Request(dashboardUrl), 403],
    [new Request(dashboardUrl, { headers: { 'cf-access-authenticated-user-email': env.DASHBOARD_ALLOWED_EMAIL } }), 403],
    [new Request(dashboardUrl, { headers: { 'cf-access-jwt-assertion': 'invalid' } }), 403],
    [new Request('https://timyoo.pages.dev/dashboard/'), 404],
    [new Request(dashboardUrl, { method: 'POST' }), 405],
  ]) {
    const response = await onRequest({ request, env });
    assert.equal(response.status, status);
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
    assert.match(response.headers.get('X-Robots-Tag'), /noindex/);
  }
});

test('only a signed, unexpired Access token for this audience and address is accepted', async () => {
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  const signing = (options = {}) => new SignJWT({ email: options.email ?? env.DASHBOARD_ALLOWED_EMAIL })
    .setProtectedHeader({ alg: 'RS256' }).setSubject('owner')
    .setIssuer(options.issuer ?? env.ACCESS_TEAM_URL).setAudience(options.aud ?? env.ACCESS_AUD)
    .setExpirationTime(options.exp ?? '5m').sign(privateKey);
  const requestFor = token => new Request(dashboardUrl, { headers: { 'cf-access-jwt-assertion': token } });
  assert.equal(await dashboardAuthorized(requestFor(await signing()), env, () => publicKey), true);
  for (const options of [{ aud: 'another-app' }, { issuer: 'https://another.cloudflareaccess.com' },
    { email: 'stranger@example.com' }, { exp: 100 }, {}]) {
    const key = Object.keys(options).length ? publicKey : (await generateKeyPair('RS256')).publicKey;
    assert.equal(await dashboardAuthorized(requestFor(await signing(options)), env, () => key), false);
  }
});

test('dashboard uses complete Shanghai dates for 7- and 30-day periods', () => {
  const now = new Date('2026-11-30T17:00:00.000Z');
  const result = dateWindow(7, now);
  assert.equal(result.startDate, '2026-11-24');
  assert.equal(result.endDate, '2026-11-30');
  assert.equal(dateWindow(30, now).dates.length, 30);
});

test('only the server signs GA4 requests and the dashboard escapes report labels', async () => {
  const { privateKey, publicKey } = await generateKeyPair('RS256', { extractable: true });
  const gaEnv = { GA4_SERVICE_ACCOUNT_JSON: JSON.stringify({
    type: 'service_account', client_email: 'ga@example.com', private_key: await exportPKCS8(privateKey),
  }) };
  const batches = [];
  const fetcher = async (url, request) => {
    if (url === 'https://oauth2.googleapis.com/token') {
      const { payload } = await jwtVerify(request.body.get('assertion'), publicKey, { audience: url });
      assert.equal(payload.scope, 'https://www.googleapis.com/auth/analytics.readonly');
      return Response.json({ access_token: 'test-token' });
    }
    assert.match(url, /^https:\/\/analyticsdata\.googleapis\.com\//);
    assert.equal(request.headers.Authorization, 'Bearer test-token');
    const { requests } = JSON.parse(request.body);
    batches.push(requests.length);
    assert.deepEqual(requests[0].dateRanges, [{ startDate: '2026-11-24', endDate: '2026-11-30' }]);
    const reports = requests.map(query => {
      const dimensions = query.dimensions.map(({ name }) => name);
      if (dimensions[0] !== 'sessionSourceMedium') return { rows: [] };
      return {
        dimensionHeaders: query.dimensions, metricHeaders: query.metrics,
        rows: [{ dimensionValues: [{ value: '<script>alert(1)</script>' }],
          metricValues: [{ value: '7' }, { value: '2' }] }],
      };
    });
    return Response.json({ reports });
  };
  const data = await readDashboard(gaEnv, 7, fetcher, new Date('2026-11-30T17:00:00Z'));
  assert.deepEqual(batches.sort(), [3, 5]);
  assert.deepEqual(data.daily.at(-1), { date: '2026-11-30' });
  const html = renderDashboard(data, 7);
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.match(html, /noindex,nofollow/);
  assert.match(html, /\/dashboard\/\?days=7" aria-current="page"/);
  assert.ok(!html.includes('PRIVATE KEY'));
});
