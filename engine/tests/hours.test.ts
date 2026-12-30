import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateFourPillars, normalizeBirthDate } from "../../../warmsaju/src/manse.ts";
import { calculateSaju } from "../../../warmsaju/src/calculate.ts";
import * as app from "../src/app.ts";
import { SEOUL_OFFSETS } from "../src/tz.ts";

// '두 시간 단위로 고르기'. 고른 시와 사주의 시주가 같아야 한다(2026-12-30 레드팀 P0 1-1).
type Hour = { name: string; from: number; to: number; at: number };
const hours = (y: number, m: number, d: number, longitude: number | null): Hour[] => JSON.parse(app.hours(y, m, d, longitude));
const BRANCHES = ["자시", "축시", "인시", "묘시", "진시", "사시", "오시", "미시", "신시", "유시", "술시", "해시"];
const LONGITUDES = [126.4, 126.98, 127.7, 129.07, 130.9];
const SUMMER = [1948, 1949, 1950, 1951, 1955, 1956, 1957, 1958, 1959, 1960, 1987, 1988]; // 서머타임이 있던 해
const branchAt = (year: number, month: number, day: number, longitude: number, at: number) => {
  const c = normalizeBirthDate({ calendar: "solar", leap: false, timezone: "Asia/Seoul", longitude, year, month, day, hour: Math.floor(at / 60), minute: at % 60, applyLocalMeanTime: true }).calculation;
  return `${calculateFourPillars(c).hour.earthlyBranch}시`;
};

test("고른 시와 시주가 늘 같고, 열두 시가 모두 있다", () => {
  let days = 0;
  // 서머타임이 시작하고 끝난 날(시계를 돌린 날)도 넣는다.
  const turns = SEOUL_OFFSETS.flatMap(([ms, sec]) => (ms === null ? [] : [new Date(ms + sec * 1000)]));
  const dates = [...SUMMER, 1905, 1935, 1962, 1990, 2020].flatMap((year) => Array.from({ length: 28 }, (_, i) => new Date(Date.UTC(year, 0, 1 + i * 13))));
  for (const t of [...dates, ...turns]) {
    const year = t.getUTCFullYear(), m = t.getUTCMonth() + 1, d = t.getUTCDate();
    for (const longitude of LONGITUDES) {
      days++;
      const list = hours(year, m, d, longitude), where = `${year}-${m}-${d} ${longitude}`;
      assert.deepEqual(BRANCHES.filter((b) => !list.some((h) => h.name === b)), [], where);
      for (const h of list) {
        assert(h.from < h.at && h.at < h.to && h.to - h.from <= 180, `${where} ${JSON.stringify(h)}`);
        assert.equal(branchAt(year, m, d, longitude, h.at), h.name, `${where} ${JSON.stringify(h)}`);
      }
    }
  }
  assert(days > 2000);
});

test("서머타임 날에도 풀이에 쓰는 계산이 고른 시와 같다", () => {
  for (const [year, month, day] of [[1950, 7, 15], [1957, 7, 15], [1988, 7, 15], [1990, 7, 15]]) for (const h of hours(year, month, day, null)) {
    const r = calculateSaju({ year, month, day, hour: Math.floor(h.at / 60), minute: h.at % 60, gender: "여", calendar: "solar", applyLocalMeanTime: true, now: new Date(Date.UTC(2026, 11, 30, 3)) });
    assert.equal(BRANCHES["子丑寅卯辰巳午未申酉戌亥".indexOf(r.pillarDetails.hour.branch)], h.name, `${year} ${JSON.stringify(h)}`);
  }
});

test("서머타임이 없는 날의 목록과 가운데 시각은 1.2와 같다", () => {
  const list = hours(1990, 5, 5, null);
  assert.deepEqual(list.map((h) => h.name), [...BRANCHES, "자시"]);
  assert.deepEqual(list.map((h) => h.at), [45, ...Array.from({ length: 11 }, (_, i) => 150 + i * 120), 23 * 60 + 45]);
  assert.deepEqual([list[0].from, list[0].to, list[7].from, list[7].to, list[12].from, list[12].to], [0, 90, 810, 930, 1410, 1440]);
});
