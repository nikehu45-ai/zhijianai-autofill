# 职简 AI · 今日校招与网申自动填写插件

职简 AI 是面向应届生的校招岗位查询与网申填表工具。打开「今日校招」找岗位，从企业投递入口进入网申后，用 Chrome 或 Edge 插件复用简历里的基本信息、教育、实习和项目经历。

本仓库公开浏览器扩展源码、打包脚本和模拟网申表单。今日校招岗位、账号和简历同步服务由职简 AI 网站提供。

| 快捷入口 | 用途 |
| --- | --- |
| [今日校招](https://zhijianai.site/) | 查看今日新开和即将截止的机会，按关键词、类型和届别筛选 |
| [插件安装指南](https://zhijianai.site/extension) · [官网 ZIP 安装包](https://zhijianai.site/zhijian-extension.zip) | 按图文步骤安装，或直接下载官网版本 |
| [GitHub Releases](https://github.com/nikehu45-ai/zhijianai-autofill/releases) | 下载带版本号的插件安装包 |
| [下载 GitHub 源码 ZIP](https://github.com/nikehu45-ai/zhijianai-autofill/archive/refs/heads/main.zip) | 从本仓库获取源码，解压后加载 `extension/` |
| [登录](https://zhijianai.site/login) · [注册](https://zhijianai.site/register) · [简历工作台](https://zhijianai.site/extension#resume) | 创建简历、加载示例简历和同步资料 |
| [观看真实校招表单演示](https://achenai.com/videos/zjian-demo.mp4?v=20261219-live) · [阿晨的产品页](https://achenai.com/work/) | 查看阿里巴巴和新东方的网申填写实录 |

## 今日校招怎么用

1. 打开 [职简 AI 今日校招](https://zhijianai.site/)，查看「今日新开」和「3 天内截止」。
2. 按企业、岗位关键词、届别或招聘类型缩小范围，展开岗位查看详情。
3. 从岗位的投递入口进入企业招聘网站。按招聘方页面的要求登录并进入申请表单。

[![今日校招页面的今日新开、截止提示、岗位筛选和企业投递入口](docs/today-campus-jobs.webp)](https://zhijianai.site/)

## 安装与使用

1. 下载并解压 [GitHub 源码 ZIP](https://github.com/nikehu45-ai/zhijianai-autofill/archive/refs/heads/main.zip)。在 Chrome 打开 `chrome://extensions/`，或在 Edge 打开 `edge://extensions/`。
2. 开启「开发者模式」，选择「加载已解压的扩展程序」，选中解压后包含 `manifest.json` 的 `extension/` 目录。
3. 登录 [职简 AI](https://zhijianai.site/login)，在[简历工作台](https://zhijianai.site/extension#resume)准备资料，再从浏览器工具栏打开扩展并同步简历。可以加载示例简历体验填表，目前官网对使用自有简历填表有 Pro 会员要求。
4. 在申请表单点右下角「职简闪填」。选择「仅填充空白」保留已有内容，或用「一键填写」覆盖扩展识别到的字段。
5. 按结果面板复核已填、跳过、失败和待复核字段，补齐附件、验证码和需要手动填写的项目。检查条款勾选和辅助生成的开放题答案，再由本人提交。

## 真实校招表单实录

视频用两家国内企业的实际招聘表单展示打开插件、填入简历字段和查看回读结果。录屏里的账号信息已做脱敏处理。

- [阿里巴巴校园招聘](https://campus-talent.alibaba.com/campus/index)的简历填写页，演示「一键填写」，本次录屏的结果面板显示已填 32 项。
- [新东方江苏省域 2027 届校招报名表](https://jsj.top/f/Oq7nfc)，演示「仅填充空白」。示例简历填入姓名、性别、手机号码和邮箱，面板显示 4 项已填、9 项跳过、0 项失败。

[![在阿里巴巴校招表单上打开职简并查看填写结果，点击播放两家企业的实录](docs/live-campus-autofill.webp)](https://achenai.com/videos/zjian-demo.mp4?v=20261219-live)

真实招聘页面会更新，填完后请逐项复核。仓库也提供北森、大易、Moka、通用表单和 iframe 的模拟页面，方便本地验证字段映射。

## 本地开发与数据

- `extension/content/fill.js` 负责字段识别、写入、回读和结果面板，`extension/lib/` 保存字段映射与共用逻辑。
- `extension/popup/` 和 `extension/background.js` 负责账户同步、右键入口和 API 请求。
- 用 `python3 -m http.server 8000` 启动静态服务器后，打开 `http://localhost:8000/extension/test-pages/generic.html`，用示例简历在本地测试。开发修改后在扩展管理页重新加载扩展，并刷新测试页。
- 运行 `node scripts/package-extension.mjs`，使用系统的 `zip` 和 `unzip` 生成 `public/zhijian-extension.zip`。
- 扩展需要访问用户打开的网申网站，以识别表单及 iframe。已同步简历缓存在浏览器扩展存储中。登录、同步、联网辅助和使用统计请求使用职简 AI 服务，辅助请求可包含问题、字段和上下文，统计可包含网站域名。

## License

扩展源码使用 [MIT License](LICENSE)。提交适配建议时，请使用[问题反馈](https://github.com/nikehu45-ai/zhijianai-autofill/issues)并附上脱敏的字段标签、浏览器版本和复现步骤。

## English

**ZhiJian AI Autofill** is a Manifest V3 extension for Chrome and Edge. It helps new graduates reuse resume data when filling campus recruitment and graduate job application forms. Browse [today’s campus openings](https://zhijianai.site/), follow the employer’s application link, fill the form, and review it before submitting. Start with the [installation guide](https://zhijianai.site/extension) or [watch the live Alibaba and New Oriental demos](https://achenai.com/videos/zjian-demo.mp4?v=20261219-live).
