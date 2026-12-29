// Node의 시간대 자료에서 Asia/Seoul 전환 시각을 뽑아 src/tz.ts를 만든다. QuickJS에는 Intl이 없다.
import { writeFileSync } from "node:fs";
const f = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
const offset = (ms) => {
  const v = Object.fromEntries(f.formatToParts(ms).map((p) => [p.type, +p.value]));
  return (Date.UTC(v.year, v.month - 1, v.day, v.hour, v.minute, v.second) - ms) / 1000;
};
const rows = [];
let t = Date.UTC(1890, 0, 1), cur = offset(t);
rows.push([null, cur]);
for (const end = Date.UTC(2101, 0, 1); t < end; t += 864e5) {
  const next = offset(t + 864e5);
  if (next === cur) continue;
  let lo = t, hi = t + 864e5;
  while (hi - lo > 1000) { const mid = Math.floor((lo + hi) / 2000) * 1000; offset(mid) === cur ? (lo = mid) : (hi = mid); }
  rows.push([hi, next]);
  cur = next;
}
writeFileSync(new URL("../src/tz.ts", import.meta.url), `// scripts/tz.mjs가 만든 파일(tzdata ${process.versions.tz}). 손으로 고치지 않는다.
// [이 시각(UTC ms)부터, UTC와의 차이(초)]
export const SEOUL_OFFSETS: [number | null, number][] = ${JSON.stringify(rows)};\n`);
console.log(rows.length, "구간, tzdata", process.versions.tz);
