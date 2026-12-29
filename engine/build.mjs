// 엔진과 어댑터를 묶어 앱 자산으로 넣는다.
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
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
// 뒤에 묶음 파일의 지문을 붙인다. 어댑터만 바뀌어도 홈 카드가 새로 만들어진다.
const stamp = `${version}-${createHash("sha256").update(readFileSync(outfile)).digest("hex").slice(0, 8)}`;
writeFileSync(`${here}../app/src/main/assets/engine-version.txt`, stamp);
console.log("warmsaju", stamp);
