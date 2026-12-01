import { dashboardAuthorized } from './_lib/access.mjs';
import { readDashboard } from './_lib/ga4.mjs';
import { renderDashboard } from './_lib/dashboard-view.mjs';

const headers = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
};

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  if (url.hostname !== 'www.timyooapparel.com' || !['/dashboard', '/dashboard/'].includes(url.pathname)) {
    return new Response('Not found', { status: 404, headers });
  }
  if (request.method !== 'GET') {
    return new Response('Method not allowed', { status: 405, headers: { ...headers, Allow: 'GET' } });
  }
  if (!await dashboardAuthorized(request, env)) {
    return new Response('Access denied', { status: 403, headers });
  }
  try {
    const days = url.searchParams.get('days') === '30' ? 30 : 7;
    const data = await readDashboard(env, days);
    return new Response(renderDashboard(data, days), {
      headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' },
    });
  } catch {
    return new Response('看板暂时无法读取 GA4，请稍后重试。', {
      status: 503, headers: { ...headers, 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}
