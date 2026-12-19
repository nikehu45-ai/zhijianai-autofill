// 职简网申自动填写 content script(注入所有 frame)
// 依赖 lib/common.js(ZJ/zjGetState/zjApi)与 lib/aliases.js(FIELD_ALIASES/ALIAS_INDEX),
// 由 manifest content_scripts 按序注入,共享同一隔离世界的词法作用域。
"use strict";

(() => {
  if (window.__ZJ_FILL_LOADED__) return;
  window.__ZJ_FILL_LOADED__ = true;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // 触发元素被「最接近选项」模糊填充(枚举值不在下拉选项里,按相似度/LLM 代选)的集合,
  // 结果面板据此给「请复核」提示。
  const FUZZY_PICKS = new WeakSet();

  // ================= 表单系统检测 =================
  function detectSystem() {
    const host = location.hostname || "";
    if (/mokahr\.com/i.test(host) || /\.moka\b/i.test(host)) return "Moka";
    if (/beisen/i.test(host) || /italent\.cn/i.test(host)) return "北森";
    if (/dayee/i.test(host)) return "大易";
    const d = document;
    if (d.querySelector(".moka-form-item, .moka-select, .moka-input, .moka-form")) return "Moka";
    if (d.querySelector(".el-form-item, .el-input, .el-select, .el-date-editor")) return "北森 (Element)";
    if (d.querySelector(".ant-form-item, .ant-select, .ant-input")) return "Ant Design";
    if (d.querySelector(".next-form-item, .next-select, .next-input")) return "阿里巴巴 (Fusion Next)";
    if (d.querySelector(".phoenix-select, .phoenix-input, .phoenix-radio, .form-item--phoenix")) return "北森 (Phoenix)";
    if ([...d.querySelectorAll("iframe")].some((f) => /apply|resume|form/i.test(f.getAttribute("src") || ""))) return "iframe 表单";
    return "通用表单";
  }

  // 面板副标题:对外统一用「支持范围」口径,不再暴露北森/大易/Moka 等表单系统名。
  const SUPPORT_COPY = "支持国央企 / 事业编 / 烟草局 / 互联网等网申";

  function labeledFieldCount() {
    let n = 0;
    for (const el of document.querySelectorAll("input, textarea, select")) {
      if (!isVisibleEl(el)) continue;
      if (["hidden", "submit", "button", "reset", "image", "search"].includes(el.type)) continue;
      const item = el.closest(FORM_ITEM_SELECTOR) || el.closest("form");
      if (item && item.querySelector("label")) n++;
    }
    return n;
  }

  function hasForm() {
    return detectSystem() !== "通用表单" || labeledFieldCount() >= 5;
  }

  // ================= 元素工具 =================
  function isVisibleEl(el) {
    if (!el || el.hidden) return false;
    if (el.type === "hidden") return false;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return false; // 隐藏的克隆 input(React 等)
    const s = getComputedStyle(el);
    return s.display !== "none" && s.visibility !== "hidden";
  }

  // 选区命中的控件:控件矩形与所选区域相交即可(scroll 偏移换算到页面坐标)
  function rectOverlaps(el, rect) {
    const r = el.getBoundingClientRect();
    if (!r.width && !r.height) return false;
    const x = r.left + window.scrollX;
    const y = r.top + window.scrollY;
    return x < rect.right && x + r.width > rect.left && y < rect.bottom && y + r.height > rect.top;
  }

  const FORM_ITEM_SELECTOR = [
    ".el-form-item", ".ant-form-item", ".moka-form-item", ".next-form-item", ".form-item",
    ".field-item", ".form-group",
  ].join(",");

  const LABEL_IN_ITEM_SELECTOR = [
    ".el-form-item__label", ".ant-form-item-label", ".moka-form-item__label", ".moka-form-item-label",
    ".next-form-item-label", "label", ".label", ".form-label", "[class*='label']",
  ].join(",");

  // 收集某控件可用的候选标签文本(已规范化)
  function fieldCandidates(control) {
    const doc = control.ownerDocument;
    const cands = new Set();
    const push = (s) => {
      const v = ZJ.normalize(s);
      if (v) cands.add(v);
    };
    const id = control.id;
    if (id) {
      try {
        doc.querySelectorAll(`label[for="${CSS.escape(id)}"]`).forEach((l) => push(l.textContent));
      } catch {
        /* 非法 id */
      }
    }
    const wrapLabel = control.closest("label");
    if (wrapLabel) push(wrapLabel.textContent);
    // form-item 内 label;若包装器本身取不到 label(如嵌套的 content 层),向上走 3 层找
    let item = control.closest(FORM_ITEM_SELECTOR);
    for (let i = 0; i < 3 && item && !item.querySelector(LABEL_IN_ITEM_SELECTOR); i++) {
      item = item.parentElement?.closest(FORM_ITEM_SELECTOR) ?? null;
    }
    if (item) {
      item.querySelectorAll(LABEL_IN_ITEM_SELECTOR).forEach((l) => {
        // 包裹型 label 的 textContent 会带上控件本身文本,仅取前 40 字符控制噪声
        push(l.textContent?.slice(0, 40));
      });
    }
    // 平级 label(无 for 属性):如 <div class="row"><label>学历</label><select>…</select></div>
    // 只取不包裹控件的 label,避免把选项文本(男/女等)混进候选
    let anc = control.parentElement;
    for (let i = 0; i < 3 && anc; i++) {
      for (const l of anc.children) {
        if (l.tagName === "LABEL" && !l.querySelector("input, select, textarea")) {
          push(l.textContent?.slice(0, 40));
        }
      }
      anc = anc.parentElement;
    }
    push(control.getAttribute("aria-label"));
    push(control.getAttribute("placeholder"));
    push(control.getAttribute("name"));
    push(control.id);
    return [...cands];
  }

  // ================= 字段匹配 =================
  // 布尔字段路径(叶子以 is/has/willing/passed 开头):「是否」问句只允许命中这类路径,
  // 避免「是否获得国家奖学金」误配「国家」、「该学历是否为交换生」误配「学历」、「是否第一二通讯作者」误配「作者」。
  function isBooleanPath(path) {
    const leaf = (path || "").split(".").pop() || "";
    return /^(is|has|willing|passed)/i.test(leaf);
  }

  function matchField(cands) {
    // 精确命中按候选来源顺序(标签 > 占位符 > name > id)优先:
    // 占位符「请输入期望工作城市」归一化后成「期望工作城市」,若按最长 label 先命中会抢在标签「期望城市」之前
    for (const c of cands) {
      for (const alias of ALIAS_INDEX) {
        if (alias.labels.includes(c)) return { path: alias.path, confidence: "high", matched: c };
      }
    }
    const isBoolQ = cands.some((c) => c.includes("是否"));
    // 包含匹配按「前缀 > 后缀 > 一般包含」评分,而非单纯取最长 label:
    // 「手机」应命中「手机号」(cand 是 label 前缀)而非「紧急联系人手机」(cand 是 label 后缀);
    // 「期望月薪范围」应命中「期望月薪」(label 是 cand 前缀)而非「月薪」。
    let best = null;
    let bestScore = 0;
    for (const alias of ALIAS_INDEX) {
      if (isBoolQ && !isBooleanPath(alias.path)) continue;
      for (const l of alias.labels) {
        if (l.length < 2) continue;
        for (const c of cands) {
          let s = -1;
          if (c.startsWith(l)) s = 90;
          else if (l.startsWith(c)) s = 85;
          else if (c.endsWith(l)) s = 70;
          else if (l.endsWith(c)) s = 65;
          else if (c.includes(l)) s = 50;
          else if (l.includes(c)) s = 45;
          if (s > bestScore) { bestScore = s; best = { path: alias.path, matched: l }; }
        }
      }
    }
    return best ? { ...best, confidence: "medium" } : null;
  }

  // 区块类型判定:多区块表单里「开始时间/结束时间」等重复 label 需按所在区块消歧。
  // 从字段向上找包含 ≥2 个表单项的容器,按其中特征词判定区块语义。
  function sectionKeyOf(el) {
    let container = el.closest(FORM_ITEM_SELECTOR);
    for (let i = 0; i < 6 && container; i++) {
      container = container.parentElement;
      if (!container) break;
      if (container.querySelectorAll(FORM_ITEM_SELECTOR).length < 2) continue;
      const norm = ZJ.normalize(container.textContent || "").slice(0, 400);
      if (/学校|毕业院校|学历|学位|专业|入学|教育/.test(norm)) return "education";
      if (/实习|单位名称|工作单位/.test(norm)) return "internship";
      if (/获奖|奖励|荣誉|奖项/.test(norm)) return "award";
      if (/语言|外语|语种/.test(norm)) return "language";
      if (/职务|干部|社团|学生会/.test(norm)) return "leader";
      if (/项目名称|项目经历|项目描述|担任角色/.test(norm)) return "project";
    }
    return "";
  }

  // 区块感知路径:同一 label 在不同区块映射到不同简历字段(教育/实习/学生干部各自的时间段)
  const SECTION_PATHS = {
    education: { "开始时间": "educations[0].startDate", "结束时间": "educations[0].endDate", "城市": "educations[0].city" },
    internship: {
      "开始时间": "internships[0].startDate",
      "结束时间": "internships[0].endDate",
      "单位名称": "internships[0].company",
      "职务名称": "internships[0].role",
      "职务描述": "internships[0].description",
      "城市": "internships[0].location",
    },
    leader: { "开始时间": "extra.leaderships[0].startDate", "结束时间": "extra.leaderships[0].endDate" },
  };

  // 组序:同一区块里重复出现的同名 label(第 2 段教育经历、第 2 段实习)依次对应简历数组第 n 条。
  // 页面常见结构是「区块标题 + 若干结构相同的分组」,按文档顺序数同名 label 即可得到组序号。
  const RECORD_SECTIONS = new Set(["education", "internship", "project", "award", "leader"]);

  function buildOrdinalMap(units) {
    const ordinals = new Map();
    const seen = new Map();
    for (const unit of units) {
      const section = sectionKeyOf(unit.el);
      if (!RECORD_SECTIONS.has(section)) continue;
      const label = fieldCandidates(unit.el)[0];
      if (!label) continue;
      const key = section + "|" + label;
      const n = seen.get(key) || 0;
      seen.set(key, n + 1);
      if (n > 0) ordinals.set(unit.el, n);
    }
    return ordinals;
  }

  // 只重写记录级路径里的 [0];basic.* 等无下标路径不受影响
  function withOrdinal(path, n) {
    if (!n || !path) return path;
    return path.replace(/\[0\]/, `[${n}]`);
  }

  function matchFieldWithSection(cands, unit, ordinal = 0) {
    const map = SECTION_PATHS[sectionKeyOf(unit.el)];
    if (map) {
      for (const c of cands) {
        const p = map[c];
        if (p) return { path: withOrdinal(p, ordinal), confidence: "high", matched: c };
      }
    }
    const m = matchField(cands);
    return m ? { ...m, path: withOrdinal(m.path, ordinal) } : null;
  }

  function isBlocked(cands) {
    return cands.some((c) => FIELD_BLOCKLIST.some((b) => c.includes(b)));
  }

  function isCaptchaField(cands, unit) {
    if (unit.kind === "file") return false;
    return cands.some((c) => /验证码|captcha|verifycode/.test(c));
  }

  function isConsentCheckbox(cands) {
    return cands.some((c) => /同意|接受|确认|已阅读|已了解|承诺/.test(c));
  }

  function isOpenQuestion(unit) {
    if (unit.kind !== "textarea") return false;
    const rows = Number(unit.el.rows || 0);
    if (rows >= 3) return true;
    const cands = fieldCandidates(unit.el);
    return ZJ.OPEN_QUESTION_KEYWORDS.some((k) => cands.some((c) => c.includes(k)));
  }

  // +86 前缀位判定:select 的选项,或输入框的值/占位符,为 +86/86
  function isPhonePrefixControl(unit) {
    const el = unit.el;
    if (unit.kind === "select") {
      return [...el.options].some((o) => /^\+?86$/.test(ZJ.normalize(o.value || o.textContent)));
    }
    const v = ZJ.normalize(el.value || el.getAttribute("placeholder") || "").replace(/[^+\d]/g, "");
    return v === "+86" || v === "86";
  }

  // +86 前缀位后面的号码输入框(同一表单行/表单项内,文档顺序在后)
  function nextNumberInputAfter(el) {
    const doc = el.ownerDocument;
    const scopes = [el.closest(FORM_ITEM_SELECTOR), el.parentElement, doc].filter(Boolean);
    for (const root of scopes) {
      const cands = [...root.querySelectorAll("input, textarea")].filter(
        (c) => c !== el && isVisibleEl(c) && (el.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING)
      );
      const hit = cands.find((x) => {
        const t = (x.getAttribute("type") || "text").toLowerCase();
        return ["text", "tel", "number", ""].includes(t) || x.tagName === "TEXTAREA";
      });
      if (hit) return hit;
    }
    return null;
  }

  // 「仅填充空白」判空:目标控件已有非空内容则跳过,不覆盖用户在官网已填的值
  function unitHasValue(unit) {
    const el = unit.el;
    switch (unit.kind) {
      case "input":
      case "textarea":
      case "select":
        return String(el.value ?? "").trim() !== "";
      case "fake-select": {
        if (el.tagName === "INPUT") return String(el.value ?? "").trim() !== "";
        const sel = el.querySelector(".moka-select__selector span, [class*='selector'] span, [class*='value'], [class*='selected']");
        const txt = (sel?.textContent ?? el.textContent ?? "").trim();
        return txt !== "" && !/请选择|请点击|选择/.test(txt);
      }
      case "readonly-date":
        return String(el.value ?? "").trim() !== "";
      case "radio-group": {
        const radios = unit.name
          ? [...el.ownerDocument.querySelectorAll(`input[type="radio"][name="${CSS.escape(unit.name)}"]`)]
          : [el];
        return radios.some((r) => r.checked);
      }
      case "phoenix-radio":
        return [...el.querySelectorAll(".phoenix-radio")].some((r) => /--checked|--active|is-checked|is-active/.test(r.className));
      case "checkbox":
        return el.checked;
      case "cascader": {
        const inp = el.querySelector("input");
        return inp ? String(inp.value ?? "").trim() !== "" : false;
      }
      default:
        return false;
    }
  }

  // ================= 控件收集 =================
  function collectControls() {
    const controls = [];
    const seen = new Set();
    const doc = document;

    for (const el of doc.querySelectorAll("input, textarea, select")) {
      if (!isVisibleEl(el)) continue;
      if (el.closest(".phoenix-select, .next-select, [class*='cascader']")) continue; // phoenix/next-select/级联内嵌 input 由各自路径处理
      if (["hidden", "submit", "button", "reset", "image", "search"].includes(el.type)) continue;
      if (el.type === "radio" || el.type === "checkbox") {
        const key = `${el.type}:${el.name || ":" + (el.id || "")}`;
        if (seen.has(key)) continue;
        seen.add(key);
        controls.push({ kind: el.type === "radio" ? "radio-group" : "checkbox", el, name: el.name });
        continue;
      }
      seen.add(el);
      controls.push({
        kind: el.tagName === "TEXTAREA" ? "textarea" : el.type === "file" ? "file" : el.tagName === "SELECT" ? "select" : "input",
        el,
      });
    }

    // 假 select 与只读日期触发器(北森 Element / antd / Moka 用 div 或 readonly input 模拟下拉)
    for (const el of doc.querySelectorAll("input[readonly], [role='combobox'], .moka-select, .el-select, .ant-select, .phoenix-select, .next-select, [class*='select-wrapper'], [class*='select-box']")) {
      if (seen.has(el)) continue;
      if (el.closest("[class*='cascader']")) continue; // 级联内嵌 input 由 cascader 路径统一处理
      if (el.tagName === "INPUT") {
        if (el.closest(".next-select")) continue; // Fusion next-select 内嵌 input 由外层 div 触发器统一登记
        const isDate = el.closest(".el-date-editor, [class*='date-picker'], [class*='datepicker'], [class*='month-picker'], [class*='range-picker']");
        const isSelectLike = el.closest(".el-select, .ant-select, .moka-select, [class*='select']");
        const kind = isDate ? "readonly-date" : isSelectLike ? "fake-select" : "readonly-skip";
        controls.push({ kind, el });
        seen.add(el);
      } else {
        // 北森 phoenix 与 Fusion next-select 假下拉:其内嵌 input 已在首个循环被排除(216 行),
        // 若此处再因「内嵌 input 可见」跳过 div,则该字段不会被登记任何控件。
        if (el.matches(".phoenix-select, .next-select")) {
          if (!isVisibleEl(el)) continue;
          controls.push({ kind: "fake-select", el });
          seen.add(el);
          continue;
        }
        const inner = el.querySelector("input, textarea, select");
        if (inner && isVisibleEl(inner)) continue; // input 已单独登记
        if (!isVisibleEl(el)) continue;
        controls.push({ kind: "fake-select", el });
        seen.add(el);
      }
    }

    // 北森 Phoenix 的 div 单选组(性别等,无原生 input)
    for (const el of doc.querySelectorAll(".phoenix-radio-group")) {
      if (seen.has(el) || !isVisibleEl(el)) continue;
      controls.push({ kind: "phoenix-radio", el });
      seen.add(el);
    }

    // 级联选择器(el-cascader / ant-cascader / s-cascader 等):逐层填充
    for (const el of doc.querySelectorAll("[class*='cascader']")) {
      if (seen.has(el) || !isVisibleEl(el)) continue;
      // 只取最外层根(祖先无另一 cascader 类元素),且含 input 触发器(排除下拉面板)
      const parent = el.parentElement;
      if (parent && parent.closest && parent.closest("[class*='cascader']")) continue;
      if (!el.querySelector("input")) continue;
      controls.push({ kind: "cascader", el });
      seen.add(el);
    }
    return controls;
  }

  // ================= 写值 =================
  function setNativeValue(el, value) {
    const proto =
      el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype
      : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype
      : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value").set;
    setter.call(el, value);
  }

  // React value tracker / Vue v-model 通用写法:native setter + 冒泡 input + change
  function writeTextInput(el, value) {
    el.focus({ preventScroll: true });
    setNativeValue(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.blur();
  }

  // 强事件序列:部分站点在 click/mousedown 时才把控件切到编辑态,首轮写入会被框架回滚。
  // 仅在回读校验失败后使用,正常路径不受影响。
  function pointerSequence(el) {
    const fire = (name, evt) => {
      try {
        el.dispatchEvent(evt);
      } catch {
        /* 旧内核缺构造器 */
      }
    };
    fire("focus", new FocusEvent("focus", { bubbles: true }));
    if (typeof PointerEvent === "function") {
      fire("pointerdown", new PointerEvent("pointerdown", { bubbles: true, button: 0, buttons: 1 }));
    }
    fire("mousedown", new MouseEvent("mousedown", { bubbles: true, button: 0 }));
    if (typeof PointerEvent === "function") {
      fire("pointerup", new PointerEvent("pointerup", { bubbles: true, button: 0 }));
    }
    fire("mouseup", new MouseEvent("mouseup", { bubbles: true, button: 0 }));
    fire("click", new MouseEvent("click", { bubbles: true, button: 0 }));
  }

  function writeTextInputHard(el, value) {
    pointerSequence(el);
    setNativeValue(el, "");
    el.dispatchEvent(new Event("input", { bubbles: true }));
    setNativeValue(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.dispatchEvent(new Event("blur", { bubbles: true }));
  }

  // ---------- 回读校验 ----------
  // 写值后读回控件当前展示值,确认框架真的接受了这次写入(受控组件回滚是网申站最常见的静默失败)
  function unitValueText(unit) {
    const el = unit.el;
    switch (unit.kind) {
      case "input":
      case "textarea":
        return String(el.value ?? "");
      case "select": {
        const opt = el.selectedOptions?.[0];
        return opt ? optionLabel(opt) : String(el.value ?? "");
      }
      case "fake-select": {
        if (el.tagName === "INPUT") return String(el.value ?? "");
        const sel = el.querySelector(
          ".moka-select__selector span, [class*='selector'] span, [class*='selection-item'], [class*='selected'], [class*='value']"
        );
        return (sel?.textContent ?? el.textContent ?? "").trim();
      }
      case "readonly-date":
        return String(el.value ?? "");
      case "radio-group": {
        const radios = unit.name
          ? [...el.ownerDocument.querySelectorAll(`input[type="radio"][name="${CSS.escape(unit.name)}"]`)]
          : [el];
        const hit = radios.find((r) => r.checked);
        if (!hit) return "";
        const lbl = hit.closest("label") || hit.parentElement?.closest("label");
        return optionLabel(lbl) || hit.getAttribute("aria-label") || hit.value || "";
      }
      case "phoenix-radio": {
        const hit = [...el.querySelectorAll(".phoenix-radio")].find((r) =>
          /--checked|--active|is-checked|is-active/.test(r.className)
        );
        return hit ? (hit.querySelector(".phoenix-radio__radio-text")?.textContent || hit.textContent || "").trim() : "";
      }
      case "checkbox":
        return el.checked ? "✓" : "";
      case "cascader": {
        const inp = el.querySelector("input");
        return inp ? String(inp.value ?? "") : (el.textContent || "").trim();
      }
      default:
        return "";
    }
  }

  function looksLikeDate(s) {
    return /\d{4}\D{0,2}\d{1,2}/.test(String(s));
  }

  function valueMatches(actual, expected) {
    const b = ZJ.normalize(expected);
    if (!b) return true;
    const a = ZJ.normalize(actual);
    if (!a) return false;
    if (a === b) return true;
    // 日期精度差异:YYYY-MM / YYYY-MM-DD / YYYY年M月 视为一致
    if (looksLikeDate(a) && looksLikeDate(b)) {
      const da = a.replace(/\D/g, "");
      const db = b.replace(/\D/g, "");
      if (da === db || da.startsWith(db) || db.startsWith(da)) return true;
    }
    return enumScore(actual, expected) >= 1;
  }

  async function waitWritten(unit, expected, timeout = 700) {
    const start = Date.now();
    do {
      if (valueMatches(unitValueText(unit), expected)) return true;
      await sleep(60);
    } while (Date.now() - start < timeout);
    return false;
  }

  function valueFor(path, resume) {
    if (path === "skills.skills") return resume.skills?.skills?.length ? resume.skills.skills.join("、") : "";
    if (path === "skills.certificates") return resume.skills?.certificates?.length ? resume.skills.certificates.join("、") : "";
    if (path === "skills.languages") return resume.skills?.languages?.length ? resume.skills.languages.join("、") : "";
    // extra 虚拟路径(不直接存在于简历 JSON 或需要拼装)
    if (path === "extra.awards") {
      const awards = resume.extra?.awards ?? [];
      return awards
        .map((a) => [a.name + (a.level ? `(${a.level})` : ""), a.date].filter(Boolean).join(" "))
        .join("\n");
    }
    if (path.startsWith("extra.family.father.")) {
      const f = resume.extra?.family?.father;
      if (!f) return "";
      return f[path.split(".").pop()] ?? "";
    }
    if (path.startsWith("extra.family.mother.")) {
      const m = resume.extra?.family?.mother;
      if (!m) return "";
      return m[path.split(".").pop()] ?? "";
    }
    // 「应届/往届」:显式 graduateStatus 优先,缺省时由 isFreshGraduate/jobStatus 推导
    if (path === "extra.personal.graduateStatus") {
      const p = resume.extra?.personal ?? {};
      if (p.graduateStatus) return p.graduateStatus;
      if (p.isFreshGraduate === "是" || /应届/.test(String(p.jobStatus || ""))) return "应届";
      if (p.isFreshGraduate === "否" || /往届|离职|在职/.test(String(p.jobStatus || ""))) return "往届";
      return "";
    }
    // 「期望城市」优先取网申补充信息,空则回退求职意向
    if (path === "extra.personal.expectedCity") {
      const p = resume.extra?.personal ?? {};
      return p.expectedCity || ZJ.getPath(resume, "jobIntent.expectedCity") || "";
    }
    // 用户指定写死默认「否」的字段:简历无值也填「否」(应届生场景恒为否)
    if (path === "jobIntent.hasRelativeInCompany") return resume.jobIntent?.hasRelativeInCompany || "否";
    if (path === "extra.personal.isCurrentGroup") return resume.extra?.personal?.isCurrentGroup || "否";
    return ZJ.getPath(resume, path);
  }

  function dateValueFor(path, value, el) {
    const type = el.getAttribute("type") || "";
    if (type === "date") return ZJ.formatDate(value, "date");
    if (type === "month") return ZJ.formatDate(value, "month");
    return value;
  }

  // 枚举同义词归一:表单选项与简历值常见措辞差异 → 归一到同一关键词
  // 覆盖学历/性别/政治面貌/婚姻/是否等枚举字段(含中英文与 code)
  const ENUM_SYNONYMS = [
    ["博士", "博士研究生", "博士及以上", "博士学位", "phd"],
    ["硕士", "硕士研究生", "硕士及以上", "硕士学位", "研究生", "硕士生", "master"],
    ["本科", "大学本科", "本科及以上", "学士", "学士学位", "本科毕业生", "bachelor"],
    ["大专", "专科", "大学专科", "大专生"],
    ["高中", "高中及以下", "中专", "高中毕业", "高中及中专"],
    ["中共党员", "党员", "中国共产党党员", "中共正式党员", "党员(含预备)", "中共党员(含预备)"],
    ["中共预备党员", "预备党员"],
    ["共青团员", "团员", "中国共青团团员"],
    ["群众", "无党派", "其他党派", "无政治面貌"],
    ["男", "男性", "male", "m"],
    ["女", "女性", "female", "f"],
    ["未婚", "单身"],
    ["已婚", "结婚", "已结婚"],
    ["是", "有", "愿意", "服从", "接受", "同意", "服从调剂", "接受调剂", "yes", "y", "true"],
    ["否", "无", "没有", "不愿意", "不服从", "不接受", "不同意", "不服从调剂", "no", "n", "false"],
    ["四级", "大学英语四级", "英语四级", "cet4", "cet-4", "四级(cet4)"],
    ["六级", "大学英语六级", "英语六级", "cet6", "cet-6", "六级(cet6)"],
    ["雅思", "ielts"],
    ["托福", "toefl"],
  ];

  const enumCanon = (() => {
    const map = new Map();
    for (const group of ENUM_SYNONYMS) {
      const canon = ZJ.normalize(group[0]);
      for (const w of group) map.set(ZJ.normalize(w), canon);
    }
    return map;
  })();

  function enumKey(s) {
    const n = ZJ.normalize(s);
    if (!n) return "";
    return enumCanon.get(n) || n;
  }

  // 提取 option 的「干净」文本:只取直接文本节点,排除嵌套图标/徽标/子结构噪声
  function optionLabel(el) {
    let txt = "";
    for (const node of el.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) txt += node.textContent;
    }
    return (txt || el.textContent || "").trim();
  }

  // 选项/枚举匹配得分:精确=4, 同义词归一一致=3.5, 前缀=3/2, 包含=1.5/1, 不匹配=-1
  function enumScore(optText, desired) {
    const a = ZJ.normalize(optText);
    const b = ZJ.normalize(desired);
    if (!a || !b) return -1;
    if (a === b) return 4;
    const ka = enumKey(a);
    const kb = enumKey(b);
    if (ka && kb && ka === kb) return 3.5;
    if (a.startsWith(b)) return 3;
    if (b.startsWith(a)) return 2;
    if (a.includes(b)) return 1.5;
    if (b.includes(a)) return 1;
    return -1;
  }

  function optionTextsMatch(optText, desired) {
    return enumScore(optText, desired) >= 1;
  }

  // 字符重叠相似度(中文按字计),用于「简历值不在下拉选项里时选最接近的」本地兜底。
  // 取双向重叠率取小,避免短串被长串误吞:如「校级」vs「校院级」=2/3≈0.67。
  function charOverlapScore(a, b) {
    const na = ZJ.normalize(a);
    const nb = ZJ.normalize(b);
    if (!na || !nb) return -1;
    if (na === nb) return 1;
    const sa = new Set([...na]);
    const sb = new Set([...nb]);
    let inter = 0;
    for (const ch of sa) if (sb.has(ch)) inter++;
    if (!inter || !sa.size || !sb.size) return -1;
    return Math.min(inter / sa.size, inter / sb.size);
  }

  const FUZZY_THRESHOLD = 0.6;

  // ================= 枚举默认填充 =================
  // 枚举/单选字段即使简历里没数据也不能空着:按 label 语义从「表单真实选项」里挑一个最契合的默认项填上。
  // 只在真实选项里选,绝不编造;无把握时兜底取第一个非占位选项,并一律标记「请复核」。
  function isEnumKind(kind) {
    return kind === "select" || kind === "fake-select" || kind === "radio-group" || kind === "phoenix-radio";
  }

  // 规则按顺序命中,更具体的规则放前面(如「应届」要先于泛化的「是否」)。
  const ENUM_DEFAULT_RULES = [
    { re: /性别/, prefs: ["男", "女"] },
    { re: /婚姻|婚否|婚况|单身|恋爱/, prefs: ["未婚"] },
    { re: /政治面貌|党派|党员/, prefs: ["共青团员", "群众", "中共党员", "中共预备党员", "预备党员"] },
    { re: /民族/, prefs: ["汉族"] },
    { re: /应届|往届/, prefs: ["应届", "应届生", "是"] },
    { re: /学位/, prefs: ["学士", "学士学位"] },
    { re: /学历|最高学历|文化程度/, prefs: ["本科", "大学本科", "本科及以上"] },
    { re: /户口性质|户籍性质/, prefs: ["城镇", "非农业户口"] },
    { re: /血型/, prefs: ["O型", "O", "A型"] },
    { re: /健康|体检|身体状况/, prefs: ["健康", "良好"] },
    // 奖项类:简历值是「校级一等奖学金」这类,表单选项常只有国家级/省级/其他 → 选「其他」,并在结果里标待复核
    { re: /获奖方式|奖励方式|获奖形式/, prefs: ["个人", "团体"] },
    { re: /奖励类型|获奖类型/, prefs: ["个人", "团体"] },
    { re: /荣誉级别|奖项级别|获奖级别|奖励级别|荣誉等级|奖项等级|奖励等级|获奖等级/, prefs: ["其他"] },
    { re: /奖项类别|获奖类别|奖励类别|荣誉类别/, prefs: ["奖励或荣誉称号", "荣誉称号", "奖励", "其他"] },
    { re: /是否|有无|是否是|是否有|是否已|是否曾/, prefs: ["否", "无", "没有"] },
  ];

  function defaultEnumPick(label, options) {
    if (!options || !options.length) return null;
    const norm = (s) => ZJ.normalize(String(s ?? ""));
    const lab = norm(label);
    const pick = (prefs) => {
      for (const p of prefs) {
        const pn = norm(p);
        const exact = options.find((o) => norm(o) === pn);
        if (exact) return exact;
      }
      for (const p of prefs) {
        const pn = norm(p);
        const incl = options.find((o) => norm(o).includes(pn) || pn.includes(norm(o)));
        if (incl) return incl;
      }
      return null;
    };
    for (const rule of ENUM_DEFAULT_RULES) {
      if (rule.re.test(lab)) {
        const hit = pick(rule.prefs);
        if (hit) return hit;
      }
    }
    // 兜底:取第一个非占位选项,保证枚举不空填
    return options.find((o) => !/请选择|请点击|请下拉|不限|其他|其它/.test(norm(o))) ?? null;
  }

  // 规则表是否覆盖该 label(覆盖则不必再调 AI,直接走规则)
  function enumRuleCovers(label) {
    const lab = ZJ.normalize(String(label ?? ""));
    return ENUM_DEFAULT_RULES.some((rule) => rule.re.test(lab));
  }

  // 本地字面兜底:从真实选项里挑与简历值字符重叠度最高的(≥ FUZZY_THRESHOLD),AI 失败后兜底用
  function bestFuzzyEnumOption(opts, value) {
    if (!opts || !opts.length || !value) return null;
    let best = null, bestScore = -1;
    for (const o of opts) {
      const s = charOverlapScore(String(o ?? ""), String(value));
      if (s > bestScore) { bestScore = s; best = o; }
    }
    return bestScore >= FUZZY_THRESHOLD ? best : null;
  }

  // 让后端 LLM 从当前真实选项里挑一个最契合项;失败自动重试一次,两次都不成才返回 null。
  async function aiPickEnumOption(opts, label, resumeValue) {
    const candidates = [...new Set(opts.map((o) => String(o ?? "").trim()).filter(Boolean))];
    if (!candidates.length) return null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const resp = await zjApi("/api/ai/fill-selector", {
          method: "POST",
          body: {
            candidates,
            context: {
              fieldLabel: String(label || ""),
              resumeValue: String(resumeValue || ""),
              layer: 1,
            },
          },
        });
        if (resp?.ok && Number.isInteger(resp.json?.index) && resp.json.index >= 0 && resp.json.index < candidates.length) {
          return candidates[resp.json.index];
        }
      } catch {
        /* 失败重试一次 */
      }
    }
    return null;
  }

  // 枚举字段无简历值(或简历值在选项里找不到匹配)时,从真实选项挑默认项填入;
  // originalValue 非空表示「简历有这个值但对不上选项」,note 会带上原值提醒复核。
  async function fillDefaultForEnum(ui, unit, label, path, results, originalValue = "") {
    if (!isEnumKind(unit.kind)) return false;
    let opts = unitOptions(unit);
    if (unit.kind === "fake-select" && !opts.length) opts = await readFakeSelectOptions(unit);
    if (!opts.length) return false;

    // 选最契合项:
    // 简历有值 → 先 AI(失败重试一次)再本地字面,都按简历值语义挑;
    // 简历无值且规则表没覆盖 → 让 AI 挑最契合项;规则表覆盖则直接用规则;
    // 最后才是首个非占位选项,保证枚举绝不空填。
    let def = null;
    let viaAi = false;
    if (originalValue) {
      def = await aiPickEnumOption(opts, label, originalValue);
      viaAi = !!def;
      if (!def) def = bestFuzzyEnumOption(opts, originalValue);
    } else if (!enumRuleCovers(label)) {
      def = await aiPickEnumOption(opts, label, "");
      viaAi = !!def;
    }
    if (!def) def = defaultEnumPick(label, opts);
    if (!def) return false;

    let chosen = null;
    try {
      if (unit.kind === "select") chosen = fillSelect(unit.el, def);
      else if (unit.kind === "radio-group") chosen = fillRadioGroup(unit, def) ? def : null;
      else if (unit.kind === "phoenix-radio") chosen = fillPhoenixRadio(unit.el, def) ? def : null;
      else if (unit.kind === "fake-select") chosen = await fillFakeSelect(unit.el, def);
    } catch {
      chosen = null;
    }
    if (!chosen) return false;
    const written = await waitWritten(unit, chosen);
    if (!written && !unitValueText(unit)) return false;
    const finalValue = unitValueText(unit) || chosen;
    highlight(unit.el);
    results.push({
      label: label || "枚举字段",
      path: path || "default",
      value: finalValue,
      confidence: "assist",
      source: viaAi ? "AI 选择" : originalValue ? "近似匹配" : "默认选项",
      note: originalValue
        ? `简历值「${originalValue}」在选项里没有对应项,已选最接近的「${finalValue}」,请复核`
        : "简历无此数据,已按最契合默认项填写,请复核",
      el: unit.el,
    });
    ui.addProgress({ label: label || "枚举字段", value: finalValue, status: "done" });
    return true;
  }

  // 去掉尾部行政后缀:「杭州市」→「杭州」。远程行政区搜索接口(如 searchFullName)按「杭州」而非「杭州市」存储,
  // 键入完整「杭州市」会返回空,必须用去后缀的词做查询。
  function regionSearchKey(value) {
    let v = String(value || "").trim();
    if (!v) return "";
    return v.replace(/(自治州|自治县|自治旗|特别行政区|自治区|地区|省|市|区|县|州|盟|旗)$/, "");
  }

  // 候选项集合:原值 + 级联逐段 + 去后缀变体(去重),覆盖「杭州」「杭州市」「浙江省/杭州市」等存储形式
  function searchKeys(value) {
    const out = [];
    const push = (s) => { const v = String(s == null ? "" : s).trim(); if (v && !out.includes(v)) out.push(v); };
    push(value);
    for (const seg of cascadeSegments(value)) push(seg);
    push(regionSearchKey(value));
    for (const seg of cascadeSegments(value)) push(regionSearchKey(seg));
    return out;
  }

  function findDropdowns(doc) {
    const selectors = [
      ".el-select-dropdown", ".ant-select-dropdown", ".moka-select-dropdown",
      "[class*='select-dropdown']", "[class*='dropdown-menu']", "[role='listbox']",
      "ul[class*='options']", ".el-picker-panel", "[class*='popper']:not([aria-hidden='true'])",
      ".list-data-container",
      ".el-cascader__dropdown", ".el-cascader-menus", ".ant-cascader-dropdown",
      ".ant-cascader-menus", "[class*='cascader-menu']",
    ];
    const out = [];
    const seen = new Set();
    for (const sel of selectors) {
      doc.querySelectorAll(sel).forEach((el) => {
        // Fusion Next 的横向导航菜单(如「首页/阿里星/职位/…/更多招聘」)也带 role=listbox,
        // 但它不是下拉,污染 LLM 兜底与本地模糊的候选。横向(next-hoz)一律排除,只留纵向下拉。
        if (el.matches && el.matches("[class*='next-hoz']")) return;
        if (!isVisibleEl(el)) return;
        if (seen.has(el)) return;
        seen.add(el);
        out.push(el);
      });
    }
    return out;
  }

  // 完整鼠标事件序列:部分下拉在 mousedown/pointerdown 就提交选择,单发 click 选不中,
  // 只贴值不点选项会导致「看似已填、失焦即回退」。
  function clickOption(el) {
    if (typeof PointerEvent === "function") {
      el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, buttons: 1 }));
      el.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, button: 0 }));
    }
    el.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }));
    el.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, button: 0 }));
    el.click();
  }

  function clickOptionByText(doc, desired) {
    for (const dd of findDropdowns(doc)) {
      const options = dd.querySelectorAll(
        "[role='option'], .el-select-dropdown__item, .ant-select-item-option, .ant-cascader-menu-item, .el-cascader-node, li, .moka-select-option, [class*='option'], .list-item-container"
      );
      let best = null, bestScore = 0;
      for (const opt of options) {
        if (!isVisibleEl(opt)) continue;
        const s = enumScore(optionLabel(opt), desired);
        if (s > bestScore) { bestScore = s; best = opt; }
      }
      if (best && bestScore >= 1) {
        clickOption(best);
        return optionLabel(best) || desired;
      }
    }
    return null;
  }

  // 本地字符重叠兜底:简历值不在下拉选项里时,按字面相似度选最接近的选项(如「校级」→「校院级」)。
  // 返回 { text, fuzzy: true } 或 null;语义错配交给更上层先走 LLM,这里只兜强字面近义。
  function clickOptionFuzzy(doc, desired) {
    for (const dd of findDropdowns(doc)) {
      const options = dd.querySelectorAll(
        "[role='option'], .el-select-dropdown__item, .ant-select-item-option, .ant-cascader-menu-item, .el-cascader-node, li, .moka-select-option, [class*='option'], .list-item-container"
      );
      let best = null, bestScore = 0;
      for (const opt of options) {
        if (!isVisibleEl(opt)) continue;
        const s = charOverlapScore(optionLabel(opt), desired);
        if (s > bestScore) { bestScore = s; best = opt; }
      }
      if (best && bestScore >= FUZZY_THRESHOLD) {
        clickOption(best);
        return { text: optionLabel(best) || desired, fuzzy: true };
      }
    }
    return null;
  }
  // func 会被页面 CSP 'unsafe-eval' 拦截,files 注入豁免页面 CSP;入参经 DOM(data-zj-job/data-zj-desired/#zj-areas-json)
  // 传给主世界脚本(主世界与隔离世界共享 DOM 但 JS 全局隔离),结果经轮询 data-zj-result 读回。
  async function fillPhoenixSelectFiber(triggerEl, desired) {
    const jobId = "zj" + Math.random().toString(36).slice(2, 10);
    const doc = triggerEl.ownerDocument;
    triggerEl.setAttribute("data-zj-job", jobId);
    triggerEl.setAttribute("data-zj-desired", String(desired || ""));
    // 行政区划 JSON 一次性注入主世界可读的脚本标签(仅省/市两级,~11KB)
    if (!doc.getElementById("zj-areas-json")) {
      const tag = doc.createElement("script");
      tag.type = "application/json";
      tag.id = "zj-areas-json";
      tag.textContent = JSON.stringify(ZJ.AREAS || { prov: {}, city: {} });
      (doc.body || doc.documentElement).appendChild(tag);
    }
    let result = null;
    try {
      await chrome.runtime.sendMessage({ type: "ZJ_MAIN_FILL_FILE" });
      // 主世界脚本异步执行(含 major 树 fetch + 懒加载 DOM 轮询),轮询 data-zj-result 读回
      for (let i = 0; i < 100 && !result; i++) {
        await sleep(100);
        const raw = triggerEl.getAttribute("data-zj-result");
        if (raw) { try { result = JSON.parse(raw); } catch (e) { result = { ok: false, err: "bad-result-json" }; } }
      }
    } catch (e) {
      result = { ok: false, err: "roundtrip:" + (e && e.message ? e.message : String(e)) };
    }
    if (!result) result = { ok: false, err: "timeout" };
    if (!result.ok) console.log("[ZJ-DBG-PHOENIX]", JSON.stringify(desired).slice(0, 40), JSON.stringify(result).slice(0, 220));
    triggerEl.removeAttribute("data-zj-job");
    triggerEl.removeAttribute("data-zj-desired");
    triggerEl.removeAttribute("data-zj-result");
    return !!(result && result.ok);
  }

  // 假下拉(Element/antd/Moka/phoenix):点开下拉逐项点选;支持「省/市/区」级联值逐段匹配。
  // 返回实际选中的选项文本(或 null),供回读校验与级联联动。
  async function fillFakeSelect(triggerEl, value) {
    const doc = triggerEl.ownerDocument;
    // 北森 Phoenix 假下拉:合成事件打不开也选不中,改走主世界 fiber onChange 直写
    if (triggerEl.closest && triggerEl.closest(".phoenix-select")) {
      return (await fillPhoenixSelectFiber(triggerEl, value)) ? value : null;
    }
    const clickTarget =
      triggerEl.tagName === "INPUT" ? triggerEl
      : triggerEl.querySelector(".phoenix-select__placeHolder") ||
        (triggerEl.classList && triggerEl.classList.contains("next-select")
          ? triggerEl.querySelector("input")
          : null) ||
        triggerEl.querySelector("input, [class*='selector'], [class*='trigger'], [class*='selection']") ||
        triggerEl;
    clickTarget.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    clickTarget.click();
    const candidates = searchKeys(value);
    // 轮询等待下拉选项渲染(最多约 2s),而非固定 350ms
    let chosen = null;
    for (let i = 0; i < 10 && !chosen; i++) {
      await sleep(200);
      for (const cand of candidates) {
        chosen = clickOptionByText(doc, cand);
        if (chosen) break;
      }
    }
    // 枚举值不在选项里:先 LLM 在「当前打开的下拉」里选最合适的,再退回本地字面相似度
    if (!chosen) {
      const label = fieldCandidates(triggerEl)[0] || "";
      const opt = await pickOptionByLlm(doc, { fieldLabel: label, resumeValue: value, layer: 1 });
      if (opt) {
        clickOption(opt);
        chosen = optionLabel(opt) || value;
        FUZZY_PICKS.add(triggerEl);
      }
    }
    if (!chosen) {
      const fb = clickOptionFuzzy(doc, value);
      if (fb) { chosen = fb.text; FUZZY_PICKS.add(triggerEl); }
    }
    if (!chosen) {
      // antd/Fusion 的 combobox 输入框可键入后回车;远程搜索型(next-has-search)需键入触发异步拉取选项。
      // triggerEl 可能是 div(如 next-select),键入目标取其内嵌的非只读 input。
      const editableInput =
        triggerEl.tagName === "INPUT" && !triggerEl.readOnly
          ? triggerEl
          : triggerEl.querySelector
            ? [...triggerEl.querySelectorAll("input")].find((i) => !i.readOnly && isVisibleEl(i))
            : null;
      if (editableInput) {
        // 键入但不 blur(blur 会收起下拉,后续找不到选项);远程搜索型靠 input 事件异步拉取选项。
        // 逐候选项键入:去后缀的「杭州」能命中「中国-浙江-杭州」,完整「杭州市」反而返回空。
        editableInput.focus({ preventScroll: true });
        for (const key of candidates) {
          if (chosen) break;
          setNativeValue(editableInput, key);
          editableInput.dispatchEvent(new Event("input", { bubbles: true }));
          editableInput.dispatchEvent(new Event("change", { bubbles: true }));
          for (let i = 0; i < 5 && !chosen; i++) {
            await sleep(250);
            chosen = clickOptionByText(doc, key);
            if (!chosen) {
              for (const cand of candidates) {
                chosen = clickOptionByText(doc, cand);
                if (chosen) break;
              }
            }
          }
        }
        if (!chosen) {
          // 没点到真实选项 → 清掉刚键入的文本,避免留下「看似已填、失焦即回退」的假值
          setNativeValue(editableInput, "");
          editableInput.dispatchEvent(new Event("input", { bubbles: true }));
          editableInput.dispatchEvent(new Event("change", { bubbles: true }));
          clickTarget.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
          clickTarget.click(); // 收起下拉
        }
      } else {
        clickTarget.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
        clickTarget.click(); // 收起下拉
      }
    }
    // Fusion 下拉提交后有 ~250ms 关闭延迟(菜单仍挂载、offsetParent 非空),期间旧下拉仍会被
    // findDropdowns 看到,导致下一个字段的 clickOptionByText 点错下拉(如学校所在城市点进家庭所在城市的旧下拉)。
    // 提交成功后等菜单真正收起再返回,最多 500ms。
    if (chosen) {
      const closeStart = Date.now();
      while (Date.now() - closeStart < 500) {
        const fusionMenuOpen = findDropdowns(doc).some(
          (d) => d.classList && d.classList.contains("next-select-menu")
        );
        if (!fusionMenuOpen) break;
        await sleep(50);
      }
    }
    return chosen;
  }

  async function fillReadonlyDate(el, value) {
    const doc = el.ownerDocument;
    el.focus({ preventScroll: true });
    el.click();
    await sleep(350);
    const panels = findDropdowns(doc);
    const inner = panels
      .flatMap((p) => [...p.querySelectorAll("input:not([readonly]):not([disabled])")])
      .find((i) => isVisibleEl(i));
    if (inner) {
      writeTextInput(inner, value);
      inner.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    }
    el.blur();
    return !!inner;
  }

  // 单选组:按选项 label 文本或 value 匹配后点击(click 同时触发 React/Vue 的 change)
  function fillRadioGroup(unit, value) {
    const doc = unit.el.ownerDocument;
    const name = unit.name;
    const radios = name
      ? [...doc.querySelectorAll(`input[type="radio"][name="${CSS.escape(name)}"]`)]
      : [unit.el];
    const visible = radios.filter(isVisibleEl);
    let best = null, bestScore = 0;
    for (const r of visible) {
      const lbl = r.closest("label") || r.parentElement?.closest("label");
      const txt = optionLabel(lbl) || r.getAttribute("aria-label") || r.value || "";
      const s = Math.max(enumScore(r.value, value), enumScore(txt, value));
      if (s > bestScore) { bestScore = s; best = r; }
    }
    if (best && bestScore >= 1) {
      best.click();
      return true;
    }
    // 本地字面相似度兜底;写成功但非精确值时 writeControl 的 settle 会给「与简历值不同,请复核」
    let fb = null, fbScore = 0;
    for (const r of visible) {
      const lbl = r.closest("label") || r.parentElement?.closest("label");
      const txt = optionLabel(lbl) || r.getAttribute("aria-label") || r.value || "";
      const s = Math.max(charOverlapScore(r.value, value), charOverlapScore(txt, value));
      if (s > fbScore) { fbScore = s; fb = r; }
    }
    if (fb && fbScore >= FUZZY_THRESHOLD) {
      fb.click();
      return true;
    }
    return false;
  }

  // 北森 Phoenix 的 div 单选组(无原生 input):按 .phoenix-radio__radio-text 文本匹配后点击
  function fillPhoenixRadio(groupEl, value) {
    const radios = [...groupEl.querySelectorAll(".phoenix-radio")].filter(isVisibleEl);
    let best = null, bestScore = 0;
    for (const r of radios) {
      const txt = (r.querySelector(".phoenix-radio__radio-text")?.textContent || r.textContent || "").trim();
      const s = enumScore(txt, value);
      if (s > bestScore) { bestScore = s; best = r; }
    }
    if (!best || bestScore < 1) return false;
    best.click();
    return true;
  }

  // ================= 级联(联动) =================
  // 简历存储值用「省 / 市 / 区」平铺;逐层拆段,单层字段(如「杭州」)拆成单段。
  function cascadeSegments(value) {
    const parts = String(value || "").split(/\s*\/\s*/).map((s) => s.trim()).filter(Boolean);
    const out = [];
    const seen = new Set();
    for (const p of parts) {
      const k = ZJ.normalize(p);
      if (k && !seen.has(k)) { seen.add(k); out.push(p); }
    }
    return out;
  }

  // 当前页所有可见下拉里的可选项元素(按出现顺序),供 LLM 兜底选
  function visibleDropdownOptions(doc) {
    const out = [];
    for (const dd of findDropdowns(doc)) {
      for (const opt of dd.querySelectorAll(
        "[role='option'], .el-select-dropdown__item, .ant-select-item-option, .ant-cascader-menu-item, .el-cascader-node, li, .moka-select-option, [class*='option'], .list-item-container"
      )) {
        if (isVisibleEl(opt)) out.push(opt);
      }
    }
    return out;
  }

  // 枚举控件的可选项文本(供 AI 重新识别用)。级联/假下拉选项是懒加载的,此处返回空,由既有 LLM 兜底覆盖。
  function unitOptions(unit) {
    const el = unit.el;
    switch (unit.kind) {
      case "select":
        return [...el.options]
          .map(optionLabel)
          .filter((t) => t && !/请选择|请点击|请下拉/.test(t));
      case "radio-group": {
        const radios = unit.name
          ? [...el.ownerDocument.querySelectorAll(`input[type="radio"][name="${CSS.escape(unit.name)}"]`)]
          : [el];
        const out = [];
        for (const r of radios) {
          const lbl = r.closest("label") || r.parentElement?.closest("label");
          const t = (optionLabel(lbl) || r.getAttribute("aria-label") || r.value || "").trim();
          if (t) out.push(t);
        }
        return out;
      }
      case "phoenix-radio": {
        const texts = [...el.querySelectorAll(".phoenix-radio__radio-text")]
          .map((n) => (n.textContent || "").trim())
          .filter(Boolean);
        if (texts.length) return texts;
        return [...el.querySelectorAll(".phoenix-radio")]
          .map((n) => (n.textContent || "").trim())
          .filter(Boolean);
      }
      default:
        return [];
    }
  }

  // 打开假下拉(next-select 等)读其懒加载选项文本,读完收起;供 AI 重新识别时提供 availableOptions。
  // has-search 型(需键入才出选项)此处返回空,这类字段由 fillFakeSelect 的键入流程覆盖。
  async function readFakeSelectOptions(unit) {
    const el = unit.el;
    const doc = el.ownerDocument;
    const clickTarget = el.tagName === "INPUT" ? el : (el.querySelector("input") || el);
    clickTarget.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    clickTarget.click();
    const opts = [];
    for (let i = 0; i < 5; i++) {
      await sleep(180);
      for (const o of visibleDropdownOptions(doc)) {
        const t = optionLabel(o);
        if (t && !/请选择|请点击|请下拉/.test(t) && !opts.includes(t)) opts.push(t);
      }
      if (opts.length) break;
    }
    try { doc.body.click(); } catch { /* noop */ }
    return opts;
  }

  // 本地模糊点不到时,把当前层候选交给后端 LLM 选一个(对标 playoffer /api/ai/fill-selector)
  async function pickOptionByLlm(doc, context) {
    const opts = visibleDropdownOptions(doc);
    const candidates = opts.map(optionLabel).filter(Boolean);
    if (!candidates.length) return null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const resp = await zjApi("/api/ai/fill-selector", { method: "POST", body: { candidates, context } });
        if (resp.ok && Number.isInteger(resp.json?.index) && resp.json.index >= 0 && resp.json.index < opts.length) {
          return opts[resp.json.index] || null;
        }
      } catch (e) {}
    }
    return null;
  }

  // 级联组件(el-cascader / ant-cascader / s-cascader):逐层打开→选→等下一列渲染。
  async function fillCascader(el, value) {
    const segments = cascadeSegments(value);
    if (!segments.length) return false;
    const doc = el.ownerDocument;
    const input = el.querySelector("input") || el;
    const label = fieldCandidates(el)[0] || "";
    input.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    input.click();
    let filled = 0;
    for (let i = 0; i < segments.length; i++) {
      let ok = false;
      for (let t = 0; t < 8 && !ok; t++) {
        if (t > 0) await sleep(160);
        const local = clickOptionByText(doc, segments[i]);
        if (local) { ok = true; break; }
        // 本地点不到 → LLM 在「当前这一层」的可见选项里选
        const opt = await pickOptionByLlm(doc, {
          fieldLabel: label,
          resumeValue: value,
          selectedPath: segments.slice(0, i).join(" / "),
          layer: i + 1,
        });
        if (opt) { clickOption(opt); ok = true; break; }
      }
      if (!ok) break;
      filled = i + 1;
      await sleep(120); // 等下一列选项渲染
    }
    // 收起级联面板
    try { doc.body.click(); } catch { /* noop */ }
    // 级联可能 2/3/4 级,简历值更深时填满实际层级即为成功;返回实际写入的值(空=未写入)
    const actual = (input.value || "").trim();
    return actual || null;
  }

  // 填充原生 select;支持「省/市/区」级联值逐段匹配。返回实际选中的选项文本(或 null)。
  function fillSelect(el, value) {
    const candidates = searchKeys(value);
    for (const v of candidates) {
      const desired = ZJ.normalize(v);
      let best = null, bestScore = -1;
      // 1) value 精确/同义词匹配(处理 option value 是中文或英文 code 的情况)。
      //    只收精确/同义词(>=3.5):纯数字下标 value(如 "1")与期望值做前缀匹配会误判(如 "18k".startsWith("1")),
      //    故前缀/包含匹配一律放到下面第 2 步的「文本(label)」上做。
      for (const o of [...el.options]) {
        const s = enumScore(o.value, desired);
        if (s >= 3.5 && s > bestScore) { bestScore = s; best = o; }
      }
      // 2) 文本匹配(取最高分而非第一个,避免误选「硕士」为「硕士研究生及以上」)
      for (const o of [...el.options]) {
        const s = enumScore(optionLabel(o), desired);
        if (s > bestScore) { bestScore = s; best = o; }
      }
      if (best && bestScore >= 1) {
        setNativeValue(el, best.value);
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
        return optionLabel(best) || best.value;
      }
    }
    // 本地字面相似度兜底(如「校级」→「校院级」);写成功的在结果里标记「请复核」
    let fb = null, fbScore = 0;
    for (const o of [...el.options]) {
      const s = charOverlapScore(optionLabel(o), value);
      if (s > fbScore) { fbScore = s; fb = o; }
    }
    if (fb && fbScore >= FUZZY_THRESHOLD) {
      setNativeValue(el, fb.value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      FUZZY_PICKS.add(el);
      return optionLabel(fb) || fb.value;
    }
    return null;
  }

  // 单个下拉/级联按「一段值」填写(供联动逐级与级联补填复用)
  async function fillUnitSelect(unit, value) {
    if (unit.kind === "select") return fillSelect(unit.el, value);
    if (unit.kind === "cascader") return fillCascader(unit.el, value);
    return fillFakeSelect(unit.el, value);
  }

  // 联动选择器按段填写:选项异步加载时最多重试 tries 次
  async function fillUnitSelectWithRetry(unit, value, tries = 6) {
    for (let t = 0; t < tries; t++) {
      if (t > 0) await sleep(180);
      const chosen = await fillUnitSelect(unit, value);
      if (chosen) return chosen;
    }
    return null;
  }

  // 联动选择器分组:同一 label 的连续选择器归为一组(如「籍贯」的省/市/区三级)
  function buildCascadeGroups(units, ordinals) {
    const groups = [];
    let cur = null;
    for (const unit of units) {
      if (unit.kind !== "select" && unit.kind !== "fake-select" && unit.kind !== "cascader") {
        cur = null;
        continue;
      }
      const label = fieldCandidates(unit.el)[0] || "";
      const ord = ordinals.get(unit.el) || 0;
      if (cur && cur.label === label && cur.ord === ord) {
        cur.units.push(unit);
      } else {
        cur = { label, ord, units: [unit] };
        groups.push(cur);
      }
    }
    return groups.filter((g) => g.label && g.units.length >= 2);
  }

  function isDisabled(unit) {
    const el = unit.el;
    if (el.disabled) return true;
    if (el.closest("[aria-disabled='true'], .is-disabled, [class*='disabled']")) return true;
    return false;
  }

  function highlight(el) {
    if (!el) return;
    try { el.scrollIntoView({ block: "center", behavior: "smooth" }); } catch { /* 忽略滚动失败 */ }
    const prev = el.getAttribute("style") || "";
    el.style.outline = "2px solid #16a34a";
    el.style.outlineOffset = "2px";
    setTimeout(() => {
      el.setAttribute("style", prev);
    }, 2500);
  }

  // 回读任意控件当前值(校验用),不依赖 unit.kind
  function elValueText(el) {
    if (!el) return "";
    if (el.tagName === "SELECT") return el.selectedOptions?.[0]?.textContent || el.value || "";
    if (el.matches && el.matches("input,textarea")) return el.value || "";
    const inner = el.querySelector && el.querySelector("input,textarea,select");
    if (inner) {
      if (inner.tagName === "SELECT") return inner.selectedOptions?.[0]?.textContent || inner.value || "";
      return inner.value || "";
    }
    return (el.textContent || "").trim();
  }

  // 写一个字段,结果进 results/skipped;回读校验失败进入 failed(可重试)
  async function writeControl(unit, value, path, results, skipped, extra = {}, failed = []) {
    const label = fieldCandidates(unit.el)[0] || "";
    if (isDisabled(unit)) {
      skipped.push({ label, reason: "禁用", el: unit.el });
      return;
    }
    // 写入后回读:一致进 results;不一致但控件已有内容,降级为「已填,待复核」;
    // 完全没写进去才进 failed,让用户可以重试
    const settle = async (expected, note) => {
      if (await waitWritten(unit, expected)) {
        highlight(unit.el);
        results.push({ label, path, value: String(expected), confidence: extra.confidence, source: extra.source, el: unit.el, ...(note ? { note } : {}) });
        return true;
      }
      const current = unitValueText(unit);
      if (current) {
        highlight(unit.el);
        results.push({
          label, path, value: String(current), confidence: extra.confidence, source: extra.source, el: unit.el,
          note: note || "与简历值不同,请复核",
        });
        return true;
      }
      failed.push({ label, reason: "写入未生效", retry: { unit, value, path, confidence: extra.confidence } });
      return false;
    };
    switch (unit.kind) {
      case "input":
      case "textarea": {
        const v = /(startDate|endDate|birthDate|validFrom|validTo|\.date\b)/.test(path) ? dateValueFor(path, value, unit.el) : value;
        writeTextInput(unit.el, v);
        if (!(await waitWritten(unit, v))) writeTextInputHard(unit.el, v);
        await settle(v);
        break;
      }
      case "select": {
        const chosen = fillSelect(unit.el, value);
        if (!chosen) {
          skipped.push({ label, reason: `未找到选项「${value}」`, retry: { unit, value, path, confidence: extra.confidence }, el: unit.el });
          return;
        }
        await settle(chosen, FUZZY_PICKS.has(unit.el) ? "已按最接近选项选择,请复核" : undefined);
        break;
      }
      case "fake-select": {
        const chosen = await fillFakeSelect(unit.el, value);
        if (!chosen) {
          skipped.push({ label, reason: `下拉未找到「${value}」`, retry: { unit, value, path, confidence: extra.confidence }, el: unit.el });
          return;
        }
        await settle(chosen, FUZZY_PICKS.has(unit.el) ? "已按最接近选项选择,请复核" : undefined);
        break;
      }
      case "cascader": {
        const actual = await fillCascader(unit.el, value);
        if (!actual) {
          skipped.push({ label, reason: `级联未选中「${value}」`, retry: { unit, value, path, confidence: extra.confidence }, el: unit.el });
          return;
        }
        await settle(actual);
        break;
      }
      case "readonly-date": {
        const v = ZJ.formatDate(value, "date");
        const ok = await fillReadonlyDate(unit.el, v);
        if (!ok) {
          skipped.push({ label, reason: "日期面板未找到可输入框", el: unit.el });
          return;
        }
        await settle(v);
        break;
      }
      case "radio-group": {
        if (!fillRadioGroup(unit, value)) {
          skipped.push({ label, reason: `未找到选项「${value}」`, el: unit.el });
          return;
        }
        await settle(value);
        break;
      }
      case "phoenix-radio": {
        if (!fillPhoenixRadio(unit.el, value)) {
          skipped.push({ label, reason: `未找到选项「${value}」`, el: unit.el });
          return;
        }
        await settle(value);
        break;
      }
      case "checkbox": {
        // 常规路径不会命中 checkbox;仅同意条款类勾选
        if (unit.el.checked) return;
        unit.el.click();
        highlight(unit.el);
        results.push({ label: label || "同意条款", path: "consent", value: "已勾选", confidence: "high", el: unit.el });
        break;
      }
      case "file": {
        skipped.push({ label, reason: "文件上传,请手动上传", el: unit.el });
        break;
      }
      case "readonly-skip": {
        skipped.push({ label, reason: "只读字段", el: unit.el });
        break;
      }
    }
  }

  // ================= 开放题 =================
  async function fillOpenQuestion(unit, state, results, skipped) {
    const question = fieldCandidates(unit.el)[0] || "开放题";
    let text = "";
    let source = "";
    if (state.token) {
      try {
        const resp = await zjApi("/api/assist", { method: "POST", body: { question } });
        if (resp.ok && resp.json?.text) {
          text = resp.json.text;
          source = "AI 辅助";
        }
      } catch {
        /* 网络失败走本地模板 */
      }
    }
    if (!text) {
      text = ZJ.localAssistAnswer(question, state.resume);
      source = "本地模板";
    }
    await writeControl(unit, text, "assist", results, skipped, { confidence: "assist", source });
    // writeControl 的 results 记录 value 是原始 text,这里补一个开放题标识
    const last = results[results.length - 1];
    if (last) {
      last.kind = "assist";
      last.question = question;
    }
  }

  // ================= 主流程 =================
  // 面板收起不中断填充:填充中用户关闭面板后,完成时不再自动弹出,结果保留在面板 body 里
  let fillRunning = false;
  let userClosed = false;

  async function runFill(opts = {}) {
    const ui = ensureUI();
    const state = await zjGetState();
    if (!state.resume) {
      ui.showLoginHint();
      zjTrack("fill_fail", { reason: "no-resume" });
      return { ok: false, reason: "no-resume" };
    }
    if (state.fillEnabled === false) {
      ui.showDisabledHint();
      zjTrack("fill_fail", { reason: "disabled" });
      return { ok: false, reason: "disabled" };
    }
    const proActive =
      state.proType === "lifetime" ||
      (state.proType === "month" &&
        state.proExpiresAt &&
        Date.parse(state.proExpiresAt) > Date.now());
    // 加载示例简历(样本简历)可免 PRO 体验填充;用自己编辑的简历才需要会员
    const sampleMode = state.resumeSample === true;
    if (!proActive && !sampleMode) {
      ui.showProHint();
      zjTrack("fill_fail", { reason: "pro-required" });
      return { ok: false, reason: "pro-required" };
    }
    fillRunning = true;
    const fillStartMs = Date.now();
    userClosed = false;
    const results = [];
    const skipped = [];
    const unmatched = [];
    const failed = [];
    const redirectedEls = new Set(); // +86 前缀后已代填的号码输入框,避免重复处理
    // 面板「仅填充空白」按钮显式传 true,「一键填充」传 false;
    // popup/右键菜单不带参数,走 storage 默认(undefined → 仅填充空白)
    const onlyEmpty = opts.onlyEmpty != null ? opts.onlyEmpty : state.fillOnlyEmpty !== false;
    let matchedTotal = 0;
    const allUnits = collectControls();
    const units = allUnits;
    const ordinals = buildOrdinalMap(allUnits);
    ui.showFilling({ total: units.length });
    zjTrack("fill_start", { onlyEmpty, controls: units.length });

    // 把最近一条成功结果画到实时进度面板
    const progressSince = (before) => {
      if (results.length > before) {
        const last = results[results.length - 1];
        ui.addProgress({ label: last.label, value: last.value, status: "done" });
      }
    };

    // 联动选择器逐级填写:同一 label 的连续多下拉(省/市/区),按简历值拆段一级一级选,
    // 不整段硬匹配(对标站做法)。整组成功只记一条结果,进度面板里逐段展示。
    const cascadeGroups = buildCascadeGroups(units, ordinals);
    const cascadeEls = new Set();
    for (const g of cascadeGroups) {
      const first = g.units[0];
      const m = matchFieldWithSection(fieldCandidates(first.el), first, g.ord);
      if (!m) continue;
      const value = valueFor(m.path, state.resume);
      if (value == null || value === "" || (Array.isArray(value) && value.length === 0)) continue;
      const segs = cascadeSegments(value);
      if (segs.length < 2) continue;
      // 表单级数可能 2/3/4 级:按表单实际深度填,简历缺的更深级留空(用户指定动态判断)
      const depth = Math.min(segs.length, g.units.length);
      for (const u of g.units) cascadeEls.add(u.el);
      let doneSegs = 0;
      for (let i = 0; i < depth; i++) {
        const chosen = await fillUnitSelectWithRetry(g.units[i], segs[i]);
        const written = chosen && (await waitWritten(g.units[i], chosen));
        if (written || (chosen && unitValueText(g.units[i]))) {
          highlight(g.units[i].el);
          doneSegs = i + 1;
          ui.addProgress({ label: g.label, value: segs.slice(0, i + 1).join(" / "), status: "done" });
        } else {
          skipped.push({ label: `${g.label} · 第${i + 1}级`, reason: `未找到选项「${segs[i]}」`, retry: { unit: g.units[i], value: segs[i], path: m.path, confidence: m.confidence }, el: g.units[i].el });
          break;
        }
        await sleep(120);
      }
      if (doneSegs) {
        matchedTotal++;
        results.push({ label: g.label, path: m.path, value: segs.slice(0, doneSegs).join(" / "), confidence: m.confidence, source: "级联逐级", el: g.units[0].el });
      }
    }

    for (const unit of units) {
      if (redirectedEls.has(unit.el) || cascadeEls.has(unit.el)) continue;
      const cands = fieldCandidates(unit.el);
      const ordinal = ordinals.get(unit.el) || 0;
      const m = matchFieldWithSection(cands, unit, ordinal);
      // 长篇文本框(开放题)只有精确命中别名才按简历字段填;中置信度的「包含」命中一律让位给开放题生成,
      // 否则「请介绍你自己,以及你为什么选择我们公司?」会被别名「公司」抢走,填进公司名
      const usableMatch = m && (!isOpenQuestion(unit) || m.confidence === "high") ? m : null;
      // 精确命中别名的字段优先于屏蔽表:紧急联系人等数据来自用户自己简历的 extra;
      // 包含命中(如「推荐人姓名」包含「姓名」)仍受屏蔽表约束,绝不拿本人数据填他人信息
      const exactHit = m && m.confidence === "high";
      if (isBlocked(cands) && !exactHit) {
        skipped.push({ label: cands[0] || "(未命名)", reason: "他人信息字段,已跳过", el: unit.el });
        continue;
      }
      if (isCaptchaField(cands, unit)) {
        skipped.push({ label: cands[0] || "验证码", reason: "验证码需手动输入", el: unit.el });
        continue;
      }
      if (unit.kind === "file") {
        skipped.push({ label: cands[0] || "附件", reason: "文件上传,请手动上传", el: unit.el });
        continue;
      }
      // 仅填充空白:目标字段已有非空值(用户官网已填)则跳过,不覆盖;
      // 若简历里有可替换值,记录 unit/value/path,结果面板给「替换」按钮做单字段覆盖
      if (onlyEmpty && unitHasValue(unit)) {
        const phonePrefix = usableMatch && /\.phone$/.test(usableMatch.path) && isPhonePrefixControl(unit);
        const val = usableMatch && !phonePrefix ? valueFor(usableMatch.path, state.resume) : null;
        const canReplace = val != null && val !== "" && !(Array.isArray(val) && val.length === 0);
        skipped.push({
          label: cands[0] || "(未命名)",
          reason: "已有内容,未覆盖(仅填充空白)",
          el: unit.el,
          ...(canReplace ? { unit, value: val, path: usableMatch.path, confidence: usableMatch.confidence, replaceable: true } : {}),
        });
        continue;
      }
      if (usableMatch) {
        matchedTotal++;
        const value = valueFor(usableMatch.path, state.resume);
        if (value == null || value === "" || (Array.isArray(value) && value.length === 0)) {
          // 开放题 textarea 被宽松(包含)匹配到简历里没数据的字段(如「公司」→work[0].company、
          // 「职业规划」→extra.personal.careerPlan)时,不要当普通字段跳过,改走 /api/assist 生成辅助文本
          if (isOpenQuestion(unit)) {
            const before = results.length;
            await fillOpenQuestion(unit, state, results, skipped);
            progressSince(before);
            continue;
          }
          // 枚举/单选字段不能空着:简历里没数据时,从表单真实选项挑一个最契合的默认项填上(文本字段仍可留空跳过)
          if (isEnumKind(unit.kind) && (await fillDefaultForEnum(ui, unit, cands[0] || usableMatch.path, usableMatch.path, results))) {
            continue;
          }
          skipped.push({
            label: cands[0] || usableMatch.path,
            reason: ordinal > 0 ? `简历中无第 ${ordinal + 1} 条记录` : "简历中无此数据",
            el: unit.el,
          });
          continue;
        }
        // +86 适配:控件本身是手机号前缀位时不覆盖 +86,把号码填进它后面的号码输入框
        if (/\.phone$/.test(usableMatch.path) && isPhonePrefixControl(unit)) {
          const next = nextNumberInputAfter(unit.el);
          if (next) {
            skipped.push({ label: cands[0] || "手机号", reason: "已保留 +86 前缀,号码填入其后输入框", el: unit.el });
            writeTextInput(next, String(value));
            highlight(next);
            results.push({ label: "手机号", path: usableMatch.path, value: String(value), confidence: usableMatch.confidence, el: next });
            redirectedEls.add(next);
            ui.addProgress({ label: "手机号", value: String(value), status: "done" });
            continue;
          }
        }
        const before = results.length;
        await writeControl(unit, value, usableMatch.path, results, skipped, { confidence: usableMatch.confidence }, failed);
        // 简历值在枚举选项里找不到(如「校级」不在国家级/省级/其他里):枚举不能空着,挑最接近项并标待复核
        if (results.length === before && isEnumKind(unit.kind) && !unitValueText(unit)) {
          const okDefault = await fillDefaultForEnum(ui, unit, cands[0] || usableMatch.path, usableMatch.path, results, String(value));
          if (okDefault) {
            const sIdx = skipped.findIndex((s) => s.el === unit.el);
            if (sIdx >= 0) skipped.splice(sIdx, 1);
          } else {
            progressSince(before);
          }
        } else {
          progressSince(before);
        }
      } else if (unit.kind === "checkbox" && isConsentCheckbox(cands)) {
        const before = results.length;
        await writeControl(unit, "✓", "consent", results, skipped, { confidence: "high" }, failed);
        progressSince(before);
      } else if (isOpenQuestion(unit)) {
        const before = results.length;
        await fillOpenQuestion(unit, state, results, skipped);
        progressSince(before);
      } else if (cands.length) {
        unmatched.push({ label: cands[0], unit, kind: unit.kind });
      }
    }

    // 级联下拉补填:上级字段(省/学校)填完后,下级(市/专业)选项异步刷新,
    // 最多 3 轮、每轮间隔 500ms,覆盖省→市→区等多级联动
    let remaining = skipped.filter((s) => s.retry);
    for (let round = 0; round < 3 && remaining.length; round++) {
      await sleep(500);
      const still = [];
      for (const s of remaining) {
        const { unit, value, path, confidence } = s.retry;
        let chosen = null;
        if (unit.kind === "select") {
          chosen = fillSelect(unit.el, value);
        } else if (unit.kind === "cascader") {
          chosen = (await fillCascader(unit.el, value)) ? value : null;
        } else {
          chosen = await fillFakeSelect(unit.el, value);
        }
        const written = chosen && (await waitWritten(unit, chosen));
        if (chosen && (written || unitValueText(unit))) {
          skipped.splice(skipped.indexOf(s), 1);
          highlight(unit.el);
          results.push({ label: s.label, path, value: unitValueText(unit) || chosen, confidence, el: unit.el, ...(FUZZY_PICKS.has(unit.el) ? { note: "已按最接近选项选择,请复核" } : {}) });
        } else {
          still.push(s);
        }
      }
      remaining = still;
    }

    // ===== AI 重新识别:首轮没命中 label、或「枚举无匹配选项」的字段,交给后端 LLM 在简历里定位值再回填 =====
    // 顺序:先把候选收集齐(去重),再逐个请求后端;LLM 只返回「简历路径/选项下标」,值由服务端从库里解析,绝不编造。
    const repassCandidates = [];
    const repassSeen = new Set();
    const pushRepass = (item) => {
      if (!item || !item.unit || repassSeen.has(item.unit.el)) return;
      if (isDisabled(item.unit)) return;
      if (onlyEmpty && unitHasValue(item.unit)) return;
      // 首轮已按同一简历值试过且失败、且选项是懒加载(假下拉/级联)的字段,AI 轮拿不到新选项也拿不到新值,跳过避免空转
      if (item.fromRetry && (item.unit.kind === "fake-select" || item.unit.kind === "cascader")) return;
      repassSeen.add(item.unit.el);
      repassCandidates.push({
        label: item.label,
        unit: item.unit,
        kind: item.unit.kind,
        options: unitOptions(item.unit),
      });
    };
    for (const s of skipped) if (s.retry) pushRepass({ label: s.label, unit: s.retry.unit, fromRetry: true });
    for (const u of unmatched) pushRepass(u);
    const repassWrote = new Set();
    // 一次填表最多交给 AI 30 个字段;分批发送(每批 ≤6 个,其中带选项的 ≤3 个),
    // 比逐字段请求省掉重复发送整份简历的开销,同时控制单批的判断数量以保准确率。
    const MAX_AI_FIELDS = 30;
    const AI_BATCH_SIZE = 6;
    const AI_BATCH_MAX_ENUM = 3;
    const aiTargets = repassCandidates.slice(0, MAX_AI_FIELDS);
    if (aiTargets.length) ui.setStage(1);

    // 把一条 AI 命中写进表单(单字段与批量共用),返回是否写入成功
    const applyAiHit = async (c, value, path) => {
      let chosen = null;
      try {
        if (c.kind === "select") chosen = fillSelect(c.unit.el, value);
        else if (c.kind === "radio-group") chosen = fillRadioGroup(c.unit, value) ? value : null;
        else if (c.kind === "phoenix-radio") chosen = fillPhoenixRadio(c.unit.el, value) ? value : null;
        else if (c.kind === "cascader") chosen = (await fillCascader(c.unit.el, value)) ? value : null;
        else if (c.kind === "fake-select") chosen = await fillFakeSelect(c.unit.el, value);
        else if (c.kind === "input" || c.kind === "textarea") {
          writeTextInput(c.unit.el, value);
          chosen = value;
        }
      } catch {
        chosen = null;
      }
      if (chosen && (await waitWritten(c.unit, chosen))) {
        const sIdx = skipped.findIndex((s) => s.retry && s.retry.unit === c.unit);
        if (sIdx >= 0) skipped.splice(sIdx, 1);
        repassWrote.add(c.unit.el);
        highlight(c.unit.el);
        results.push({ label: c.label, path: path || "ai", value: chosen, confidence: "assist", source: "AI 重新识别", el: c.unit.el, ...(FUZZY_PICKS.has(c.unit.el) ? { note: "已按最接近选项选择,请复核" } : {}) });
        ui.addProgress({ label: c.label, value: chosen, status: "done" });
        matchedTotal++;
        return true;
      }
      if (unitValueText(c.unit)) {
        const cur = unitValueText(c.unit);
        const sIdx = skipped.findIndex((s) => s.retry && s.retry.unit === c.unit);
        if (sIdx >= 0) skipped.splice(sIdx, 1);
        repassWrote.add(c.unit.el);
        highlight(c.unit.el);
        results.push({ label: c.label, path: path || "ai", value: cur, confidence: "assist", source: "AI 重新识别", note: "与简历值不同,请复核", el: c.unit.el });
        ui.addProgress({ label: c.label, value: cur, status: "done" });
        matchedTotal++;
        return true;
      }
      return false;
    };

    // 逐字段兜底(批量整组失败时用);返回额度类错误信息,空串表示非额度错误
    const aiFillOne = async (c) => {
      let resp;
      try {
        resp = await zjApi("/api/ai/fill-field", {
          method: "POST",
          body: { fieldLabel: c.label, kind: c.kind, availableOptions: c.options },
        });
      } catch (e) {
        const msg = String(e?.message || "");
        return /额度|频繁/.test(msg) ? msg : "";
      }
      if (resp?.ok && resp.json?.value) {
        await applyAiHit(c, String(resp.json.value), resp.json.path);
      }
      await sleep(80);
      return "";
    };

    // 分组:每批最多 6 个字段,其中带选项(下拉/单选/级联)的最多 3 个
    const groupRepass = (list) => {
      const groups = [];
      let cur = [];
      let curEnum = 0;
      for (const c of list) {
        const hasOpts = isEnumKind(c.kind) || (Array.isArray(c.options) && c.options.length > 0);
        if (cur.length >= AI_BATCH_SIZE || (hasOpts && curEnum >= AI_BATCH_MAX_ENUM)) {
          groups.push(cur);
          cur = [];
          curEnum = 0;
        }
        cur.push(c);
        if (hasOpts) curEnum++;
      }
      if (cur.length) groups.push(cur);
      return groups;
    };

    // 假下拉选项是懒加载的:先打开读一次真实选项,LLM 才能给出正确下标
    for (const c of aiTargets) {
      if (c.kind === "fake-select" && !c.options.length) {
        try {
          c.options = await readFakeSelectOptions(c.unit);
        } catch {
          /* 读不到就按无选项发给模型 */
        }
      }
    }

    // 各组并行发出(服务端有并发闸门兜底),写表单时再按顺序逐个应用
    const batches = groupRepass(aiTargets);
    const batchOutcomes = await Promise.all(
      batches.map(async (group, gi) => {
        const fields = group.map((c, i) => ({
          id: `g${gi}f${i}`,
          fieldLabel: c.label,
          kind: c.kind,
          availableOptions: c.options,
        }));
        try {
          const resp = await zjApi("/api/ai/fill-fields", { method: "POST", body: { fields } });
          if (!resp?.ok) return { group, gi, ok: false };
          const map = new Map();
          for (const r of resp.json?.results || []) if (r?.id) map.set(String(r.id), r);
          return { group, gi, ok: true, map };
        } catch (e) {
          const msg = String(e?.message || "");
          if (/额度|频繁/.test(msg)) return { group, gi, ok: false, quota: msg };
          // 服务端繁忙:不要再拆成 6 个逐字段请求继续压它
          if (/繁忙/.test(msg)) return { group, gi, ok: false, busy: msg };
          return { group, gi, ok: false };
        }
      })
    );

    let quotaError = "";
    for (const out of batchOutcomes) {
      if (out.quota) {
        quotaError = out.quota;
        continue;
      }
      if (out.busy) continue;
      // 整批请求失败:退回逐字段,别让一次失败带走这一批里的所有字段
      if (!out.ok) {
        for (const c of out.group) {
          const q = await aiFillOne(c);
          if (q) {
            quotaError = q;
            break;
          }
        }
        if (quotaError) break;
        continue;
      }
      for (let i = 0; i < out.group.length; i++) {
        const c = out.group[i];
        const hit = out.map.get(`g${out.gi}f${i}`);
        if (!hit?.value) continue;
        await applyAiHit(c, String(hit.value), hit.path);
      }
    }
    if (quotaError) {
      ui.addProgress({ label: "AI 识别", value: quotaError.replace(/\(.*\)$/, ""), status: "skip" });
    }
    // 已在 AI 轮写成功的字段,从「未识别」里移除
    for (let i = unmatched.length - 1; i >= 0; i--) {
      if (unmatched[i]?.unit && repassWrote.has(unmatched[i].unit.el)) unmatched.splice(i, 1);
    }

    // 重试多轮仍未填上的枚举(懒加载选项里也没有简历值):最后再从真实选项兜底,保证不空着
    for (const s of skipped.slice()) {
      if (!s.retry || !isEnumKind(s.retry.unit.kind)) continue;
      const u = s.retry.unit;
      if (onlyEmpty && unitHasValue(u)) continue;
      if (isDisabled(u)) continue;
      if (await fillDefaultForEnum(ui, u, s.label, s.retry.path || "default", results, String(s.retry.value ?? ""))) {
        const idx = skipped.indexOf(s);
        if (idx >= 0) skipped.splice(idx, 1);
      }
    }

    // 枚举字段即使 AI 也定位不到值,仍不能空着:从真实选项挑默认项兜底
    for (const u of unmatched.slice()) {
      if (!isEnumKind(u.kind)) continue;
      if (onlyEmpty && unitHasValue(u.unit)) continue;
      if (isDisabled(u.unit)) continue;
      if (await fillDefaultForEnum(ui, u.unit, u.label, "default", results)) {
        const idx = unmatched.indexOf(u);
        if (idx >= 0) unmatched.splice(idx, 1);
      }
    }

    ui.setStage(2);
    let readbackVerified = 0;
    for (const r of results) if (!r.el || elValueText(r.el)) readbackVerified++;
    ui.setReadback(readbackVerified, results.length);
    await sleep(250);

    ui.showResults({ results, skipped, unmatched, failed, system: detectSystem(), total: matchedTotal });
    fillRunning = false;
    zjTrack("fill_success", {
      filled: results.length,
      skipped: skipped.length,
      unmatched: unmatched.length,
      failed: failed.length,
      durationMs: Date.now() - fillStartMs,
    });
    return { ok: true, filled: results.length, skipped: skipped.length, failed: failed.length };
  }

  // ================= Shadow DOM UI =================
  function ensureUI() {
    if (window.__ZJ_UI__) return window.__ZJ_UI__;
    const host = document.createElement("div");
    host.id = "zj-ext-host";
    host.style.cssText = "all:initial; position:fixed; right:20px; bottom:20px; z-index:2147483647;";
    const root = host.attachShadow({ mode: "open" });
    root.innerHTML = `
      <style>
        :host { all: initial; }
        * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif; }
        .zj-fab {
          height: 40px; padding: 0 14px 0 10px; border-radius: 999px; border: 2px solid rgba(255,255,255,.92);
          background: linear-gradient(135deg, #ff9a4d, #f2622a); color: #fff; cursor: pointer;
          display: flex; align-items: center; gap: 7px; margin-left: auto;
          box-shadow: 0 6px 24px rgba(242, 98, 42, .45);
          transition: transform .14s ease, box-shadow .14s ease;
        }
        .zj-fab:hover { transform: translateY(-2px); box-shadow: 0 10px 28px rgba(242, 98, 42, .5); }
        .zj-fab.dragging { transform: none; transition: none; }
        .zj-fab .zj-fab-bolt { flex-shrink: 0; }
        .zj-fab .zj-fab-text {
          font-size: 13px; font-weight: 700; line-height: 1; letter-spacing: .5px; white-space: nowrap;
        }
        .zj-panel {
          position: absolute; right: 0; bottom: 68px; width: min(336px, calc(100vw - 24px));
          max-height: min(540px, calc(100vh - 110px));
          display: flex; flex-direction: column; background: #fffdfa; border-radius: 16px;
          box-shadow: 0 16px 48px rgba(15, 23, 42, .22); overflow: hidden; color: #1c2430;
        }
        /* display:flex 会覆盖 UA 对 hidden 属性的 display:none,须显式恢复,否则面板关不掉 */
        .zj-panel[hidden] { display: none; }
        /* 悬浮按钮拖到视口上半部时,面板改为向下展开 */
        .zj-panel.zj-down { bottom: auto; top: 68px; }
        .zj-head {
          display: flex; align-items: center; gap: 10px; padding: 12px 14px;
          background: linear-gradient(135deg, #ff9a4d, #f2622a); color: #fff;
        }
        .zj-head-logo {
          width: 30px; height: 30px; flex-shrink: 0; border-radius: 50%; background: #fff;
          color: #f2622a; font-family: Georgia, "Songti SC", serif; font-size: 15px; font-weight: 700;
          display: grid; place-items: center;
        }
        .zj-head-text { min-width: 0; display: flex; flex-direction: column; gap: 1px; }
        .zj-head-text b { font-size: 14px; color: #fff; }
        .zj-head-sub {
          font-size: 11px; color: rgba(255,255,255,.85); max-width: 200px;
          overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
        }
        .zj-close {
          margin-left: auto; width: 28px; height: 28px; flex-shrink: 0; display: grid; place-items: center;
          border: none; border-radius: 50%; background: rgba(255,255,255,.16); color: #fff; cursor: pointer;
        }
        .zj-close:hover { background: rgba(255,255,255,.28); }
        .zj-body { padding: 14px; overflow-y: auto; flex: 1; }
        .zj-resume-head {
          display: flex; align-items: center; gap: 10px; padding: 10px 14px;
          border-bottom: 1px solid #f0e7da; background: #fffdfa;
        }
        .zj-resume-head[hidden] { display: none; }
        .zj-rh-avatar {
          width: 34px; height: 34px; flex-shrink: 0; border-radius: 50%;
          background: linear-gradient(135deg, #ff9a4d, #f2622a); color: #fff;
          display: grid; place-items: center; font-family: Georgia, "Songti SC", serif;
          font-size: 15px; font-weight: 700;
        }
        .zj-rh-text { min-width: 0; display: flex; flex-direction: column; gap: 1px; }
        .zj-rh-name { font-size: 13.5px; font-weight: 700; color: #1c2430; }
        .zj-rh-school { font-size: 11.5px; color: #64748b; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .zj-rh-email { font-size: 11px; color: #8a94a3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .zj-hero { margin-bottom: 12px; }
        .zj-hero b { display: block; font-size: 15px; color: #1c2430; margin-bottom: 3px; }
        .zj-hero p { font-size: 12px; line-height: 1.6; color: #64748b; }
        /* 主操作:一键填写 / 仅填充空白 / 选区填写 */
        .zj-action {
          display: flex; align-items: center; gap: 10px; width: 100%; margin-bottom: 8px;
          border: none; border-radius: 11px; padding: 10px 12px; text-align: left;
          font-size: 14px; font-weight: 600; cursor: pointer;
        }
        .zj-action .zj-ico {
          width: 26px; height: 26px; flex-shrink: 0; border-radius: 8px; display: grid; place-items: center;
        }
        .zj-action .zj-act-text { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
        .zj-action small { font-size: 11px; font-weight: 400; opacity: .78; }
        .zj-action.primary {
          background: linear-gradient(135deg, #ff9a4d, #f2622a); color: #fff;
          box-shadow: 0 4px 14px rgba(242, 98, 42, .28);
        }
        .zj-action.primary .zj-ico { background: rgba(255,255,255,.22); }
        .zj-action.soft { background: #fff5ec; color: #b4451c; border: 1px solid #ffd9bd; }
        .zj-action.soft .zj-ico { background: #ffe6d2; }
        .zj-action:disabled { opacity: .6; cursor: default; box-shadow: none; }
        .zj-tools { display: flex; justify-content: space-between; gap: 8px; padding-top: 2px; }
        .zj-tools button {
          background: none; border: none; padding: 6px 4px; cursor: pointer;
          font-size: 12px; color: #64748b;
        }
        .zj-tools button:hover { color: #f2622a; }
        .zj-hint { font-size: 12.5px; color: #64748b; line-height: 1.65; margin-bottom: 10px; }
        /* 结果概览 */
        .zj-stats { display: flex; gap: 6px; margin: 2px 0 10px; }
        .zj-stat {
          flex: 1; text-align: center; padding: 7px 0; border-radius: 10px;
          background: #faf7f2; border: 1px solid #f0e7da;
        }
        .zj-stat b { display: block; font-size: 16px; }
        .zj-stat span { font-size: 10.5px; color: #8a94a3; }
        .zj-stat.ok b { color: #15803d; }
        .zj-stat.skip b { color: #b45309; }
        .zj-stat.fail b { color: #b91c1c; }
        .zj-sec { margin-top: 12px; }
        .zj-sec-title { font-size: 11.5px; color: #8a94a3; margin-bottom: 6px; }
        .zj-row {
          display: flex; align-items: center; gap: 6px; font-size: 12.5px; padding: 5px 8px;
          border-radius: 8px; background: #faf7f2; margin-bottom: 4px; word-break: break-all;
        }
        .zj-row.zj-done::before { content: "✓ "; color: #15803d; font-weight: 700; flex-shrink: 0; }
        .zj-row .zj-label { color: #374151; flex-shrink: 0; max-width: 40%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .zj-row .zj-value { color: #6b7280; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .zj-row .zj-note { flex-shrink: 0; font-size: 10.5px; color: #b45309; }
        .zj-badge { flex-shrink: 0; font-size: 10.5px; border-radius: 999px; padding: 1px 7px; }
        .zj-badge.high { background: #e6f4ec; color: #15803d; }
        .zj-badge.medium { background: #fdf0dc; color: #b45309; }
        .zj-badge.assist { background: #f1eafb; color: #6d28d9; }
        .zj-badge.skip { background: #fdeaea; color: #b91c1c; }
        .zj-row.zj-skip { background: #fdf6ec; border-left: 3px solid #f59e0b; }
        .zj-row.zj-fail { background: #fef2f2; border-left: 3px solid #ef4444; }
        /* 实时填充进度 */
        .zj-progress-list { max-height: 320px; overflow-y: auto; }
        .zj-progress-count { color: #f2622a; font-weight: 700; }
        .zj-replace, .zj-regen, .zj-retry {
          flex-shrink: 0; font-size: 11px; border-radius: 6px; padding: 2px 8px; cursor: pointer;
        }
        .zj-replace { border: 1px solid #fdba74; background: #fff7ed; color: #c2410c; }
        .zj-regen { border: 1px solid #c4b5fd; background: #f5f3ff; color: #6d28d9; }
        .zj-retry { border: 1px solid #fca5a5; background: #fff; color: #b91c1c; }
        .zj-replace:disabled, .zj-regen:disabled, .zj-retry:disabled { opacity: .6; cursor: default; }
        .zj-foot {
          display: flex; align-items: center; gap: 6px; padding: 9px 14px;
          border-top: 1px solid #f0e7da; font-size: 11px; color: #9aa3b0;
        }
        .zj-foot .zj-brand { margin-right: auto; }
        .zj-foot button { border: none; border-radius: 999px; padding: 5px 11px; font-size: 11.5px; font-weight: 600; cursor: pointer; }
        .zj-foot .zj-refill { background: #fff1e7; color: #f2622a; }
        .zj-foot .zj-open-resume { background: #f1f5f9; color: #475569; }
        .zj-foot .zj-switch-resume { background: #f6efe6; color: #9a5b2f; }
        .zj-foot .zj-switch-resume:hover { background: #f1e5d6; color: #f2622a; }
        .zj-foot .zj-resync { background: #fff1e7; color: #f2622a; }
        .zj-foot .zj-resync:hover { background: #ffe4d0; }
        /* 填充阶段弹窗(不可关闭) */
        .zj-panel.zj-filling { width: min(520px, calc(100vw - 24px)); }
        .zj-stages { display: flex; flex-direction: column; gap: 6px; margin-bottom: 10px; }
        .zj-stage { display: flex; align-items: center; gap: 8px; font-size: 12px; color: #9aa3b0; }
        .zj-stage .zj-dot { width: 8px; height: 8px; border-radius: 50%; background: #e2e8f0; flex-shrink: 0; }
        .zj-stage .zj-stage-name { white-space: nowrap; }
        .zj-stage.active { color: #f2622a; font-weight: 600; }
        .zj-stage.active .zj-dot { background: #f2622a; animation: zjPulse 1.1s infinite; }
        .zj-stage.done { color: #15803d; }
        .zj-stage.done .zj-dot { background: #16a34a; }
        @keyframes zjPulse { 0%,100% { box-shadow: 0 0 0 3px rgba(242,98,42,.18); } 50% { box-shadow: 0 0 0 6px rgba(242,98,42,.08); } }
        .zj-progress-track { height: 8px; border-radius: 999px; background: #f0e7da; overflow: hidden; margin: 6px 0; }
        .zj-progress-fill { height: 100%; width: 0%; border-radius: 999px; background: linear-gradient(90deg, #ff9a4d, #f2622a); transition: width .25s ease; }
        .zj-pct { font-size: 12px; color: #f2622a; font-weight: 700; }
        .zj-fill-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
        .zj-fill-left, .zj-fill-right { min-width: 0; }
        .zj-live-list { max-height: 300px; overflow-y: auto; border-left: 1px solid #f0e7da; padding-left: 10px; }
        .zj-live-empty { font-size: 12px; color: #9aa3b0; }
        .zj-readback { font-size: 11.5px; color: #64748b; margin-top: 2px; }
        /* 待复核更亮 */
        .zj-row.zj-review { background: #fff3c9; border-left: 3px solid #f5b50a; }
        .zj-row.zj-review .zj-note { color: #92400e; font-weight: 600; }
        /* 完成节省横幅 */
        .zj-saved {
          display: flex; align-items: center; gap: 8px; padding: 10px 12px; margin-bottom: 12px;
          border-radius: 12px; background: linear-gradient(135deg, #16a34a, #15803d); color: #fff;
          font-size: 13px; font-weight: 600;
        }
        .zj-saved .zj-saved-big { font-size: 15px; }
        .zj-row.zj-clickable { cursor: pointer; }
        .zj-row.zj-clickable:hover { outline: 1.5px solid #f2622a; }
      </style>
      <div class="zj-widget">
        <div class="zj-panel" hidden>
          <div class="zj-head">
            <span class="zj-head-logo">简</span>
            <div class="zj-head-text"><b>职简 · 智能填表</b><small class="zj-head-sub"></small></div>
            <button class="zj-close" aria-label="关闭">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M2 2l8 8M10 2l-8 8"/></svg>
            </button>
          </div>
          <div class="zj-resume-head" hidden>
            <span class="zj-rh-avatar">简</span>
            <div class="zj-rh-text">
              <b class="zj-rh-name">–</b>
              <small class="zj-rh-school">–</small>
              <small class="zj-rh-email">–</small>
            </div>
          </div>
          <div class="zj-body"></div>
          <div class="zj-foot">
            <span class="zj-brand">职简 · 网申自动填写</span>
            <button class="zj-resync">重新同步</button>
            <button class="zj-switch-resume">切换简历</button>
          </div>
        </div>
        <button class="zj-fab" aria-label="职简闪填" title="职简闪填">
          <svg class="zj-fab-bolt" width="14" height="14" viewBox="0 0 16 16" fill="currentColor"><path d="M9.5 1L3 9h4l-1 6 6.5-8H8.5L9.5 1z"/></svg>
          <span class="zj-fab-text">职简闪填</span>
        </button>
      </div>
    `;
    (document.body || document.documentElement).appendChild(host);
    const q = (s) => root.querySelector(s);
    const fab = q(".zj-fab");
    const panel = q(".zj-panel");
    const body = q(".zj-body");
    const headSub = q(".zj-head-sub");
    const closeBtn = q(".zj-close");

    const ICONS = {
      fill: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 2.5l4 4L7 13H3v-4l6.5-6.5z"/><path d="M8 4l4 4"/></svg>',
      empty: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2.6" y="2.6" width="10.8" height="10.8" rx="2.4"/><path d="M8 5.4v5.2M5.4 8h5.2"/></svg>',
    };

    const ui = {
      root,
      host,
      setFabVisible(v) {
        fab.style.display = v ? "" : "none";
      },
      setHeadSub(text) {
        headSub.textContent = text || "";
      },
      async renderResumeHead() {
        const st = await zjGetState();
        const r = st.resume;
        const name = r?.basic?.name || "";
        const school = r?.educations?.[0]?.school || "";
        const email = r?.basic?.email || st.email || "";
        const head = q(".zj-resume-head");
        if (!head) return;
        if (!name && !school && !email) {
          head.hidden = true;
          return;
        }
        head.hidden = false;
        q(".zj-rh-avatar").textContent = (name || "简").slice(0, 1);
        q(".zj-rh-name").textContent = name || "–";
        q(".zj-rh-school").textContent = school || "–";
        q(".zj-rh-email").textContent = email || "–";
      },
      hideResumeHead() {
        const head = q(".zj-resume-head");
        if (head) head.hidden = true;
      },
      showLoginHint() {
        this.hideResumeHead();
        body.innerHTML = `
          <div class="zj-hero"><b>还没有简历数据</b><p>点击浏览器工具栏的「职简」图标,登录并同步简历后再来填充。</p></div>
        `;
        this.open();
      },
      showDisabledHint() {
        this.hideResumeHead();
        body.innerHTML = `
          <div class="zj-hero"><b>自动填表已关闭</b><p>在插件弹窗里重新打开「启用自动填表」开关即可继续使用。</p></div>
        `;
        this.open();
      },
      async showProHint() {
        this.hideResumeHead();
        const st = await zjGetState();
        const server = String(st.serverUrl || ZJ.DEFAULT_SERVER).replace(/\/+$/, "");
        body.innerHTML = `
          <div class="zj-hero"><b>当前功能仅支持 PRO 会员</b><p>网申自动填写为 PRO 账户功能,请先升级 PRO 后再一键填充。新注册用户赠送 5 天体验;加载示例简历可免费试用。</p></div>
          <a class="zj-action primary" href="${server}/pro" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">
            <span class="zj-ico">${ICONS.fill}</span>
            <span class="zj-act-text">升级 PRO<small>购买卡密并核验即可开通</small></span>
          </a>
        `;
        this.bindActions();
        this.open();
      },
      showFilling(opts = {}) {
        this._live = true;
        this._liveCount = 0;
        this._total = opts.total || 0;
        this._stage = 0;
        panel.classList.add("zj-filling");
        closeBtn.style.display = "none";
        const stages = ["智能填写中", "AI 智能体识别/匹配中", "回读校验中"];
        const stageRows = stages.map((s, i) => `
          <div class="zj-stage${i === 0 ? " active" : ""}" data-stage="${i}">
            <span class="zj-dot"></span><span class="zj-stage-name">${s}</span>
          </div>`).join("");
        body.innerHTML = `
          <div class="zj-hero"><b>正在逐字段智能填写…</b><p>一边匹配一边回读校验,完成后自动给出结果,过程中无需操作。</p></div>
          <div class="zj-fill-grid">
            <div class="zj-fill-left">
              <div class="zj-stages">${stageRows}</div>
              <div class="zj-progress-track"><div class="zj-progress-fill"></div></div>
              <div style="display:flex;align-items:center;justify-content:space-between;">
                <span style="font-size:12px;color:#64748b;">已填 <b class="zj-progress-count">0</b> 项</span>
                <span class="zj-pct">0%</span>
              </div>
              <div class="zj-readback"></div>
            </div>
            <div class="zj-fill-right">
              <div class="zj-sec-title">已完成字段</div>
              <div class="zj-live-list"><div class="zj-live-empty">尚未完成字段</div></div>
            </div>
          </div>
        `;
        this.open();
      },
      setStage(i) {
        if (!this._live) return;
        this._stage = i;
        body.querySelectorAll(".zj-stage").forEach((el) => {
          const idx = Number(el.dataset.stage);
          el.classList.toggle("active", idx === i);
          el.classList.toggle("done", idx < i);
        });
      },
      setReadback(verified, total) {
        const rb = body.querySelector(".zj-readback");
        if (rb) rb.textContent = `回读校验:${verified}/${total} 项已确认`;
      },
      addProgress({ label, value, status }) {
        if (!this._live) return;
        const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
        const list = body.querySelector(".zj-live-list");
        if (list) {
          const empty = list.querySelector(".zj-live-empty");
          if (empty) empty.remove();
          const row = document.createElement("div");
          row.className = status === "skip" ? "zj-row zj-skip" : "zj-row zj-done";
          row.innerHTML = `<span class="zj-label">${esc(label)}</span><span class="zj-value" title="${esc(value)}">${esc(value)}</span>`;
          list.appendChild(row);
          list.scrollTop = list.scrollHeight;
        }
        this._liveCount = (this._liveCount || 0) + 1;
        const cnt = body.querySelector(".zj-progress-count");
        if (cnt) cnt.textContent = String(this._liveCount);
        const fill = body.querySelector(".zj-progress-fill");
        const pct = body.querySelector(".zj-pct");
        const p = this._total ? Math.min(100, Math.round((this._liveCount / this._total) * 100)) : 0;
        if (fill) fill.style.width = (this._total ? p : Math.min(90, this._liveCount * 5)) + "%";
        if (pct) pct.textContent = this._total ? p + "%" : "";
      },
      showScopeEmpty() {
        body.innerHTML = `
          <div class="zj-hero"><b>所选区域没有可填字段</b><p>请框选包含输入框、下拉框的区域,或改用「一键填写」。</p></div>
        `;
        this.open();
      },
      showWelcome() {
        this.renderResumeHead();
        this.setHeadSub(SUPPORT_COPY);
        body.innerHTML = `
          <div class="zj-hero"><b>一键把简历写进表单</b><p>自动识别字段语义,写完后逐项回读校验,绝不自动提交。</p></div>
          <button class="zj-action primary" data-role="fill">
            <span class="zj-ico">${ICONS.fill}</span>
            <span class="zj-act-text">一键填写<small>整页识别并覆盖目标字段</small></span>
          </button>
          <button class="zj-action soft" data-role="fill-empty">
            <span class="zj-ico">${ICONS.empty}</span>
            <span class="zj-act-text">仅填充空白<small>保留页面已有内容,不覆盖</small></span>
          </button>
        `;
        this.bindActions();
        this.open();
      },
      bindActions() {
        body.querySelector('[data-role="fill"]')?.addEventListener("click", () => runFill({ onlyEmpty: false }));
        body.querySelector('[data-role="fill-empty"]')?.addEventListener("click", () => runFill({ onlyEmpty: true }));
      },
      showResults({ results, skipped, unmatched, failed, system, total }) {
        this._live = false;
        this._last = { results, skipped, unmatched, failed, system, total };
        panel.classList.remove("zj-filling");
        closeBtn.style.display = "";
        const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
        const badge = (b) => b === "high" ? "高" : b === "medium" ? "中" : "AI";
        const savedSec = results.length * 40;
        const savedMin = Math.floor(savedSec / 60);
        const savedRest = savedSec % 60;
        const savedText = savedMin > 0 ? (savedRest > 0 ? `${savedMin} 分 ${savedRest} 秒` : `${savedMin} 分钟`) : `${savedSec} 秒`;
        const savedBanner = `<div class="zj-saved"><span>✓</span><span>本次填充已完成,已帮你节省 <b class="zj-saved-big">${savedText}</b></span></div>`;
        const rows = results
          .map((r) => {
            const regen = r.kind === "assist"
              ? `<button class="zj-regen" data-q="${esc(r.question)}">重新生成</button>`
              : "";
            const note = r.note ? `<span class="zj-note" title="${esc(r.note)}">待复核</span>` : "";
            const cls = r.note ? "zj-row zj-done zj-review" : "zj-row zj-done";
            return `<div class="${cls}"><span class="zj-label">${esc(r.label)}</span><span class="zj-value" title="${esc(r.value)}">${esc(r.value)}</span>${note}${regen}<span class="zj-badge ${r.confidence}">${badge(r.confidence)}</span></div>`;
          })
          .join("");
        const failRows = failed
          .map((f, i) => `<div class="zj-row zj-fail"><span class="zj-label">${esc(f.label)}</span><span class="zj-value">${esc(f.reason)}</span><button class="zj-retry" data-fail="${i}">重试</button></div>`)
          .join("");
        const skipRows = skipped
          .map((s, i) => {
            const rep = s.replaceable ? `<button class="zj-replace" data-skip="${i}">替换</button>` : "";
            const clickable = s.el ? " zj-clickable" : "";
            const dataEl = s.el ? ` data-skip-el="${i}"` : "";
            return `<div class="zj-row zj-skip${clickable}"${dataEl}><span class="zj-label">${esc(s.label)}</span><span class="zj-value">${esc(s.reason)}</span>${rep}<span class="zj-badge skip">已跳过</span></div>`;
          })
          .join("");
        const unRows = unmatched
          .slice(0, 15)
          .map((l, i) => `<div class="zj-row zj-clickable" data-un-el="${i}"><span class="zj-label">${esc(l?.label || l)}</span><span class="zj-value">未识别,请手动填写</span></div>`)
          .join("");
        this.setHeadSub(`已填 ${results.length} 项`);
        body.innerHTML = `
          ${savedBanner}
          <button class="zj-action primary" data-role="fill">
            <span class="zj-ico">${ICONS.fill}</span>
            <span class="zj-act-text">一键填写<small>用简历覆盖本页目标字段</small></span>
          </button>
          <button class="zj-action soft" data-role="fill-empty">
            <span class="zj-ico">${ICONS.empty}</span>
            <span class="zj-act-text">仅填充空白<small>只填空白位置,不覆盖已有内容</small></span>
          </button>
          <div class="zj-stats">
            <div class="zj-stat ok"><b>${results.length}</b><span>已填</span></div>
            <div class="zj-stat skip"><b>${skipped.length}</b><span>跳过</span></div>
            <div class="zj-stat fail"><b>${failed.length}</b><span>失败</span></div>
          </div>
          <div class="zj-sec"><div class="zj-sec-title">已填 ${results.length}/${Math.max(total, results.length)} 字段(高=精确匹配,中=包含匹配,AI=开放题辅助;悬停/点击页面字段可查看并复制值)</div>${rows || '<div class="zj-hint">没有可填字段</div>'}</div>
          ${failRows ? `<div class="zj-sec"><div class="zj-sec-title">填写失败 ${failed.length} 项(可重试)</div>${failRows}</div>` : ""}
          ${skipRows ? `<div class="zj-sec"><div class="zj-sec-title">已跳过 ${skipped.length} 项(点击可跳转到对应字段;有简历数据的可点「替换」)</div>${skipRows}</div>` : ""}
          ${unRows ? `<div class="zj-sec"><div class="zj-sec-title">未识别 ${unmatched.length} 项(点击跳转到字段)</div>${unRows}</div>` : ""}
        `;
        this.bindActions();
        // 已填字段挂「悬停提示 + 点击复制」页面级交互
        setupFieldHoverCopy();
        for (const r of results) {
          if (!r.el) continue;
          r.el.dataset.zjValue = String(r.value);
          r.el.dataset.zjLabel = r.label;
        }
        body.querySelectorAll(".zj-regen").forEach((btn) =>
          btn.addEventListener("click", async () => {
            btn.textContent = "生成中…";
            btn.disabled = true;
            await regenerateAssist(btn.dataset.q);
            btn.textContent = "重新生成";
            btn.disabled = false;
          })
        );
        // 失败行「重试」:重写一次后原地重绘
        body.querySelectorAll(".zj-retry").forEach((btn) =>
          btn.addEventListener("click", async () => {
            const f = failed[Number(btn.dataset.fail)];
            if (!f) return;
            btn.disabled = true;
            btn.textContent = "重试中…";
            await writeControl(f.retry.unit, f.retry.value, f.retry.path, results, [], { confidence: f.retry.confidence }, []);
            failed.splice(failed.indexOf(f), 1);
            this.showResults(this._last);
          })
        );
        // 跳过行的「替换」:单字段用简历值覆盖页面已有内容,完成后原地重绘面板
        body.querySelectorAll(".zj-replace").forEach((btn) =>
          btn.addEventListener("click", async () => {
            const s = skipped[Number(btn.dataset.skip)];
            if (!s || !s.replaceable) return;
            btn.disabled = true;
            btn.textContent = "替换中…";
            await writeControl(s.unit, s.value, s.path, results, skipped, { confidence: s.confidence }, failed);
            skipped.splice(skipped.indexOf(s), 1);
            this.showResults(this._last);
          })
        );
        // 已跳过 / 未识别行点击跳转到页面字段
        body.querySelectorAll("[data-skip-el]").forEach((row) =>
          row.addEventListener("click", () => {
            const s = skipped[Number(row.dataset.skipEl)];
            if (s?.el) highlight(s.el);
          })
        );
        body.querySelectorAll("[data-un-el]").forEach((row) =>
          row.addEventListener("click", () => {
            const l = unmatched[Number(row.dataset.unEl)];
            if (l?.unit?.el) highlight(l.unit.el);
          })
        );
        if (userClosed) {
          userClosed = false;
        } else {
          this.open();
        }
      },
      open() {
        panel.hidden = false;
        // 依据按钮上/下方的实际可用空间决定展开方向:只有上方放不下、下方更宽裕时才向下展开。
        // 不能只看固定阈值——iframe 视口只有两三百像素高时,阈值会把正常位置误判成「贴顶」。
        const r = host.getBoundingClientRect();
        const above = r.top;
        const below = window.innerHeight - r.bottom;
        panel.classList.toggle("zj-down", above < 300 && below > above);
      },
      close() {
        if (fillRunning) return; // 填充中不可关闭
        panel.hidden = true;
      },
      showResumeSwitch() {
        this.renderResumeHead();
        this.setHeadSub(SUPPORT_COPY);
        body.innerHTML = `
          <div class="zj-hero"><b>切换简历</b><p>选择要用于填充的简历,切换后立即生效。</p></div>
          <div class="zj-resume-list"><div class="zj-hint">加载中…</div></div>
        `;
        this.open();
        const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
        zjApi("/api/resumes").then((resp) => {
          const list = body.querySelector(".zj-resume-list");
          if (!list) return;
          if (!resp.ok || !resp.json?.resumes) {
            list.innerHTML = '<div class="zj-hint">加载失败,请确认已登录</div>';
            return;
          }
          list.innerHTML = resp.json.resumes.map((r) => `
            <button class="zj-resume-item" data-id="${r.id}" style="display:flex;align-items:center;gap:8px;width:100%;border:1px solid ${r.isDefault ? '#f2622a' : '#f0e7da'};border-radius:10px;padding:10px 12px;margin-bottom:8px;background:${r.isDefault ? '#fff5ec' : '#fff'};cursor:pointer;font-size:13px;text-align:left;">
              <span style="flex:1;font-weight:600;color:#1c2430;">${esc(r.name)}</span>
              ${r.isDefault ? '<span style="font-size:10.5px;border-radius:999px;padding:1px 7px;background:#e6f4ec;color:#15803d;">当前默认</span>' : ""}
            </button>`).join("");
          list.querySelectorAll(".zj-resume-item").forEach((btn) =>
            btn.addEventListener("click", async () => {
              btn.disabled = true;
              try {
                await zjApi(`/api/resumes/${btn.dataset.id}`, { method: "POST" });
                const p = await zjApi("/api/profile");
                if (p.ok) {
                  await zjSetState({ resume: p.json?.resume, updatedAt: p.json?.updatedAt, resumeSample: p.json?.resumeSample === true });
                  this.setHeadSub(`${p.json?.resume?.basic?.name || ""} · 已切换`);
                }
              } catch { /* 忽略 */ }
              this.showWelcome();
            })
          );
        });
      },
    };

    // FAB 拖动:pointer 事件 + 5px 阈值;超过阈值视为拖动,并抑制随后的 click 开关
    let drag = null;
    let suppressClick = false;
    fab.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      const r = host.getBoundingClientRect();
      drag = { sx: e.clientX, sy: e.clientY, left: r.left, top: r.top, moved: false };
      try {
        fab.setPointerCapture(e.pointerId);
      } catch {
        /* 忽略 */
      }
    });
    fab.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.sx;
      const dy = e.clientY - drag.sy;
      if (!drag.moved && Math.hypot(dx, dy) < 5) return;
      drag.moved = true;
      fab.classList.add("dragging");
      const l = Math.max(0, Math.min(drag.left + dx, window.innerWidth - host.offsetWidth));
      const t = Math.max(0, Math.min(drag.top + dy, window.innerHeight - host.offsetHeight));
      host.style.right = "auto";
      host.style.bottom = "auto";
      host.style.left = l + "px";
      host.style.top = t + "px";
    });
    const endDrag = () => {
      if (!drag) return;
      const moved = drag.moved;
      drag = null;
      fab.classList.remove("dragging");
      if (moved) {
        suppressClick = true;
        setTimeout(() => { suppressClick = false; }, 400);
      }
    };
    fab.addEventListener("pointerup", endDrag);
    fab.addEventListener("pointercancel", endDrag);

    fab.addEventListener("click", () => {
      if (suppressClick) {
        suppressClick = false;
        return;
      }
      if (panel.hidden) {
        ui.setHeadSub(SUPPORT_COPY);
        if (!body.innerHTML) ui.showWelcome();
        ui.open();
      } else {
        ui.close();
      }
    });
    q(".zj-close").addEventListener("click", () => ui.close());
    q(".zj-switch-resume").addEventListener("click", () => ui.showResumeSwitch());
    q(".zj-resync").addEventListener("click", async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = "同步中…";
      try {
        const resp = await zjApi("/api/profile");
        if (!resp.ok) throw new Error(resp.json?.error || `同步失败(${resp.status || "网络错误"})`);
        const state = await zjSetState({
          resume: resp.json?.resume,
          updatedAt: resp.json?.updatedAt,
          proType: resp.json?.proType,
          proExpiresAt: resp.json?.proExpiresAt,
          resumeSample: resp.json?.resumeSample === true,
        });
        const proActive =
          state.proType === "lifetime" ||
          (state.proType === "month" &&
            state.proExpiresAt &&
            Date.parse(state.proExpiresAt) > Date.now());
        if (proActive || state.resumeSample) {
          ui.showWelcome();
          return;
        }
        ui.setHeadSub(`${resp.json?.resume?.basic?.name || ""} · 简历已同步`);
      } catch (err) {
        ui.setHeadSub("同步失败:" + (err?.message || "请稍后重试"));
      } finally {
        btn.disabled = false;
        btn.textContent = "重新同步";
      }
    });
    window.__ZJ_UI__ = ui;
    return ui;
  }

  // 开放题单项重新生成(直接请求 /api/assist 并回写)
  async function regenerateAssist(question) {
    const state = await zjGetState();
    if (!state.token) return;
    try {
      const resp = await zjApi("/api/assist", { method: "POST", body: { question } });
      if (resp.ok && resp.json?.text) {
        const unit = collectControls().find(
          (u) => u.kind === "textarea" && fieldCandidates(u.el)[0] === question
        );
        if (unit) writeTextInput(unit.el, resp.json.text);
      }
    } catch {
      /* 保持原文本 */
    }
  }

  // 已填字段的「悬停提示 + 点击复制」:页面级事件委托,只安装一次
  let _fieldHoverSetup = false;
  function setupFieldHoverCopy() {
    if (_fieldHoverSetup) return;
    _fieldHoverSetup = true;
    const tip = document.createElement("div");
    tip.style.cssText = "position:fixed;z-index:2147483645;max-width:260px;padding:6px 10px;background:#1c2430;color:#fff;font-size:12px;line-height:1.4;border-radius:8px;pointer-events:none;box-shadow:0 6px 18px rgba(0,0,0,.28);font-family:-apple-system,'PingFang SC','Microsoft YaHei',sans-serif;display:none;";
    const toast = document.createElement("div");
    toast.style.cssText = "position:fixed;z-index:2147483645;left:50%;top:16px;transform:translateX(-50%);padding:8px 16px;background:#1c2430;color:#fff;font-size:13px;border-radius:999px;box-shadow:0 6px 20px rgba(0,0,0,.3);font-family:-apple-system,'PingFang SC','Microsoft YaHei',sans-serif;display:none;";
    (document.body || document.documentElement).appendChild(tip);
    (document.body || document.documentElement).appendChild(toast);
    let toastTimer = null;
    const showToast = (text) => {
      toast.textContent = text;
      toast.style.display = "block";
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toast.style.display = "none"; }, 1400);
    };
    const fieldOf = (e) => {
      const t = e.target;
      return t instanceof Element ? t.closest("[data-zj-value]") : null;
    };
    document.addEventListener("mouseover", (e) => {
      const el = fieldOf(e);
      if (!el) { tip.style.display = "none"; return; }
      tip.textContent = `${el.dataset.zjLabel || "字段"}: ${el.dataset.zjValue}`;
      const r = el.getBoundingClientRect();
      tip.style.display = "block";
      tip.style.left = Math.max(8, Math.min(r.left, window.innerWidth - 268)) + "px";
      tip.style.top = Math.max(8, r.top - 34) + "px";
    }, true);
    document.addEventListener("mouseout", (e) => {
      if (fieldOf(e)) return;
      tip.style.display = "none";
    }, true);
    document.addEventListener("click", (e) => {
      const el = fieldOf(e);
      if (!el) return;
      const val = el.dataset.zjValue || "";
      if (!val) return;
      navigator.clipboard?.writeText(val).catch(() => {});
      showToast("已复制: " + val);
      const prev = el.getAttribute("style") || "";
      el.style.outline = "2px solid #f2622a";
      el.style.outlineOffset = "2px";
      setTimeout(() => { try { el.setAttribute("style", prev); } catch {} }, 800);
    }, true);
  }

  // ================= 消息入口 =================
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || typeof msg !== "object") return;
    if (msg.type === "ZJ_PING") {
      sendResponse({ ok: true, system: detectSystem(), hasForm: hasForm() });
      return;
    }
    if (msg.type === "ZJ_FILL") {
      // 右键菜单定向到具体 frame 时,sender.frameId 即本 frame 的 id
      if (msg.frameId != null && sender.frameId !== msg.frameId) return;
      if (!hasForm()) {
        sendResponse({ ok: false, reason: "no-form" });
        return;
      }
      runFill()
        .then((r) => sendResponse({ ok: true, ...r }))
        .catch((e) => {
          zjTrack("fill_fail", { reason: String(e?.message || e) });
          sendResponse({ ok: false, error: String(e?.message || e) });
        });
      return true;
    }
  });

  // ================= 悬浮按钮 =================
  function mountFloatingButton() {
    if (!hasForm()) return;
    const ui = ensureUI();
    ui.setFabVisible(true);
    ui.setHeadSub(SUPPORT_COPY);
  }

  function mountWhenReady() {
    // 静态页面:保持原有 300ms 挂载
    setTimeout(mountFloatingButton, 300);
    // React/SPA 表单可能延迟渲染,单次 300ms 探测会漏挂悬浮按钮:
    // MutationObserver + 定时兜底,表单出现即补挂,最长观察 30s。
    let done = false;
    const tryMount = () => {
      if (done) return true;
      if (!hasForm()) return false;
      mountFloatingButton();
      done = true;
      return true;
    };
    const stop = () => { if (mo) mo.disconnect(); clearInterval(iv); clearTimeout(t); };
    let mo = null, iv = null, t = null;
    const debounced = () => { clearTimeout(t); t = setTimeout(() => { if (tryMount()) stop(); }, 200); };
    debounced();
    try {
      mo = new MutationObserver(debounced);
      mo.observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) { /* 忽略观察失败,靠 interval 兜底 */ }
    iv = setInterval(() => { if (tryMount()) stop(); }, 1500);
    setTimeout(stop, 30000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountWhenReady);
  } else {
    mountWhenReady();
  }
})();
