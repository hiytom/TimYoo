import { siteClickEvents } from '../../shared/site-actions.mjs';

const labels = {
  products_nav_click: '产品区导航',
  case_studies_click: '案例入口',
  about_nav_click: '关于我们入口',
  factory_click: '工厂介绍入口',
  chef_wear_click: '厨师服入口',
  aprons_click: '围裙入口',
  casuals_click: '休闲服入口',
  email_click: '邮件询盘入口',
  linkedin_click: 'LinkedIn 外链',
};
const pageLabels = {
  '/': '首页',
  '/southeast-asia-garment-factory/': '工厂介绍',
  '/products/chef-wear/': '厨师服',
  '/products/aprons/': '围裙',
  '/products/casuals/': '休闲服',
};
const escape = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const count = value => Number.isFinite(value) && value > 0 ? value : 0;
const number = value => count(value).toLocaleString('zh-CN');
function average(seconds, denominator) {
  if (!denominator) return '—';
  const rounded = Math.round(count(seconds) / denominator);
  return rounded >= 60 ? `${Math.floor(rounded / 60)} 分 ${rounded % 60} 秒` : `${rounded} 秒`;
}

const styles = `
  :root{color-scheme:light;--ink:#182722;--sub:#50635b;--border:#dce5df;--green:#176a51;--fill:#eaf4ef;--bg:#f6f8f6}
  *{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,sans-serif}
  a{color:var(--green);text-underline-offset:4px}a:focus-visible{outline:2px solid var(--green);outline-offset:4px}
  header{background:#fff;border-bottom:1px solid var(--border)}.wrap{max-width:1140px;margin:0 auto;padding-inline:24px}
  header .wrap{min-height:56px;display:flex;align-items:center;justify-content:space-between;gap:16px}
  .brand{font-weight:750}.quiet{color:var(--sub)}main{padding-block:30px 46px}.top{display:flex;justify-content:space-between;align-items:end;flex-wrap:wrap;gap:14px}h1,h2,p{margin:0}
  h1{font-size:28px;line-height:1.22}h2{font-size:17px}.period{margin-top:6px;color:var(--sub);font-size:13px}
  .range{display:flex;gap:4px;padding:4px;border:1px solid var(--border);border-radius:7px;background:white;white-space:nowrap}
  .range a{min-width:76px;padding:6px 12px;border-radius:4px;text-decoration:none;text-align:center;color:var(--sub)}
  .range a[aria-current]{background:var(--fill);color:var(--green);font-weight:700}.range a:hover{background:var(--fill)}
  .stats{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));margin:24px 0 26px;border-block:1px solid var(--border);background:white}
  .stat{padding:15px 16px;border-right:1px solid var(--border)}.stat:last-child{border-right:0}
  .stat-label{font-size:13px;color:var(--sub)}.stat-value{margin-top:5px;font-size:24px;font-weight:750;font-variant-numeric:tabular-nums}
  .stats .stat:last-child strong{color:var(--green)}.grid{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:26px}
  .reports{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px;margin-top:28px}
  section,.reports>*{min-width:0}.report-title{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:8px}
  small{font-size:12px;color:var(--sub)}table{border-collapse:collapse;width:100%;text-align:left;table-layout:fixed;font-size:13px}
  th,td{border-bottom:1px solid var(--border);padding:8px 8px 8px 0;overflow-wrap:anywhere}
  thead th{color:var(--sub);font-weight:600;background:var(--bg);position:sticky;top:0}tbody th{font-weight:550}
  .numeric{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}.scroll{max-height:360px;overflow:auto}
  .trend th:first-child{width:24%}.trend th:nth-child(2){width:34%}.compact th:first-child{width:60%}
  .barline{display:grid;grid-template-columns:minmax(12px,1fr) minmax(25px,auto);align-items:center;gap:7px}
  .track{height:6px;border-radius:3px;background:var(--fill);overflow:hidden}.track i{display:block;height:100%;width:var(--bar);background:var(--green)}
  .notice{padding:9px 12px;margin:0 0 18px;background:#fff4d8;color:#664f14;border-left:3px solid #a9790e}
  footer{margin-top:28px;padding-top:13px;border-top:1px solid var(--border);color:var(--sub);font-size:12px}
  @media(max-width:800px){.reports{grid-template-columns:repeat(2,minmax(0,1fr))}.stat-value{font-size:20px}}
  @media(max-width:620px){.wrap{padding-inline:16px}main{padding-top:22px}.stats{grid-template-columns:repeat(2,minmax(0,1fr))}
  .stat{border-bottom:1px solid var(--border)}.stat:nth-child(even){border-right:0}.stat:last-child{grid-column:1/-1;border-bottom:0}
  .grid,.reports{grid-template-columns:minmax(0,1fr);gap:22px}.trend th:nth-child(2){width:30%}}
`;

