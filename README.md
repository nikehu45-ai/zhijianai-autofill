<p align="center">
  <img src="assets/logo-mark.png" width="88" alt="职简 AI 图标">
</p>

<h1 align="center">职简 AI · 今日校招与网申自动填写插件</h1>

<p align="center">
  <b>找得到今日新开校招岗位，填得完千奇百怪的网申表格</b><br>
  每日 06:00 自动聚合 2,363 家国央企 / 银行 / 互联网官方校招源，一份简历底稿在 Chrome / Edge 一键回填网申表单。<br>
  逐字段回读校验、支持「仅填充空白 / 选区填写 / 多简历秒切」，永不代点最终提交。
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="License: MIT"></a>
  <img src="https://img.shields.io/badge/extension-Manifest%20V3%20%C2%B7%20v0.3.2-f2622a.svg" alt="Manifest V3 v0.3.2">
  <img src="https://img.shields.io/badge/browser-Chrome%20%7C%20Edge-4285F4.svg" alt="Chrome & Edge">
  <a href="https://zhijianai.site/"><img src="https://img.shields.io/badge/%E4%BB%8A%E6%97%A5%E6%A0%A1%E6%8B%9B-zhijianai.site-16a34a.svg" alt="zhijianai.site"></a>
  <a href="https://achenai.com/writing/zhijian-ai-from-idea-to-launch/"><img src="https://img.shields.io/badge/%E5%BC%80%E5%8F%91%E5%85%A8%E8%BF%87%E7%A8%8B-%E5%AE%9E%E6%88%98%E6%8B%86%E8%A7%A3-1f55c6.svg" alt="开发全过程拆解"></a>
</p>

<p align="center">
  <img src="docs/alibaba-autofill.gif" width="92%" alt="阿里巴巴校园招聘真实表单实录：打开职简闪填，一键填写并逐项回读校验 32 项字段">
  <br>
  <sub><b>阿里巴巴校园招聘真实表单实录（约 20 秒）</b>：点开右下角「职简闪填」→「一键填写」→ 自动完成文本框、级联下拉与多段经历回填，右侧面板实时回读显示已填 32 项。</sub>
</p>

---

## 快捷入口

