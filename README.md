<p align="center">
  <img src="assets/logo-mark.png" width="88" alt="职简 AI 网申自动填写插件图标">
</p>

<h1 align="center">职简 AI · 开源校招网申自动填写插件（Chrome / Edge）</h1>

<p align="center">
  <b>开源免费的校招网申自动填表插件 · 一键复用简历填写北森 / 大易 / Moka / 国央企 / 互联网大厂网申表单</b><br>
  面向秋招、春招与实习求职者的 Chrome / Edge Manifest V3 简历自动填充扩展（v0.3.2 · MIT 开源）。<br>
  支持「一键填写 / 仅填充空白 / 选区填写」、多版本简历切换、跨 iframe 穿透与逐项回读校验，永不代点最终提交。
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT%20Open%20Source-blue.svg" alt="License: MIT"></a>
  <img src="https://img.shields.io/badge/extension-Manifest%20V3%20%C2%B7%20v0.3.2-f2622a.svg" alt="Manifest V3 v0.3.2">
  <img src="https://img.shields.io/badge/browser-Chrome%20%7C%20Edge-4285F4.svg" alt="Chrome & Edge">
  <a href="https://zhijianai.site/extension"><img src="https://img.shields.io/badge/%E5%AE%98%E7%BD%91%E4%B8%8B%E8%BD%BD-zhijianai.site-16a34a.svg" alt="职简 AI 官网"></a>
  <a href="https://achenai.com/writing/zhijian-ai-from-idea-to-launch/"><img src="https://img.shields.io/badge/%E5%AE%9E%E6%88%98%E5%A4%8D%E7%9B%98-%E4%BB%8E%E6%83%B3%E6%B3%95%E5%88%B0%E8%90%BD%E5%9C%B0-1f55c6.svg" alt="开发复盘"></a>
</p>

<p align="center">
  <img src="docs/alibaba-autofill.gif" width="92%" alt="职简AI网申自动填写插件实录：阿里巴巴校园招聘真实表单一键填充 32 项简历字段">
  <br>
  <sub><b>真实校招网申实录 · 阿里巴巴校园招聘（约 20 秒）</b>：打开右下角「职简闪填」→ 点击「一键填写」→ 自动完成文本框、级联下拉与多段经历填充，右侧结果面板逐项回读显示已填 32 项。</sub>
</p>

---

## 开源范围说明（Public 开源插件 vs 职简 AI 线上站点）

本仓库（`nikehu45-ai/zhijianai-autofill`）是职简 AI **对外公开开源（Public · MIT）的浏览器扩展项目**，请勿与网站本体混淆：

