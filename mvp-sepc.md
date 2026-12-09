# ChatGPT Answer to Image — Plasmo Chrome Extension MVP SPEC

> Version: v1.0 | Date: 2026-10-14 | Status: Ready for implementation | Priority: Security-first

## 1. 产品定义

### 1.1 一句话定位

在 ChatGPT **每一条已完成的 AI 回答**底部操作栏的 Copy 按钮旁增加一个「图片导出」图标。点击后，扩展在浏览器本地把**这一条回答**渲染为一张 PNG 图片并自动下载。

### 1.2 目标

- 用户无需手动框选、滚动截图或拼接即可导出单条 AI 回答。
- 图片内容尽可能忠于页面的实际显示（标题、段落、列表、代码、表格、公式、内联链接等）。
- **隐私优先**：不传输聊天内容，不保存聊天内容，不收集分析数据，尽可能少的权限。
- 采用 Plasmo + TypeScript + Chrome Manifest V3，代码小、便于审计。

### 1.3 典型用户流程

1. 用户打开 `https://chatgpt.com/` 任意有 AI 回答的会话。
2. 每条可导出的回答底部操作栏，原 Copy 按钮旁出现图片图标；提示文字 `Export answer as PNG` / `导出为 PNG`。
3. 点击图标；当前按钮进入 loading 状态并防止重复点击。
4. 扩展只定位**与被点击按钮对应**的那一条 AI 回答，并在本地生成图片。
5. 自动下载 `chatgpt-answer-YYYYMMDD-HHmmss.png`；短暂提示 `PNG 已下载`。
6. 失败时显示明确的失败原因，恢复可点击状态，不产生空白或截断的伪成功文件。

## 2. 需求边界

### 2.1 必须实现（P0）

| ID | 需求 | 验收说明 |
|---|---|---|
| FR-01 | 插件仅运行于 `https://chatgpt.com/*` | 其他站点不注入内容脚本 |
| FR-02 | 每条 AI 回答操作栏注入且仅注入一个图片按钮 | 无重复按钮；不为用户提问注入 |
| FR-03 | 按钮位置紧邻原生 Copy 按钮 | 无明显挤压、换行或破坏原有交互 |
| FR-04 | 单击导出对应回答的 PNG | **不含提问、不含前后其他回答** |
| FR-05 | 支持常见富文本 | 段落、标题、列表、粗斜体、代码块、表格、引用、链接 |
| FR-06 | 支持较长的非视口内回答 | 不要求用户手动滚动拼接；不可静默截断 |
| FR-07 | Light / Dark 主题 | 导出背景和文字对比正常，不出现白底白字 |
| FR-08 | 自动下载，文件名不含聊天原文 | 不打开上传页面或发外部 API 请求 |
| FR-09 | SPA 动态加载及页面切换 | 新回答出现、切换会话、重新生成时按钮自动更新 |
| FR-10 | 错误处理 | 回答不完整、节点失效、资源不可绘制、内存限制、下载失败都有反馈 |
| FR-11 | 安全门槛 | 满足第 7 节安全要求及第 8 节测试 |

### 2.2 尽力支持（P1，不阻塞文本类 MVP）

- KaTeX / MathJax 渲染后的数学公式。
- 页面中已安全加载、允许 canvas 读取的内联图片和 SVG。
- 复杂组件（图表、特殊卡片、代码编辑器）的静态外观。
- 长代码行在图片中完整显示（可采用换行或明示局限）。

无法安全捕捉的第三方图片或 Canvas 不得借助未知代理绕过限制；首版可以使用占位内容或返回可理解的错误。**不能声称所有 ChatGPT 组件都能像素级一致。**

### 2.3 明确不做

- 导出提问 + 回答、多个回答或完整会话。
- PDF/JPEG/WebP、多页、分段拼图、批量导出。
- 在线图片分享、托管、云端同步、账号、付费、远程日志、埋点。
- 调整背景、模板、品牌水印、编辑器、遮盖工具、OCR。
- ChatGPT 以外的 Claude / Gemini / 豆包等站点。
- 浏览器工具栏 popup、options 页面及后台服务（除非证明技术上必要并完成安全评审）。

