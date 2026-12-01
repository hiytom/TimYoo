import { siteActionForHref } from '../../shared/site-actions.mjs';

const MEASUREMENT_ID = 'G-M76L0HBC81';
const disableFlag = `ga-disable-${MEASUREMENT_ID}` as const;
const PRODUCTION_HOSTS = new Set(['timyooapparel.com', 'www.timyooapparel.com']);
const initializedWindows = new WeakSet<Window>();
const preferenceCookie = 'timyoo_analytics';
const preferenceSignal = 'timyoo:analytics-preference';
type Preference = 'excluded' | 'unset';

type AnalyticsWindow = Window & {
  dataLayer?: unknown[];
  [disableFlag]?: boolean;
  gtag?: (command: string, target: string | Date, properties?: Record<string, unknown>) => void;
};

export function readPreference(browser: Window = window): Preference {
  try {
    const entry = browser.document.cookie.split(';').map(item => item.trim())
      .find(item => item.startsWith(preferenceCookie + '='));
    const value = entry?.slice(preferenceCookie.length + 1);
    return value === 'excluded' ? value : 'unset';
  } catch {
    return 'excluded';
  }
}

export function savePreference(value: Preference, browser: Window = window): boolean {
  const production = PRODUCTION_HOSTS.has(browser.location.hostname);
  try {
    browser.document.cookie = `${preferenceCookie}=${value}; Path=/; SameSite=Lax; Max-Age=${value === 'unset' ? 0 : 31536000}${production ? '; Domain=timyooapparel.com; Secure' : ''}`;
    // Verify persistence: a browser blocking cookies may silently ignore the write.
    if (value !== 'unset' && !browser.document.cookie.split(';').some(item => item.trim() === `${preferenceCookie}=${value}`)) return false;
    if (readPreference(browser) !== value) return false;
  } catch {
    return false;
  }
  try { browser.localStorage.setItem(preferenceSignal, value); } catch { /* Cookie is authoritative. */ }
  return true;
}

function mayTrack(browser: Window) {
  return PRODUCTION_HOSTS.has(browser.location.hostname) && readPreference(browser) !== 'excluded';
}

export function initializeAnalytics(browser: AnalyticsWindow = window, page: Document = document) {
  if (!PRODUCTION_HOSTS.has(browser.location.hostname) || initializedWindows.has(browser)) {
    return;
  }

  initializedWindows.add(browser);
  const excluded = readPreference(browser) === 'excluded';
  const syncExclusion = () => {
    const next = readPreference(browser) === 'excluded';
    if (next === excluded) return;
    browser[disableFlag] = next;
    browser.location.reload();
  };
  browser.addEventListener('storage', event => { if (event.key === preferenceSignal) syncExclusion(); });
  browser.addEventListener('focus', syncExclusion);
  browser.addEventListener('pageshow', syncExclusion);
  if (excluded) return;
  const dataLayer = browser.dataLayer = browser.dataLayer || [];
  browser.gtag = browser.gtag || function () { dataLayer.push(arguments); };
  browser.gtag('js', new Date());
  browser.gtag('config', MEASUREMENT_ID, {
    send_page_view: true,
    // Keep the landing URL (including UTMs) and actual referrer for GA4 attribution.
    page_location: browser.location.href,
    page_referrer: page.referrer,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });

  const script = page.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`;
  page.head.appendChild(script);
}

export function trackSiteLink(href: string | null, browser: AnalyticsWindow = window) {
  const name = siteActionForHref(href);
  if (!name || !mayTrack(browser) || !browser.gtag) return;
  try {
    browser.gtag('event', name, { send_to: MEASUREMENT_ID });
  } catch {
    // A blocked collector must not interfere with navigation.
  }
}

export function trackEmailClick(
  link: HTMLAnchorElement,
  openEmail: () => void,
  browser: AnalyticsWindow = window,
) {
  if (!mayTrack(browser) || !browser.gtag) {
    openEmail();
    return;
  }

  let opened = false;
  let timeoutId: number;
  const complete = () => {
    if (opened) return;
    opened = true;
    browser.clearTimeout(timeoutId);
    openEmail();
  };

  // The mail link must still work if analytics is blocked or never calls back.
  timeoutId = browser.setTimeout(complete, 500);
  try {
    browser.gtag('event', 'email_click', {
      send_to: MEASUREMENT_ID,
      link_id: link.id,
      link_url: link.getAttribute('href') ?? '',
      link_text: link.textContent?.trim() ?? '',
      page_path: browser.location.pathname,
      event_callback: complete,
      event_timeout: 500,
    });
  } catch {
    complete();
  }
}
