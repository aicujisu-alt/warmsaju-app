// 앱이 부르는 함수. 주고받는 값은 모두 JSON 글자열이다.
import "./intl.ts";
import { lunarToSolar } from "../../../warmsaju/src/calculate.ts";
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