function table(headers, rows, className = '') {
  return `<table class="${className}"><thead><tr>${headers.map((label, i) => `<th scope="col" class="${i ? 'numeric' : ''}">${label}</th>`).join('')}</tr></thead><tbody>${rows.length
    ? rows.map(([label, ...values]) => `<tr><th scope="row">${label}</th>${values.map(value => `<td class="numeric">${value}</td>`).join('')}</tr>`).join('')
    : `<tr><td colspan="${headers.length}" class="quiet">所选日期没有记录</td></tr>`}</tbody></table>`;
}

export function renderDashboard(data, days) {
  const { period, overview, daily, actions, actionsBySource, sources, pages, countries, partial } = data;
  const byAction = new Map(actions.map(row => [row.eventName, row]));
  const stats = [
    ['活跃用户', number(overview.activeUsers)], ['访问次数', number(overview.sessions)],
    ['页面浏览', number(overview.screenPageViews)], ['平均互动 / 次', average(overview.userEngagementDuration, overview.sessions)],
    ['邮件点击', number(byAction.get('email_click')?.eventCount)],
  ];
  const maxSessions = Math.max(1, ...daily.map(row => count(row.sessions)));
  const trend = daily.map(row => [
    escape(row.date.slice(5)),
    `<span class="barline"><span class="track" aria-hidden="true"><i style="--bar:${Math.round(100 * count(row.sessions) / maxSessions)}%"></i></span>${number(row.sessions)}</span>`,
    number(row.activeUsers), number(row.screenPageViews),
  ]);
  const eventRows = ['email_click', 'linkedin_click', ...siteClickEvents].map(name => [
    labels[name], number(byAction.get(name)?.eventCount), number(byAction.get(name)?.totalUsers),
  ]);
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>网站访问看板 | TIMYOO</title><style>${styles}</style></head><body>
  <header><div class="wrap"><span class="brand">TIMYOO <span class="quiet">/</span> 数据中心</span><a href="/cdn-cgi/access/logout">退出登录</a></div></header>
  <main class="wrap">
    <div class="top"><div><h1>网站访问看板</h1><p class="period">${period.startDate} 至 ${period.endDate} · 上海时间 · GA4</p></div>
    <nav class="range" aria-label="报告日期">${[7, 30].map(n => `<a href="/dashboard/?days=${n}"${n === days ? ' aria-current="page"' : ''}>近 ${n} 天</a>`).join('')}</nav></div>
    <div class="stats">${stats.map(([label, value]) => `<div class="stat"><div class="stat-label">${label}</div><strong class="stat-value">${value}</strong></div>`).join('')}</div>
    ${partial ? '<p class="notice">本期部分数据受 GA4 的隐私阈值或抽样影响。</p>' : ''}
    <div class="grid">
      <section aria-labelledby="trend"><div class="report-title"><h2 id="trend">每日访问</h2></div><div class="scroll" tabindex="0">${table(['日期', '访问次数', '用户', '浏览'], trend, 'trend')}</div></section>
      <section aria-labelledby="clicks"><div class="report-title"><h2 id="clicks">入口点击</h2></div>${table(['入口', '次数', '人数'], eventRows, 'compact')}</section>
    </div>
    <div class="reports">
      <section><div class="report-title"><h2>访问来源</h2><small>前 12 项</small></div>${table(['来源 / 媒介', '访问次数'], sources.map(row => [escape(row.sessionSourceMedium), number(row.sessions)]), 'compact')}</section>
      <section><div class="report-title"><h2>热门页面</h2><small>前 12 项</small></div>${table(['页面', '浏览'], pages.map(row => [escape(pageLabels[row.pagePath] ?? row.pagePath), number(row.screenPageViews)]), 'compact')}</section>
      <section><div class="report-title"><h2>访客地区</h2><small>前 12 项</small></div>${table(['国家 / 地区', '用户'], countries.map(row => [escape(row.country), number(row.activeUsers)]), 'compact')}</section>
    </div>
    <section class="reports"><div><div class="report-title"><h2>入口点击 · 按来源</h2><small>前 12 项</small></div>${table(['入口 / 来源', '点击'], actionsBySource.map(row => [
      `${escape(labels[row.eventName])} <small>${escape(row.sessionSourceMedium)}</small>`, number(row.eventCount),
    ]), 'compact')}</div></section>
    <footer>不含今天。GA4 数据可能延迟；按来源或地区分组的数据不一定能与总数相加对齐。邮件点击不等于发送邮件。</footer>
  </main></body></html>`;
}
