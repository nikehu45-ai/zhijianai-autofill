# 职简 AI · Chrome / Edge 网申自动填写扩展源码（`extension/`）

本目录是 **职简 AI 网申自动填写插件（Manifest V3 · v0.3.2）** 的浏览器加载根目录（直接包含 `manifest.json`）。

- **完整功能介绍、实录动图、界面截图与安装使用步骤**：请查看仓库根目录 **[README.md](../README.md)**
- **底层通信架构、北森/大易/Moka 控件适配原理与 16 条工程避坑手册**：请查看 **[docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md)**

## 快速加载与本地调试

1. 打开 Chrome `chrome://extensions/`（或 Edge `edge://extensions/`），开启 **开发者模式**。
2. 点击 **加载已解压的扩展程序**，直接选择当前 `extension/` 目录。
3. 在仓库根目录运行 `python3 -m http.server 8000`，打开 `http://localhost:8000/extension/test-pages/beisen.html` 或 `generic.html` 即可离线联调全部 12 套仿真校招表单。
4. 打包发布运行仓库根目录下的 `node scripts/package-extension.mjs`，产物为 `public/zhijian-extension.zip`。