## 3. 交互与 UI

### 3.1 按钮

- 图标：图库 / 图片的轮廓图标（例如 20×20 的 Lucide `image`）；不使用文字常驻标签。
- 与当前 ChatGPT Copy 按钮保持相近尺寸、颜色、hover、focus-visible、disabled 样式。
- 提供 `type="button"`、`aria-label="Export answer as PNG"` 和 `title`；跟随页面语言优先显示中文或英文。
- 不影响原有 Copy / Like / Dislike / Share / Regenerate 操作。
- 等待中显示旋转进度图标，禁止重复导出；成功短暂提示 `PNG 已下载`，失败时提示原因。
- 不依赖 ChatGPT 私有内部 JS 对象，不覆盖其事件处理器。

### 3.2 导出图片样式

- **默认还原当前页面主题**（深色则深色、浅色则浅色），不引入复杂主题选择。
- 只包含回答主体内容，排除 ChatGPT 操作栏、导出按钮、弹出菜单、输入框、悬浮提示。
- 导出画布在回答四周增加适度留白（建议 24 CSS px，最后合成时添加，不直接修改原页面）。
- 图片宽度由回答实际布局决定；正常正文推荐以 720–960 CSS px 为目标区间，但以不导致布局破损为前提，不强制重排代码块。
- 不添加品牌标识、水印或用户隐私信息。
- 最终 PNG 不能因为过大而悄悄裁掉结尾；若无法保证完整，应明确失败并给出原因。

### 3.3 状态

| 状态 | 表现 |
|---|---|
| Idle | 图片图标可点击 |
| Rendering | Loading / 暂时禁用 |
| Success | 浏览器下载开始，成功提示 |
| Error | 说明失败原因，恢复按钮 |
| Unsupported | 回答不存在、尚在生成或含无法正确捕获的关键组件时给出提示 |

## 4. 技术方案

### 4.1 技术栈

- Plasmo、TypeScript、Manifest V3。
- **普通 Plasmo Content Script (`.ts`)**，使用原生 DOM 插入按钮；无需为单个按钮装 React。
- `MutationObserver` + 节流/防抖，维护按钮生命周期。
- `html2canvas-pro`（候选基线：2.5.2；上线前复核版本、源代码、许可证、依赖及构建产物），支持现代 CSS 颜色。
- `HTMLCanvasElement.toBlob()` + 临时 `blob:` URL + `<a download>` 本地导出。
- 不使用 `chrome.tabs.captureVisibleTab()`，避免为长截图引入滚屏拼接及额外权限。

**注意**：渲染库是基于 DOM 的“重新绘制”，不是 Chrome 原生像素截图；部分样式及跨域资源无法精确还原。不能把候选库最新版本未经测试就设为自动升级。

### 4.2 最小 Content Script 配置（示意）

```ts
import type { PlasmoCSConfig } from "plasmo"

export const config: PlasmoCSConfig = {
  matches: ["https://chatgpt.com/*"],
  all_frames: false,
  run_at: "document_idle"
}
```

**最终权限以 Plasmo 构建出的 `.plasmo/chrome-mv3-prod/manifest.json` 为准。**目标为不声明额外 `permissions` / `host_permissions`。不要只检查 `package.json`。

### 4.3 回答及操作栏定位

1. 使用 `data-message-author-role="assistant"`、会话 turn 容器、复制按钮等当前 DOM 结构作为**候选定位线索**。
2. 每个版本通过浏览器 DevTools **实测**当前 ChatGPT DOM；数据属性和 class 都不视为永久 API。
3. 在每个候选 AI turn 内定位原生 Copy 操作，首选稳定的 `data-testid`，次选局部无歧义的可访问名称等特征；不得做全页模糊匹配后直接取第一个。
4. 按钮和所归属 turn 绑定：点击时从本按钮重新计算并校验对应的 assistant content，避免 SPA 重绘后错截相邻回答。
5. 提取回答主体的**完整可见结果**，而不是无条件只选第一个 `.markdown`（同一回答可能有多块内容）。
6. 无法唯一确定对应内容时不注入、或者点击时安全失败，不猜测节点。

