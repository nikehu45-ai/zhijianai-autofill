"use strict";
// 北森 Phoenix 假下拉主世界填充脚本。
// 经 background chrome.scripting.executeScript({world:"MAIN", files:["content/phoenix-main.js"]}) 注入,
// 绕过页面 CSP(files 注入豁免页面 CSP;func 会因 'unsafe-eval' 被拦截)。
// 入参:目标元素上的 data-zj-job / data-zj-desired 属性 + #zj-areas-json 脚本标签(行政区划 JSON)。
// 结果:写回目标元素 data-zj-result 属性(JSON 字符串),供隔离世界内容脚本轮询读取。
(function () {
  async function phoenixFillMain(jobId, desired, areas) {
    const norm = (s) => String(s || "").replace(/\s+/g, "").toLowerCase();
    // 枚举同义词归一(镜像 isolated 世界的 ENUM_SYNONYMS),使 本科≡学士、团员≡共青团员 等能命中
    const SYN = [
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
      ["是", "愿意", "服从", "接受", "同意", "服从调剂", "接受调剂", "yes", "y", "true"],
      ["否", "不愿意", "不服从", "不接受", "不同意", "不服从调剂", "no", "n", "false"],
      ["四级", "大学英语四级", "英语四级", "cet4", "cet-4", "四级(cet4)"],
      ["六级", "大学英语六级", "英语六级", "cet6", "cet-6", "六级(cet6)"],
      ["雅思", "ielts"],
      ["托福", "toefl"],
    ];
    const canonMap = new Map();
    for (const g of SYN) { const c = norm(g[0]); for (const w of g) canonMap.set(norm(w), c); }
    const canon = (s) => { const n = norm(s); return canonMap.get(n) || n; };
    const score = (a, b) => {
      const ca = canon(a), cb = canon(b);
      if (ca && ca === cb) return 4;
      a = norm(a); b = norm(b);
      if (!a || !b) return -1;
      if (a === b) return 4;
      if (a.startsWith(b)) return 3;
      if (b.startsWith(a)) return 2;
      if (a.includes(b)) return 1.5;
      if (b.includes(a)) return 1;
      return -1;
    };
    const findFiber = (el) => {
      for (const k of Object.keys(el)) {
        if (k.startsWith("__reactFiber$") || k.startsWith("__reactInternalInstance$")) return el[k];
      }
      return null;
    };
    // 从触发元素向上找主 select 组件:其 memoizedProps.onChange 源码含 "handleChange"
    const findSelectComp = (el) => {
      let f = findFiber(el), d = 0;
      while (f && d < 60) {
        const mp = f.memoizedProps;
        if (mp && typeof mp.onChange === "function" && /handleChange/.test(Function.prototype.toString.call(mp.onChange))) return { f, d };
        f = f.return; d++;
      }
      return null;
    };
    const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));
    const sel = document.querySelector('[data-zj-job="' + jobId + '"]');
    if (!sel) return { ok: false, err: "no-element" };
    // 0) 日期选择器:class 实例带 getFormat + onChangeForTimeZone(与枚举 select 同用 .phoenix-select 触发器)
    {
      const fmtDate = (s, fmt) => {
        s = String(s || "").trim();
        const m = s.match(/^(\d{4})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?/);
        if (!m) return s;
        const y = m[1], mo = m[2].padStart(2, "0"), d = m[3] ? m[3].padStart(2, "0") : null;
        const sep = String(fmt || "").includes("/") ? "/" : "-";
        if (d && /DD|dd/.test(String(fmt || ""))) return y + sep + mo + sep + d;
        return y + sep + mo;
      };
      let f0 = findFiber(sel), d0 = 0;
      while (f0 && d0 < 80) {
        const sn0 = f0.stateNode;
        if (sn0 && typeof sn0.getFormat === "function" && typeof sn0.onChangeForTimeZone === "function") {
          const fmt = sn0.getFormat() || "YYYY-MM-DD";
          const val = fmtDate(desired, fmt);
          if (!val) return { ok: false, err: "no-date-value" };
          try { sn0.newValue = val; sn0.onChangeForTimeZone({ text: val, value: val }); } catch (e) { return { ok: false, err: "date:" + e.message }; }
          return { ok: true, text: val, value: val };
        }
        f0 = f0.return; d0++;
      }
    }
    // 1) 级联选择(省/市/区):组件带 getDataUrl(行政区划) + onChange 接收 [{label,id}] 数组
    {
      const splitAreaPath = (s) => {
        s = String(s || "").replace(/\s+/g, "");
        if (!s || !areas) return null;
        const prov = areas.prov || {}, city = areas.city || {};
        // 双向前缀匹配:容忍简历「杭州」↔ map「杭州市」、缺省「省/市/区」后缀(名字已按长度降序,取最长前缀)
        const match = (names, rest) => {
          for (const name of names) { if (rest.startsWith(name)) return name; }
          let best = null;
          for (const name of names) { if (name.startsWith(rest) && rest.length >= 2 && (!best || name.length < best.length)) best = name; }
          return best;
        };
        const nodes = []; let rest = s;
        const pname = match(Object.keys(prov), rest);
        if (pname) { nodes.push({ label: pname, id: prov[pname] }); rest = rest.slice(pname.length); }
        const cname = match(Object.keys(city), rest);
        if (cname) { nodes.push({ label: cname, id: city[cname] }); rest = rest.slice(cname.length); }
        // 只匹配到城市(如「杭州」)时,用 GB/T 2260 城市码前两位反查省份,补足省/市两级级联
        if (nodes.length === 1 && cname) {
          const pcode = String(city[cname]).slice(0, 2) + "00";
          for (const pn of Object.keys(prov)) { if (prov[pn] === pcode) { nodes.unshift({ label: pn, id: pcode }); break; } }
        }
        return nodes.length ? nodes : null;
      };
      let fc = findFiber(sel), dc = 0;
      while (fc && dc < 80) {
        const mpc = fc.memoizedProps;
        if (mpc && mpc.getDataUrl && typeof mpc.onChange === "function") {
          const src = Function.prototype.toString.call(mpc.onChange);
          if (/e\.label/.test(src) && /e\.id/.test(src)) {
            const nodes = splitAreaPath(desired);
            if (nodes) {
              try { mpc.onChange(nodes); return { ok: true, text: nodes.map((n) => n.label).join(","), value: nodes.map((n) => n.id).join(",") }; }
              catch (e) { return { ok: false, err: "cascader:" + e.message }; }
            }
            return { ok: false, err: "cascader-no-area-match", desired: String(desired).slice(0, 40) };
          }
        }
        fc = fc.return; dc++;
      }
    }
    // 1b) 专业类别级联(专业类→专业):getDataUrl 指向 MajorCategory 树。级联组件自身回调是 onSubmit(非 onChange),
    //     最终值经上方字段包装器的 handleChange 落库,形状为 {value:"父code,叶code", text:"父name,叶name"}(逗号连接)。
    //     叶子按「专业名」精确匹配,父节点由 leaf.fullPathCode 第一段反查。
    {
      const fetchMajorTree = async (url) => {
        try {
          const abs = String(url).startsWith("//") ? "https:" + String(url) : String(url);
          const resp = await fetch(abs, { credentials: "include" });
          if (!resp.ok) return null;
          const data = await resp.json();
          const arr = Array.isArray(data) ? data : (data && (data.data || data.list || data.rows)) || [];
          return Array.isArray(arr) ? arr : null;
        } catch (e) { return null; }
      };
      let fmc = findFiber(sel), dmc = 0, majorUrl = null;
      while (fmc && dmc < 80) {
        const mp = fmc.memoizedProps;
        if (mp && typeof mp.getDataUrl === "string" && /MajorCategory/i.test(mp.getDataUrl)) { majorUrl = mp.getDataUrl; break; }
        fmc = fmc.return; dmc++;
      }
      if (majorUrl) {
        const tree = await fetchMajorTree(majorUrl);
        if (!tree) return { ok: false, err: "major-tree-fetch-failed" };
        const flat = [];
        const walk = (ns) => {
          for (const n of ns) {
            if (!n || typeof n !== "object") continue;
            flat.push(n);
            const kids = Array.isArray(n.children) ? n.children : null;
            if (kids && kids.length) walk(kids);
          }
        };
        walk(tree);
        let leaf = null;
        for (const n of flat) { if (norm(n.name) === norm(desired)) { leaf = n; break; } }
        if (!leaf) for (const n of flat) { const nm = norm(n.name); if (nm && (nm.includes(norm(desired)) || norm(desired).includes(nm))) { leaf = n; break; } }
        if (!leaf) return { ok: false, err: "major-no-match", desired: String(desired).slice(0, 40) };
        const parentCode = String(leaf.fullPathCode || "").split(">")[0];
        let parent = null;
        for (const n of flat) { if (String(n.code || "") === parentCode) { parent = n; break; } }
        if (!parent) return { ok: false, err: "major-no-parent", desired: String(desired).slice(0, 40) };
        // 目标本身是分类节点(父=叶,如「计算机类」):单选该节点,
        // 不能再拼「父,叶」否则得到「583,583 / 计算机类,计算机类」的重复值
        const same = String(parent.code) === String(leaf.code);
        const value = same ? String(leaf.code) : String(parent.code) + "," + String(leaf.code);
        const text = same ? String(leaf.name) : String(parent.name) + "," + String(leaf.name);
        const rm = findSelectComp(sel);
        if (!rm) return { ok: false, err: "major-no-wrapper" };
        try { rm.f.memoizedProps.onChange({ value: value, text: text }); return { ok: true, text: text, value: value }; }
        catch (e) { return { ok: false, err: "major:" + e.message }; }
      }
    }
    const r = findSelectComp(sel);
    if (!r) return { ok: false, err: "no-select-comp" };
    const sn = r.f.stateNode;
    const st = (sn && sn.state) || {};
    const mp = r.f.memoizedProps;
    // 多选下拉(如专业类别)onChange 是追加语义:重复填充会变成「A,A」。已含目标值则跳过
    const alreadySelected = (wantValue, wantText) => {
      const vals = String(mp.value ?? st.value ?? "").split(",").map((s) => s.trim());
      const txts = String(mp.text ?? "").split(",").map((s) => s.trim());
      return vals.includes(String(wantValue)) || txts.includes(String(wantText));
    };
    // 1) 预加载型:state.options 已含 {value,text}(如政治面貌/学历)
    const opts = Array.isArray(st.options) ? st.options : [];
    if (opts.length) {
      let best = null, bs = 0;
      for (const o of opts) {
        const text = o.text ?? o.name ?? o.label ?? o.value;
        const s = Math.max(score(text, desired), score(String(o.value ?? ""), desired));
        if (s > bs) { bs = s; best = o; }
      }
      if (best && bs >= 1) {
        const text = best.text ?? best.name ?? best.label ?? best.value;
        const value = best.value ?? best.code ?? text;
        if (alreadySelected(value, text)) return { ok: true, text: String(text), value: String(value), already: true };
        try { mp.onChange({ value: String(value), text: String(text) }); } catch (e) { return { ok: false, err: "onChange:" + e.message }; }
        return { ok: true, text: String(text), value: String(value) };
      }
      return { ok: false, err: "no-match", n: opts.length };
    }
    // 2) 懒加载型:打开下拉,读 DOM 选项(code 从选项 fiber 的 data.code 取,如民族)
    if (sn && sn.setState) { try { sn.setState({ visible: true }); } catch (e) { return { ok: false, err: "setState:" + e.message }; } }
    const readDom = () => {
      const items = [...document.querySelectorAll(".list-item-container")].filter((e) => e.offsetParent !== null || e.getClientRects().length);
      const out = [];
      for (const it of items) {
        const label = (it.querySelector(".item-text-label")?.textContent || "").trim();
        if (!label) continue;
        let code = "";
        let f = findFiber(it), dd = 0;
        while (f && dd < 40) {
          const p = f.memoizedProps;
          if (p && p.data && typeof p.data === "object" && "code" in p.data && p.data.code != null) { code = String(p.data.code); break; }
          f = f.return; dd++;
        }
        out.push({ text: label, code });
      }
      return out;
    };
    let dom = [];
    for (let i = 0; i < 15; i++) { await sleepMs(120); dom = readDom(); if (dom.length) break; }
    if (!dom.length) { if (sn && sn.setState) { try { sn.setState({ visible: false }); } catch (e) {} } return { ok: false, err: "no-dom-options" }; }
    let best = null, bs = 0;
    for (const o of dom) { const s = Math.max(score(o.text, desired), score(o.code, desired)); if (s > bs) { bs = s; best = o; } }
    if (!best || bs < 1) { if (sn && sn.setState) { try { sn.setState({ visible: false }); } catch (e) {} } return { ok: false, err: "no-match-dom", n: dom.length }; }
    if (alreadySelected(best.code || best.text, best.text)) { if (sn && sn.setState) { try { sn.setState({ visible: false }); } catch (e) {} } return { ok: true, text: best.text, value: best.code || best.text, already: true }; }
    try { mp.onChange({ value: best.code || best.text, text: best.text }); } catch (e) { return { ok: false, err: "onChange:" + e.message }; }
    if (sn && sn.setState) { try { sn.setState({ visible: false }); } catch (e) {} }
    return { ok: true, text: best.text, value: best.code || best.text };
  }

  // bootstrap:从 DOM 读入参 → 执行 → 写回 data-zj-result
  (async () => {
    const el = document.querySelector("[data-zj-job]");
    if (!el) return;
    const jobId = el.getAttribute("data-zj-job");
    const desired = el.getAttribute("data-zj-desired") || "";
    let areas = null;
    const areaEl = document.getElementById("zj-areas-json");
    if (areaEl) { try { areas = JSON.parse(areaEl.textContent || "null"); } catch (e) { areas = null; } }
    let result;
    try {
      result = await phoenixFillMain(jobId, desired, areas);
    } catch (e) {
      result = { ok: false, err: "throw:" + (e && e.message ? e.message : String(e)) };
    }
    el.setAttribute("data-zj-result", JSON.stringify(result || { ok: false, err: "no-result" }));
  })();
})();
