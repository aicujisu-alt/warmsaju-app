// 시험용 가상 인물. 씨앗이 같으면 늘 같은 사람이 나온다. 까다로운 출생을 일부러 많이 섞는다.
import type { SajuInput } from "../../../warmsaju/src/types.ts";
import { lunarToSolar } from "../../../warmsaju/src/calculate.ts";

export const NOW = Date.UTC(2026, 11, 29, 3);

export function people(count: number, seed = 1): SajuInput[] {
  let s = seed;
  const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const pick = <T>(xs: readonly T[]) => xs[int(0, xs.length - 1)];
  const out: SajuInput[] = [];
  while (out.length < count) {
    const kind = out.length % 8;
    const year = kind === 1 ? int(1948, 1961) : kind === 2 ? int(1987, 1988) : int(1930, 2025);
    const p: SajuInput = {
      name: pick(["홍길동", "김하나", "남궁민수", "이 솔", "박<b>&'\""]),
      year, month: int(1, 12), day: int(1, 28), hour: int(0, 23), minute: int(0, 59),
      gender: pick(["남", "여"] as const), calendar: "solar",
      longitude: Math.round((126 + rnd() * 5) * 100) / 100, applyLocalMeanTime: true,
    };
    if (kind === 3) { delete p.hour; delete p.minute; }
    if (kind === 4) p.hour = pick([23, 0]);
    if (kind === 5) { p.month = 2; p.day = pick([3, 4, 5]); }
    if (kind === 6 || kind === 7) p.calendar = "lunar";
    if (kind === 7) {
      const leap = Array.from({ length: 12 }, (_, i) => i + 1).find((m) => { try { lunarToSolar(year, m, 1, true); return true; } catch { return false; } });
      if (!leap) { s = (s + 7919) % 2147483648; continue; }
      p.month = leap; p.leap = true;
    }
    if (rnd() < 0.4) p.situation = { marital: pick(["미혼", "기혼", "이혼", "사별", "이혼·사별"] as const), children: pick(["있음", "없음"] as const), work: pick(["직장인", "자영업·사업", "프리랜서", "학생", "전업주부", "은퇴·쉬는 중"] as const) };
    if (rnd() < 0.1) delete p.name;
    out.push(p);
  }
  return out;
}
