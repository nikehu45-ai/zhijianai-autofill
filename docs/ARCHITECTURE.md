# 职简 AI 网申自动填写插件 · 技术架构与工程避坑手册（v0.3.2）

本文档整理 Chrome / Edge 扩展（`extension/`）的模块职责、通信契约、四层写值机制，以及在适配国内校招主流 ATS（北森 iTalent / Phoenix、大易、Moka 与各类 React / Vue 自研网申系统）过程中沉淀的 **16 条关键工程细节**。

---

## 一、模块划分与职责

```text
extension/
├── manifest.json            # Manifest V3 清单：storage / activeTab / scripting / contextMenus / cookies
├── background.js            # Service Worker：ZJ_FETCH 跨域请求代理、右键菜单定向、动态 iframe 回退注入、主世界脚本桥接
├── popup/
│   ├── popup.html           # 工具栏控制中心：登录同步、启用自动填表开关、仅填充空白开关、填充当前页、多简历切换面板
│   ├── popup.css            # 弹窗样式（暖橙视觉体系，324px 宽度）
│   └── popup.js             # 登录态管理、多版本简历列表拉取与切换、向当前活动 Tab 广播填充指令
├── lib/
│   ├── common.js            # 共享基础库：标签清洗规范化、日期格式化、chrome.storage.local 读写、离线开放题同构模板
│   ├── aliases.js           # 260+ 字段别名字典（服务端 FIELD_ALIASES 镜像，覆盖基本信息、多段经历与 12 类 extra 补充项）
│   └── areas.js             # 全国省市区三级行政区划数据（供级联选择器按省/市/区拆解匹配）
├── content/
│   ├── fill.js              # 核心填表引擎：表单识别、标签提取、别名/组序映射、受控组件写值、逐项回读核验、Shadow DOM 悬浮面板
│   └── phoenix-main.js      # 主世界（world: "MAIN"）注入脚本：豁免页面 CSP，驱动北森 Phoenix 假下拉与多级级联组件
├── icons/                   # 16 / 48 / 128 PNG 图标与零依赖图标生成脚本 gen_icons.py
└── test-pages/              # 12 套离线仿真校招表单（北森/大易/Moka/级联/iframe/补充信息/多段组序/回滚重试/选区等）
```

---

## 二、核心通信与本地存储机制

1. **统一后台请求代理（`ZJ_FETCH`）**：
   - 内容脚本（`content/fill.js`）运行在第三方企业招聘网站的 Origin 下，直接请求 `https://zhijianai.site` 会受到浏览器 CORS 与企业站点 CSP 限制。
   - 因此 Popup 与 Content Script 的所有网络请求统一通过 `chrome.runtime.sendMessage({ type: "ZJ_FETCH", ... })` 交由 `background.js` 代发，单一路径且不受页面跨域干扰。
2. **本地缓存优先，离线也能填表**：
   - 登录令牌、当前选中的简历结构化数据与用户开关保存在 `chrome.storage.local` 的 `zj` 键下：`{ serverUrl, token, email, resume, resumeId, updatedAt, fillEnabled, fillOnlyEmpty }`。
   - **常规字段填表完全基于本地缓存运行（零网络延迟，断网可用）**；只有登录、切换/同步简历和在线生成开放题答案时才访问服务端。
3. **服务端接口契约（默认 `https://zhijianai.site`）**：

| 接口 | 方法 | 说明 |
| --- | --- | --- |
| `/api/auth/token` | `POST` | 邮箱密码换取 30 天有效期 Bearer Token；任一接口返回 `401` 时自动清理过期令牌并提示重新登录 |
| `/api/profile` | `GET` | 拉取当前选中简历（或简历列表）并写入 `chrome.storage.local` |
| `/api/assist` | `POST` | 针对多行开放题（如求职动机、自我评价）结合服务端用户简历生成针对性草稿；断网自动回退 `common.js` 本地模板 |

---

## 三、16 条真实网申适配与工程避坑细节

1. **React / Vue 受控组件重渲染吞值**
   - 直接执行 `el.value = "张三"` 会被 React 内部的 `valueTracker` 判定为未变化，下一次状态更新立即回滚为空。
   - `fill.js` 通过 `Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set` 调用原生原型 setter 改写底层值，随后依次派发冒泡的 `input`、`change`、`blur` 事件，确保 React 受控状态与 Vue `v-model` 同步落盘。
2. **北森 Phoenix 假下拉与主世界（`MAIN` world）CSP 豁免**
   - 许多大型企业校招站的 CSP 禁止 `unsafe-eval`，用函数字符串内联注入会被浏览器拦截。
   - 插件通过 `background.js` 调用 `chrome.scripting.executeScript({ target: { tabId, frameIds }, world: "MAIN", files: ["content/phoenix-main.js"] })` 以扩展静态文件方式注入主世界，通过目标节点上的 `data-zj-job` / `data-zj-desired` 与 `#zj-areas-json` 交换省市区和枚举同义词结果，既绕开 CSP 又完全不泄漏用户隐私令牌到主世界。
3. **隐藏克隆 `input` 过滤**
   - 部分 UI 组件库会在可见输入框旁藏一个 `display: none` 或宽高为 `0` 的影子 `<input>`。收集控件时统一校验 `getBoundingClientRect()` 几何可见性，只向用户真正看得见的控件写值。
