// 职简网申自动填写 popup:登录换 token → 同步简历 → 填充开关 / 一键填充 / 换简历
// 依赖 lib/common.js(ZJ / zjGetState / zjSetState / zjApi)
"use strict";

const $ = (s) => document.querySelector(s);

const els = {
  loggedOut: $("#logged-out"),
  loggedIn: $("#logged-in"),
  main: $("#main"),
  resumePane: $("#resumePane"),
  resumeList: $("#resumeList"),
  resumeBack: $("#resumeBack"),
  email: $("#email"),
  password: $("#password"),
  loginBtn: $("#loginBtn"),
  error: $("#error"),
  goSiteLink: $("#goSiteLink"),
  userEmail: $("#userEmail"),
  avatar: $("#avatar"),
  logoutBtn: $("#logoutBtn"),
  sName: $("#s-name"),
  sSchool: $("#s-school"),
  fillEnabled: $("#fillEnabled"),
  fillOnlyEmpty: $("#fillOnlyEmpty"),
  syncBtn: $("#syncBtn"),
  switchResumeBtn: $("#switchResumeBtn"),
  fillPageBtn: $("#fillPageBtn"),
  status: $("#status"),
  version: $("#version"),
};

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function currentServer() {
  const st = await zjGetState();
  return String(st.serverUrl || ZJ.DEFAULT_SERVER).replace(/\/+$/, "");
}

const setStatus = (text, isErr) => {
  els.status.textContent = text || "";
  els.status.className = "status" + (isErr ? " err" : "");
};

function renderLoggedIn(state) {
  els.loggedOut.hidden = true;
  els.loggedIn.hidden = false;
  const name = state.resume?.basic?.name || "简";
  els.userEmail.textContent = state.email || "";
  els.avatar.textContent = name.slice(0, 1);
  els.sName.textContent = name || "–";
  els.sSchool.textContent = state.resume?.educations?.[0]?.school || "–";
  els.fillEnabled.checked = state.fillEnabled !== false;
  els.fillOnlyEmpty.checked = state.fillOnlyEmpty !== false;
}

function renderLoggedOut() {
  els.loggedOut.hidden = false;
  els.loggedIn.hidden = true;
}

async function syncResume() {
  setStatus("同步中…");
  try {
    const resp = await zjApi("/api/profile");
    if (!resp.ok) throw new Error("同步失败");
    const state = await zjSetState({
      resume: resp.json?.resume,
      updatedAt: resp.json?.updatedAt,
      proType: resp.json?.proType,
      proExpiresAt: resp.json?.proExpiresAt,
      resumeSample: resp.json?.resumeSample === true,
    });
    renderLoggedIn(state);
    setStatus("已同步 " + new Date().toLocaleTimeString("zh-CN", { hour12: false }));
  } catch (e) {
    setStatus(e.message, true);
  }
}

function showResumePane() {
  els.main.hidden = true;
  els.resumePane.hidden = false;
  els.resumeList.innerHTML = '<p class="hint">加载中…</p>';
  zjApi("/api/resumes").then((resp) => {
    const list = els.resumeList;
    if (!resp.ok || !resp.json?.resumes) {
      list.innerHTML = '<p class="hint">加载失败,请确认已登录</p>';
      return;
    }
    list.innerHTML = resp.json.resumes
      .map(
        (r) => `
        <button class="resume-item" data-id="${r.id}">
          <span class="ri-name">${esc(r.name)}</span>
          ${r.isDefault ? '<span class="ri-tag">当前默认</span>' : ""}
        </button>`
      )
      .join("");
    list.querySelectorAll(".resume-item").forEach((btn) =>
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        try {
          await zjApi(`/api/resumes/${btn.dataset.id}`, { method: "POST" });
          const p = await zjApi("/api/profile");
          if (p.ok) {
            await zjSetState({
              resume: p.json?.resume,
              updatedAt: p.json?.updatedAt,
              proType: p.json?.proType,
              proExpiresAt: p.json?.proExpiresAt,
              resumeSample: p.json?.resumeSample === true,
            });
            renderLoggedIn(await zjGetState());
          }
        } catch {
          /* 忽略 */
        }
        hideResumePane();
      })
    );
  });
}

