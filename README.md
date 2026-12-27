# Mini Atoms

**[浏览应用广场 ↗](https://clarkliang.github.io/mini-atoms-projects/)** · [在线体验《纸间》](https://clarkliang.github.io/mini-atoms-projects/1c352053-bfdd-4d20-8c0d-cb6463399216/) · [旅行规划](https://clarkliang.github.io/mini-atoms-projects/d33599d8-5a2f-4cf3-95ed-586ca390a4b3/)　手机和电脑均可直接打开，无需登录或配置密钥。

在《纸间》连点三次「读了 5 页」，再把目标从 30 页切到 20 页。已读页数保持在 15 页，进度会从 **50%** 变为 **75%**。在旅行规划里，试试添加一段行程，查看每日预算和安排。

[下载成品 ZIP](https://raw.githubusercontent.com/Clarkliang/mini-atoms/main/docs/zhijian/zhijian.zip) · [查看生成的源码](https://github.com/Clarkliang/mini-atoms-projects/tree/71deba2886c2bee6dec98e4c9c8a44def47bac16/projects/1c352053-bfdd-4d20-8c0d-cb6463399216) · [查看部署步骤](#3-部署到-github-pages) · [运行工作台](#三分钟体验) · [接入模型](#让-alex-生成新的应用)

Mini Atoms 让你用对话生成网页应用，在沙箱里试用和修改，再将选定版本部署为独立网页。下面以每日阅读应用《纸间》为例，回放 `gpt-5.4-mini` 实际生成的两个版本。需求和摘要经过精简。

## 1. 生成第一版，直接试用

> 做一个叫「纸间」的每日阅读进度应用。目标 30 页，每次记录 5 页，可以撤销。用暖色纸张和手绘书堆做插画。

AI 工程师 Alex 通过 `write_files` 写入 HTML、CSS 和 JavaScript。沙箱启动检查通过后，连续点三次右侧的「读了 5 页」，已读 **15 / 30 页，进度 50%**。

![纸间第一版。左侧展开了工作过程和三个文件，右侧预览显示已读 15 页、进度 50%](docs/zhijian/v1.webp)

<details>
<summary>查看实时模式下的需求输入界面</summary>

![在 Mini Atoms 首页输入阅读目标、记录方式和插画风格](docs/zhijian/prompt.webp)

</details>

## 2. 继续修改，让阅读目标可以切换

> 增加 20、30、50 页三种阅读目标。切换时保留已读页数，进度条最多显示 100%。

第二版新增了三个目标按钮。换版会重启预览，在 v2 中重新记录 15 页，再把目标从 30 页改为 20 页。已读页数不变，进度从 **50% 变成 75%**。

![纸间第二版。左侧保留了两张版本卡，右侧选中 20 页目标并显示 75%](docs/zhijian/v2.webp)

<details>
<summary>查看「代码 → 对比 v1」和实时生成记录</summary>

选择 `index.html`，点「对比 v1」即可看到新增的目标按钮和更新的进度字段。点击左侧版本卡可以回到第一版。

![代码对比用绿色标出新增的三个目标按钮，红色标出被替换的固定目标](docs/zhijian/changes.webp)

[查看第二轮实时生成时的原始截图](docs/live.webp)

</details>

## 3. 部署到 GitHub Pages

1. **同步源码。** 在工作台选中 v2，点「发布」并确认目标仓库。[这次提交](https://github.com/Clarkliang/mini-atoms-projects/commit/71deba2886c2bee6dec98e4c9c8a44def47bac16)保存了三个网页文件和供工作台重新导入的 `source.json`。
2. **发布网页。** 工作台将选定版本打包成静态网页，在 [`gh-pages` 分支](https://github.com/Clarkliang/mini-atoms-projects/tree/gh-pages) 的同一次提交中更新 `<projectId>/index.html` 和根目录的应用列表。GitHub Pages 构建完成后，新应用就会出现在广场上。再次发布同一项目会更新原卡片，网址保持不变。
3. **打开或分享。** 发布后点击「打开应用」或「复制地址」。在原浏览器中重新打开「发布」也能找到上次的地址，无需重新输入发布口令。网页在浏览器中独立运行，不调用模型。

公开地址直接使用项目 ID，例如 [《纸间》](https://clarkliang.github.io/mini-atoms-projects/1c352053-bfdd-4d20-8c0d-cb6463399216/) 和 [旅行规划](https://clarkliang.github.io/mini-atoms-projects/d33599d8-5a2f-4cf3-95ed-586ca390a4b3/)。

```text
https://clarkliang.github.io/mini-atoms-projects/<projectId>/
```

在[应用广场](https://clarkliang.github.io/mini-atoms-projects/)按名称、简介或项目 ID 搜索，点击卡片即可打开对应的应用。列表只读取公开网页里的标题和简介，浏览时不会运行卡片对应的应用代码。

[![应用广场中的《纸间》和旅行规划卡片](docs/gallery.webp)](https://clarkliang.github.io/mini-atoms-projects/)

<details>
<summary>离线试用或在本机启动静态服务</summary>

解压顶部的成品 ZIP，双击 `index.html` 即可离线试用。也可以在解压目录运行以下命令，再打开 [本地应用](http://127.0.0.1:3212/)。

```bash
python3 -m http.server 3212 --bind 127.0.0.1
```

</details>

下图是脱离工作台后运行的同一份代码。两端都记录了 15 页，桌面端目标为 50 页，手机端目标为 20 页。

<p align="center">
  <img src="docs/zhijian/desktop.webp" width="71%" alt="独立运行的桌面版，已读 15 页，目标 50 页，进度 30%">
  <img src="docs/zhijian/phone.webp" width="28%" alt="390 像素宽的移动版，已读 15 页，目标 20 页，进度 75%，操作按钮纵向排列">
</p>

<details>
<summary>查看发布确认界面和应用地址</summary>

发布前先核对选中的版本、目标仓库和四份文件。确认后源码会公开，发布管理口令仅由仓库所有者输入。

<img src="docs/zhijian/publish.webp" width="440" alt="发布到 GitHub 前确认 v2 和目标仓库，管理口令输入框为空">

再次发布同一版时，工作台会核对源码和网页。下图中「当前源码与远端一致」表示无需重复提交，可以直接复制地址或打开应用。

<img src="docs/zhijian/published.webp" width="440" alt="发布回执显示《纸间》的项目专属地址，以及查看项目、复制地址和打开应用三个操作">

</details>

## 三分钟体验

使用 Node.js 22.22.3 或兼容的新版本，项目基于 Next.js App Router、React 和 TypeScript。

```bash
npm ci
npm run dev -- --port 3210
```

访问 [本地工作台](http://127.0.0.1:3210)。首次体验无需创建配置文件。选择「纸间阅读」→「开始回放」→「增加目标切换」即可复现上面的两次迭代。也可以试试手写的 MORI 点单示例。

[观看 34 秒 MORI 操作录屏](docs/demo.mp4) · [查看案例选择首页](docs/home.webp) · [测试与部署](#测试与部署)

1. 在首页点「体验示例」。预置的 MORI 点单应用会在沙箱中打开，示例全程不调用模型。
2. 给燕麦拿铁加两杯，合计 56 元。切到「代码」查看三个源文件，再回「预览」，杯数保持不变。
3. 点「体验外带升级」载入第二份预置版本。手机上可以直接点「添加外带」。重新选择两杯，切换外带，合计 58 元。清空后合计归零。
4. 打开「代码」，选择 `app.js` 并点「对比 v1」。绿色和红色分别标出新增与删除的行。点版本卡或用版本下拉菜单在 v1 和 v2 之间切换。
5. 返回首页，在「我的项目」里可以重新打开、改名或删除项目。

![MORI 示例的第二版，选择两杯外带](docs/workbench.webp)

<details>
<summary>查看外带包装费的代码变更</summary>

![MORI 两版 JavaScript 对比](docs/diff.webp)

</details>

## 让 Alex 生成新的应用

把 `.env.example` 复制为未跟踪的 `.env.local`，已有该文件时保留原文件。仅在服务端配置下表中的值，保存后重新启动服务。

| 变量 | 用途 |
| --- | --- |
| `AGENT_MODE` | 默认 sample。改为 live 可以使用模型，仍保留独立的免费示例入口 |
| `OPENAI_API_KEY` | OpenAI 项目的 API 密钥 |
| `OPENAI_MODEL` | 默认 gpt-5.4-mini，需支持 Chat Completions 和严格工具调用 |
| `DEMO_ACCESS_CODE` | 实时生成访问码。用密码管理器生成 24–128 位独立随机口令，仅限字母、数字、短横线和下划线 |
| `GITHUB_TOKEN` | 可选。细粒度令牌只选目标仓库，源码同步需 Contents 读写，核对站点配置需 Pages 读取权限 |
| `ATOMS_GITHUB_REPO` | 可选。目标为自己拥有的公开仓库，格式为 `owner/mini-atoms-projects` |
| `ATOMS_SYNC_CODE` | 可选。与生成访问码独立的发布管理口令，格式相同，只由仓库所有者使用 |

第一次发送需求时在对话框中输入 **生成访问码**。请勿向网页输入 OpenAI 或 GitHub 密钥。访问码只在当前页面的 React 状态中保留，刷新后重新输入。首页灵感按钮仅填入提示词，点击发送才请求模型。

可以用以下需求检查真实生成能力。

> 设计一个精致的个人阅读清单，内置六本书，支持按作者或书名搜索、收藏、只看收藏。没有搜索结果时显示清空筛选按钮。

再发送一条修改需求。

> 保留现有样式和搜索功能，为每本书添加阅读进度，顶部显示已读完的本数。

点击「工作过程」检查模型实际写入的文件和预览结果。新版本在检查通过后才替换旧预览。实时生成会将需求、当前源码及相关诊断传给模型服务。每次请求都可能消耗 API 额度，工作台设置中可关闭自动修复。停止会中断客户端请求，无法保证撤回上游已产生的用量。

如果出现 `model_not_found`，请使用相同项目的密钥核对可用模型列表和实际推理权限，再更新 `OPENAI_MODEL`。仅能读取某个模型的详情不足以证明能使用它生成代码。服务不会自动换模型重试。

## 运行机制

```text
用户需求 + 选定版本
  → POST /api/agent 验证口令与请求
  → 模型调用 write_files
  → 校验文件名与内容，按文件合并到副本
  → 候选 iframe 启动
      ├─ 通过 → IndexedDB 事务保存 → 切换预览
      ├─ 启动错误 → 可选一次带诊断的修复
      └─ 超时、取消、最终失败 → 保留旧版本
```

| 模块 | 设计 |
| --- | --- |
| [模型接口](src/app/api/agent/route.ts) | 首次要求 HTML 片段、CSS 和 JS，后续只替换改动文件。模型无终端、文件系统或发布权限 |
| [预览](src/lib/preview.ts) | 采用 sandbox 仅允许脚本的 iframe，CSP 限制外部资源，消息检查来源与随机 ID。通过约 400 毫秒的启动检查，超时约 3 秒 |
| [工作台](src/lib/workspace.ts) | 新旧预览分离，取消和失败均不覆盖当前版本。选中旧版本继续编辑会生成分支，原有版本保留 |
| [项目存储](src/lib/project-store.ts) | IndexedDB 中分别存项目和完整版本，使用 revision 检测跨窗口写入冲突。刷新恢复最新成功保存的版本 |
| [版本对比](src/lib/line-diff.ts) | 与所选版本的父版本逐行比较，保留新旧行号。评分矩阵超过约 1 MiB 时将中间差异整段显示为替换 |
| [发布接口](src/app/api/github/sync/route.ts) | 核对口令、公开仓库和源码目录，确认源码后将应用和列表一起提交到 Pages 分支。并发写入时不强推 |
| [应用广场](src/lib/pages-gallery.ts) | 按项目 ID 去重，复用内容未变的卡片，从已发布的网页补齐缺失条目，移除失效链接。访客无需调用 GitHub API |
| [在线应用](src/lib/pages-document.ts) | 将 HTML、CSS 和 JS 打包到同一个静态文件。每个应用在沙箱 iframe 中运行，允许脚本及本地表单事件，不授予同源权限 |

源码和摘要保存在当前浏览器。原始聊天文本只在本次页面中保留，刷新后只剩版本记录。切换预览设备和查看代码不会重载 iframe，切换版本或刷新会重置运行中的数据。工作台编辑链接依赖当前浏览器的 IndexedDB，发布后的 Pages 链接可以直接分享。

## 导出和公开发布

**本地发布时用哪个口令？** 在「发布到 GitHub」中，只粘贴项目根目录 `.env.local` 里 `ATOMS_SYNC_CODE=` 右侧的值。生成访问码 `DEMO_ACCESS_CODE` 仅用于生成和修改应用。若 `/api/github/sync` 返回 401，说明本地口令校验未通过，请核对输入。修改配置后需重启服务。请勿将 `GITHUB_TOKEN` 或 `OPENAI_API_KEY` 填入页面。

- 「导出」提供单个版本的源码 JSON。在首页点 + 选择文件，核对后导入，走相同的启动检查。只导入可信代码。
- GitHub 发布完全手动。确认后将选定版本的 `index.html`、`styles.css`、`app.js`、`source.json` 写入 `projects/<projectId>/`。前面三个文件可供代码审阅，最后一个可重新导入工作台。
- 目标仓库需公开，默认分支为 `main`。若仓库无分支，首次确认发布会先尝试新建 README，再提交项目文件。远端目录有冲突时停止，不做双向合并。
- 首次配置自己的站点时，创建 `gh-pages` 分支并在根目录放置空的 `.nojekyll` 文件。在 **Settings → Pages** 选择 **Deploy from a branch → gh-pages → /(root)**，保留默认域名。工作台不会修改仓库设置。
- 每次从工作台确认发布时，服务先同步源码，再更新对应的网页和应用广场。若仅源码成功，核对 Pages 配置及权限后重新发布同一版即可补齐网页。内容一致时不会重复提交。直接推送 `main` 分支只更新源码。若根目录已有其他站点，请先备份并迁移，工作台会拒绝覆盖非 Mini Atoms 首页。
- 提交使用令牌所属账号的公开用户名与 GitHub noreply 邮箱。工作台在本地保存已发布版本和对应的 Git 目录标识，刷新后仍能识别该版本。每次发布都需重新输入管理口令。
- **发布的源码与历史可被任何人查看。** 先审阅生成内容，确认不存在隐私资料、密钥和内部信息。凭据检测只能拦截部分常见格式。避免自动执行该仓库的生成代码。下载后在沙箱外运行不具有工作台的隔离措施。

## 测试与部署

```bash
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:browser
npm run test:e2e
```

可用环境变量 `CHROME_PATH` 指定已有浏览器可执行文件。接口测试模拟外部服务，浏览器测试验证沙箱、并发写入、故障恢复和项目管理。端到端测试启动独立端口，覆盖点单流程、模拟模型首次生成和二次修改、报错修复、取消、重试、模拟发布与导入。测试无需真实密钥，无法证明外部账号权限或收费额度可用。

**Vercel 公开演示**使用 [vercel.json](vercel.json) 中的 `npm run build:demo` 生成静态目录 `out/`。构建只识别页面扩展名，排除两条 `route.ts` 接口，不需要任何环境密钥。可以在 Vercel 导入仓库，保持构建命令与输出目录不变。也可以在 macOS 或 Linux 上本地检查静态站点。

```bash
npm run build:demo
python3 -m http.server 3211 --bind 127.0.0.1 --directory out
```

在另一个终端执行 `STUDIO_URL=http://127.0.0.1:3211 node --test --test-concurrency=1 tests/demo.e2e.mjs tests/studio.e2e.mjs`，验证两个案例及无 API 调用。

**完整服务**使用 `npm run build` 后执行 `npm start -- --port 3210`。本地服务按配置决定是否启用实时生成与 GitHub 写入。当前单实例限制为一次一个任务、每分钟最多 6 次模型请求，无法跨实例保证总预算。对外开放前需要网关限速、身份验证和成本控制。

**边界**　仅支持浏览器原生前端代码。启动检查不能证明业务逻辑正确。iframe 无法提供进程、CPU、内存或全部导航隔离。不可用于运行任意不可信的后端代码、安装生成项目依赖或托管公共程序。

[视觉素材与来源](docs/visuals.md)