4. **Element UI 只读日期框（`readonly input`）**
   - 北森等系统的毕业时间/起止年月框表面是 `readonly`，点击后才在 `document.body` 末尾弹出含可编辑子输入框的日期浮层。`fillReadonlyDate` 会先模拟点击唤醒面板，定位浮层内非只读输入框键入日期并触发回车与失焦；而真正的业务只读展示框一律安全跳过。
5. **跨 DOM 挂载的自定义假下拉（Ant Design / Element / Moka）**
   - 自定义下拉框点击触发器后，候选项列表往往异步挂载在 `body` 根部而非表单原位置。引擎点击触发器后等待选项渲染，再结合枚举同义词表（如 `本科 ≡ 学士 ≡ 大学本科`、`中共党员 ≡ 党员`、`CET-6 ≡ 大学英语六级`）打分点击最佳项。
6. **`+86` 国际区号前缀位保护**
   - 不少大厂表单把「手机号」标签绑在左侧 `+86` 区号框上。引擎检测到目标控件是 `+86 / 86` 区号选择器或前缀框时，绝不覆盖前缀，自动顺延定位同一表单行内的后方可见号码输入框写入 11 位手机号，并在结果面板明示「已保留 +86 前缀」。
7. **「专业类别（学科门类）」与「专业名称」严格分离**
   - 网申中「专业类别 / 学科门类」（工学、理学、文学…）与「专业名称」（计算机科学与技术）是两个独立字段。`aliases.js` 将二者严格拆开映射，直接读取简历 schema 中的显式 `educations[i].majorCategory`（由简历工作台或 PDF 解析预先归一化），缺失时宁可跳过也绝不拿具体专业名去污染学科门类。
8. **多段经历按 DOM 组序自动映射（`[0..n]`）**
   - 在教育经历、实习经历、项目经历、获奖情况、学生干部五大重复区块内，引擎按文档流顺序统计同名标签出现次数，自动将第 2 组「学校名称」映射到 `educations[1].school`、第 2 组「实习单位」映射到 `internships[1].company`；若简历无第 `n` 条记录则干净跳过并注明「简历中无第 n 条记录」。
9. **他人信息屏蔽护栏（`FIELD_BLOCKLIST`）与精确补充项优先级**
   - 为防止包含匹配把应届生本人姓名/电话填进「推荐人姓名」「辅导员电话」「证明人联系方式」，内置了他人角色屏蔽表。
   - 同时采用「**精确别名优先于屏蔽表，模糊包含受屏蔽表拦截**」策略：用户自己在简历 `extra` 中填写的「紧急联系人」「父亲/母亲」「导师」能够精准命中对应字段，而未维护的推荐人/证明人栏位一律安全拦截。
10. **三档填充模式与单字段「替换」**
    - **一键填写**全量覆盖；**仅填充空白**（默认）遇到已有非空值（含已选单选框、已勾复选框）一律跳过并标橙展示 **「替换」** 按钮，点一下即可只覆盖该单个字段；**选区填写**拉起全屏矩形框选遮罩，仅处理与选区相交的控件，按 `Esc` 退出。
11. **逐字段回读核验（`waitWritten`）与强事件链重试**
    - 写完不代表真写进去了。每个字段落值后都会延迟回读控件当前展示值：若被前端框架回滚为空，自动用 `writeTextInputHard`（`pointerdown` → `mousedown` → `focus` → `click` → 双重 `input/change`）补写一次；仍为空则进入 **「填写失败」** 分区并提供手动 **「重试」** 按钮；若控件有值但与简历格式不完全一致（如日期格式化差异），标记为 **「待复核」**。
12. **跨 `iframe`（含 `srcdoc` 与动态创建 `iframe`）穿透**
    - 静态声明 `all_frames: true` + `match_about_blank: true` 覆盖常规嵌套；动态插入的延迟 `iframe` 在右键或工具栏触发时由 `background.js` 依据 `frameId` 动态补注脚本。
13. **Shadow DOM 悬浮球拖拽防误触与自适应展开方向**
    - 右下角「职简闪填」悬浮球采用 `pointer` 事件 + `5px` 位移阈值区分「拖拽移动」与「点击开关」，松手不误触；当用户把悬浮球拖到视口上半区时，结果面板自动切换 `.zj-down` 向下展开，永不顶出屏幕上缘。
    - 显式声明 `.zj-panel[hidden] { display: none !important; }`，防止作者态 `display: flex` 覆盖浏览器原生 `[hidden]` 属性导致面板无法收起。
14. **开放题优先级与离线回退**
    - 多行 `textarea` 先走别名字典精确匹配（若简历已写好「自我评价」直接秒填），未命中且符合开放题特征（行数 ≥ 3 或含问答关键词）才走 `/api/assist` AI 辅助生成，并支持单题点「重新生成」。
15. **多版本简历无缝切换**
    - 工具栏弹窗与页内结果面板底部均支持「换简历 / 切换简历」与「重新同步」，针对投递研发岗、产品岗或国央企岗一键切换对应简历底稿，无需反复改同一份简历。
16. **零自动提交与附件/验证码留白**
    - 代码中不包含任何表单 `submit()` 调用或提交按钮点击逻辑；文件上传框（`input[type="file"]`）与图形/短信验证码框固定归入「已跳过」清单提醒本人最后核验补齐。
