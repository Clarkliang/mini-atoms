# Mini Atoms

**[线上工作台 ↗](https://clarkliang.github.io/mini-atoms/)** · **[应用广场 ↗](https://clarkliang.github.io/mini-atoms-projects/)** · [使用介绍](#使用介绍) · [概要设计](#概要设计)

无需口令即可在工作台点「体验示例」试用，或在应用广场直接打开已发布的作品。

## 项目介绍

Mini Atoms 是一个**由 AI 智能体驱动的网页应用生成平台**。你用自然语言描述需求，AI 工程师 Alex 生成 HTML、CSS 和 JavaScript。你可以在同一个工作台里试用页面、继续提需求、对比代码差异，再把选定版本发布为独立网站。

**34 秒工作台演示** · [查看 MP4 原片](docs/demo.mp4)

在 MORI 咖啡点单示例中，试用外带功能、对比两版源码，再切换到手机预览并回看旧版本。

[![工作台完整演示动图。为 MORI 增加外带选项，勾选后订单从 56 元变为 58 元，随后对比代码、切换手机预览并回看两个版本。点击查看 MP4 原片。](docs/demo.webp)](docs/demo.mp4)

<details>
<summary>查看工作台全景截图</summary>

工作台左侧记录需求、执行过程和历史版本，右侧可以切换交互预览和源码。下图展示内置示例的两轮迭代。

![Mini Atoms 工作台全景。左侧显示两次需求和版本的父子关系，右侧是可操作的网页预览，顶部可切换代码、版本和设备](docs/workbench.webp)

</details>

**工作台负责创作，应用广场展示成品。** 工作台基于 Next.js、React 和 TypeScript，项目默认保存在当前浏览器。只有主动发布的版本才会写入公开仓库。访客打开广场或应用链接即可使用，无需登录、配置密钥或启动工作台。

## 使用介绍

### 启动工作台

直接打开[在线工作台](https://clarkliang.github.io/mini-atoms/)，点「体验示例」即可操作第一版。示例和回放由浏览器运行，无需密钥。只有接入后端并启用对应能力时，才会出现实时生成输入框或发布按钮。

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
| `OPENAI_MODEL` | 默认 `gpt-5.4-mini`。所选模型需支持 Chat Completions 和严格工具调用 |
| `DEMO_ACCESS_CODE` | 自行生成 24–128 位随机访问码，仅使用字母、数字、短横线和下划线 |

首次发送时只输入 `DEMO_ACCESS_CODE` 的值。访问码保留在当前页面内存中，刷新后需要重新输入。不要把 API 密钥填入工作台或提交到 Git。

每次生成和修复都会发送需求、相关源码与诊断，可能消耗 API 额度。可在「设置」中关闭「启动报错后自动修复一次」。点击停止会中断当前请求，上游已产生的用量可能仍会计费。如果收到 `model_not_found`，请核对 API 项目权限和 `OPENAI_MODEL`，服务不会自动换模型重试。

</details>

1. **描述第一版。** 在首页输入功能、交互和样式要求，或点击灵感按钮填入示例。按 Enter 发送，Shift + Enter 换行。
2. **检查生成结果。** 展开「工作过程」查看写入了哪些文件、预览是否启动、版本是否保存。在右侧直接点击按钮或填写表单验证功能。
3. **继续修改。** 选定要修改的版本，在左侧说明哪些行为要保留、哪些要改变。例如「保留菜单和价格，增加外带选项。仅在有商品时收取一次包装费。」

![实时模式首页。选择灵感后需求会填入输入框，点击发送才请求模型](docs/platform/prompt.webp)

[查看一次真实生成的工作台截图](docs/live.webp) · [查看发布后的项目源码](https://github.com/Clarkliang/mini-atoms-projects/tree/main/projects)

### 预览、对比和回看版本

- **验证交互。** 在预览工具栏切换桌面、手机或全屏。切换设备或查看源码时，当前页面的输入和选择会保留。刷新预览或切换版本会重新运行应用。
- **检查改动。** 在「代码」中选择文件，点击「对比 v1」查看相对父版本的变化。绿色表示新增，红色表示删除。可以复制当前文件，通过对话提出下一次修改。
- **回到旧版。** 点击左侧版本卡或使用顶部版本菜单。回看不改动已保存的历史。实时模式下可以从旧版继续生成，形成新的分支。

![代码对比视图。左侧选中版本 2，右侧选中 app.js，红绿行标明相对版本 1 的改动](docs/diff.webp)

### 管理项目和迁移源码

在首页的「我的项目」中可以重新打开、重命名或删除项目。刷新工作台会恢复最近保存的版本。项目历史只保存在当前浏览器，换设备或清理站点数据前，请先选中需要的版本，点击「导出」。

导出的 JSON 只包含**当前版本的三份源码**。在默认首页点击「导入源码」，或在实时模式点击输入框旁的「＋」。核对内容后选择「信任并运行」，工作台会创建新项目，原项目的历史保持不变。

<details>
<summary>查看导入确认和项目列表</summary>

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
3. 要分享所有成品，发送[应用广场链接](https://clarkliang.github.io/mini-atoms-projects/)。要分享单个应用，复制它的 `/<projectId>/` 地址。公开链接供访客运行应用，跨设备编辑需要导入源码。

<p>
  <img src="docs/zhijian/publish.webp" width="49%" align="top" alt="发布前核对目标公开仓库、版本、文件和发布管理口令">
  <img src="docs/zhijian/published.webp" width="49%" align="top" alt="发布回执提供查看项目、复制地址、打开应用和进入应用广场的入口">
</p>

<details>
<summary>查看应用广场和独立应用示例</summary>

广场支持按名称、简介和项目 ID 搜索。点击下图进入线上列表，也可直接打开[旅行规划](https://clarkliang.github.io/mini-atoms-projects/d33599d8-5a2f-4cf3-95ed-586ca390a4b3/)或[阅读进度应用](https://clarkliang.github.io/mini-atoms-projects/1c352053-bfdd-4d20-8c0d-cb6463399216/)。

[![应用广场展示已发布应用的封面、名称和简介](docs/gallery.webp)](https://clarkliang.github.io/mini-atoms-projects/)

[下载一个完整的静态应用示例](https://raw.githubusercontent.com/Clarkliang/mini-atoms/main/docs/zhijian/zhijian.zip)。解压后双击 `index.html` 即可独立运行，也可以把 `source.json` 导入工作台。

</details>

## 概要设计

### 整体架构

Mini Atoms 面向**可在浏览器独立运行的单页应用**。生成目标限定为 HTML 片段、CSS 和 JavaScript 三个虚拟文件，省去每次生成后安装依赖、编译和启动项目服务的等待。相应地，生成的应用不能安装 npm 依赖或运行自定义后端。

![系统架构图。工作台托管于 GitHub Pages，实时生成经 Render 访问模型，浏览器完成合并、沙箱检查和事务保存，用户确认后才由发布接口写入 GitHub](docs/platform/architecture.svg)

- **浏览器负责项目状态。** [Studio](src/components/Studio.tsx) 管理对话、选中的版本和任务状态。[Runner](src/lib/runner.ts) 把示例、回放、导入和实时生成都转换成同一种文件变更，因此四个入口共用预览、保存和版本对比逻辑。
- **Render 运行独立的 Node.js API。** [HTTP 入口](src/server/api.ts)与本地 Next.js 共用业务逻辑。 [生成接口](src/app/api/agent/route.ts)和[发布接口](src/app/api/github/sync/route.ts)分别验证口令。OpenAI 密钥和 GitHub 令牌只在服务端使用。模型不能直接操作终端、磁盘或 GitHub。
- **GitHub 负责公开交付。** [源码分支](https://github.com/Clarkliang/mini-atoms-projects/tree/main/projects)保留可审阅、可导入的文件，[站点分支](https://github.com/Clarkliang/mini-atoms-projects/tree/gh-pages)托管独立应用和广场。访客访问静态页面时不需要模型或工作台服务。

**线上请求路径。** GitHub Pages 提供工作台的 HTML、脚本和样式。若构建时已指定服务地址，工作台在后台请求 `GET /api/capabilities`，只读取生成开关和可公开的目标仓库名。服务唤醒期间仍能试用示例，连接失败时可点「重新连接」。[前端请求模块](src/lib/api-client.ts)把两种口令分别发往固定的 API 地址，禁止重定向且不携带 Cookie。

**同源边界。** Render 只允许来自 `https://clarkliang.github.io` 的浏览器跨域请求，仍对每次生成和发布独立鉴权。工作台与广场使用不同路径，但共享浏览器来源和存储权限。只在该域名托管可信站点，公开应用始终运行在不授予同源权限的沙箱中。由本地切换到线上时，原项目留在本地站点，可通过导出和导入迁移单个版本。

### 智能体如何修改已有应用

每次修改时，工作台把本轮需求、选定版本的完整源码和可选诊断交给 `POST /api/agent`。模型只需这些上下文就能从任一历史版本继续修改，无需重放整段聊天。服务端要求模型调用一次 `write_files`，校验返回的结构化变更后交给浏览器。

| 阶段 | 协议和约束 | 设计考虑 |
| --- | --- | --- |
| 首次生成 | 必须提交 `html`、`css`、`js` 三个文件及摘要 | 保证首版有完整的运行输入 |
| 后续修改 | 只提交有变化的文件，每个文件提供完整新内容。若只返回 `css`，原 HTML 和 JS 原样保留 | 省去无关文件的重复输出，也避免按行应用补丁时定位失败 |
| 合并校验 | 服务端和工作台都检查文件名、重复项和长度。单个文件最多 40,000 个字符 | 拒绝非法路径、重复写入和缺少页面主体的结果 |

[工作台调度器](src/lib/workspace.ts)始终在所选版本的副本上合并。它把新内容放入隐藏的候选 iframe，旧预览继续可用。**候选页面通过启动检查，且本地保存事务提交成功后，界面才切换到新版本。**

### 预览隔离与失败恢复

[预览器](src/lib/preview.ts)用 `srcdoc` 构造页面，iframe 只授予 `allow-scripts`。内容安全策略限制资源加载。接收启动消息时，工作台同时检查消息是否来自当前 iframe、`origin` 是否为 `"null"`，以及随机 ID 是否匹配。页面在 DOM 就绪约 400 毫秒后检查基础内容，工作台最多等待 3 秒。

| 情况 | 工作台行为 |
| --- | --- |
| 首次启动报错 | 实时模式且启用自动修复时，把失败草稿和诊断交给模型，最多再试一次 |
| 启动超时、停止生成或修复失败 | 保留上次成功版本。取消通过 `AbortController` 中止请求，任务编号避免迟到响应覆盖界面 |
| 启动后操作报错 | 提示用户。实时模式下可手动选择「带诊断修复」，不自动追加模型调用 |
| 本地保存失败 | 释放候选页面，保留可导出的内存草稿。进入保存阶段后不允许取消提交 |

启动检查只能发现部分加载和脚本错误，仍需人工验证业务行为。iframe 也无法提供独立的进程、CPU 或内存配额，因此只导入和发布可信代码。

### 项目、版本与并发写入

[IndexedDB 存储层](src/lib/project-store.ts)把项目和快照分开保存。项目记录 `headId` 和 `revision`，每个快照记录 `parentId`、版本号、完整源码、摘要和来源。原始对话只留在当前页面内存中。

```text
v1 ──┬── v2    第一次修改
     └── v3    回看 v1 后再次修改，当前 head 指向 v3
```

- **历史与当前选择分离。** 单纯回看 v1 不改变 `headId`。从 v1 创建 v3 后，v2 仍可打开，v3 的[代码差异](src/lib/line-diff.ts)与 v1 比较。完整快照占用更多本地空间，换来独立恢复和直接比较。
- **同一事务校验并写入。** 保存时核对预期 `revision` 和父版本归属，再新增快照、更新项目指针。如果另一个标签页已先保存，旧页面的写入会中止，避免静默覆盖。

### 公开发布与一致性

[发布客户端](src/lib/github-sync.ts)在用户确认后发送选定版本、项目 ID、目标仓库和上次同步的目录标识。发布服务分两步执行。

1. **同步源码到 `main`。** 比较 `projects/<projectId>/` 的 Git 目录 SHA。文件一致时复用已有提交，远端目录与本地记录冲突时停止。正常提交包含 `index.html`、`styles.css`、`app.js` 和可重新导入的 `source.json`。
2. **部署到 `gh-pages`。** [页面打包器](src/lib/pages-document.ts)把应用放入单文件沙箱，允许脚本和本地表单事件。[广场生成器](src/lib/pages-gallery.ts)从公开网页提取标题和简介，按项目 ID 去重。应用入口和广场首页在同一次提交中更新，分支只允许快进。

**源码同步成功后才尝试部署。** 若网页部署失败，工作台仍保留源码回执。重新发布同一版本即可补齐网页，避免重复提交源码。直接推送 `main` 只更新源码。

### 测试策略

| 验证目标 | 可复现的测试 |
| --- | --- |
| 首次生成、增量修改、修复和取消 | [生成接口测试](tests/agent.test.mjs) · [工作台端到端测试](tests/generation.e2e.mjs) |
| 沙箱隔离、旧版分支、跨窗口冲突、保存失败 | [浏览器测试](tests/workspace.browser.mjs) |
| 重复发布、远端冲突、网页与列表一起提交 | [发布测试](tests/github.test.mjs) · [广场测试](tests/gallery.browser.mjs) · [独立网页测试](tests/pages.browser.mjs) |
| Pages 子路径、后端冷启动、跨域预检和口令隔离 | [跨域端到端测试](tests/split.e2e.mjs) · [独立 API 测试](tests/api.test.mjs) |

[持续集成](.github/workflows/ci.yml)使用真实浏览器和模拟的模型、GitHub 接口。测试无需密钥，不验证外部账号权限或可用额度。

<details>
<summary>运行类型检查、单元测试和端到端测试</summary>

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

### 部署到 GitHub Pages 和 Render

| 组件 | 发布方式 | 必要配置 |
| --- | --- | --- |
| 工作台前端 | `mini-atoms` 仓库的 [GitHub Actions](.github/workflows/ci.yml) 执行 `npm run build:pages`，只发布 `out/` 到 `/mini-atoms/` | 仓库变量 `ATOMS_API_ORIGIN` 只放公开的 Render 地址。留空时只提供浏览器内的功能 |
| 生成和发布 API | [Render Blueprint](render.yaml) 创建一个免费 Node Web Service，执行 `npm test` 后用 `npm run start:api` 监听 `0.0.0.0:$PORT` | `ATOMS_WEB_ORIGIN` 只填前端来源，不含仓库路径。真实凭据只放在服务端 |
| 已发布的应用 | 独立仓库 `mini-atoms-projects` 的 `gh-pages` 分支 | 广场入口和 `/<projectId>/` 地址独立于工作台和 API |

<details>
<summary>首次部署和上线检查</summary>

1. **前端。** 在 `mini-atoms` 的 Settings → Pages 选择 GitHub Actions。运行 [CI](https://github.com/Clarkliang/mini-atoms/actions/workflows/ci.yml) 或推送到 `main`。测试通过后发布静态页面，拉取请求只执行测试。先确认工作台能打开示例、切换版本和刷新恢复。
2. **后端。** [在 Render 上创建 API](https://render.com/deploy?repo=https://github.com/Clarkliang/mini-atoms)，核对所用仓库、`main` 分支和 Free 实例。如果使用自己的仓库，请在 Render 选择 New → Blueprint 并连接自己的副本，同时将 `ATOMS_WEB_ORIGIN` 改为自己的 Pages 来源。启动后访问服务域名下的 `/api/capabilities`，未配置凭据时应返回 `{"live":false,"repo":""}`。
3. **关联地址。** 在前端仓库 Settings → Secrets and variables → Actions → Variables 新建 `ATOMS_API_ORIGIN`，值为实际分配的 `https://<服务名>.onrender.com`，不带路径、查询或末尾斜杠。回到 Actions → CI → Run workflow，选 `main` 重新发布。浏览器的网络面板应显示该域名下的能力请求返回 200。
4. **按需启用。** 在 Render 的 Environment 按上文配置模型或发布变量，保存并重新部署。刷新工作台后核对功能入口。生成访问码给获准试用的用户，发布管理口令仅供发布者使用。不要把任何口令、令牌或密钥写进前端仓库变量、源码或构建产物。

前端随 `main` 更新。Blueprint 默认关闭后端自动部署，更新 API 代码后在 Render 选择 Manual Deploy → Deploy latest commit。免费实例空闲 15 分钟会休眠，再次访问可能需要约一分钟唤醒。带宽和构建分钟数有额度限制，模型调用另计。[Render 免费实例说明](https://render.com/docs/free)

实时生成在单个进程内同时允许一个任务，每分钟最多 6 次模型请求。重启会清空计数。面向更多用户开放前还需统一身份验证、跨实例限流和预算控制。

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

[视觉素材与来源](docs/visuals.md)