function hideResumePane() {
  els.resumePane.hidden = true;
  els.main.hidden = false;
}

async function login() {
  const serverUrl = await currentServer();
  const email = els.email.value.trim();
  const password = els.password.value;
  if (!email || !password) {
    els.error.textContent = "请输入邮箱和密码";
    els.error.hidden = false;
    return;
  }
  els.loginBtn.disabled = true;
  els.loginBtn.textContent = "登录中…";
  els.error.hidden = true;
  try {
    await zjSetState({ serverUrl });
    const tokenResp = await zjApi("/api/auth/token", { method: "POST", body: { email, password } });
    if (!tokenResp.ok || !tokenResp.json?.token) throw new Error("换 token 失败");
    await zjSetState({ token: tokenResp.json.token, email: tokenResp.json.email });
    const profileResp = await zjApi("/api/profile");
    if (!profileResp.ok) throw new Error("获取简历失败");
    const state = await zjSetState({
      resume: profileResp.json?.resume,
      updatedAt: profileResp.json?.updatedAt,
      proType: profileResp.json?.proType,
      proExpiresAt: profileResp.json?.proExpiresAt,
      resumeSample: profileResp.json?.resumeSample === true,
    });
    els.password.value = "";
    renderLoggedIn(state);
    zjTrack("login_success");
    setStatus("登录成功,简历已同步");
  } catch (e) {
    els.error.textContent = e.message;
    els.error.hidden = false;
  } finally {
    els.loginBtn.disabled = false;
    els.loginBtn.textContent = "登录并同步简历";
  }
}

async function fillCurrentPage() {
  setStatus("");
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;
  const resp = await chrome.runtime.sendMessage({ type: "ZJ_FILL_TAB", tabId: tab.id });
  if (resp?.ok) setStatus("已触发填充,请查看网页右下角面板");
  else setStatus("当前页面未检测到可填表单", true);
}

async function init() {
  els.version.textContent = "v" + chrome.runtime.getManifest().version;
  const state = await zjGetState();
  attachListeners();

  // 登录态跟随浏览器 cookie:有会话(已存 token 或 zj_session cookie)则同步并显示,否则显示未登录
  let hasCookie = false;
  try {
    const s = await chrome.runtime.sendMessage({ type: "ZJ_SESSION", url: await currentServer() });
    hasCookie = !!s?.cookie;
  } catch {
    /* 忽略 */
  }
  if (state.token || hasCookie) {
    try {
      const me = await zjApi("/api/auth/me");
      if (me.ok && me.json?.user) {
        if (me.json.user.email) await zjSetState({ email: me.json.user.email });
        await syncResume();
        return;
      }
    } catch {
      /* 会话失效,回落到未登录 */
    }
  }
  renderLoggedOut();
}

function attachListeners() {
  els.loginBtn.addEventListener("click", login);
  els.password.addEventListener("keydown", (e) => e.key === "Enter" && login());
  els.syncBtn.addEventListener("click", syncResume);
  els.switchResumeBtn.addEventListener("click", showResumePane);
  els.resumeBack.addEventListener("click", hideResumePane);
  els.logoutBtn.addEventListener("click", async () => {
    await zjSetState({
      token: undefined,
      resume: undefined,
      email: undefined,
      updatedAt: undefined,
      proType: undefined,
      proExpiresAt: undefined,
    });
    renderLoggedOut();
  });
  els.fillEnabled.addEventListener("change", () => zjSetState({ fillEnabled: els.fillEnabled.checked }));
  els.fillOnlyEmpty.addEventListener("change", () => zjSetState({ fillOnlyEmpty: els.fillOnlyEmpty.checked }));
  els.fillPageBtn.addEventListener("click", fillCurrentPage);
  els.goSiteLink.addEventListener("click", async (e) => {
    e.preventDefault();
    chrome.tabs.create({ url: (await currentServer()) + "/extension" });
  });
  window.addEventListener("zj-401", () => {
    renderLoggedOut();
    els.error.textContent = "登录已过期,请重新登录";
    els.error.hidden = false;
  });
}

init();
