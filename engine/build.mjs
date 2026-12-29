// 엔진과 어댑터를 묶어 앱 자산으로 넣는다.
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const saju = fileURLToPath(new URL("../../warmsaju/", import.meta.url));
const git = (...a) => execFileSync("git", ["-C", saju, ...a], { encoding: "utf8" }).trim();
const version = git("rev-parse", "--short", "HEAD") + (git("status", "--porcelain", "--", "src") ? "+수정" : "");
const outfile = `${here}../app/src/main/assets/engine.js`;
await build({
  entryPoints: [`${here}src/app.ts`],
  bundle: true,
  format: "iife",
  globalName: "SajuApp",
  target: "es2020",
  minify: true,
  charset: "utf8",
  legalComments: "none",
  outfile,
});
writeFileSync(`${here}../app/src/main/assets/engine-version.txt`, version);
console.log("warmsaju", version);
