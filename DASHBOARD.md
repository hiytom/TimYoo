# TIMYOO 私有访问看板

上线地址：`https://www.timyooapparel.com/dashboard/`。只在正式 `www` 域名提供看板，不在官网导航、站点地图或静态构建中公开。看板默认显示上海时间最近 7 个完整自然日，也可选 30 天。

## Cloudflare 配置

1. 在 Cloudflare Zero Trust 的 **Access > Applications** 中新建自托管应用，公开主机名为 `www.timyooapparel.com`，只保护 `/dashboard` 和 `/dashboard/*`，不要保护整个网站。登录方式可用邮箱一次性验证码。Allow 策略仅允许看板管理员的准确邮箱，不允许 Everyone，不使用 Bypass。
2. 在这个 Access 应用的详情里复制 Audience (AUD) 标识。在 Cloudflare Pages 项目的 **Production > Settings > Variables and Secrets** 设置以下值。测试环境和 Preview 不需要这些绑定。

   | 变量 | 值 |
   | --- | --- |
   | `ACCESS_TEAM_URL` | Cloudflare One 团队 URL（`https://团队名.cloudflareaccess.com`） |
   | `ACCESS_AUD` | 上一步的应用 AUD |
   | `DASHBOARD_ALLOWED_EMAIL` | 与 Allow 策略完全相同的邮箱 |
   | `GA4_SERVICE_ACCOUNT_JSON` | **加密 Secret**，现有只读服务账号 JSON 的完整内容，不写入 Git、普通环境变量、浏览器或聊天 |
   | `GA4_PROPERTY_ID` | 可选，默认 `543672900` |

3. 保持 Cloudflare Pages 的现有构建命令及输出目录（`npm run build`、`dist`），从项目根目录部署，使 Pages 打包根目录的 `functions/`。普通公开页面由 Astro 静态提供；`public/_routes.json` 只在看板路径调用 Pages Function。
4. 上线后验证：无痕浏览器访问看板首先显示 Access 登录页，获准邮箱登录后才显示汇总；非白名单邮箱和 `pages.dev` 不得看到任何 GA4 数据；访问官网首页不要求登录。看板不加载 GA4 前端标签，不影响网站统计；测试官网时可按 [GA4 说明](./GA4_REPORTING.md) 排除自己的浏览器。

服务器会验证 Cloudflare Access 令牌的签名、有效期、签发方、Audience 和邮箱；配置不完整时拒绝访问。报告通过只读 GA4 Data API 查询，不另建数据库、不缓存到公共 CDN、不把任何凭据发给看板浏览器。

## 点击指标

- 新事件：`products_nav_click`、`case_studies_click`、`about_nav_click`、`factory_click`、`chef_wear_click`、`aprons_click`、`casuals_click`。按目标链接统计，站内不同位置指向同一目标时归到同一个事件。
- 邮件继续用 `email_click`，LinkedIn 继续用 GA4 的出站 `click`。没有另外发送一份同名事件。看板中的「入口点击 · 按来源」不含 LinkedIn 的自动出站事件。
- 新埋点只会从上线后开始记录，没有历史回填。启用后在 GA4 实时报告中用独立测试浏览器检查各事件，无需注册自定义维度。邮箱点击不代表邮件发送成功。

参考：[Cloudflare Access 自托管应用](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/)、[Pages Functions 绑定与 Secret](https://developers.cloudflare.com/pages/functions/bindings/)。
