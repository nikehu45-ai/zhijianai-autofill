#!/usr/bin/env node
// 打包插件:extension/ → public/zhijian-extension.zip
// 只改打包副本:去 manifest.key、排除 e2e/test-pages/开发文件;源目录不动。
import {
  cpSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "extension");
const tmp = path.join(root, ".extension-pack-tmp");
const out = path.join(root, "public", "zhijian-extension.zip");

const EXCLUDE = new Set([
  "e2e",
  "test-pages",
  "gen_icons.py",
  "README.md",
  ".DS_Store",
]);

rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });

cpSync(src, tmp, {
  recursive: true,
  filter: (s) => {
    const rel = path.relative(src, s);
    if (!rel) return true;
    return (
      !rel.split(path.sep).some((p) => EXCLUDE.has(p)) && !rel.endsWith(".zip")
    );
  },
});

// 开发期固定扩展 ID,仅 E2E 用;打包副本必须去掉
const manifestPath = path.join(tmp, "manifest.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
delete manifest.key;
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");

mkdirSync(path.dirname(out), { recursive: true });
rmSync(out, { force: true });
execFileSync("zip", ["-r", "-X", "-q", out, "."], { cwd: tmp, stdio: "inherit" });

const size = statSync(out).size;
const listing = execFileSync("unzip", ["-l", out], { encoding: "utf8" });
if (size >= 200 * 1024) {
  throw new Error(`zip 过大: ${(size / 1024).toFixed(1)}KB`);
}
if (listing.includes("e2e/") || listing.includes("test-pages/")) {
  throw new Error("zip 仍包含 e2e/test-pages");
}
const packedManifest = JSON.parse(
  execFileSync("unzip", ["-p", out, "manifest.json"], { encoding: "utf8" })
);
if (packedManifest.key) throw new Error("manifest 仍含 key");

rmSync(tmp, { recursive: true, force: true });
console.log(
  `packaged: public/zhijian-extension.zip (${(size / 1024).toFixed(1)}KB, v${packedManifest.version}, no key, no e2e)`
);
