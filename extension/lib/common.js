// 职简插件共享工具库
// 加载方式:content_scripts 按顺序注入(经典脚本共享全局词法作用域);
// popup 通过 <script src="../lib/common.js"> 引入。background 独立自包含,不依赖本文件。
"use strict";

const ZJ = {
  STORE_KEY: "zj",
  DEFAULT_SERVER: "https://zhijianai.site",

  // 开放题关键词:字段未命中简历路径且 textarea 命中这些词时,走 /api/assist
  OPEN_QUESTION_KEYWORDS: [
    "自我介绍", "为什么选择", "为什么应聘", "申请理由", "职业规划",
    "个人评价", "性格特点", "兴趣爱好", "成功经历", "失败经历",
    "最有成就感", "印象深刻", "最难忘", "我们公司", "岗位理解",
  ],

  // 规范化候选文本:去空白、去尾标点、小写;placeholder 去引导词
  normalize(s) {
    return String(s ?? "")
      .replace(/^(请输入|请选择|请填写|请确认|填写|选择|输入|请)/, "")
      .replace(/[\s　]+/g, "")
      .replace(/[：:*、。·【】()（）]+$/g, "")
      .toLowerCase();
  },

  // 按输入框类型格式化日期:支持 2021-09 / 2021-09-01 / 2021.09 / 2021/9 / 2021年9月
  formatDate(value, type) {
    const v = String(value ?? "").trim();
    if (!v) return "";
    const m = v.match(/(\d{4})\s*[年./\-]\s*(\d{1,2})(?:\s*[月./\-]\s*(\d{1,2}))?/);
    if (!m) return v;
    const y = m[1], mo = m[2].padStart(2, "0");
    if (type === "month") return `${y}-${mo}`;
    if (type === "date") return `${y}-${mo}-${(m[3] || "01").padStart(2, "0")}`;
    return v;
  },

  // 按 "basic.name" / "educations[0].school" 路径取值
  getPath(obj, path) {
    let cur = obj;
    for (const seg of String(path).split(".")) {
      const m = seg.match(/^(.+?)\[(\d+)\]$/);
      if (m) cur = cur?.[m[1]]?.[Number(m[2])];
      else cur = cur?.[seg];
      if (cur == null) return undefined;
    }
    return cur;
  },

  // 本地模板回答(与 /api/assist 的 composeAnswer 同构,离线/未登录回退)
  localAssistAnswer(question, resume) {
    const norm = (s) => String(s ?? "").replace(/\s+/g, "");
    const q = norm(question);
    for (const a of resume?.oaAnswers ?? []) {
      const aq = norm(a.question);
      if (!aq || !a.answer) continue;
      if (q.includes(aq) || aq.includes(q)) {
        return a.answer;
      }
    }
    const parts = [];
    if (resume?.selfEval) parts.push(resume.selfEval);
    const intern = resume?.internships?.[0];
    if (intern) {
      parts.push(`实习经历:在${intern.company}担任${intern.role}。${intern.description}`.trim());
    }
    const proj = resume?.projects?.[0];
    if (proj) {
      parts.push(`项目经历:${proj.name}。${proj.description}`.trim());
    }
    if (resume?.skills?.skills?.length) {
      parts.push(`我的技能:${resume.skills.skills.join("、")}。`);
    }
    parts.push("这是我根据简历生成的模板回答,请在投递前按岗位要求修改完善。");
    return parts.filter(Boolean).join("\n\n");
  },
};

// ---------- chrome.storage 读写 ----------
async function zjGetState() {
  const got = await chrome.storage.local.get(ZJ.STORE_KEY);
  const state = got[ZJ.STORE_KEY] ?? {};
  if (state.serverUrl?.replace(/\/+$/, "") === "https://zijian.achenai.com") {
    return { ...state, serverUrl: ZJ.DEFAULT_SERVER };
  }
  return state;
}

async function zjSetState(patch) {
  const cur = await zjGetState();
  const next = { ...cur, ...patch };
  await chrome.storage.local.set({ [ZJ.STORE_KEY]: next });
  return next;
}

// ---------- 服务端 API:统一经 background fetch 代理 ----------
// content script 运行在页面源里,受页面 CORS 约束;background 有 host_permissions
// 豁免 CORS,所以所有请求都走 ZJ_FETCH。
async function zjApi(path, { method = "GET", body } = {}) {
  const state = await zjGetState();
  const server = String(state.serverUrl || ZJ.DEFAULT_SERVER).replace(/\/+$/, "");
  const resp = await chrome.runtime.sendMessage({
    type: "ZJ_FETCH",
    url: server + path,
    options: {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    },
  });
  if (!resp || resp.error) throw new Error(resp?.error || "网络请求失败");
  if (resp.status === 401) {
    await zjSetState({ token: undefined });
    window.dispatchEvent(new CustomEvent("zj-401"));
    throw new Error("登录已过期,请重新登录");
  }
  if (!resp.ok && resp.json?.error) throw new Error(resp.json.error);
  return resp;
}

// ---------- 埋点:fire-and-forget 上报 /api/track,失败静默,绝不影响填充 ----------
let _trackClientId = null;
const _trackSessionId = "ext-" + Math.random().toString(36).slice(2, 10);
async function zjTrack(name, payload) {
  try {
    if (!_trackClientId) {
      const state = await zjGetState();
      _trackClientId = state.trackClientId || "";
      if (!_trackClientId) {
        _trackClientId =
          "ext-" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
        zjSetState({ trackClientId: _trackClientId }).catch(() => {});
      }
    }
    await zjApi("/api/track", {
      method: "POST",
      body: {
        client_id: _trackClientId,
        session_id: _trackSessionId,
        name,
        source: "extension",
        path: typeof location !== "undefined" ? location.hostname : "background",
        ...(payload ? { payload } : {}),
      },
    });
  } catch {
    /* 埋点失败静默 */
  }
}