| 模块 | 开源状态 | 说明 |
| --- | --- | --- |
| **网申自动填写 Chrome / Edge 插件（本仓库）** | **MIT 公开开源（Public）** | 完整公开浏览器扩展源码（`extension/`）、一键打包脚本（`scripts/package-extension.mjs`）、技术架构文档（`docs/ARCHITECTURE.md`）以及 **12 套离线仿真校招网申测试页**（`extension/test-pages/`）。 |
| **职简 AI 线上网站服务（[zhijianai.site](https://zhijianai.site/)）** | **闭源线上产品（非开源）** | 独立运行的配套网站，提供「今日校招」岗位浏览与筛选、用户账号登录、PDF 简历解析、多版本简历云端托管及开放题 AI 辅助接口。网站前后端与采集服务代码不在本开源仓库内。 |

---

## 快捷入口

| 入口 | 用途 |
| --- | --- |
| [职简 AI 插件安装页 & 简历工作台](https://zhijianai.site/extension) | 图文安装步骤、创建或上传 PDF 解析底稿简历 |
| [下载官网插件安装包（ZIP）](https://zhijianai.site/zhijian-extension.zip) | 直接下载最新 `v0.3.2` 安装包，解压即可加载进 Chrome / Edge |
| [GitHub Releases](https://github.com/nikehu45-ai/zhijianai-autofill/releases) · [下载本仓库源码 ZIP](https://github.com/nikehu45-ai/zhijianai-autofill/archive/refs/heads/main.zip) | 获取带版本号的开源发布包，或拉取 `extension/` 源码自行加载与二次开发 |
| [职简 AI · 今日校招](https://zhijianai.site/) | 浏览今日新开与即将截止的校招网申入口，点「去投递」直达企业官网配合本插件填表 |
| [观看真实网申高清实录（阿里 + 新东方）](https://achenai.com/videos/zjian-demo.mp4?v=20261219-live) | 查看阿里巴巴校园招聘（一键填写 32 项）与新东方校招报名表（仅填充空白）实录 |
| [职简 AI 开发全过程拆解](https://achenai.com/writing/zhijian-ai-from-idea-to-launch/) · [阿晨个人站](https://achenai.com/#site-zjian) | 阅读《阿晨的 AI 实战书》第 4 篇，了解产品落地思路与网申插件踩坑复盘 |

---

## 为什么做这款校招网申自动填写插件

秋招、春招、暑期实习和国央企投递季，应届生最消耗时间的事不是改简历，而是**把同一份基本信息、教育经历、实习项目、家庭成员和英语成绩，在几十家企业官网里反反复复手敲几十遍**——每家招聘系统（北森、大易、Moka、自研 React/Vue 表单、嵌套 iframe 页面）的下拉框、日期控件和字段命名还全都不一样。

**职简网申自动填写插件**让你把简历维护好一次，在企业网申页里直接自动回填：

1. **在 [职简 AI 简历工作台](https://zhijianai.site/extension#resume) 维护底稿简历**（支持多版本简历，覆盖基本信息、多段经历及国央企网申高频补充项），或在浏览器工具栏一键同步到本地缓存；
2. **进入任意企业校招网申表单页**（可从 [今日校招](https://zhijianai.site/) 找岗直达，也可打开任意你自己的目标企业网申链接）；
3. **点击右下角「职简闪填」悬浮球**，选择 **「仅填充空白」**、**「一键填写」** 或 **「选区填写」**，几秒填完并按右侧回读结果面板逐项复核，补齐附件与验证码后由本人提交。

---

## 支持哪些网申系统与招聘表单

针对国内校招与国央企投递高频遇到的招聘系统（ATS）和复杂字段做了专门适配：

| 招聘系统 / 表单类型 | 常见企业场景 | 本插件适配能力 |
| --- | --- | --- |
| **北森（iTalent / Phoenix / Element UI）** | 大量互联网、制造业、快消与国央企校招官网 | `phoenix-main.js` 主世界（`MAIN` world）文件级注入豁免 CSP，驱动北森假下拉与省市区多级级联；自动唤醒 Element 只读日期面板键入；自动过滤隐藏克隆 `input` |
| **大易（Dayee）** | 银行、国企、央企及传统大型企业校招网申 | 支持 `label[for]` 关联、原生 `select`、`+86` 手机号区号前缀智能保留（号码自动落入后方输入框）与开放题辅助 |
| **Moka 招聘** | 互联网科技、新能源与成长型企业校招 | 支持自定义 `div` 假下拉、异步挂载菜单项同义词匹配与多段经历分组填充 |
| **自研 React / Vue 受控表单** | 阿里巴巴、头部大厂与自建招聘门户 | 原型链 `native setter` + 冒泡 `focus / input / change / blur` 事件链防框架吞值；写入后逐项 `waitWritten` 回读校验，回滚项进入失败区支持重试 |
| **传统嵌套 `iframe` / `srcdoc` 表单** | 烟草局、银行、能源与地方国企网申系统 | `all_frames: true` + `match_about_blank: true` 穿透子框架；动态创建的延迟 `iframe` 由 `background.js` 按 `frameId` 回退注入 |

### 支持自动填充的网申字段范围（260+ 别名字典）
- **基础与求职信息**：姓名、性别、出生日期、手机号（自动保护 `+86` 前缀）、邮箱、现居地、籍贯、政治面貌、民族、婚姻状况、期望城市、期望薪资、到岗时间、是否服从调剂。
- **多段经历按组序自动映射（`[0..n]`）**：自动按页面顺序把第 1/2/n 组教育经历、实习经历、项目经历、获奖情况、学生干部经历分别对应写入；将 **「专业类别 / 学科门类」**（工学、理学…）与 **「专业名称」** 严格分离映射，不混填。
- **国央企 / 银行高频补充字段（`extra`）**：身份证/证件号、紧急联系人、父母/家庭成员、四六级/雅思/托福英语成绩、导师姓名、所在院系/实验室/研究方向、国籍/家庭详细地址、职业资格证书、个人主页/GitHub。
- **多行开放题 AI 辅助**：自我评价、求职动机、优缺点等开放问答题优先结合简历在线生成草稿（支持单题「重新生成」），断网时自动回退本地同构模板。

---

## 界面与真实表单实录素材

| 浏览器工具栏弹窗（开关控制 & 多简历秒切） | 表单 + iframe 穿透与逐项回读结果面板 |
| --- | --- |
| ![职简网申自动填写插件工具栏弹窗：启用自动填表、仅填充空白开关与多版本简历切换](docs/extension-popup.webp) | ![网申表单与 iframe 穿透填充：一键填写、仅填充空白与高/中置信度回读面板](docs/autofill-result.webp) |

| 配套官网：插件安装指南与简历工作台 | 配套官网：今日校招岗位看板 |
| --- | --- |
| [![职简 AI 官网网申自动填写安装步骤与简历工作台](docs/extension-workbench.webp)](https://zhijianai.site/extension) | [![职简 AI 今日校招页面：今日新开、即将截止筛选与企业官方投递入口](docs/today-campus-jobs.webp)](https://zhijianai.site/) |

### 真实企业网申实录（阿里巴巴校园招聘 + 新东方校招报名表）

[![阿里巴巴校园招聘真实表单回填 32 项与右侧职简智能填表回读面板，点击播放高清实录视频](docs/live-campus-autofill.webp)](https://achenai.com/videos/zjian-demo.mp4?v=20261219-live)

点击上方实录封面即可观看高清演示视频（录屏内个人信息已脱敏）：

- **[阿里巴巴校园招聘](https://campus-talent.alibaba.com/campus/index) 简历填写页**：演示 **「一键填写」** 全量回填，自动完成文本框、搜索下拉框与多段经历写入，面板回读显示 **已填 32 项**。
- **新东方省域校招报名表**：演示 **「仅填充空白」** 保护模式——保留页面已有预填项，空白的姓名、性别、手机号、邮箱精准补齐，面板清晰汇报 **4 项已填、9 项跳过、0 项失败**。

---

## 网申自动填写插件核心功能（v0.3.2）

- **三种唤醒入口**：右下角可按住自由拖拽的 **Shadow DOM 悬浮球「职简闪填」**（拖到屏幕上沿自动向下展开，填表时收起面板会在后台继续完成）、浏览器工具栏弹窗 **「填充当前页面」**、网页/子 `iframe` 内右键菜单 **「职简：填充当前表单」**。
- **三档填充模式 + 单字段「替换」**：
  - **仅填充空白**（默认开启）：不覆盖官网已预填或你手改过的内容；被跳过的行在结果面板里橙色高亮并附带 **「替换」** 按钮，点一下即可单独覆盖该字段；
  - **一键填写**：用当前简历全量覆写识别到的页面字段；
  - **选区填写**：拉起全屏矩形框选遮罩，只填写你框住的那一段经历或局部区域（`Esc` 取消）。
- **多版本简历随时切换**：在工具栏弹窗或页内结果面板底部一键 **「换简历 / 切换简历」**，投技术研发、产品经理或国央企岗位直接切对应底稿，同步缓存在浏览器 `chrome.storage.local`，常规填表离线可用。
- **逐字段真实回读校验 & 失败重试**：每个字段写完后读回页面真实展示值核验，顶部展示 **已填 / 跳过 / 失败** 汇总与预估省时，每项标注匹配置信度（`高` = 精确匹配、`中` = 包含匹配、`AI` = 开放题辅助）；被框架回滚的字段归入 **「填写失败」** 区支持一键 **「重试」**，展示值有格式差异的标为 **「待复核」**。
- **内置安全边界（不做什么）**：
  - **永不自动点击「提交简历 / 确认投递」**，最终检查与提交永远由本人决定；
  - **自动跳过验证码与文件上传框**，并在面板「已跳过」提醒手动补齐；
  - **他人信息屏蔽护栏（`FIELD_BLOCKLIST`）**：精确维护的紧急联系人/父母/导师正常填入，而「推荐人姓名」「辅导员电话」「证明人」等模糊字段一律跳过，绝不把本人信息错填进他人栏位；
  - **Shadow DOM 样式完全隔离**，绝不污染企业招聘网站原有布局。

---

## 插件架构与目录结构

```mermaid
flowchart LR
  subgraph 配套线上服务 zhijianai.site 非开源
    SITE[今日校招 / 简历工作台] --> API[/api/auth · /api/profile · /api/assist/]
  end

  subgraph 开源 Chrome / Edge 插件本仓库 MIT
    API <-->|ZJ_FETCH 跨域代发| BG[background.js<br/>Service Worker · 右键菜单 · 动态 frame 注入]
    BG <--> STORE[(chrome.storage.local<br/>简历本地缓存 · 常规填表离线可用)]
    POP[popup 弹窗<br/>开关 · 仅填空白 · 多简历切换] <--> BG
    BG <--> CS[content/fill.js<br/>Shadow DOM 面板 · 260+ 别名 · 多段组序<br/>原型链写入 · 逐项回读核验]
    CS <-->|MAIN world 文件注入| PHX[content/phoenix-main.js<br/>北森级联假下拉 · 省市区树 areas.js]
  end

  CS --> ATS[企业网申表单页<br/>北森 / 大易 / Moka / React / Vue / iframe]
  PHX --> ATS
```

```text
zhijianai-autofill/
├── assets/logo-mark.png              # 品牌图标
├── docs/
│   ├── ARCHITECTURE.md               # 插件底层架构、API 契约与 16 条工程避坑手册
│   ├── alibaba-autofill.gif          # 阿里巴巴真实网申 20 秒回填 32 项动图实录
│   ├── extension-popup.webp          # 工具栏扩展弹窗与多简历切换截图
│   ├── autofill-result.webp          # 表单 + iframe 穿透与置信度回读面板截图
│   ├── live-campus-autofill.webp     # 阿里巴巴真实表单填充结果面板截图
│   ├── extension-workbench.webp      # 官网安装指南与简历工作台截图
│   └── today-campus-jobs.webp        # 官网今日校招页截图
├── extension/                        # Chrome / Edge Manifest V3 开源扩展完整源码
│   ├── manifest.json                 # MV3 清单（v0.3.2，all_frames + match_about_blank）
│   ├── background.js                 # Service Worker：ZJ_FETCH 代理、右键菜单、动态 frame 注入
│   ├── content/
│   │   ├── fill.js                   # 核心引擎：表单探测、别名/组序匹配、受控写入、回读校验、Shadow DOM UI
│   │   └── phoenix-main.js           # 主世界桥接脚本：豁免 CSP 驱动北森 Phoenix 假下拉与级联选择
│   ├── lib/
│   │   ├── aliases.js                # 260+ 校招网申字段别名字典（含 12 类 extra 字段）
│   │   ├── areas.js                  # 全国省市区三级行政区划数据
│   │   └── common.js                 # 文本规范化、日期格式化、storage 封装与离线开放题模板
│   ├── popup/                        # 工具栏弹窗（登录同步、启用开关、仅填空白、换简历）
│   ├── icons/                        # 扩展图标及纯标准库生成脚本 gen_icons.py
│   └── test-pages/                   # 12 套离线仿真校招网申测试页
├── public/zhijian-extension.zip      # 预打包的纯净版扩展安装压缩包
└── scripts/package-extension.mjs     # 一键剔除测试页并校验打包生成 zhijian-extension.zip
```

完整底层原理、API 契约与 16 条国内网申适配避坑细节请阅读 **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**。

---

## 安装与使用（Chrome / Edge · 1 分钟上手）

1. **获取插件文件**：
   - 普通用户：下载 [官网 ZIP 安装包](https://zhijianai.site/zhijian-extension.zip) 或 [GitHub Releases](https://github.com/nikehu45-ai/zhijianai-autofill/releases) 压缩包并解压到固定目录（安装后请勿删除该文件夹）。
   - 开发者：`git clone https://github.com/nikehu45-ai/zhijianai-autofill.git`，直接加载仓库内的 `extension/` 目录。
2. **加载到浏览器**：
   - **Chrome**：地址栏打开 `chrome://extensions/` → 开启右上角 **「开发者模式」** → 点击 **「加载已解压的扩展程序」** → 选择含 `manifest.json` 的文件夹。
   - **Edge**：地址栏打开 `edge://extensions/` → 开启 **「开发人员模式」** → 点击 **「加载解压缩的扩展」** → 选择同一文件夹。
3. **登录并同步简历**：
   - 在 [职简 AI 简历工作台](https://zhijianai.site/extension#resume) 维护简历（可先加载内置示例简历免费体验填表；官网对同步自有简历有 Pro 会员要求），再点工具栏橙色闪电图标登录并同步简历。
4. **打开网申页一键填充**：
   - 在企业网申表单页点击右下角 **「职简闪填」**，选择 **「仅填充空白」** / **「一键填写」** / **「选区填写」**。
   - 按结果面板核对已填、跳过、失败与待复核项，手动上传附件与输入验证码后，由本人点击提交。

---

## 本地开发、12 套仿真网申测试页与打包

仓库自带 **12 套离线仿真校招表单**（`extension/test-pages/`），无需登录任何真实企业招聘网站即可本地回归测试所有复杂场景：

| 仿真测试页 | 覆盖场景 |
| --- | --- |
| `beisen.html` | 北森（iTalent / Element UI）假下拉、只读日期面板唤醒、隐藏克隆 `input` 过滤 |
| `dajee.html` | 大易校招表单、`label[for]`、原生 `select`、`+86` 手机号前缀位保护、开放题 |
| `moka.html` | Moka 自定义 `div` 下拉选项匹配与多段经历 |
| `cascade.html` | 省市区行政区划多级级联下拉与 `phoenix-main.js` 主世界桥接 |
| `generic.html` & `generic-iframe.html` | 通用表单 + `src` 子 `iframe` + `srcdoc` 穿透、「专业类别」与「专业」分离映射 |
| `extra.html` | 12 类国央企网申补充信息及验证码/推荐人安全跳过 |
| `groups.html` | 多段教育 / 多段实习按组序映射到 `educations[0..n]` / `internships[0..n]` |
| `stubborn.html` | 前端框架静默回滚模拟、回读校验与「填写失败」单字段重试 |
| `synonym.html` | 枚举值同义词归一（本科 ↔ 学士、党员 ↔ 中共党员、CET6 ↔ 大学英语六级） |
| `scope.html` & `next.html` | 局部容器作用域、「选区填写」框选与 React / Next.js 受控表单 |

```bash
# 1. 启动本地静态服务测试 12 套仿真网申页
python3 -m http.server 8000
# 打开 http://localhost:8000/extension/test-pages/beisen.html 或 generic.html

# 2. 打包纯净扩展压缩包（自动剔除 test-pages 与开发文件并校验结构）
node scripts/package-extension.mjs
# 产物输出至 public/zhijian-extension.zip
```

---

## 常见问题（FAQ）

- **这款校招网申自动填写插件支持哪些浏览器？**
  支持 Google Chrome、Microsoft Edge 以及主流 Chromium 内核浏览器（Manifest V3，无需翻墙即可加载本地解压目录）。
- **哪些部分开源，哪些部分不开源？**
  本仓库（`zhijianai-autofill`）以 MIT 协议**公开开源浏览器插件全部源码、打包脚本和 12 套仿真网申测试页**；配套的 [职简 AI 网站](https://zhijianai.site/)（今日校招岗位库、后端采集、账号与简历工作台服务）为闭源线上产品。
- **北森、大易、Moka 这些难填的假下拉框和嵌套 iframe 也能填吗？**
  支持。插件内置 `phoenix-main.js` 主世界级联驱动、Element 只读日期面板唤醒、`+86` 前缀保护、跨 `iframe` / `srcdoc` 穿透以及 260+ 字段别名字典。
- **会不会误填推荐人信息，或者自动帮我提交网申？**
  不会。插件内置 `FIELD_BLOCKLIST` 防误填护栏，自动跳过验证码与附件框，**且代码中完全不包含自动点击提交按钮的逻辑**，永远由你核对结果面板后手动提交。
- **填写过程中断网了怎么办？**
  同步过的简历缓存在本机浏览器 `chrome.storage.local`，常规字段填表完全离线运行；开放题在断网时也会自动回退到本地模板，不阻塞投递。

---

## License 与适配反馈

- 本仓库浏览器扩展源码采用 **[MIT License](LICENSE)** 开源。
- 欢迎提交某家企业网申表单的新字段或控件适配建议：前往 [GitHub Issues](https://github.com/nikehu45-ai/zhijianai-autofill/issues) 附上脱敏后的字段标签名、招聘系统类型与浏览器版本即可。

---

## English · Open-Source Campus Recruitment & Job Application Autofill Extension

**ZhiJian AI Autofill (`v0.3.2`)** is an **open-source (MIT) Chrome & Edge Manifest V3 browser extension** for **campus recruitment and job application form autofill** (`网申自动填写插件` / `校招简历一键填表`).

- **Clear Open-Source Scope**: This public repository open-sources the **browser extension (`extension/`), packaging script (`scripts/`), architecture docs (`docs/ARCHITECTURE.md`), and 12 offline simulated ATS test forms (`extension/test-pages/`)**. The companion web platform ([zhijianai.site](https://zhijianai.site/) — daily campus openings, account auth, PDF resume parsing, and cloud resume sync) is a closed-source hosted service.
- **Built for Major ATS & Complex Forms**: Supports **Beisen (iTalent / Phoenix / Element UI), Dayee, Moka, React controlled inputs, Vue `v-model`, multi-level cascading dropdowns (`MAIN`-world CSP-exempt injection), readonly date pickers, `+86` phone prefix preservation, and nested `iframe` / `srcdoc` forms**.
- **Safe & Verifiable Filling**: Features a Shadow DOM floating dock (`Fill All` / `Fill Empty Only` / `Region Select`), multi-resume switching, 260+ field aliases, ordered multi-entry section mapping (`[0..n]`), referee blocklist guardrails, per-field DOM read-back verification with confidence badges and retry, and **zero auto-submit**.
- **Quick Links**: [Download ZIP](https://zhijianai.site/zhijian-extension.zip) · [Installation Guide](https://zhijianai.site/extension) · [Browse Today’s Campus Openings](https://zhijianai.site/) · [Full Build Story](https://achenai.com/writing/zhijian-ai-from-idea-to-launch/?lang=en).
