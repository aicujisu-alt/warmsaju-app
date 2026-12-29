// 기기 시험(EngineTest)이 견줄 정답을 만든다. 묶음 파일이 아니라 원본 소스와 Node의 진짜 Intl로 계산한다.
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { report } from "../src/app.ts";
import { NOW, people } from "../tests/people.ts";

const day = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d, 3);
const DATES = [NOW, day(2027, 2, 3), day(2027, 2, 4), day(2027, 5, 20), day(2026, 10, 31)];
const rows = DATES.flatMap((now, i) => people(200, 500 + i).map(({ applyLocalMeanTime: _, ...p }) => {
  const input = JSON.stringify(p);
  return [now, createHash("sha256").update(report(input, now)).digest("hex"), input].join("\t");
}));
writeFileSync(new URL("../../app/src/androidTest/assets/golden.tsv", import.meta.url), rows.join("\n") + "\n");
console.log(rows.length, "명");