### 4.4 SPA 生命周期与性能

- 初始化扫描一次，后续用 `MutationObserver` 监听会话主容器变化。
- 对批量 DOM 更新做约 150–300ms 防抖；尽量只处理变更的 turn。
- 使用 `data-` 标识、WeakSet/WeakMap 等实现幂等，避免重复按钮。
- 页面切换、新流式回答结束、重新生成回答、DOM 节点替换时完成补挂载或清理。
- 不扫描浏览器全部网页，仅当前 `chatgpt.com` 页面；不持续收集或保存回答文本。
- 不为每个回答预先生成截图；用户点击后才启动渲染。
- MutationObserver 回调不得因自己插入按钮而无限循环；需有去重和回路终止机制。

### 4.5 导出管线

```text
用户点击单条回答按钮
  ↓
定位并二次校验所属 assistant turn
  ↓
校验是否完成渲染、是否可导出
  ↓
找到本条回答的可见内容容器，排除 UI 操作区
  ↓
检查跨域图片 / Canvas / iframe 等不可保证资源
  ↓
测量全量内容高度、宽度及预估画布内存
  ↓
html2canvas-pro 在本地渲染；严格禁止代理上传
  ↓
生成带留白的最终 canvas（无静默裁剪）
  ↓
canvas.toBlob("image/png")
  ↓
临时 Object URL → 浏览器下载
  ↓
撤销 Object URL、释放引用、恢复按钮状态
```

核心原则：**不改变用户原始页面 DOM 以适配导出**；优先通过渲染器克隆时的操作（例如 `onclone`）调整导出所需元素，并排除按钮。尽量不要将回答 HTML 串化后通过 `innerHTML` 注入新页面。

推荐渲染配置起点（最终参数以所锁定版本的类型定义和实测为准）：

```ts
const canvas = await html2canvas(targetElement, {
  scale: 2,
  backgroundColor: resolvedPageBackground,
  useCORS: false,
  allowTaint: false,
  logging: false,
  removeContainer: true,
  imageTimeout: 3000,
  ignoreElements: shouldExcludeFromCapture
})
```

安全补充：仅设 `useCORS:false` **不能证明绝无新增外部资源请求**。需审查渲染库处理 `img`、CSS 背景和字体的方式，并在测试中拦截/记录扩展导出期间产生的资源请求。对于不受控外部资源，优先**跳过并提示**，不得调用自建代理、通用 CORS 代理或其他网站上传内容。

### 4.6 超长回答的画布限制

- 默认 2× 像素比；事先检查 `width × scale`、`height × scale`、估计像素总量与内存。
- 首版内部安全阈值建议：**最大单边 16,384 像素，最大总像素 32,000,000**（这只是更保守的产品阈值，不等于各 Chrome 环境的真实极限）。
- 超限时可降级为 1×；若仍超限，明确提示 `回答过长，暂时无法导出为一张 PNG`，不静默裁切。
- `toBlob` 为空、0 字节、无法解码、像素尺寸异常时必须判为失败。
- 需要设定渲染占用时间上限并保证异常后恢复 UI，不能因某个资源迟迟加载而永久 loading。

## 5. 项目结构（建议）

