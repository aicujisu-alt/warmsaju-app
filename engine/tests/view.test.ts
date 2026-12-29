import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateSaju } from "../../../warmsaju/src/calculate.ts";
import type { Block, Span } from "../src/report.ts";
import { build, toView, type View, type ViewBlock } from "../src/view.ts";
import { NOW, people } from "./people.ts";

const join = (s: Span[]) => s.map((x) => x.t).join("");
const letters = (s: string) => s.replace(/[^가-힣一-龥0-9A-Za-z①-⑳]/g, "");
const day = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d, 3);
// 11~1월은 문구가 다른 '연말 분기'라 평소 날짜를 함께 돌린다.
const DATES = [NOW, day(2027, 2, 3), day(2027, 2, 4), day(2027, 5, 20), day(2026, 10, 31), day(2026, 11, 1)];
const anon = (n: number, seed: number) => people(n, seed).map(({ name, ...p }) => p as Parameters<typeof toView>[0]);
const RUNS = DATES.flatMap((ms, i) => anon(120, 100 + i).map((p) => ({ p, now: new Date(ms), ...toView(p, new Date(ms)) })));
const say = (p: object, now: Date) => `${JSON.stringify(p)} ${now.toISOString()}`;

const viewText = (b: ViewBlock): string => {
  switch (b.k) {
    case "p": return b.h + join(b.s);
    case "cards": return b.title + b.items.map((c) => c.k + c.v).join("");
    case "decades": return b.items.map((d) => d.head + d.ganzhi + d.verdict + d.basis + join(d.s)).join("");
    case "years": return b.title + b.items.map((y) => `${y.year}${y.name}${y.topic}할일${y.todo}${y.when ? `결정하기좋은때${y.when}` : ""}${y.watch}${y.basis}`).join("");
    case "months": return b.title + b.items.map((m) => m.range + m.ganzhi + m.tenGod + m.stage + m.verdict).join("");
  }
};
const allText = (v: View) => letters(v.parts.map((p) => p.title + join(p.aha) + p.sections.map((s) => s.name + s.title + s.blocks.map(viewText).join("")).join("")).join("") + v.checks.map((c) => c.text).join(""));

const sourceTexts = (b: Block): string[] => {
  switch (b.k) {
    case "p": return join(b.s).split("\n");
    case "list": return b.items;
    case "cards": return b.items.flatMap((c) => [c.k, c.v]);
    case "decades": return b.items.flatMap((d) => [d.head, d.basis, join(d.s)]);
    case "years": return b.items.flatMap((y) => [y.topic, y.todo, y.watch.replace("살필 것 — ", ""), y.basis]);
    case "months": return b.items.map((m) => m.ganzhi + m.tenGod + m.stage + m.verdict);
  }
};

test("까닭 없이 사라진 문장이 없다", () => {
  for (const { p, now, view, edits } of RUNS) {
    const have = allText(view), { report } = build(p, now);
    const known = (text: string, depth = 0): boolean => {
      const t = letters(text);
      if (!t || have.includes(t)) return true;
      if (depth > 4) return false;
      return edits.some((e) => letters(e.from).includes(letters(text)) && (!e.to || known(e.to, depth + 1)));
    };
    for (const part of report.parts) for (const text of [join(part.aha), ...part.sections.flatMap((s) => s.blocks.flatMap(sourceTexts))])
      assert(known(text) || /^미리 알려 드릴 점/.test(text), `${say(p, now)}\n사라진 글: ${text}`);
  }
});

test("19~64세이고 시각을 아는 사람은 빠지는 문장이 없다", () => {
  let seen = 0;
  for (const { p, now, view, edits } of RUNS) if (view.age >= 19 && view.age < 65 && p.hour !== undefined) {
    seen++;
    assert.deepEqual(edits.filter((e) => !e.to && e.why !== "90세 이후 주의 구간"), [], say(p, now));
    const { notices } = build(p, now);
    for (const n of notices.filter((x) => !x.startsWith("태어난 시각이 절기"))) assert(view.checks.some((c) => c.text === n));
  }
  assert(seen > 200);
});

test("19세 미만에게 결혼·돈·직장 이야기를 하지 않는다", () => {
  let seen = 0;
  for (const { p, now, view } of RUNS) if (view.minor) {
    seen++;
    assert(view.notice);
    const near = JSON.stringify({ ...view, notice: "", parts: view.parts.map((x) => ({ ...x, sections: x.sections.map((s) => ({ ...s, blocks: s.blocks.filter((b) => b.k !== "decades")
      // 스무 살이 된 뒤의 해는 어른의 문장이 맞다.
      .map((b) => (b.k === "years" ? { ...b, items: b.items.filter((y) => Number(/\((\d+)세\)/.exec(y.year)![1]) < 20) } : b)) })) })) });
    const bad = /.{20}(배우자|결혼|이직|부업|보증|동업|재물의|수입|투자|직군|아내|남편|계약).{10}/.exec(near);
    assert(!bad, `${say(p, now)}\n${bad?.[0]}`);
  }
  assert(seen > 60);
});

