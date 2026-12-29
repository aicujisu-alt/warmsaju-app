// QuickJS에는 Intl이 없다. 엔진은 Asia/Seoul 시각 변환에만 Intl을 쓰므로 그만큼만 채운다.
import { SEOUL_OFFSETS } from "./tz.ts";

export function seoulOffsetSeconds(ms: number): number {
  let offset = SEOUL_OFFSETS[0][1];
  for (const [from, seconds] of SEOUL_OFFSETS) {
    if (from !== null && ms < from) break;
    offset = seconds;
  }
  return offset;
}

export class SeoulDateTimeFormat {
  constructor(_locale?: unknown, options?: { timeZone?: string }) {
    const zone = options?.timeZone ?? "Asia/Seoul";
    if (zone !== "Asia/Seoul") throw new RangeError(`지원하지 않는 시간대: ${zone}`);
  }
  format(): string {
    return "";
  }
  formatToParts(date: Date | number): { type: string; value: string }[] {
    const ms = Math.floor(+date / 1000) * 1000;
    const d = new Date(ms + seoulOffsetSeconds(ms) * 1000);
    const part = (type: string, value: number) => ({ type, value: String(value).padStart(2, "0") });
    return [
      part("year", d.getUTCFullYear()),
      part("month", d.getUTCMonth() + 1),
      part("day", d.getUTCDate()),
      part("hour", d.getUTCHours()),
      part("minute", d.getUTCMinutes()),
      part("second", d.getUTCSeconds()),
    ];
  }
}

const g = globalThis as { Intl?: unknown };
g.Intl ??= { DateTimeFormat: SeoulDateTimeFormat };