```text
chatgpt-answer-to-image/
├── assets/
│   └── icon.png                 # 扩展图标，本地资源
├── contents/
│   └── export-answer.ts         # Plasmo content script 入口
├── src/
│   ├── dom/
│   │   ├── locate-turn.ts       # 查找 AI turn / copy toolbar
│   │   ├── watch-turns.ts       # MutationObserver / 生命周期
│   │   └── extract-answer.ts    # 定位应导出的实际内容
│   ├── ui/
│   │   ├── export-button.ts     # DOM 创建、事件及状态
│   │   └── toast.ts             # 轻量通知
│   ├── export/
│   │   ├── validate-content.ts  # 不支持内容及画布预检
│   │   ├── render-png.ts        # 本地截图核心
│   │   └── download-png.ts      # Blob 下载及资源清理
│   └── security/
│       └── asset-policy.ts      # 资源白名单/忽略策略
├── tests/
│   ├── unit/
│   └── e2e/
├── PRIVACY.md
├── SECURITY.md
├── package.json
├── pnpm-lock.yaml
└── README.md
```

不要因默认脚手架有 `popup.tsx` 就保留无用 popup。原则是仅发布实际必要的功能文件，构建后检查全部入口和权限。

## 6. 开发任务拆解

| 顺序 | 任务 | 交付物 |
|---|---|---|
| T1 | Plasmo 项目初始化，构建 Manifest V3 | 可以加载的开发扩展 |
| T2 | 实测 ChatGPT 最新 DOM，完成准确的回答和 Copy 按钮定位 | DOM 定位函数 + 样例 DOM fixture |
| T3 | 在多个 AI 回答中动态注入单按钮，处理 SPA | 稳定的相册按钮 |
| T4 | 引入 `html2canvas-pro`，实现文字、列表、代码、表格导出 | 首批 PNG 样本 |
| T5 | 主题、留白、长回答及图片/复杂内容降级 | 无截断、清晰错误提示 |
| T6 | 权限审计、依赖审计、恶意内容、网络验证 | 安全检查报告 |
| T7 | E2E 回归和打包 | Chrome 可加载版本 / 发布包 |

**开发时优先打通 T2 → T4 的主链路**，不要过早设计视觉模板。

## 7. 安全与隐私规范（P0，阻塞上线）

### 7.1 权限与执行范围

- 只针对 `https://chatgpt.com/*` 声明 `content_scripts.matches`。
- **不请求** `tabs`、`activeTab`、`scripting`、`downloads`、`storage`、`clipboardRead`、`clipboardWrite`、`cookies`、`webRequest`、`debugger`、`<all_urls>` 权限（不需要时一律禁止）。
- 不注入 `MAIN` world，保持默认 `ISOLATED` world。
- 不访问 `window.__NEXT_DATA__`、会话认证状态、cookies、token、localStorage 等 ChatGPT 私有数据。
- 不解析会话外的任何消息；不在后台读取完整会话内容。

### 7.2 禁止的数据处理

- 无服务器、远程 API、第三方图片代理、云存储、分析/崩溃上报 SDK。
- 不通过 `fetch`、`XMLHttpRequest`、`sendBeacon`、`WebSocket` 发送对话文本、HTML、截图或 URL。
- 不把回答写入 `chrome.storage`、`localStorage`、IndexedDB 或日志；只在导出过程短暂保存在内存中。
- 不记录回答原文、截图数据、完整页面 URL 于 console 或错误报告。
- 不在图片文件名中包含回答正文或会话标题。
- 不调用第三方 CDN 加载运行时代码、字体或模板。依赖必须随扩展包一同打包。

### 7.3 DOM / XSS / 图片安全

- 将 ChatGPT 回答内容始终视为**不可信输入**，即使它来自当前登录会话。
- 操作栏按钮使用 `createElement`、`textContent`、`setAttribute` 创建；不将回答内容拼接到 `innerHTML`、script 或 URL。
- 不 `eval`、不 `new Function`，不把远程字符串作为脚本执行。
- 不将回答中的 `javascript:` 链接、HTML 事件属性或代码块当作可执行内容。
- 对外部图片、CSS 背景、字体、iframe、canvas 做资源策略：不绕过浏览器 CORS；不能安全读取就降级或失败。
- 使用 `Blob` URL 下载时，保证结束和失败流程均释放句柄。
- 不在原回答 DOM 中插入分享预览副本，避免破坏页面以及潜在 DOM XSS。