test("빈 장, 빈 미리보기, 상담 말투가 없다", () => {
  for (const { p, now, view } of RUNS) {
    assert.equal(view.parts.length, 7);
    for (const part of view.parts) {
      assert(part.preview && !/미리 알려|건너뛰고/.test(part.preview), say(p, now));
      assert(part.sections.length);
      for (const s of part.sections) {
        assert(s.blocks.length && s.title && s.name, `${say(p, now)} ${s.name}`);
        for (const b of s.blocks) if (b.k === "p") {
          assert(b.h || b.s.length);
          assert.equal(join(b.s), join(b.s).trim());
          assert(join(b.s).length < 260, `너무 긴 문단 ${join(b.s).length}: ${join(b.s)}`);
          assert(!b.s.some((x) => x.t.includes("\n")));
        }
      }
    }
    const bad = /.{0,30}(undefined|NaN|\[object|현재 대운|리포트|드릴게요|드립니다|다음 상담|(?<!괜찮지 않아'도 )알려 주세요|윗줄|위 표|만세력 검증|<|&[a-z]+;).{0,20}/.exec(JSON.stringify(view));
    assert(!bad, `${say(p, now)}\n${bad?.[0]}`);
  }
});

test("본문의 해마다 판정 이름이 표와 같다", () => {
  for (const { p, now, view } of RUNS) {
    const text = view.parts[5].sections.flatMap((s) => s.blocks).flatMap((b) => (b.k === "p" ? [join(b.s)] : [])).join("\n");
    const rows = view.parts[5].sections.flatMap((s) => s.blocks).flatMap((b) => (b.k === "years" ? b.items : []));
    for (const [, y] of text.matchAll(/(\d{4})년은 주의가 필요한 해입니다/g)) {
      const row = rows.find((r) => r.year.startsWith(y));
      if (row) assert.equal(row.verdict, "주의", say(p, now));
    }
  }
});

test("시각을 모르면 열두 시각 가운데 하나라도 다른 문단에 표시가 붙는다", () => {
  let marked = 0, plain = 0;
  for (const { p, now, view } of RUNS.filter((x) => x.p.hour === undefined).slice(0, 40)) {
    assert(view.pillars[0].unknown);
    assert.equal(view.elements.reduce((a, e) => a + e.count, 0), 6);
    assert.equal(view.checks[0].title, "태어난 시각을 몰라요");
    const other = [1, 5, 9, 13, 17, 21].map((hour) => allText(toView({ ...p, hour, minute: 50 }, now).view));
    for (const b of view.parts.flatMap((x) => x.sections).flatMap((s) => s.blocks)) if (b.k === "p" && b.s.length) {
      if (b.varies) { marked++; continue; }
      plain++;
      for (const o of other) assert(o.includes(letters(join(b.s))), `${say(p, now)}\n표시가 없는데 다르다: ${join(b.s)}`);
    }
  }
  assert(marked > 100 && plain > 100, `${marked} ${plain}`);
});

test("경계에 태어나면 달라지는 글자를 함께 보인다", () => {
  const at = (p: object) => toView({ gender: "여", longitude: 126.98, ...p } as Parameters<typeof toView>[0], new Date(NOW)).view.checks;
  // 2019년 입춘은 2월 4일 12시 14분(한국천문연구원). 엔진 값과 몇 분 다르다.
  const term = at({ year: 2019, month: 2, day: 4, hour: 12, minute: 10 }).find((c) => c.title.startsWith("절기 경계"));
  assert.deepEqual(term?.options.map((o) => o.ganzhi), ["戊戌 乙丑", "己亥 丙寅"]);
  assert.equal(at({ year: 2019, month: 2, day: 4 }).filter((c) => c.title.startsWith("절기가 바뀐 날")).length, 1);
  assert(at({ year: 1990, month: 5, day: 6, hour: 11, minute: 35 }).some((c) => c.title.startsWith("시주가 바뀌는 경계")));
  assert(at({ year: 2001, month: 11, day: 7, hour: 23, minute: 50 }).some((c) => c.title.startsWith("밤 11시대") && c.options[1].ganzhi === "甲戌"));
  assert(at({ year: 1990, month: 5, day: 6, hour: 9, longitude: undefined }).some((c) => c.title === "태어난 곳을 몰라요"));
});

test("계산 근거가 시계 시각부터 순서대로 이어진다", () => {
  const { basis } = toView({ year: 1987, month: 6, day: 12, hour: 14, minute: 30, gender: "여", calendar: "lunar", leap: true, longitude: 129.08 }, new Date(NOW)).view;
  assert.deepEqual(basis.slice(0, 4).map((x) => x.v), ["음력 1987년 윤6월 12일 → 양력 1987년 8월 6일", "14:30", "서머타임 −60분, 지역 보정 −23분 41초 (동경 129.08도)", "13:06:19"]);
});

// 엔진 없이 육십갑자를 날수로 세어 얻은 값. 엔진이 바뀌어도 이 값은 바뀌면 안 된다.
test("이미 알려진 사주와 같다", () => {
  const pillars = (year: number, month: number, d: number, hour: number, minute = 0) => {
    const r = calculateSaju({ year, month, day: d, hour, minute, gender: "남", longitude: 126.98, applyLocalMeanTime: true, now: new Date(NOW) });
    return [r.pillars.year, r.pillars.month, r.pillars.day, r.pillars.hour].join(" ");
  };
  assert.equal(pillars(2000, 1, 1, 12), "己卯 丙子 戊午 戊午");
  assert.equal(pillars(2024, 2, 4, 12), "癸卯 乙丑 戊戌 戊午"); // 입춘(17:27) 전
  assert.equal(pillars(2024, 2, 4, 18), "甲辰 丙寅 戊戌 辛酉"); // 입춘 뒤
  assert.equal(pillars(1984, 2, 5, 12), "甲子 丙寅 己巳 庚午");
});
