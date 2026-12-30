// 앱이 부르는 함수. 주고받는 값은 모두 JSON 글자열이다.
import "./intl.ts";
import { lunarToSolar } from "../../../warmsaju/src/calculate.ts";
import { EARTHLY_BRANCHES_KO } from "../../../warmsaju/src/constants.ts";
import { normalizeBirthDate } from "../../../warmsaju/src/manse.ts";
import { toView } from "./view.ts";

// 엔진은 본문의 'OO님'에 이름을 넣을 때 HTML 특수문자를 처리하지 않는다.
// 자리표시 글자로 계산하고 마지막에 이름을 넣어, 어떤 이름이든 글이 깨지지 않게 한다.
export const NAME = "\uE000";

export function report(inputJson: string, nowMs: number): string {
  const { name, ...input } = JSON.parse(inputJson);
  const { view } = toView({ ...input, name: name ? NAME : undefined }, new Date(nowMs));
  return JSON.stringify(view).split(NAME).join(JSON.stringify(name ?? "").slice(1, -1));
}

// 음력 날짜의 양력. 입력 화면에서 바로 확인시킨다.
export function toSolar(year: number, month: number, day: number, leap: boolean): string {
  return JSON.stringify(lunarToSolar(year, month, day, leap));
}

// 그날의 열두 시를 시계 시각(분)으로 나눈 목록. 서머타임과 지역 보정을 엔진의 계산 그대로 따라가, at을 넣으면 시주가 그 시가 된다.
// 자정에 걸린 시는 날짜가 갈려 둘로 나뉜다. 20분이 안 되는 토막은 빼고, 보이는 범위는 30분 단위로 맞춘다.
export function hours(year: number, month: number, day: number, longitude: number | null): string {
  const branch = (minute: number) => {
    const c = normalizeBirthDate({ calendar: "solar", leap: false, timezone: "Asia/Seoul", longitude: longitude ?? undefined, year, month, day, hour: Math.floor(minute / 60), minute: minute % 60, applyLocalMeanTime: true }).calculation;
    return Math.floor((c.hour * 60 + c.minute + 60) / 120) % 12;
  };
  const near = (minute: number, unit: number) => Math.round(minute / unit) * unit;
  const out: { name: string; from: number; to: number; at: number }[] = [];
  let from = 0, now = branch(0);
  const close = (to: number, next: number) => {
    if (to - from >= 20) out.push({ name: `${EARTHLY_BRANCHES_KO[now]}시`, from: near(from, 30), to: near(to, 30), at: near((from + to) / 2, 15) });
    [from, now] = [to, next];
  };
  // 30분마다 보고, 시가 바뀐 구간에서만 바뀐 분을 좁혀 찾는다.
  for (let t = 30; t <= 1440; t += 30) {
    const end = Math.min(t, 1439), next = branch(end);
    if (next === now) continue;
    let a = t - 30, b = end;
    while (b - a > 1) { const mid = (a + b) >> 1; if (branch(mid) === now) a = mid; else b = mid; }
    close(b, next);
  }
  close(1440, now);
  return JSON.stringify(out);
}

// 음력 한 해의 달 길이와 윤달. 입력 창이 없는 날짜를 고르지 못하게 한다.
export function lunarYear(year: number): string {
  const exists = (month: number, day: number, leap: boolean) => {
    try {
      lunarToSolar(year, month, day, leap);
      return true;
    } catch {
      return false;
    }
  };
  const days = Array.from({ length: 12 }, (_, i) => (exists(i + 1, 30, false) ? 30 : 29));
  const leapMonth = days.findIndex((_, i) => exists(i + 1, 1, true)) + 1;
  return JSON.stringify({ days, leapMonth, leapDays: leapMonth ? (exists(leapMonth, 30, true) ? 30 : 29) : 0 });
}