### 7.4 供应链 / 发布要求

- 版本固定，提交 lockfile；CI 使用 `pnpm install --frozen-lockfile`。
- 检查 Plasmo、`html2canvas-pro` 及间接依赖的许可证、已知漏洞、维护者和安装脚本；禁用不必要的 postinstall 行为。
- CI 至少执行 TypeScript 类型检查、lint、单测、依赖漏洞扫描、构建后 Manifest 审计。
- 对外发布前人工审查最终打包 JS：不得出现外部遥测目的地或动态远程 JS。
- 发布者账号必须开启强 MFA；扩展更新需代码审查，防止恶意供应链更新。
- 在 `PRIVACY.md` 明确“仅导出时读取当前回答，本地处理、不保存、不上传”；实际行为必须与声明一致。
- **不宣称「绝对无漏洞」**；只在测试及审计通过后声明当前版本已实施的可核实安全措施。

## 8. 验收测试

### 8.1 功能测试

| 编号 | 场景 | 通过标准 |
|---|---|---|
| QA-01 | 仅有一个 AI 回答 | 1 个图片按钮 |
| QA-02 | 10 条 AI 回答 | 每条最多 1 个按钮，各自截自己 |
| QA-03 | 用户提问 | 不显示图片按钮 |
| QA-04 | 切换到另一会话 | 正确重挂载，旧节点被清理 |
| QA-05 | 新回答流式生成 | 完成后按钮可用；生成中行为明确 |
| QA-06 | 重新生成同一回答 | 不重复挂载，不错截旧回答 |
| QA-07 | 标题、列表、引用、超链接 | 内容完整、次序一致 |
| QA-08 | 代码块 + 长代码行 | 不截断正文；长代码行有明确策略 |
| QA-09 | 表格 | 行列完整且文字清晰 |
| QA-10 | 数学公式 | 可辨读；不支持时有显式提示 |
| QA-11 | 4,000–8,000 CSS px 长回答 | 一张 PNG 无底部截断（内存阈值内） |
| QA-12 | 超阈值的超长回答 | 明确失败，不产生残缺 PNG |
| QA-13 | Light / Dark | 对比正常，没有白字白底 |
| QA-14 | 浏览器缩放 100% / 125%，窄窗口 | 按钮不挤坏原生操作栏 |
| QA-15 | 页面含图片、SVG、iframe、交互图表 | 安全降级或反馈，不黑屏、不奔溃 |
| QA-16 | 多次连续导出 / 途中报错 | 能恢复按钮，Blob URL 及临时对象清理 |

### 8.2 安全测试（均为上线门槛）

| 编号 | 场景 | 通过标准 |
|---|---|---|
| SEC-01 | 检查生产构建的 manifest | 仅允许的站点匹配，无额外扩展 API 权限 |
| SEC-02 | 监听 Network（区分页面原生请求与扩展触发请求） | 导出期间无**由扩展发起**的对外网络请求 |
| SEC-03 | 在回答中放看似脚本的文本、HTML 事件和 `javascript:` 链接 | 不执行，不产生新的跨站请求 |
| SEC-04 | 含账号、API key、邮箱地址的测试回答 | 不被存储、不被上传、不出现在日志和文件名 |
| SEC-05 | 含跨域图片/CSS 资源 | 不使用跨域代理、不尝试窃取私有资源；明确降级 |
| SEC-06 | 依赖漏洞和供应链审计 | 无未处理的严重/高危漏洞，来源与 lockfile 可复核 |
| SEC-07 | ChatGPT 页面 DOM 改版/节点丢失 | 安全失效，不误捕获其他聊天内容 |
| SEC-08 | 卸载/刷新/导航后 | 不留有 DOM 副本、定时器和长期缓存 |

