# 多账本与多币种（1.6，2026-12-18）

输入：`outputs/twofold/`的1.5源码和现有线上账本。
输出：[原网址](https://lulu-ledger.jyzhang0222.workers.dev)的1.6更新、`outputs/噜噜记账-Cloudflare.zip`、`outputs/噜噜记账-界面预览.html`与`outputs/噜噜记账-上线与使用.md`。

新增：`migrations/0006_multibook.sql`、`migrations/0007_entry_currency.sql`、`static/currency.js`、`src/rates.js`、`tests/books.test.js`、`tests/book_currency.test.js`、`tests/currency.test.js`、`tests/multicurrency.test.js`、`tests/rates.test.js`、`tests/rates-api.test.js`。
修改：`src/worker.js`、`static/app.js`、`static/domain.js`、`static/typography.css`、`static/fonts/zcool-kuaile-ui.woff`、`tests/d1-adapter.js`、`tests/privacy.test.js`、`tests/categories.test.js`、`build-preview.mjs`、`package.json`、`package-lock.json`、README/TESTING/本说明，以及上述同级预览/使用说明/ZIP。
未改动：0001–0005历史迁移、密码认证、分账/个人承担额算法、18张噜噜动图和随机选择逻辑、现有分类名称/归档/最近使用规则、钱包归档规则、仅月预算规则与真实账号密钥配置。

可新建/切换旅行等独立账本，直接与已有伙伴共同记账；每笔可选择15种原币并换算为账本统计币种，保存原币与折合金额和汇率信息。参考汇率可自动获取，允许手填汇率或实际扣款；已有金额后不能直接改账本统计币种。保留个人隐私、各账本权限与陈旧表单/并发金额校验。

验证：80项自动测试全部通过；320/390px手机操作验证通过；预览脚本语法检查和Cloudflare dry-run通过。发布前私有备份，应用0006/0007，升级前后9张业务表的历史行计数与内容哈希完全一致。线上5个资源逐字节一致，4个未登录接口拒绝401，7次迁移确认。版本`ab7ddd8d-d066-4dfc-85a7-55f69656db3f`。生产数据未写测试消费。

参考汇率使用免费无密钥Frankfurter，仅发送币种/日期；网络失败可手填，不使用今天汇率替代过去。ZIP不含`.local`、`node_modules`、数据库、密码摘要或生产配置。

---

# 钱包编辑/删除、仅月预算与精简小字（1.5）

输入：线上1.4；输出：同一网站的1.5、源码/预览/ZIP及使用说明。
新增：`migrations/0005_wallet_archive.sql`、`tests/wallets.test.js`。
修改：`src/worker.js`、`static/app.js`、`static/typography.css`、`static/fonts/zcool-kuaile-ui.woff`、`tests/d1-adapter.js`、`tests/migration.test.js`、`tests/categories.test.js`、`tests/ui.test.js`、package/lock及文档/预览/ZIP。
未改动：0001–0004历史迁移、分账/个人承担额算法、密码认证、分类归档与最近使用规则、18张噜噜动图与随机机制、实际用户密码配置。

钱包仅本人可改名/归档/恢复，历史记录保留；只显示/设置月预算，其他周期保留趋势总结，已有非月预算不删除；移除重复计算介绍小字。36测试及本机手机UI流程通过；发布前已私有备份。0005已应用，1.5已发布，线上资源比对、钱包入口和四周期预算显示检查通过；真实用户数据未进行测试修改。

---

# 分类删除与最近使用排序（1.4）

输入：线上1.3版；输出：同一正式网址的1.4更新、源码/预览/ZIP。
新增：`migrations/0004_category_archive_usage.sql`。
修改：`src/worker.js`、`static/categories.js`、`static/app.js`、`static/typography.css`、`static/fonts/zcool-kuaile-ui.woff`、`tests/d1-adapter.js`、`tests/categories.test.js`、`tests/migration.test.js`、package/lock、README/TESTING/ASSETS/本说明及同级预览/使用说明/ZIP。
未改动：0001/0002/0003历史迁移、默认分类名称、密码认证、分账/个人承担额计算、18张动图与随机逻辑、实际账号配置。

分类删除为可恢复归档，旧账和预算保留；最近使用按本人成功保存时间排序，跨手机同步且个人记录不泄露给对方。33项测试与本机浏览器删除/恢复/旧账/补记排序检查通过；更新前已保存私有数据库备份。

---

# 自定义分类与图标（1.3）

输入：线上噜噜记账1.2版；输出：同一正式网址更新、源码/预览/ZIP。

新增：`migrations/0003_categories.sql`、`static/categories.js`、`tests/categories.test.js`。
修改：`src/worker.js`、`static/app.js`、`static/domain.js`、`static/typography.css`、`static/fonts/zcool-kuaile-ui.woff`、`tests/d1-adapter.js`、`tests/migration.test.js`、`dev-server.mjs`、`build-preview.mjs`、`package.json`、`package-lock.json`、README/ASSETS/TESTING/本说明及同级预览/ZIP。
未改动：0001/0002迁移、密码认证模块、分账与个人承担额计算、18张噜噜动图及随机逻辑、用户账号配置与密码摘要。

奶茶统一更名为饮品；购物新增；共同自定义分类双方可用，个人分类/图标仅自己可见；默认及新增分类均可换emoji。历史账单及预算只更改奶茶分类名称，金额和归属不变。

29项测试通过，真实手机尺寸的本机UI流程通过；线上更新前已做私有D1备份，备份和实际配置不包含在ZIP中。已完成生产迁移和发布，资源字节比对与已登录界面只读检查通过，真实账本未写入测试数据。

---

# 已上线（2026-12-12）

正式网址：https://lulu-ledger.jyzhang0222.workers.dev

新建Cloudflare Worker lulu-ledger与D1数据库lulu-ledger；保留账号Free计划，未购买域名或升级套餐。运行0001/0002迁移并发布32个静态文件，上传AUTH_SECRET与LOGIN_ACCOUNTS两个Secrets。

本轮仅更新README、TESTING、本说明与同级「噜噜记账-上线与使用.md」及ZIP；本机生产配置和账号摘要位于.local，未加入ZIP。应用代码、用户选定3号字体、账单隐私和随机动图规则未改动。

验证：23项本地测试、公网静态资源/认证拦截检查、390px真实登录页通过。尚待用户真实登录与双手机邀请同步验收。

---

# 本机账号保存修复

修改`configure-login.mjs`：将Referrer-Policy改为same-origin，保留严格同源POST校验；支持临时测试目录和动态测试端口。新增`tests/setup.test.js`；更新TESTING和本说明、同级ZIP。

验证：23项测试通过；Chrome在隔离旧版页面复现403，在修复版原生表单提交成功；生成的摘要配置可用于登录。真实用户账号文件未创建或修改。账单业务与用户选定3号字体未变。

---

# 用户选定3号字体

新增`static/setup.css`、`static/fonts/zcool-kuaile-ui.woff`及OFL许可；更新`static/typography.css`、`static/index.html`、`configure-login.mjs`、`build-preview.mjs`、README/ASSETS/TESTING及本说明、同级预览与ZIP。其余账单、隐私、登录验证、数据库及动图规则不变。

修复设置页旧进程导致字体未生效的问题；当前网站与设置页都实际使用站酷快乐体。22项测试、构建检查与320/390px浏览器检查通过。仍待本机设置账号及Cloudflare授权，尚未上线。

---

# 字体与排版调整

本轮修改：`static/index.html`、`build-preview.mjs`、`configure-login.mjs`、`ASSETS.md`、`TESTING.md`、本说明及同级独立预览/ZIP。
新增：`static/typography.css`、`static/fonts/noto-sans-sc-ui.woff`、`static/fonts/nunito.woff`及各自OFL许可证。
未改动：登录认证逻辑、数据库迁移、账单隐私、金额计算、18张噜噜动图及其随机逻辑。
验证：22项测试通过；320/390px手机宽度无溢出；字体在部署版本地加载、在独立预览中内嵌。

---

# 免费密码登录版更新

本轮输入：现有噜噜记账1.1版。输出：1.2版源码、独立预览与Cloudflare ZIP。

修改：`src/worker.js`、`static/app.js`、`dev-server.mjs`、`wrangler.jsonc`、`.dev.vars.example`、`.gitignore`、`package.json`、`package-lock.json`、`tests/api.test.js`、`tests/privacy.test.js`、`README.md`、`TESTING.md`、本说明。
新增：`src/password.js`、`configure-login.mjs`、`tests/password.test.js`。
未改动：金额与隐私统计规则、数据库迁移、18张动图、随机选图逻辑、预算与分账界面。

22项测试通过，Worker dry-run成功（30.10KiB / gzip8.93KiB）。默认密码登录，不需要域名、EMAIL绑定或邮件服务。仅本机设置页写入`.local/`，ZIP排除该目录与全部本地密钥。尚待用户配置账号及Cloudflare授权后部署，生产免费额度下的登录耗时仍需实测。

---

# 噜噜记账交付说明

输入：本项目现有源码、用户提供的水豚噜噜参考图、6个网络合集295张来源图片。参考原图未修改。

输出：`twofold/` 可部署源码、同级 `噜噜记账-界面预览.html`、`噜噜记账-Cloudflare.zip`。295张素材研究图库独立保存，不随应用部署。

本轮修改文件：
- `src/worker.js`：个人记录与预算权限、邀请合并。
- `static/domain.js`：个人消费加共同承担额统计、日期检查。
- `static/app.js`、`static/style.css`、`static/index.html`、`static/manifest.webmanifest`：噜噜手机界面、独立个人/共同视图。
- `static/lulu.js`、`static/assets/*.png`：18张无配字APNG、分页面随机且避免紧邻重复。
- `migrations/0002_personal_shared.sql`：保留旧共同记录的增量迁移。
- `tests/domain.test.js`、`tests/d1-adapter.js`、`tests/privacy.test.js`、`tests/migration.test.js`、`tests/ui.test.js`、`tests/lulu.test.js`：统计、隐私、迁移、交互及随机逻辑验证。
- `build-preview.mjs`、`package.json`、`package-lock.json`、`README.md`、`ASSETS.md`、`TESTING.md`、`ROADMAP.md`、本说明：预览构建、来源及部署文档。

未改动：`migrations/0001_init.sql`、`wrangler.jsonc` 的资源配置占位符、`.dev.vars.example`、`.gitignore`、`tests/api.test.js`。旧版输出保留。

验证：18项自动测试通过；320px和390px手机布局无横向溢出；新开预览动图不同，页面重绘保持当前动图；18张图片均为多帧APNG；D1本地增量迁移成功。

限制：尚未部署到公网、未发送真实邮件，跨手机真实登录与云端同步须上线后验收。Muse邮件自动记账已写入2.0计划。素材来自社区分享，来源见ASSETS.md，公开分发前应确认相关IP使用授权。

上线：按README配置Cloudflare账号、D1、发信服务及两个允许登录的邮箱。ZIP不包含依赖目录、密钥、本地数据库或测试用户数据。
