// 职简网申自动填写 background service worker
// 职责:
//  1. 右键菜单「职简:填充当前表单」→ 定向到点击的 frame
//  2. ZJ_FETCH 代理:popup/content script 的 API 请求统一走这里(host_permissions 豁免 CORS)
//  3. ZJ_FILL_TAB:popup「填充当前页面」入口
//  4. 内容脚本未注入的 frame(动态 iframe 等)用 scripting.executeScript 按 frameId 回退注入
"use strict";

const FILL_FILES = ["lib/common.js", "lib/aliases.js", "content/fill.js"];
const ZJ_STORE_KEY = "zj";
const DEFAULT_SERVER = "https://zhijianai.site";

chrome.runtime.onInstalled.addListener((details) => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: "zj-fill",
      title: "职简:填充当前表单",
      contexts: ["page", "frame", "editable"],
    });
  });
  trackInstall(details);
});

// 安装埋点:fire-and-forget,失败静默。serverUrl 未设置时走本地默认,发不出去也无碍。
async function trackInstall(details) {
  try {
    const got = await chrome.storage.local.get(ZJ_STORE_KEY);
    const state = got[ZJ_STORE_KEY] ?? {};
    const savedServer = String(state.serverUrl || DEFAULT_SERVER).replace(/\/+$/, "");
    const server = savedServer === "https://zijian.achenai.com" ? DEFAULT_SERVER : savedServer;
    let cid = state.trackClientId;
    if (!cid) {
      cid = "ext-" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      await chrome.storage.local.set({
        [ZJ_STORE_KEY]: { ...state, trackClientId: cid },
      });
    }
    await fetch(server + "/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: cid,
        session_id: "ext-install",
        name: "extension_install",
        source: "extension",
        payload: { reason: details?.reason || "" },
      }),
    });
  } catch {
    /* 静默 */
  }
}

// ---------- 消息路由 ----------
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg !== "object") return;
  switch (msg.type) {
    case "ZJ_FETCH": {
      (async () => {
        try {
          const options = { ...(msg.options || {}) };
          // 登录态跟随浏览器当前 cookie:服务端 resolveUser 优先 Bearer,
          // 这里把 zj_session cookie 写成 Bearer,网页端切换账号后插件同步即切到新账号。
          try {
            const u = new URL(msg.url);
            const ck = await chrome.cookies.get({ url: u.origin + "/", name: "zj_session" });
            if (ck?.value) {
              options.headers = { ...(options.headers || {}), Authorization: "Bearer " + ck.value };
            }
          } catch {
            /* cookies API 不可用时维持原请求 */
          }
          const res = await fetch(msg.url, options);
          let json = null;
          try {
            json = await res.json();
          } catch {
            /* 非 JSON 响应 */
          }
          sendResponse({ ok: res.ok, status: res.status, json });
        } catch (e) {
          sendResponse({ ok: false, error: String(e?.message || e) });
        }
      })();
      return true; // 异步响应
    }
    case "ZJ_FILL_TAB": {
      ensureAndFill(msg.tabId, null).then((ok) => sendResponse({ ok }));
      return true;
    }
    case "ZJ_MAIN_FILL_FILE": {
      // 北森 Phoenix 假下拉需在页面主世界读写 React fiber;页面 CSP 无 'unsafe-eval',不能用 func(eval 被拦),
      // 改用 files 注入 content/phoenix-main.js(扩展注入豁免页面 CSP)。入参/结果经 DOM 由内容脚本传入读回。
      (async () => {
        try {
          if (!sender?.tab?.id) throw new Error("no-tab");
          const target = { tabId: sender.tab.id, frameIds: [sender.frameId ?? 0] };
          await chrome.scripting.executeScript({
            target,
            world: "MAIN",
            files: ["content/phoenix-main.js"],
          });
          sendResponse({ ok: true });
        } catch (e) {
          sendResponse({ error: String(e?.message || e) });
        }
      })();
      return true;
    }
    case "ZJ_SESSION": {
      // popup 探测浏览器当前是否有 zj_session 会话(避免对未登录用户触发 401)
      (async () => {
        try {
          const origin = String(msg.url || DEFAULT_SERVER).replace(/\/+$/, "");
          const ck = await chrome.cookies.get({ url: origin + "/", name: "zj_session" });
          sendResponse({ cookie: ck?.value || null });
        } catch {
          sendResponse({ cookie: null });
        }
      })();
      return true;
    }
    default:
      return;
  }
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== "zj-fill" || !tab?.id) return;
  ensureAndFill(tab.id, info.frameId ?? null);
});

// ---------- 填充执行:先广播消息,无接收者则按 frameId 注入后重试 ----------
async function ensureAndFill(tabId, frameId) {
  const ok = await trySendFill(tabId, frameId);
  if (!ok) {
    const target = { tabId, ...(frameId != null ? { frameIds: [frameId] } : { allFrames: true }) };
    try {
      await chrome.scripting.executeScript({ target, files: FILL_FILES });
    } catch {
      // frame 可能已销毁或不允许注入,静默失败
    }
    await new Promise((r) => setTimeout(r, 200));
    await trySendFill(tabId, frameId);
  }
  setBadge(tabId);
}

function trySendFill(tabId, frameId) {
  return new Promise((resolve) => {
    let done = false;
    const timer = setTimeout(() => {
      if (!done) {
        done = true;
        resolve(false);
      }
    }, 900);
    chrome.tabs.sendMessage(
      tabId,
      { type: "ZJ_FILL", frameId: frameId ?? null },
      (resp) => {
        if (chrome.runtime.lastError || !resp) {
          clearTimeout(timer);
          if (!done) {
            done = true;
            resolve(false);
          }
          return;
        }
        clearTimeout(timer);
        if (!done) {
          done = true;
          resolve(true);
        }
      }
    );
  });
}

// 填充成功后在扩展角标打勾 5 秒,给用户触觉反馈
function setBadge(tabId) {
  chrome.action.setBadgeBackgroundColor({ tabId, color: "#16a34a" });
  chrome.action.setBadgeText({ tabId, text: "✓" });
  setTimeout(() => chrome.action.setBadgeText({ tabId, text: "" }), 5000);
}
