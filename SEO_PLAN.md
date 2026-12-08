# 印记相机 WaterCam · SEO 与推广执行计划

> 原则：零侵入核心引擎，先用现有免费托管地址跑通搜索收录与社媒获客，验证转化后再决定是否绑定独立域名。

---

## 一、已完成落地的站内 SEO 基建（P0）

1. **全站 Meta / Open Graph / Twitter Card**：
   - `index.html`：主工作台，聚焦「在线水印相机 / 本地零上传 / 照片加时间地点水印 / EXIF 控制 / PWA 离线」。
   - `intro.html`：产品介绍与三步上手攻略页，优化截图 `alt` 描述，页脚 `.md` 直链替换为 GitHub 仓库链接。
   - `calibrate.html`：模板精校工作台，聚焦「可视化水印排版 / 叠图对照 / JSON 模板导出」。
   - `test_v2.html`：已添加 `<meta name="robots" content="noindex, nofollow" />`，防止测试页被误收录。
2. **结构化数据（JSON-LD）**：
   - `index.html` 内置 `WebApplication` + `FAQPage`（与页面 FAQ 严格一一对应）。
   - `intro.html` 内置 `WebApplication`。
3. **语义与内链优化**：
   - `index.html` 品牌标题升级为唯一 `<h1>`，顶栏新增「使用指南」直达 `intro.html`。
   - `index.html` 底部新增非侵入式「功能简介 + 折叠 FAQ」区块（零改动核心工作台与 JS）。
4. **CDN 预连接与爬虫控制**：
   - `index.html` / `calibrate.html` 增加 `preconnect` / `dns-prefetch` 加速字体 CDN 握手。
   - 新增根目录 `robots.txt`，放行主站并屏蔽 `/test_v2.html` 与 `/vault/`。

---

## 二、关键词矩阵与合规边界

**合规红线**：推广文案与页面标题**严禁使用**「修改定位打卡 / 考勤造假 / 伪造打卡」等敏感擦边词，避免被搜索引擎、小红书、微信限流或拦截。

| 分类 | 核心目标词 | 承接页面 |
| :--- | :--- | :--- |
| 核心工具词 | 在线水印相机、网页版水印相机、免费水印相机、图片加时间地点水印 | `index.html` |
| 隐私痛点词 | 本地照片加水印不上传、照片清除 EXIF 隐私、修改 EXIF 拍摄时间、网页版图片去定位 | `index.html` / `intro.html` |
| 场景长尾词 | 工程巡检水印照片、外勤工作照加时间地点、老照片补日期水印、旅行照片时间水印 | `intro.html` / 后续专题页 |
| 定制进阶词 | 自定义水印模板、自定义公司 Logo 水印相机、PWA 离线水印相机 | `calibrate.html` / `intro.html` |

---

## 三、线上部署地址与站长平台提交清单

- **线上地址（已确认）**：`https://watercam.pages.dev`
- **部署机制（实测排坑）**：最初以为 `git push` 会自动触发 Cloudflare Pages 同步，实测发现 `watercam` 项目当前为 **Direct Upload 模式**（未绑定 GitHub 自动构建）。因此每次发版在 `git push` 后，需执行 `npx wrangler pages deploy . --project-name=watercam`（或在 Cloudflare 控制台将其绑定至 `yoyoset/watercam`）。
- **已补齐**：全站 `canonical`、`og:url`、绝对路径 `og:image`（`1024×640`）、`sitemap.xml` 与 `robots.txt` 中的 `Sitemap` 声明。

**待用户手动完成（仅需 3 分钟，涉及账号登录验证）**：
1. [Google Search Console](https://search.google.com/search-console) — 添加资源 `https://watercam.pages.dev`，提交 `sitemap.xml`。
2. [Bing Webmaster Tools](https://www.bing.com/webmasters) — 可直接从 GSC 一键导入，覆盖必应及部分 AI 搜索。
3. [Cloudflare Web Analytics](https://dash.cloudflare.com/) — 开启免费无 Cookie 流量统计。

> 提示：推广前务必用**关闭代理的手机 4G/5G 网络**实测 `https://watercam.pages.dev` 打开速度；若国内部分网络直连受阻，建议后期绑定独立域名再大规模发帖。

---

## 四、后续增长路线（P1~P2）

### P1：静态场景着陆页（验证有自然搜索后再扩充）
- `guides/photo-timestamp-watermark.html` — 免费在线给照片加时间地点水印（不上传服务器）
- `guides/remove-photo-exif.html` — 手机照片一键清除 EXIF 定位与设备隐私
- `guides/field-work-watermark.html` — 工程外勤/巡检照片水印排版在线工具
- `guides/pwa-offline-camera.html` — 免下载 App：把网页水印相机添加到手机桌面离线使用

### P2：中文生态“广义 SEO”与外链分发
1. **首批种子用户与高权重外链**：V2EX（分享创造）、少数派 Matrix、小众软件、掘金、GitHub Topics（`watermark`、`pwa`、`exif`、`canvas`、`privacy`、`offline-first`）。
2. **搜索截流内容（小红书 / 知乎 / B站）**：
   - 选题 1：「不想下满屏广告的水印相机 App？做一个纯本地零上传的网页版 PWA」
   - 选题 2：「发朋友圈前如何一键清除照片 GPS 定位和设备 EXIF？」
   - 选题 3：「给老照片/旅行照片补时间地点水印，并自动同步相册时间线」
   - 引导用户搜索品牌词 **「印记相机 WaterCam」**。