安全测试需要实际浏览器复现；代码静态扫描与第三方漏洞数据库只是辅助证明，不能替代动态测试。

## 9. 非功能要求

- 平台：当前稳定版 Chrome Desktop（macOS 优先），Chromium 系可作为兼容性测试；其他浏览器暂不承诺。
- 平时只进行轻量 DOM 监听，CPU、内存占用不能因对话长度显著持续增长。
- 普通纯文本回答导出目标：开发环境下主观响应流畅；建议以中位数 3 秒内为优化目标而非强行承诺硬 SLA。
- 导出中不会明显影响 ChatGPT 原生输入/滚动体验。
- 任何报错后可继续使用 ChatGPT，不刷新网页也应能再次尝试。
- 对多语言和 CJK 字符正确绘制；无乱码、错位，测试中英文混合与 emoji。

## 10. 实施与验收交付物

使用 Plasmo 官方脚手架：

```bash
pnpm create plasmo chatgpt-answer-to-image
cd chatgpt-answer-to-image
pnpm add html2canvas-pro@2.5.2
pnpm dev
pnpm build
```

> 注意：若项目脚手架生成无用 popup / 额外权限，删除后再发布；具体版本及打包参数以创建时实测为准。

最终应提供：

1. 完整源码和固定版本的 `pnpm-lock.yaml`。
2. 可以通过 `chrome://extensions` → Load unpacked 加载的 Manifest V3 构建目录。
3. README：安装、使用、支持范围、已知限制、复现测试步骤。
4. `PRIVACY.md` 与 `SECURITY.md`。
5. 功能测试证据：纯文本、长回答、代码、表格、公式、深浅主题等示例图片。
6. 安全审计记录：manifest、依赖、网络测试、恶意输入测试。

## 11. 关键开发原则（给 AI Coding Agent）

> **只做本 SPEC 的 MVP。不要擅自扩展成聊天导出平台或云端截图服务。**
>
> 先实测当前 ChatGPT DOM，再实现选择器；不得凭旧教程臆造 `data-testid` 或 CSS 类。
>
> 优先可靠、简单、安全：按钮必须绑定到其所属单条回答；所有聊天内容保持在浏览器本地内存；不能为了支持第三方图片而调用不受信任的代理或上传服务器。
>
> 对超长内容、跨域资源和复杂交互图表，明确报错/降级，不静默丢内容，不错误宣传“像素级完整”。
>
> 每完成一个阶段按第 8 节测试；不得仅通过 TypeScript 编译就认为完成。
>
> 最终交付最小权限 Manifest、无额外网络访问证据、PNG 实测样本及完整源码。

## 12. 调研依据

- Plasmo — Content Scripts: https://docs.plasmo.com/framework/content-scripts
- Plasmo — Content Script UI 生命周期及动态锚点：https://docs.plasmo.com/framework/content-scripts-ui/life-cycle
- Plasmo — Create new extension: https://docs.plasmo.com/framework/workflows/new
- Chrome — Declare permissions: https://developer.chrome.com/docs/extensions/develop/concepts/declare-permissions
- Chrome — Protect user privacy: https://developer.chrome.com/docs/extensions/develop/security-privacy/user-privacy
- Chrome — Stay secure: https://developer.chrome.com/docs/extensions/develop/security-privacy/stay-secure
- Chrome Web Store — MV3 requirements: https://developer.chrome.com/docs/webstore/program-policies/mv3-requirements
- html2canvas-pro: https://github.com/yorickshan/html2canvas-pro
- Snyk html2canvas-pro: https://security.snyk.io/package/npm/html2canvas-pro
- html2canvas DOM screenshot limitations: https://html2canvas.github.io/html2canvas/documentation/

**边界提醒**：这是一份经过公开技术资料核实的实施 SPEC，**不是**对尚未编写的扩展进行过渗透测试或形式化安全证明。未来发布版本的安全性仍取决于源码、依赖、构建产物和实际动态测试。