| 入口 | 说明 |
| --- | --- |
| [职简 AI · 今日校招](https://zhijianai.site/) | 查看每日 06:00 自动更新的「今日新开」「3 天内截止」校招岗位，按类型、届别、行业、城市筛选 |
| [插件安装指南 & 简历工作台](https://zhijianai.site/extension) | 图文安装步骤、上传 PDF 解析或手动维护多版本简历底稿 |
| [下载官网插件安装包（ZIP）](https://zhijianai.site/zhijian-extension.zip) | 直接下载最新打包好的 `zhijian-extension.zip`，解压即可加载到 Chrome / Edge |
| [GitHub Releases](https://github.com/nikehu45-ai/zhijianai-autofill/releases) · [源码 ZIP](https://github.com/nikehu45-ai/zhijianai-autofill/archive/refs/heads/main.zip) | 下载带版本号的 Release 包，或拉取完整开源仓库（含 `extension/` 源码与 12 套仿真测试页） |
| [完整实录视频（阿里 + 新东方）](https://achenai.com/videos/zjian-demo.mp4?v=20261219-live) | 观看阿里巴巴校园招聘（一键填写 32 项）与新东方校招报名表（仅填充空白）高清实录 |
| [从想法到上线全过程拆解](https://achenai.com/writing/zhijian-ai-from-idea-to-launch/) · [阿晨个人站](https://achenai.com/#site-zjian) | 阅读《阿晨的 AI 实战书》第 4 篇：职简 AI 的产品设计、每日自动抓岗流水线与插件避坑复盘 |

---

## 这是什么

应届生在秋招、春招和寒暑期实习投递时，每天都在重复两件极耗精力的事：

1. **到处找当天刚开、还没截止的真实网申入口**（公众号推文滞后、二手汇总帖经常点进去已下线）；
2. **把同一份简历在几十家企业官网里反反复复手敲几十遍**（北森、大易、Moka、自研 React/Vue 表单各有各的假下拉框、级联省市区、只读日期框和 iframe 嵌套）。

**职简 AI** 把这两件事收成了一条完整的「找岗 → 建档 → 一键闪填 → 人工核对提交」闭环：

1. **今日校招每日自动汇总（网站端）**：服务端每天凌晨 `06:00` 定时巡检 **2,363 家国央企、银行、互联网与制造业官方校招通道**（四层自动采集流水线：北森等公开招聘列表直连 + 阿里/工行/招行/平安/中信等大厂专属通道 + 无头浏览器配合低成本模型结构化抽取兜底 + 国聘网每日在招状态复核），只保留有真实官方出处的在招岗位，并支持每日早 8 点新开网申邮件订阅。
2. **一份结构化简历底稿（支持多版本切换）**：在 [简历工作台](https://zhijianai.site/extension#resume) 上传 PDF 解析或手动维护基本信息、多段教育、实习、项目，以及国央企网申高频补充项（证件、紧急联系人、家庭成员、四六级/雅思托福、获奖、导师/院系/实验室/研究方向、家庭地址、证书、服从调剂偏好），可按「技术研发 / 产品经理 / 国央企通用」维护多套简历。
3. **Chrome / Edge 网申自动填写插件（本仓库 MIT 开源核心）**：从今日校招点「去投递」进入任意企业网申表单后，右下角自动挂载样式隔离的 **「职简闪填」** 悬浮球。支持 **「一键填写 / 仅填充空白 / 选区填写」** 三档操作，写完逐项读回校验并标出置信度，最后由本人补齐附件与验证码后自行提交。

> 本仓库完整开源 Chrome / Edge 浏览器扩展源码（`extension/`）、一键打包脚本（`scripts/package-extension.mjs`）、技术架构文档（[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)）以及覆盖北森、大易、Moka、级联下拉与 iframe 的 **12 套本地仿真网申表单**（`extension/test-pages/`）。

---

## 界面与真实表单实录

| 今日校招（每日 06:00 自动采集） | 插件安装与简历工作台 |
| --- | --- |
| [![今日校招主页：今日新开、3 天内截止、届别筛选与企业投递入口](docs/today-campus-jobs.webp)](https://zhijianai.site/) | [![官网插件安装步骤与多版本简历工作台](docs/extension-workbench.webp)](https://zhijianai.site/extension) |

| 浏览器工具栏弹窗（开关控制 & 多简历秒切） | 表单 + iframe 穿透与逐项回读结果面板 |
| --- | --- |
| ![浏览器工具栏扩展弹窗：仅填充空白开关与多简历版本切换](docs/extension-popup.webp) | ![通用表单与 iframe 仿真页：一键填写、仅填充空白与高/中置信度回读面板](docs/autofill-result.webp) |

### 真实企业网申表单实录（阿里巴巴 + 新东方）

[![阿里巴巴校园招聘真实表单回填 32 项与右侧职简智能填表回读面板，点击播放高清实录视频](docs/live-campus-autofill.webp)](https://achenai.com/videos/zjian-demo.mp4?v=20261219-live)

上方实录视频（点击图片即可播放，录屏内个人信息均已脱敏）完整演示了两类典型国内真实校招场景：

- **[阿里巴巴校园招聘](https://campus-talent.alibaba.com/campus/index) 简历填写页**：演示 **「一键填写」** 全量填充，自动跨越多段经历、输入文本框与复杂搜索下拉框，右侧结果面板逐项回读校验显示 **已填 32 项**。
- **新东方省域校招报名表**：演示默认保护模式 **「仅填充空白」**——对页面已有预填项自动跳过不误改，空白的姓名、性别、手机号、邮箱精准补齐，面板清晰汇报 **4 项已填、9 项跳过、0 项失败**。

---

## 插件核心能力拆解（v0.3.2）

### 1. 三种触发方式 + 三档精细填充模式
- **三种唤醒入口**：
  - 网页右下角可按住自由拖拽的 **「职简闪填」圆形悬浮球**（基于 Shadow DOM 渲染，与招聘网页 CSS 彻底隔离；拖到屏幕上沿时面板自动向下展开，填表过程中收起面板也会在后台继续完成）；
  - 浏览器右上角工具栏弹窗中的 **「填充当前页面」** 主按钮（支持一键 **「换简历」** 秒切不同岗位方向底稿）；
  - 表单或子 `iframe` 内鼠标右键菜单 **「职简：填充当前表单」**。
- **三档填充模式**：
  - **一键填写**：用当前选中简历全量写入页面所有识别字段；
  - **仅填充空白**（工具栏默认开启）：只填空白控件，绝不覆盖企业官网已预填或你刚手改过的内容；被跳过的行在结果面板里带橙色标记与 **「替换」** 按钮，可单字段点一下单独覆盖；
  - **选区填写**：进入全屏框选模式，鼠标拖拽框住某一段经历或局部区块，只填写框选范围内的控件（`Esc` 随时取消），专治个别复杂网页分组不规整的场景。

### 2. 主流校招 ATS 与「顽固控件」深度适配
不是简单的 `input.value = xxx`，而是针对国内校招最常见的 **北森（iTalent / Phoenix / Element UI）、大易、Moka** 及各大厂 React / Vue 受控表单做了四层底层适配：
- **React / Vue 受控输入框防吞值**：通过 HTMLInputElement / HTMLTextAreaElement 原型链上的 `native setter` 写入底层值，并派发完整冒泡事件链（`focus` → `input` → `change` → `blur`），避免框架重渲染把值清空回滚。
- **北森 Phoenix 级联假下拉主世界桥接（`content/phoenix-main.js`）**：经 Service Worker 调用 `chrome.scripting.executeScript({ world: "MAIN", files: [...] })` 文件级注入（天然豁免严苛企业站点 CSP），配合内置全国省市区行政区划树（`lib/areas.js`）与枚举同义词归一（如 `本科 ≡ 学士 ≡ 大学本科`、`团员 ≡ 共青团员`、`CET-6 ≡ 大学英语六级`），精准驱动自定义下拉与多级级联选择。
- **特殊表单细节打磨**：
  - **Element UI 只读日期框**：自动点击唤醒独立日期浮层，定位面板内真实可键入输入框完成日期写入与失焦确认；
  - **`+86` 手机号前缀位保护**：自动识别国际区号前缀选择框或 `+86` 占位框，保留前缀不误改，把 11 位手机号精准填入后方号码框；
  - **隐藏克隆节点过滤**：按 `getBoundingClientRect()` 几何尺寸过滤框架埋在 DOM 里的 `display: none` 影子 `input`，只操作真实可见控件。

### 3. 跨 iframe 穿透与动态子框架回退注入
- `manifest.json` 默认启用 `all_frames: true` 与 `match_about_blank: true`，无论是传统国央企嵌套的 `src` 子表单还是 `srcdoc` / `about:blank` 容器都能自动识别并挂载独立闪填入口。
- 遇到点击按钮后才动态生成的延迟 `iframe`，右键触发时由 `background.js` 按 `sender.frameId` 自动执行 `scripting.executeScript` 回退注入。

### 4. 260+ 字段别名字典、多段经历组序映射与防误填护栏
- **全量校招字段覆盖（`lib/aliases.js`）**：除姓名、性别、手机、邮箱、学校、专业、学历、GPA 外，完整支持 **12 类国央企网申补充信息（`extra`）**：身份证/证件号、紧急联系人、父母/家庭成员、英语四六级/雅思托福成绩、获奖情况、导师、所在院系/实验室/研究方向、国籍/籍贯/家庭详细地址、项目经历、职业证书、期望薪资与服从调剂偏好。
- **「专业类别」与「专业名称」严格区分**：将学科门类（工学、理学、经济学…）与具体专业（计算机科学与技术）拆为两条独立 schema 映射，绝不拿专业名硬塞进学科门类框。
- **多段经历按组序自动落位**：同一区块内按 DOM 文档顺序自动统计同名标签序号，第 2 组教育经历自动映射 `educations[1]`、第 2 组实习自动映射 `internships[1]`（覆盖教育、实习、项目、获奖、学生干部五大重复区块）；若简历里没有第 `n` 条则安全跳过并明示原因。
- **他人信息防误填（`FIELD_BLOCKLIST`）**：内置推荐人、证明人、辅导员等屏蔽词护栏——用户简历 `extra` 中明确维护的紧急联系人、父母、导师可精确命中填入；而类似「推荐人姓名」「证明人电话」等模糊包含词一律拦截跳过，**绝不把你本人的姓名手机号错填进他人信息栏**。

### 5. 逐项回读校验、失败一键重试与开放题 AI 辅助
- **真实回读核验（`waitWritten`）**：每个控件写完后都会重新读回页面当前真实展示值比对。被前端框架静默回滚的字段不会谎报成功，而是先自动尝试强事件链重写一次，仍未写进则归入 **「填写失败」** 分区并提供单字段 **「重试」** 按钮；展示值与简历存在格式差异的标记为 **「待复核」**。
- **置信度与省时看板**：结果面板顶部实时统计 **已填 / 跳过 / 失败** 数量与本次预估节省时间，每条字段旁标注匹配置信度（`高` = 别名字典精确命中、`中` = 语义包含命中、`AI` = 开放题辅助生成）。
- **开放题 AI 辅助 + 离线模板双保险**：遇到「自我评价」「求职动机」「优缺点」等多行开放题（`textarea`），优先通过后台 `ZJ_FETCH` 代理调用 `/api/assist` 结合你的真实简历经历生成草稿（支持点「重新生成」）；若处于断网或离线状态，自动无缝回退到 `lib/common.js` 内置的同构本地模板，**断网也能正常填表**。

---

## 插件安全边界（不做什么）

为了让应届生在正式网申页面上敢用、放心用，插件在代码层写死了以下边界：

| 边界 | 说明 |
| --- | --- |
| **永不自动点击「提交 / 投递」** | 插件只负责把表单输入框填好并给出回读报告，最终核对与点击「提交简历」永远由你本人完成。 |
| **不触碰验证码与附件上传框** | 图形/短信验证码、生活照与 PDF 简历附件框一律自动跳过，并在结果面板的「已跳过」分区提醒你手动补齐。 |
| **不拿本人信息乱填推荐人/证明人** | 模糊匹配受 `FIELD_BLOCKLIST` 严格约束，防止把本人姓名、电话误填进推荐人或辅导员栏位。 |
| **不污染招聘官网原有排版** | 悬浮球与结果面板全程挂载在独立 `Shadow DOM` 内，不影响企业网申页任何样式与原生提交逻辑。 |
| **最少必要通信与本地缓存** | 已同步简历缓存在本机浏览器 `chrome.storage.local`；仅在登录、同步简历、切换简历、开放题在线辅助及基础安装/使用计数时通过 `background.js` 访问 `zhijianai.site`。 |

---

## 工作原理与架构

```mermaid
flowchart LR
  subgraph 职简AI网站 zhijianai.site
    J[每日 06:00 四层采集<br/>2,363 家官方校招源] --> W[今日校招列表<br/>去投递直达企业官网]
    R[简历工作台<br/>多版本简历 · PDF 解析] --> API[/api/auth · /api/profile · /api/assist/]
  end

  subgraph Chrome / Edge 浏览器扩展 Manifest V3
    API <-->|ZJ_FETCH 跨域代发| BG[background.js<br/>Service Worker · 右键菜单 · 动态 frame 注入]
    BG <--> STORE[(chrome.storage.local<br/>本地缓存简历 · 离线可填)]
    POP[popup 弹窗<br/>开关 · 仅填空白 · 换简历] <--> BG
    BG <--> CS[content/fill.js<br/>Shadow DOM 悬浮面板 · 260+ 别名匹配<br/>多段经历组序 · 原型链写入 · 逐项回读]
    CS <-->|MAIN world 文件注入| PHX[content/phoenix-main.js<br/>北森级联假下拉 · 省市区树 areas.js]
  end

  W --> ATS[企业网申表单页<br/>北森 / 大易 / Moka / React / Vue / iframe]
  CS --> ATS
  PHX --> ATS
```

### 仓库目录结构

```text
zhijianai-autofill/
├── assets/
│   └── logo-mark.png                 # 品牌头像图标
├── docs/
│   ├── ARCHITECTURE.md               # 插件底层架构、服务端契约与 16 个核心工程避坑手册
│   ├── alibaba-autofill.gif          # 阿里巴巴校园招聘真实表单 20 秒回填 32 项动图实录
│   ├── today-campus-jobs.webp        # 职简 AI「今日校招」主页截图
│   ├── extension-workbench.webp      # 官网插件安装指南与简历工作台截图
│   ├── extension-popup.webp          # 浏览器工具栏扩展弹窗与多简历切换截图
│   ├── live-campus-autofill.webp     # 阿里巴巴真实表单填充结果面板截图
│   └── autofill-result.webp          # 本地表单 + iframe 穿透与置信度回读面板截图
├── extension/                        # Chrome / Edge Manifest V3 扩展完整源码（可直接加载）
│   ├── manifest.json                 # MV3 清单（v0.3.2，all_frames + match_about_blank）
│   ├── background.js                 # Service Worker：ZJ_FETCH 代理、右键菜单、动态 iframe 回退注入
│   ├── content/
│   │   ├── fill.js                   # 核心引擎：表单探测、别名/组序匹配、受控组件写值、回读核验、Shadow DOM 面板
│   │   └── phoenix-main.js           # 主世界桥接脚本：豁免 CSP 驱动北森 Phoenix 假下拉与省市区级联
│   ├── lib/
│   │   ├── aliases.js                # 260+ 校招网申字段别名字典（含 12 类 extra 补充字段）
│   │   ├── areas.js                  # 全国省市区行政区划级联数据
│   │   └── common.js                 # 文本规范化、日期格式化、storage 封装与离线开放题模板
│   ├── popup/                        # 工具栏弹窗（登录同步、启用开关、仅填空白、多简历切换）
│   ├── icons/                        # 16 / 48 / 128 扩展图标及纯标准库生成脚本 gen_icons.py
│   └── test-pages/                   # 12 套离线仿真网申表单（无需联网即可完整联调）
├── public/
│   └── zhijian-extension.zip         # 预打包好的可直接分发扩展压缩包
└── scripts/
    └── package-extension.mjs         # 一键剔除测试页并校验打包生成 zhijian-extension.zip
```

想深入了解 React/Vue 防吞值、北森只读日期框、主世界 CSP 绕过、多段经历组序推导等底层细节，请直接阅读 **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**。

---

## 安装与使用指南（Chrome / Edge 通用 · 1 分钟装好）

1. **下载扩展目录**：
   - 方式 A（推荐普通用户）：下载 [官网 ZIP 安装包](https://zhijianai.site/zhijian-extension.zip) 或 [GitHub Releases](https://github.com/nikehu45-ai/zhijianai-autofill/releases) 里的压缩包，解压到本地固定文件夹（安装后请勿删除该文件夹）。
   - 方式 B（开发者）：`git clone https://github.com/nikehu45-ai/zhijianai-autofill.git`，直接使用仓库内的 `extension/` 目录。
2. **加载到浏览器**：
   - **Chrome**：地址栏输入 `chrome://extensions/` 回车 → 打开右上角 **「开发者模式」** → 点击左上角 **「加载已解压的扩展程序」** → 选中包含 `manifest.json` 的文件夹（源码方式选 `extension/` 目录）。
   - **Edge（Windows 自带）**：地址栏输入 `edge://extensions/` 回车 → 打开 **「开发人员模式」** → 点击 **「加载解压缩的扩展」** → 选中同一文件夹。
3. **准备并同步简历**：
   - 在 [职简 AI 简历工作台](https://zhijianai.site/extension#resume) 登录并创建/上传解析你的简历（也可以先一键加载内置示例简历体验填表；目前官网对同步自有简历填表有 Pro 会员要求）。
   - 点击浏览器右上角工具栏的橙色闪电「职简」图标，登录账号即可把简历同步至浏览器本地缓存；若有多套方向简历，随时点 **「换简历」** 切换。
4. **打开网申页一键闪填**：
   - 从 [今日校招](https://zhijianai.site/) 或企业招聘官网进入申请表单页，点击右下角 **「职简闪填」** 悬浮球。
   - 按需选择 **「仅填充空白」**、**「一键填写」** 或 **「选区填写」**。
   - 对照结果面板检查 **已填 / 跳过 / 失败 / 待复核** 项，手动上传简历附件、输入验证码、确认勾选协议后，由本人点击提交。

---

## 本地开发、12 套仿真网申测试页与打包

仓库内置了 **12 套专门针对国内校招痛点提炼的离线仿真测试表单**（位于 `extension/test-pages/`），不依赖任何外部企业网站就能在本地复现和回归测试所有复杂控件：

| 仿真测试页 | 覆盖场景与验证重点 |
| --- | --- |
| `beisen.html` | 北森（iTalent / Element UI）假下拉触发器、只读日期面板唤醒、隐藏克隆 `input` 过滤 |
| `dajee.html` | 大易校招表单：`label[for]` 关联、原生 `select`、`+86` 手机号前缀保留不覆盖、开放题生成 |
| `moka.html` | Moka 招聘表单：自定义 `div` 下拉选项匹配与多段经历填充 |
| `cascade.html` | 省市区行政区划多级级联假下拉与 `phoenix-main.js` 主世界桥接 |
| `generic.html` & `generic-iframe.html` | 原生通用表单 + 普通 `src` 子 `iframe` + `srcdoc` 内嵌表单跨框架穿透、「专业类别」与「专业」分离映射 |
| `extra.html` | 12 类国央企网申补充信息（证件、紧急联系人、父母、四六级、获奖、导师、院系/研究方向、项目、证书）及验证码/推荐人安全跳过 |
| `groups.html` | 多段教育、多段实习按 DOM 组序自动映射到 `educations[0..n]` / `internships[0..n]` |
| `stubborn.html` | 前端框架静默回滚模拟：验证逐项回读校验、「填写失败」分区归类与单字段「重试」强事件链 |
| `synonym.html` | 枚举值同义词归一匹配（如 `本科 ↔ 学士`、`中共党员 ↔ 党员`、`CET6 ↔ 大学英语六级`） |
| `scope.html` & `next.html` | 局部容器作用域隔离、「选区填写」框选与现代 Next.js / React 受控表单水合写值 |

### 本地联调与打包命令

```bash
# 1. 在仓库根目录启动本地静态测试服务
python3 -m http.server 8000

# 2. 在浏览器加载 extension/ 目录后，直接打开任意仿真网申页测试：
#    http://localhost:8000/extension/test-pages/beisen.html
#    http://localhost:8000/extension/test-pages/generic.html
#    http://localhost:8000/extension/test-pages/extra.html

# 3. 修改 extension/ 代码后，在 chrome://extensions 点一下刷新按钮并刷新测试页即可生效

# 4. 打包可分发的纯净安装包（自动剔除 test-pages / gen_icons.py 并校验压缩包结构）
node scripts/package-extension.mjs
# 产物输出至：public/zhijian-extension.zip
```

---

## License 与问题反馈

- 本仓库浏览器扩展源码采用 **[MIT License](LICENSE)** 开源。
- 遇到某家企业网申表单存在未覆盖的特殊字段或自定义控件时，欢迎在 [GitHub Issues](https://github.com/nikehu45-ai/zhijianai-autofill/issues) 提交适配反馈（附上脱敏后的字段标签名、招聘系统类型与浏览器版本即可，请勿贴入真实个人隐私信息）。

---

## English Overview

**ZhiJian AI (`zhijianai.site`) & ZhiJian Autofill Extension (`v0.3.2`)** help graduating students find verified daily campus job openings and fill out repetitive online application forms in one click.

- **Daily Campus Openings ([zhijianai.site](https://zhijianai.site/))**: Automatically crawls and verifies **2,363 official enterprise campus recruitment portals** every morning at 06:00 CST across a 4-tier pipeline (direct ATS feeds, dedicated enterprise collectors, headless browser + LLM extraction fallback, and daily active-status verification).
- **Manifest V3 Chrome & Edge Extension (`extension/`)**:
  - **Shadow DOM Floating Dock (`职简闪填`)** with 3 modes: **Fill All (`一键填写`)**, **Fill Empty Only (`仅填充空白`, default)** with per-field **Replace**, and **Region Select (`选区填写`)**, plus **Multi-Resume Switching (`换简历`)** in the toolbar popup.
  - **Deep Enterprise ATS Compatibility**: Built for Beisen (iTalent / Phoenix / Element UI), Dayee, Moka, React controlled inputs, Vue `v-model`, multi-level cascading dropdowns (`content/phoenix-main.js` injected into `MAIN` world), readonly date pickers, `+86` phone prefix preservation, and cross-`iframe` (`src` & `srcdoc`) forms.
  - **260+ Field Aliases, Multi-Entry Group Mapping & Read-Back Verification**: Maps multiple education/internship/project blocks in order (`[0..n]`), separates academic discipline category from major name, blocks accidental autofill on referee/counselor fields (`FIELD_BLOCKLIST`), verifies every written value via DOM read-back with confidence badges (`High / Medium / AI`) and one-click retry, and never auto-submits an application.
  - **12 Offline Simulated ATS Test Pages**: Run `python3 -m http.server 8000` and open `http://localhost:8000/extension/test-pages/beisen.html` to test locally, or run `node scripts/package-extension.mjs` to build `public/zhijian-extension.zip`.
- **Full Build Story**: Read how ZhiJian AI was designed, deployed, and iterated from scratch in [From Idea to Launch: Building ZhiJian AI](https://achenai.com/writing/zhijian-ai-from-idea-to-launch/?lang=en).
