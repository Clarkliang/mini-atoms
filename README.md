# Mini Atoms

**[线上工作台](https://clarkliang.github.io/mini-atoms/)** · **[应用广场](https://clarkliang.github.io/mini-atoms-projects/)** · [使用介绍](#使用介绍) · [概要设计](#概要设计)

在工作台点击「体验示例」，或在应用广场打开已发布的作品，都无需口令。

## 项目介绍

Mini Atoms 是一个**由 AI 智能体驱动的网页应用生成平台**。你用自然语言描述需求，AI 工程师 Alex 生成 HTML、CSS 和 JavaScript。你可以在同一个工作台里试用页面、继续提需求、对比代码差异，再把选定版本发布为独立网站。

**51 秒工作台演示** · [在线体验 MORI 点单](https://clarkliang.github.io/mini-atoms-projects/38482123-8467-4d6d-b0a5-df17a9b7e80c/) · [查看 MP4 原片](docs/demo.mp4)

在 MORI 咖啡点单示例中试用外带功能、对比源码、切换手机预览并回看旧版本。最后发布第二版，从分享链接打开应用，验证外带时加收 2 元包装费。录屏省略了 GitHub Pages 的部署等待时间。

[![工作台完整演示动图。为 MORI 增加外带选项，对比两版源码并切换预览。发布第二版后，复制地址并打开应用，点两杯拿铁，切换外带后合计从 56 元变为 58 元。点击查看 MP4 原片。](docs/demo.webp)](docs/demo.mp4)

<details>
<summary>查看工作台全景截图</summary>

工作台左侧记录需求、执行过程和历史版本，右侧可以切换交互预览和源码。下图展示内置示例的两轮迭代。

![Mini Atoms 工作台全景。左侧显示两次需求和版本的父子关系，右侧是可操作的网页预览，顶部可切换代码、版本和设备](docs/workbench.webp)

</details>

**工作台负责创作，应用广场展示成品。** 工作台基于 Next.js、React 和 TypeScript，项目默认保存在当前浏览器。只有主动发布的版本才会写入公开仓库。访客打开广场或应用链接即可使用，无需登录、配置密钥或启动工作台。

## 使用介绍

### 启动工作台

直接打开[在线工作台](https://clarkliang.github.io/mini-atoms/)，点「体验示例」即可操作第一版。示例和回放由浏览器运行，无需密钥。连接服务期间可以先输入需求，超过 1.5 秒会显示等待提示。工作台确认服务可用后，才会启用对应的生成和发布功能。

要在本地开发，使用 Node.js 22.22.3 或兼容的新版本。在仓库根目录运行以下命令，打开[本地工作台](http://127.0.0.1:3210)。

```bash
npm ci
npm run dev -- --port 3210
```

| 想体验什么 | 从哪里开始 | 是否调用模型 |
| --- | --- | --- |
| 体验预览、版本切换和代码对比 | 默认首页选择「MORI 咖啡点单」→「体验示例」 | 否，载入预置源码 |
| 查看真实模型生成过的两个版本 | 默认首页选择「纸间阅读」→「开始回放」 | 否，载入已保存的模型输出 |
| 用自己的需求创建或修改应用 | [配置实时生成](#让-alex-生成新的应用)后，在输入框发送需求 | 是，使用服务端 API 额度 |
| 打开别人分享的应用 | 在[应用广场](https://clarkliang.github.io/mini-atoms-projects/)搜索并点击卡片 | 否，无需本地安装 |

首次运行无需创建配置文件。想快速看懂工作台，可以先打开 MORI，在预览中操作一次，点「体验外带升级」，再打开「代码」对比两个版本。

<details>
<summary>查看默认首页和示例入口</summary>

![默认首页提供预置示例、模型回放、导入源码和我的项目入口](docs/home.webp)

</details>

### 让 Alex 生成新的应用

<details>
<summary><strong>首次配置实时生成</strong> · 模型、访问码和费用控制</summary>

本地开发时将 [`.env.example`](.env.example) 复制为根目录下的 `.env.local`。已有该文件时只更新对应项，保存后重启服务。线上部署时在 [Render 服务](#部署到-github-pages-和-render)的 Environment 设置以下变量。

| 变量 | 配置方式 |
| --- | --- |
| `AGENT_MODE` | 默认 `sample`，改为 `live` 开启实时生成 |
| `OPENAI_API_KEY` | 服务端使用的 OpenAI 项目密钥 |
| `OPENAI_MODEL` | 默认 `gpt-5.4-mini`。所选模型需支持 Chat Completions 和严格工具调用，使用参考图还需支持图片输入 |
| `DEMO_ACCESS_CODE` | 自行生成 24–128 位随机访问码，仅使用字母、数字、短横线和下划线 |

首次发送时只输入 `DEMO_ACCESS_CODE` 的值。访问码保留在当前页面内存中，刷新后需要重新输入。不要把 API 密钥填入工作台或提交到 Git。

每次生成和修复都会发送需求、相关源码与诊断，可能消耗 API 额度。可在「设置」中关闭「启动报错后自动修复一次」。点击停止会中断当前请求，上游已产生的用量可能仍会计费。如果收到 `model_not_found`，请核对 API 项目权限和 `OPENAI_MODEL`，服务不会自动换模型重试。

</details>

1. **描述第一版。** 在首页输入功能、交互和样式要求，或点击灵感按钮填入示例。按 Enter 发送，Shift + Enter 换行。
2. **检查生成结果。** 展开「工作过程」查看写入了哪些文件、预览是否启动、版本是否保存。在右侧直接点击按钮或填写表单验证功能。
3. **继续修改。** 选定要修改的版本，在左侧说明哪些行为要保留、哪些要改变。例如「保留菜单和价格，增加外带选项。仅在有商品时收取一次包装费。」

**用参考图生成或修改应用。** 在首页或项目对话框点击「＋」，也可以把图片拖进输入框或直接粘贴截图。点击缩略图放大，点「×」移除。可以只发图片，也可以写明「参考第一张的布局、第二张的配色，保留现有交互」。

- 每次最多 3 张 PNG、JPEG 或 WebP，单张原图不超过 10 MB。浏览器在本地重新编码，最长边降至 1536 像素以内，单张不超过 1 MB。
- 发送时，本轮参考图会交给模型分析并消耗 API 额度。下一轮和自动修复不会附带历史图片。手动重试会重发该轮图片。
- 图片仅供视觉参考。保存成功后可在当前浏览器的版本记录中回看，删除项目时一并清理。导出和发布不包含图片附件，但生成的页面可能呈现图中的文字，请先遮挡敏感信息。

![实时模式首页。选择灵感后需求会填入输入框，点击发送才请求模型](docs/platform/prompt.webp)

[查看一次真实生成的工作台截图](docs/live.webp) · [查看发布后的项目源码](https://github.com/Clarkliang/mini-atoms-projects/tree/main/projects)

### 预览、对比和回看版本

- **验证交互。** 在预览工具栏切换桌面、手机或全屏。切换设备或查看源码时，当前页面的输入和选择会保留。刷新预览或切换版本会重新运行应用。
- **检查改动。** 在「代码」中选择文件，点击「对比 v1」查看相对父版本的变化。绿色表示新增，红色表示删除。可以复制当前文件，通过对话提出下一次修改。
- **回到旧版。** 点击左侧版本卡或使用顶部版本菜单。回看不改动已保存的历史。实时模式下可以从旧版继续生成，形成新的分支。

![代码对比视图。左侧选中版本 2，右侧选中 app.js，红绿行标明相对版本 1 的改动](docs/diff.webp)

### 管理项目和迁移源码

在首页的「我的项目」中可以重新打开、重命名或删除项目。刷新工作台会恢复最近保存的版本。项目历史只保存在当前浏览器，换设备或清理站点数据前，请先选中需要的版本，点击「导出」。

在首页打开「我的项目」，点击右上角的「导入项目」，选择来源。

| 导入来源 | 操作 |
| --- | --- |
| 导出的文件 | 选择或拖入工作台导出的 JSON、项目目录下的 `source.json` 或 Mini Atoms 发布的独立 HTML 文件 |
| 已发布的应用 | 从应用广场列表中选择，或粘贴应用地址、输入项目 ID 后点击「读取源码」 |

先检查 HTML、CSS 和 JavaScript，再点击「信任并运行」。导入会创建独立的 v1 项目，保留原应用的运行环境。原项目的本地历史和公开地址不会改变。导入无需模型额度或 GitHub 令牌。

[工作台](src/lib/published-source.ts)从广场实际发布的静态页面提取源码，确认前不会执行页面脚本。导入 React 应用时使用工作台内置的运行库。只有当前版本的三份源码和运行环境会随项目迁移。

可以下载[待办清单示例](examples/todo.json)并导入。初始列表为空。点击按钮或按回车添加两条测试任务，点铅笔修改内容，勾选一条、删除另一条。刷新预览，再从「我的项目」打开原项目，核对任务内容和完成状态。重新导入文件会创建独立的新项目。

<details>
<summary>查看导入来源、确认和项目列表</summary>

<p>
  <img src="docs/platform/import-file.png" width="49%" align="top" alt="拖入或选择导出的项目文件">
  <img src="docs/platform/import-gallery.png" width="49%" align="top" alt="从广场选择应用，或输入应用链接和项目 ID">
</p>

左图是运行前的源码检查，右图展示导入结果。原项目已有 v2，导入的副本从 v1 开始。

<p>
  <img src="docs/platform/import.webp" width="49%" align="top" alt="导入源码前可检查文件名和三份源码，确认后运行">
  <img src="docs/platform/projects.webp" width="49%" align="top" alt="我的项目中，原项目与导入的副本分别保留自己的版本号和管理入口">
</p>

</details>

### 发布到应用广场

启用发布后，工作台右上角会显示「发布」。默认模式下，这里显示的是 GitHub 源码链接。

<details>
<summary><strong>首次配置 GitHub 和 Pages</strong> · 仅发布者需要</summary>

1. 准备公开仓库 `<owner>/mini-atoms-projects`，默认分支为 `main`。创建 `gh-pages` 分支，在根目录放置空的 `.nojekyll` 文件。工作台会保护已有的非 Mini Atoms 首页。
2. 在仓库 **Settings → Pages** 选择 **Deploy from a branch → gh-pages → /(root)**，保留默认域名。工作台不会修改仓库设置。
3. 在本地 `.env.local` 或 Render 的 Environment 中补充以下配置，保存后重启服务。发布配置独立于模型配置。

| 变量 | 配置方式 |
| --- | --- |
| `ATOMS_GITHUB_REPO` | 目标仓库全名，例如 `your-name/mini-atoms-projects` |
| `GITHUB_TOKEN` | 只授权目标仓库的细粒度令牌，需 Contents 读写及 Pages 读取权限 |
| `ATOMS_SYNC_CODE` | 独立的发布管理口令，格式与生成访问码相同，两个值必须不同 |

发布弹窗只填写 `ATOMS_SYNC_CODE` 等号右侧的值。`/api/github/sync` 返回 401 时先核对该值。生成访问码和 GitHub 令牌都不能用作发布口令。

</details>

1. 选中已保存的版本，在「代码」中检查敏感信息。点击「发布」，核对目标仓库和文件，输入发布管理口令并确认。**源码和提交历史将公开。**
2. 发布回执提供「打开应用」「复制地址」和「应用广场」。GitHub Pages 构建完成后，新卡片就会出现在首页。再次发布同一项目会更新原卡片，分享地址保持不变。
3. 要分享所有成品，发送[应用广场链接](https://clarkliang.github.io/mini-atoms-projects/)。要分享单个应用，复制它的 `/<projectId>/` 地址。访客可直接运行应用，也可以在工作台通过该地址导入副本继续编辑。

<p>
  <img src="docs/zhijian/publish.webp" width="49%" align="top" alt="发布前核对目标公开仓库、版本、文件和发布管理口令">
  <img src="docs/zhijian/published.webp" width="49%" align="top" alt="发布回执提供查看项目、复制地址、打开应用和进入应用广场的入口">
</p>

<details>
<summary>查看应用广场和独立应用示例</summary>

广场支持按名称、简介和项目 ID 搜索。点击下图进入线上列表，也可直接打开[旅行规划](https://clarkliang.github.io/mini-atoms-projects/d33599d8-5a2f-4cf3-95ed-586ca390a4b3/)或[阅读进度应用](https://clarkliang.github.io/mini-atoms-projects/1c352053-bfdd-4d20-8c0d-cb6463399216/)。

卡片简介优先使用应用静态 `<h1>` 上的 `data-description`，例如 `<h1 data-description="添加待办、勾选完成，刷新后继续查看。">今日清单</h1>`。旧应用会从公开页面的副标题或操作说明中提取简介。下次发布时，广场会自动补齐旧卡片缺失的简介，不需要逐个重新发布，也不会读取私人对话。

[![应用广场展示已发布应用的封面、名称和简介](docs/gallery.webp)](https://clarkliang.github.io/mini-atoms-projects/)

[下载一个完整的静态应用示例](https://raw.githubusercontent.com/Clarkliang/mini-atoms/main/docs/zhijian/zhijian.zip)。解压后双击 `index.html` 即可独立运行，也可以把 `source.json` 导入工作台。

</details>

### 前端观测与行为分析（可选）

默认不向 PostHog 上报。要查看访问量、关键按钮点击、前端异常和生成转化，请根据 [PostHog 项目设置](https://app.posthog.com/project/settings) 在本地 `.env.local` 填写两项，重启开发服务。

| 变量 | 说明 |
| --- | --- |
| `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN` | 只填 `phc_` 开头的公开 Project token。该值会进入前端构建产物，禁止使用个人 API Key |
| `NEXT_PUBLIC_POSTHOG_HOST` | 美区 `https://us.i.posthog.com`，欧区 `https://eu.i.posthog.com`，与项目区域一致 |
| `NEXT_PUBLIC_POSTHOG_GEOIP` | 可选，默认 `0`。设为 `1` 允许 PostHog 按请求 IP 补充地理信息，可能细至城市。部署前请确认告知和授权范围 |

在仓库根目录可以分别检查网络和真实收数。

```bash
# 只发跨域预检，不需令牌；未配置时检查美区与欧区
npm run posthog:check

# 明确向已配置的项目发送一条测试事件
npm run posthog:check -- --send

# 使用临时令牌构建并在本地浏览器拦截上报，验证隐私与行为
npm run test:telemetry
```

在 [PostHog Activity](https://posthog.com/docs/activity) 按事件名 `mini_atoms_connectivity_test` 和终端输出的 `distinct_id` 核对入库。终端收到 2xx 仅代表 HTTP 请求成功。浏览器另看 Network 中的 `/batch/`，扩展、隐私设置或网络限制都可能造成漏报。测试命令使用 `environment=test`，本地工作台使用 `local`，线上使用 `production`。

**建议看板**

- 查看 `$pageview` 的 `page` 属性，区分 `home` 与 `project`。按浏览器随机标识估算独立访客，标识 30 天轮换，禁用存储时仅在本页有效。
- 分开统计 `sample_click`、`replay_click` 和 `generate_click`。实时生成漏斗可用 `generate_click → generate_started → generate_success`，对结果按 `mode=live` 筛选。用 `trace_id` 串起同一任务的接口、自动修复和预览，`from_task` 区分生成预览与历史重开。主动取消单列。
- 查看 `publish_click → publish_confirm_click → publish_success`。`publish_partial` 表示仅同步了源码，`publish_success` 表示收到网页提交回执，Pages 生效仍需等待。
- 用 `api_request` 查看接口状态及耗时。按 `page`、`metric` 和 `navigation` 分组查看 `web_vital`，分开统计文档加载（`document`）和浏览器支持的站内切换（`soft`）。
- 用 `$exception` 查看异常分类。同一任务、尝试和版本中，页面、来源和类型相同的异常在 10 秒内只报一次。预览沿用每次挂载首次异常的诊断方式。

**如何从一次操作查回用户需求**

在 PostHog 中打开失败事件，用它的 `trace_id` 筛选同一次操作。若要从发布结果查回生成需求，把 `source_trace_id` 的值作为 `trace_id` 查找对应的 `generate_started` 或 `modify_started`。提示词只在提交时发送一次。

| 操作 | 可用上下文 |
| --- | --- |
| 生成、修改、修复 | 从点击到结果共用 `trace_id`。`task` 是任务类型，`mode` 是运行模式，`base_version` 是修改起点，`image_count` 是参考图数量。提交的文字有 `prompt` 和 `prompt_length` |
| 请求、预览与重试 | `attempt` 区分首次执行和自动修复，手动重试使用新编号，`retry_of` 指向前一次任务。预览的 `version` 是候选版本号，保存成功后才成为历史版本 |
| 查看代码、切换版本、导出与发布 | `version`、`runtime` 和 `mode` 描述选中版本，`target_version` 表示切换目标。发布确认、请求和结果共用独立的 `trace_id`，再次发布会分配新编号 |
| 导入 | `import_source` 区分本地文件（`file`）和已发布应用（`published`），不采集文件名或链接 |

版本和来源任务的对应关系只留在工作台页面内存中。整页刷新或重新打开后，历史版本仍有版本号和运行环境，无法再关联之前的 `source_trace_id`。

**采集边界**

- 启用统计后，前端只在 `https://clarkliang.github.io` 和本机 `localhost`、`127.0.0.1`、`[::1]` 上报。本机允许 HTTP 和 HTTPS 开发端口。其他来源不创建统计标识。前端白名单无法阻止第三方使用公开令牌直接向 PostHog 发送请求。
- 实时生成和修改开始时，`generate_started`、`modify_started` 的 `prompt` 属性记录用户提交的文字需求，去掉首尾空白。关闭访问码弹窗、仅上传图片、体验示例、回放、修复和点击「重新尝试」不会附带提示词。检测到常见密钥格式时省略整段文字，检测可能遗漏，请勿在需求中粘贴密钥、个人信息或敏感源码。
- 不录屏、不遍历 DOM，不采集图片附件、项目源码、请求正文、口令字段、项目 ID、原始错误或完整访问地址。遵循浏览器 DNT 和 GPC 信号。[PostHog 批量请求](https://posthog.com/docs/api/capture)直接发往所选区域，服务端仍会接收到网络层的来源 IP。上报失败时丢弃，不阻塞工作台。

**分离部署** 工作台构建优先使用仓库 Actions Variables 中的三项公开配置。如果全部留空，`mini-atoms` 的 Pages 构建会尝试从同一 GitHub 账号下 `mini-atoms-projects` 的 `gh-pages` 分支读取 `posthog-public.json`。这个可选文件只包含公开项目令牌 `token`、采集地址 `host` 和布尔值 `geoip`。读取失败时工作台仍会部署，统计保持关闭。要显式关闭工作台统计，可将 Actions 变量 `NEXT_PUBLIC_POSTHOG_HOST` 设为 `off`。更改配置后重新构建。

若需要统计广场与独立应用访问，发布服务端还需配置相同的公开变量和 `ATOMS_POSTHOG_PUBLIC_PAGES=1`。下次发布时广场和该应用的外层页面才会生效，旧应用需逐个重新发布。仅统计 `gallery`、`published_app` 页面访问和 `gallery_card_click`，不跟踪应用沙箱内的点击。关闭独立页面统计也需重新发布对应页面。

## 概要设计

### 整体架构

Mini Atoms 由**浏览器工作台、Render API 和静态应用站点**组成。工作台负责预览和版本管理，后端负责调用模型和写入 GitHub。应用发布后，访客直接从 GitHub Pages 加载网页。即使生成服务休眠，已发布的应用也能正常使用。

![Mini Atoms 系统架构。浏览器在本地合并文件、试运行并保存版本。实时生成经 Render 调用 OpenAI，确认发布后由后端写入 GitHub，访客通过 Pages 访问应用。](docs/platform/architecture.svg)

- **在本地试用。** 预置示例、模型结果回放和源码导入都由浏览器处理。这三个入口与实时生成共用同一套预览和版本管理逻辑，试用时无需消耗模型额度。
- **按需调用模型。** 用户提交新需求或请求修复时，工作台发送本轮需求、相关源码及必要的错误信息。模型只返回文件变更，不能操作终端、写入磁盘或直接发布。
- **主动公开版本。** 保存只更新当前浏览器里的项目。用户选定版本并确认发布后，后端才会把源码和网页写入[成品仓库](https://github.com/Clarkliang/mini-atoms-projects)。原始对话和未发布的版本不会随之上传到 GitHub。

### 技术选型与取舍

生成的应用可以使用**原生 JavaScript 或 React 19**，源码都保留为 HTML、CSS 和 JavaScript 三个文件。需要 React 时，在需求里写明「请用 React 生成」。应用可使用 `React.createElement`、Hooks 和 `ReactDOM.createRoot`，暂不支持 JSX、任意 npm 依赖或自定义后端。

`npm ci` 会运行[打包脚本](scripts/build-react.mjs)，从锁定版本的 React 和 React DOM 生成本地运行库。预览时仅 React 项目加载这段代码，发布时将其嵌入静态入口。运行库无需访问 CDN，也不会随源码反复传给模型。

| 选型 | 解决的问题 | 取舍 |
| --- | --- | --- |
| Next.js、React、TypeScript | 用同一套工作台支持本地开发和线上静态部署 | 静态导出不包含 API，线上需单独部署后端 |
| Node.js 与 OpenAI 工具调用 | 服务端保管密钥，按约定结构接收文件变更 | 每轮修改都要发送所选版本的完整源码，项目越大，输入成本越高 |
| 沙箱 iframe 与内容安全策略（CSP） | 在浏览器里运行生成代码，限制它访问宿主页面和外部资源 | 启动检查只能发现部分错误，无法提供进程级资源隔离 |
| IndexedDB 完整快照 | 快速回看、对比和从旧版继续修改，无需搭建数据库服务 | 快照占用本地空间，换设备需从文件或公开页面导入 |
| GitHub 双分支与 Pages | 保留可审阅源码，给每个项目提供固定的公开地址 | 源码和网页分两步提交，需要处理部分成功与重试 |

### 关键模块与处理流程

#### 1. 从需求到文件变更

[Studio](src/components/Studio.tsx) 管理对话和选中的版本。[Runner](src/lib/runner.ts) 将四种输入统一为文件变更。只有实时模式需要调用 [`POST /api/agent`](src/app/api/agent/route.ts)。

![实时生成时序。工作台提交需求、源码与可选诊断。Render 鉴权并调用模型，校验一次 write_files 工具调用后将文件变更返回工作台。](docs/platform/agent-sequence.svg)

1. **组装上下文。** 工作台发送本轮需求 `goal`、所选版本的完整源码 `files`、可选的诊断 `diagnostic` 和本轮参考图 `images`。首次生成没有旧版源码。服务端检查图片数量、编码、文件头和尺寸，通过后把文字和图片分别放入同一条用户消息。图片中的文字按参考内容处理。
2. **约束模型输出。** 后端验证生成访问码，加入系统指令，再通过 OpenAI Chat Completions 调用模型。每次请求只接受一次 `write_files` 工具调用，参数包括运行环境 `runtime`、变更摘要和文件列表。首版必须包含三个文件，后续只返回有改动文件的完整内容。只改样式时沿用现有运行环境。旧版源码未标注环境时，工作台会识别常见的 React 全局 API 调用。
3. **校验并合并。** 服务端和工作台检查文件名、重复项和长度，单个文件最多 40,000 个字符。例如模型只返回 `css` 时，工作台沿用原 HTML 和 JavaScript，避免重写无关文件。

#### 2. 先试运行，再切换预览

[Workspace](src/lib/workspace.ts) 在所选版本的副本上合并变更，再交给[预览器](src/lib/preview.ts)在隐藏的 iframe 中试运行。**新页面启动检查通过，且本地保存事务成功后，工作台才替换旧预览。**

![预览切换流程。隐藏的候选页发出 ready 后，工作台将快照写入 IndexedDB。事务提交成功后才显示新版，失败时保留旧预览。](docs/platform/preview-switch.svg)

| 发生的情况 | 工作台如何处理 |
| --- | --- |
| 新页面启动报错 | 实时模式开启自动修复时，将失败草稿和诊断交回模型，最多修复一次 |
| 3 秒内未收到启动信号、用户停止生成或修复失败 | 释放候选页面，保留原有版本。超时不会自动追加模型请求 |
| 页面启动后操作报错 | 显示错误，用户可在实时模式手动选择「带诊断修复」 |
| 本地保存失败 | 保留可导出的内存草稿，避免用户丢失本轮生成结果 |

<details>
<summary>预览权限与取消机制</summary>

工作台预览和公开页面都使用 `srcdoc` 和 `sandbox="allow-scripts allow-forms"`，允许本地表单触发 `submit`，同时用 CSP 的 `form-action 'none'` 阻止表单向外提交。两者均不授予同源访问或原生弹窗权限。编辑和确认应使用行内控件或页面内的 `<dialog>`。接收预览消息时，工作台校验消息来源窗口、`origin` 和本次预览的随机标识。

**应用数据。** 需要保存状态的应用可用 `localStorage.getItem` 和 `setItem` 读写字符串。[沙箱适配层](src/lib/sandbox-storage.ts)在启动前恢复数据，写入先更新内存，再通过消息交给[宿主](src/lib/project-storage.ts)异步存入 IndexedDB。宿主校验窗口、来源和随机标识，只允许访问绑定项目的记录。`sessionStorage` 仅在本次预览内有效。

- 在浏览器开发者工具的 IndexedDB → `mini-atoms-runtime` → `states` 中，`preview:<projectId>` 和 `published:<projectId>` 分别保存预览和发布页状态。各版本共用项目数据，切换源码版本不会回滚任务。未通过启动检查的候选页面不会写入。
- 每个项目在每种环境下最多保存 1 MiB 的序列化键值数据。超限、浏览器拒绝写入或其他窗口已更新时，沙箱发出 `mini-atoms-storage-error` 事件，保留上次提交的数据。全部项目仍受浏览器站点配额限制。
- 数据只保存在当前浏览器和站点。导出源码、调用生成接口和发布不会附带运行数据。删除项目会清理其预览数据，清除站点数据会丢失本机记录。旧公开页面需要重新发布才能使用持久化。

**联网权限。** 预览和新发布页面的 CSP 使用 `connect-src https:`，允许应用向任意 HTTPS 地址发送请求。读取跨域响应仍需目标 API 支持 CORS，沙箱请求的来源通常为 `null`。外链脚本、外部图片和 HTTP 接口仍受限制。Agent 会优先使用无需密钥的公开 API，先展示界面，再加载数据，并为超时或断网提供重试。请勿把密钥写入源码，也不要向不可信的应用输入敏感信息。

工作台与广场都位于 `clarkliang.github.io`，路径不同仍属于同一来源。沙箱能限制应用脚本的访问权限，但无法为每个应用分配独立的 CPU 或内存。请只导入和发布可信代码。

用户停止生成时，`AbortController` 中断请求，服务端把取消信号传给模型服务。已产生的用量仍可能计费。进入保存阶段后不再接受取消，避免界面状态与已提交的快照不一致。

</details>

#### 3. 保存版本并处理并发修改

[项目存储层](src/lib/project-store.ts)用 `headId` 标记最新保存的版本，用 `parentId` 记录每次修改的起点。**回看旧版不会改写历史。** 从 v1 重新生成 v3 时，v2 仍可打开，v3 的[代码对比](src/lib/line-diff.ts)也以 v1 为基准。

![版本分支与并发保存。v2 和 v3 都从 v1 生成。标签页 A 保存 v3 后，标签页 B 仍持有旧修订号，写入被中止。](docs/platform/version-history.svg)

保存时，工作台在同一笔 IndexedDB 事务中核对项目修订号 `revision` 和父版本归属，再写入快照并更新项目指针。压缩后的参考图按版本 ID 以 Blob 形式写入独立的 `references` 表，与源码一起提交或回滚。如果另一个标签页已抢先保存，本次写入会中止，避免静默覆盖。

#### 4. 发布选定版本

用户确认后，[发布客户端](src/lib/github-sync.ts)将项目 ID、选定版本的源码、目标仓库和上次同步的目录标识交给 [`POST /api/github/sync`](src/app/api/github/sync/route.ts)。发布接口单独验证管理口令，生成访问码不能用于发布。

![双分支发布与重试。先同步 main 的源码，再向 gh-pages 提交应用和广场页面，等待 GitHub Pages 部署。网页提交失败后，用户可以重发同一版本。](docs/platform/publish-branches.svg)

1. **同步可编辑源码。** 在 `mini-atoms-projects` 的 [`main` 分支](https://github.com/Clarkliang/mini-atoms-projects/tree/main/projects)更新 `projects/<projectId>/`。文件包括 `index.html`、`styles.css`、`app.js` 和可重新导入的 `source.json`。内容相同则复用已有提交，目录版本冲突则停止写入。
2. **发布可访问网页。** [页面打包器](src/lib/pages-document.ts)生成独立页面，[广场生成器](src/lib/pages-gallery.ts)按项目 ID 更新卡片。应用入口与广场首页在 [`gh-pages` 分支](https://github.com/Clarkliang/mini-atoms-projects/tree/gh-pages)的同一次提交中更新。同一项目再次发布，访问地址保持不变。

两个分支的更新可能只完成第一步。此时工作台保留源码回执，用户可以重发同一版本，补齐网页发布。只推送 `main` 不会更新线上页面。

### 部署到 GitHub Pages 和 Render

本地开发时，`npm run dev` 由 Next.js 同时提供工作台和 API。线上将前端静态导出，Render 的[独立 Node.js 进程](src/server/api.ts)复用本地的生成和发布处理器。生成的应用单独托管，无需逐个部署后端。

| 交付内容 | 部署位置 | 如何更新 |
| --- | --- | --- |
| [工作台](https://clarkliang.github.io/mini-atoms/) | `mini-atoms` 的 GitHub Pages | `main` 更新后，[GitHub Actions](.github/workflows/ci.yml) 先执行测试，再运行 `npm run build:pages`，只发布 `out/` |
| 生成与发布 API | Render 上的 Node.js Web Service | [render.yaml](render.yaml) 使用 `npm ci --include=dev && npm test` 安装依赖、打包运行库并测试，使用 `npm run start:api` 启动。已有服务升级时需核对构建命令 |
| [应用广场](https://clarkliang.github.io/mini-atoms-projects/)及成品 | `mini-atoms-projects` 的 GitHub Pages | 从 `gh-pages` 根目录发布。根路径展示广场，`/<projectId>/` 打开单个应用 |

前端构建时通过 `ATOMS_API_ORIGIN` 指定公开的 API 地址。后端通过 `ATOMS_WEB_ORIGIN` 限定浏览器跨域来源，生成和发布分别鉴权。OpenAI 密钥与 GitHub 令牌只保存在服务端。

工作台启动时通过 [`GET /api/capabilities`](src/server/capabilities.ts) 读取实时生成开关和公开仓库名。后端唤醒期间，用户可以先试用示例。当前每个 Node.js 进程同时处理一个模型请求，每分钟最多 6 次，单次请求最多等待 90 秒。

<details>
<summary>首次部署和上线检查</summary>

1. **前端。** 在 `mini-atoms` 的 Settings → Pages 选择 GitHub Actions。运行 [CI](https://github.com/Clarkliang/mini-atoms/actions/workflows/ci.yml) 或推送到 `main`。测试通过后发布静态页面，拉取请求只执行测试。先确认工作台能打开示例、切换版本和刷新恢复。
2. **后端。** [在 Render 上创建 API](https://render.com/deploy?repo=https://github.com/Clarkliang/mini-atoms)，核对所用仓库、`main` 分支和 Free 实例。如果使用自己的仓库，请在 Render 选择 New → Blueprint 并连接自己的副本，同时将 `ATOMS_WEB_ORIGIN` 改为自己的 Pages 来源。启动后访问服务域名下的 `/api/capabilities`，未配置凭据时应返回 `{"live":false,"repo":""}`。
3. **关联地址。** 在前端仓库 Settings → Secrets and variables → Actions → Variables 新建 `ATOMS_API_ORIGIN`，值为实际分配的 `https://<服务名>.onrender.com`，不带路径、查询或末尾斜杠。回到 Actions → CI → Run workflow，选 `main` 重新发布。浏览器的网络面板应显示该域名下的能力请求返回 200。
4. **按需启用。** 在 Render 的 Environment 配置[模型与访问码](https://github.com/Clarkliang/mini-atoms#让-alex-生成新的应用)或[发布凭据](https://github.com/Clarkliang/mini-atoms#发布到应用广场)，保存并重新部署。刷新工作台后核对功能入口。生成访问码给获准试用的用户，发布管理口令仅供发布者使用。不要把任何口令、令牌或密钥写进前端仓库变量、源码或构建产物。

前端随 `main` 更新。Render 后端需通过 Manual Deploy 部署最新提交。免费实例可能休眠，模型调用另计。详见 [Render 免费实例说明](https://render.com/docs/free)。

生成模型由服务端的 `OPENAI_MODEL` 指定，代码默认使用 `gpt-5.4-mini`。单进程计数会随重启清空。

</details>

<details>
<summary>本地复现前后端分离，或单独构建离线演示</summary>

`npm run test:split` 构建挂载在 `/mini-atoms/` 的工作台，在本机不同端口启动静态站和 API，通过浏览器验证重连、生成和发布口令校验。它会重建 `out/`，测试产物指向本机，请勿上传。单独运行后端时，以下命令使用空配置启动，不自动读取 `.env.local`。

```bash
ATOMS_WEB_ORIGIN=http://127.0.0.1:3211 PORT=10000 npm run start:api
```

`npm run build:demo` 生成不访问 API 的根路径静态演示。可在 macOS 或 Linux 本地运行。

```bash
npm run build:demo
python3 -m http.server 3211 --bind 127.0.0.1 --directory out
```

</details>

<details>
<summary>测试覆盖与复现命令</summary>

| 验证目标 | 可复现的测试 |
| --- | --- |
| 首次生成、增量修改、修复和取消 | [生成接口测试](tests/agent.test.mjs) · [工作台端到端测试](tests/generation.e2e.mjs) |
| HTTPS 权限、沙箱隔离、旧版分支、跨窗口冲突、保存失败 | [浏览器测试](tests/workspace.browser.mjs) |
| 广场地址校验、原生与 React 源码还原、导入确认和副本 | [源码解析测试](tests/published-source.test.mjs) · [导入流程测试](tests/generation.e2e.mjs) |
| 重复发布、远端冲突、网页与列表一起提交 | [发布测试](tests/github.test.mjs) · [广场测试](tests/gallery.browser.mjs) · [独立网页测试](tests/pages.browser.mjs) |
| Pages 子路径、后端冷启动、跨域预检和口令隔离 | [跨域端到端测试](tests/split.e2e.mjs) · [独立 API 测试](tests/api.test.mjs) |

[持续集成](.github/workflows/ci.yml)使用真实浏览器和模拟的模型、GitHub 接口。测试无需密钥，不验证外部账号权限或可用额度。

在执行过 `npm ci` 的仓库根目录运行以下命令。已有浏览器时可设置 `CHROME_PATH`，跳过安装 Chromium。

```bash
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:browser
npm run test:e2e
npm run test:split
```

</details>

### 未来拓展与迭代

#### 1. 完善 Agent 能力

- **调优代码生成效果。** 建立覆盖首次生成、多轮修改和错误修复的自动化评测集。通过页面启动成功率、关键交互通过率和回归测试结果，评估提示词、源码上下文选择和错误反馈策略的效果。
- **探索 Agent 编排方式。** 简单改动沿用单次工具调用。对跨文件任务，尝试让 Agent 拆解需求、定位源码、修改文件、运行测试并根据失败原因修复。在相同预算下，对比单个 Agent 和多个 Agent 分工协作的成功率、耗时与成本。
- **支持自定义 Skill 和工具。** 开放注册接口，让开发者用 Skill 封装领域知识和操作流程，用工具执行源码检索、文件修改和自动化测试。Agent 按任务加载所需能力，工具按项目授权，发布等操作仍需用户确认。

#### 2. 多用户与多模型适配

- **多用户。** 为工作台引入账号和团队空间，按项目分配查看、编辑和发布权限，按成员记录模型用量并设置预算。
- **多模型。** 在服务端增加模型适配层，统一处理工具调用、返回格式和错误，将生成结果转换为现有的文件变更 `Change`。用同一套测试比较不同模型的质量、延迟和成本，支持为局部修改和复杂生成分别选择模型。

#### 3. 项目级源码管理

将固定的三个文件扩展为包含组件、静态资源、依赖清单和构建配置的项目目录。支持从 GitHub 导入仓库，让 Agent 在独立分支上修改代码。用户可以逐文件审阅差异、解决冲突并合并修改。每次发布关联具体的 Git 提交，方便追溯线上版本和回滚。

#### 4. 生成并发布带完整后端能力的应用

当前生成的应用是静态网页，Render 承载的是工作台自身的 API。后续计划让 Agent 根据业务需求设计数据模型和接口，生成前端页面、后端服务及数据库迁移脚本，并通过集成测试验证身份认证、访问权限和数据读写。

发布时，为每个应用提供隔离的后端运行环境，配置数据库和服务端密钥。先在预览环境验证前后端交互和数据迁移，再经用户确认上线。上线后提供健康检查、运行日志和版本回滚，数据库迁移另设备份与恢复流程。

[视觉素材与来源](docs/visuals.md)
