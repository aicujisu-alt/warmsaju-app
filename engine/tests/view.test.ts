import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateSaju } from "../../../warmsaju/src/calculate.ts";
import type { Block, Span } from "../src/report.ts";
import { STEM_ELEMENT } from "../src/policy.ts";
import { tone } from "../src/tone.ts";
import { build, toView, type View, type ViewBlock } from "../src/view.ts";
import { NOW, people } from "./people.ts";

const join = (s: Span[]) => s.map((x) => x.t).join("");
const letters = (s: string) => s.replace(/[^가-힣一-龥0-9A-Za-z①-⑳]/g, "");
const day = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d, 3);
// 11~1월은 문구가 다른 '연말 분기'라 평소 날짜를 함께 돌린다.
const DATES = [NOW, day(2027, 2, 3), day(2027, 2, 4), day(2027, 5, 20), day(2026, 10, 31), day(2026, 11, 1)];
const anon = (n: number, seed: number) => people(n, seed).map(({ name, ...p }) => p as Parameters<typeof toView>[0]);
const RUNS = DATES.flatMap((ms, i) => anon(120, 100 + i).map((p) => ({ p, now: new Date(ms), ...toView(p, new Date(ms)) })));
const timing = (v: View) => v.parts.find((p) => p.title === "시기와 흐름")!;
const say = (p: object, now: Date) => `${JSON.stringify(p)} ${now.toISOString()}`;

const viewText = (b: ViewBlock): string => {
  switch (b.k) {
    case "p": return b.h + join(b.s);
    case "cards": return b.title + b.items.map((c) => c.k + c.v).join("");
    case "decades": return b.items.map((d) => d.head + d.ganzhi + d.verdict + d.basis + join(d.s)).join("");
    case "years": return b.title + b.items.map((y) => `${y.year}${y.topic}할일${y.todo}${y.when ? `결정하기좋은때${y.when}` : ""}${y.watch}${y.basis}`).join("");
    case "months": return b.title + b.items.map((m) => m.range + m.say + m.ganzhi + m.tenGod + m.stage).join("");
  }
};
const allText = (v: View) => letters(v.parts.map((p) => p.title + join(p.aha) + p.sections.map((s) => s.name + s.title + s.blocks.map(viewText).join("")).join("")).join("") + v.checks.map((c) => c.text).join(""));

const sourceTexts = (b: Block): string[] => {
  switch (b.k) {
    case "p": return join(b.s).split("\n");
    case "list": return b.items;
    case "cards": return b.items.flatMap((c) => [c.k, c.v]);
    case "decades": return b.items.flatMap((d) => [d.head, d.basis, join(d.s)]);
    case "years": return b.items.flatMap((y) => [y.topic, y.todo.replace("할 일 — ", ""), y.watch.replace("살필 것 — ", ""), y.basis.split(" · ").slice(0, -1).join(" · ")]);
    case "months": return b.items.map((m) => m.ganzhi + m.tenGod + m.stage);
  }
};

test("까닭 없이 사라진 문장이 없다", () => {
  for (const { p, now, view, edits, base } of RUNS) {
    const have = allText(view), froms = edits.map((e) => ({ ...e, l: letters(e.from) }));
    const known = (text: string, seen: string[] = []): boolean => {
      const t = letters(text);
      if (!t || have.includes(letters(tone(text)))) return true;
      // 고친 글이 또 고쳐졌을 수 있어 끝까지 따라간다.
      if (froms.some((e) => e.l.includes(t) && !seen.includes(e.l) && (!e.to || known(e.to, [...seen, e.l])))) return true;
      const each = text.replace(/^(할 일|\d+세~\d+세) — /, "").split(/(?<=[.!?])\s+|\n/); // 문장마다 다른 까닭으로 빠질 수 있다.
      return (each.length > 1 || each[0] !== text) && each.every((x) => known(x, seen));
    };
    for (const part of base.report.parts) for (const text of [join(part.aha), ...part.sections.flatMap((s) => s.blocks.flatMap(sourceTexts))])
      assert(known(text) || /^미리 알려 드릴 점/.test(text), `${say(p, now)}\n사라진 글: ${text}`);
  }
});

test("어른이고 시각을 알면 정해 둔 까닭 말고는 빠지는 문장이 없다", () => {
  let seen = 0;
  for (const { p, now, view, edits, base } of RUNS) if (!view.minor && p.hour !== undefined) {
    seen++;
    const why = new Set(edits.filter((e) => !e.to).map((e) => e.why));
    for (const w of why) assert(["90세 이후 주의 구간", "90세 이후 구간", "85세 이후 건강 구간", "건강 조언과 부딪히는 권유", ...(p.situation ? ["처지에 맞춘 말"] : [])].includes(w), `${say(p, now)} ${w}`);
    for (const n of base.notices.filter((x) => !x.startsWith("태어난 시각이 절기"))) assert(view.checks.some((c) => c.text === tone(n)), n);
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
    assert.equal(view.parts.length, 8);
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
    const text = timing(view).sections.flatMap((s) => s.blocks).flatMap((b) => (b.k === "p" ? [join(b.s)] : [])).join("\n");
    const rows = timing(view).sections.flatMap((s) => s.blocks).flatMap((b) => (b.k === "years" ? b.items : []));
    for (const [, y] of text.matchAll(/(\d{4})년은 조심할 해예요/g)) {
      const row = rows.find((r) => r.year.startsWith(y));
      if (row) assert.equal(row.verdict, "조심", say(p, now));
    }
  }
});

test("시각을 모르면 열두 시각 가운데 하나라도 다른 문단에 표시가 붙는다", () => {
  let marked = 0, plain = 0;
  for (const { p, now, view } of RUNS.filter((x) => x.p.hour === undefined).slice(0, 40)) {
    assert(view.pillars[0].unknown);
    assert.equal(view.elements.reduce((a, e) => a + e.count, 0), 6);
    assert.equal(view.checks[0].title, "태어난 시각을 몰라요");
    const other = [0, 4, 8, 12, 16, 20].map((hour) => letters(build({ ...p, hour, minute: 50 }, now, true).parts.flatMap((x) => x.sections).flatMap((s) => s.blocks).flatMap(sourceTexts).map((t) => tone(t)).join("\n")));
    for (const { s, b } of view.parts.flatMap((x) => x.sections).flatMap((s) => s.blocks.map((b) => ({ s, b })))) if (b.k === "p" && b.s.length) {
      if (b.varies || s.varies || join(b.s).includes("시각을 알아야")) { marked++; continue; }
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
  assert(at({ year: 1990, month: 5, day: 6, hour: 11, minute: 35 }).some((c) => c.title.startsWith("태어난 시의 경계")));
  assert(at({ year: 2001, month: 11, day: 7, hour: 23, minute: 50 }).some((c) => c.title.startsWith("밤 11시대") && c.options[1].ganzhi === "甲戌"));
  assert(at({ year: 1990, month: 5, day: 6, hour: 9, longitude: undefined }).some((c) => c.title === "태어난 곳을 몰라요"));
});

test("본문은 모두 해요체다", () => {
  for (const { p, now, view } of RUNS) {
    const text = JSON.stringify(view);
    const bad = /.{0,30}(니다(?![가-힣])|[았었했됐났갔왔있였겠렸졌봤]아요|이이에요|[ㄱ-ㅎㅏ-ㅣ]).{0,10}/.exec(text);
    assert(!bad, `${say(p, now)}\n${bad?.[0]}`);
  }
});

test("시기와 흐름은 계산 용어가 아니라 생활 이야기로 말한다", () => {
  for (const { p, now, view } of RUNS) {
    const bad = /.{0,40}(꺼리는 쪽|돕는 쪽이라|완충이 되어줘|불어나요|의 에너지[가를]|그나마|화두|주의가 필요한).{0,20}/.exec(timing(view).sections.flatMap((s) => s.blocks).map(viewText).join("\n") + join(timing(view).aha));
    assert(!bad, `${say(p, now)}\n${bad?.[0]}`);
  }
});

test("아이의 풀이에는 어른의 생활이 나오지 않는다", () => {
  for (const { p, now, view } of RUNS) if (view.minor) {
    const text = view.parts.filter((x) => x !== timing(view)).map((x) => join(x.aha) + x.sections.flatMap((s) => s.blocks).map(viewText).join("\n")).join("\n");
    const bad = /.{0,30}(이성·사교|출장|과로|검진|마감|자격증|연수 하나|신살|당신|돈이 얽히는|빌려주고|삼재|한판 크게|배포|아랫사람|조직|직장|전문성|통장).{0,20}/.exec(text);
    assert(!bad, `${say(p, now)}\n${bad?.[0]}`);
    assert(view.parts[0].aha.length);
  }
});

test("조심할 10년 안의 순조로운 해에는 두 흐름을 잇는 말이 붙는다", () => {
  let seen = 0;
  for (const { p, now, view, base } of RUNS) if (!view.minor && p.hour !== undefined) {
    const blocks = timing(view).sections.flatMap((s) => s.blocks), rows = blocks.flatMap((b) => (b.k === "years" ? b.items : []));
    const hard = base.r.daeun.list.filter((d) => d.fortune.verdict === "흉");
    const within = rows.filter((y) => { const a = Number(/\((\d+)세\)/.exec(y.year)![1]); return y.verdict === "순조" && hard.some((d) => a >= d.startAge && a <= d.endAge); });
    assert.equal(rows.filter((y) => y.todo.includes("숨통이 트여요")).length, within.length ? 1 : 0, say(p, now));
    if (!within.length || view.age > 85) continue; // 아흔 넘어 시작하는 10년은 칸이 없다.
    seen++;
    assert(blocks.some((b) => (b.k === "p" && /숨통이 트여요\. 꼭 정할 일은/.test(join(b.s))) || (b.k === "decades" && b.items.some((d) => /숨통이 트여요\. 꼭 정할 일은/.test(join(d.s))))), say(p, now));
  }
  assert(seen > 50, String(seen));
});

test("지나온 10년 칸은 모두 글이 있고, 계약·운전 주의는 일흔다섯 전까지만 한다", () => {
  for (const { p, now, view } of RUNS) for (const b of timing(view).sections.flatMap((s) => s.blocks)) if (b.k === "decades") for (const d of b.items) {
    assert(d.s.length, `${say(p, now)} ${d.head}`);
    if (parseInt(d.head) >= 75) assert(!/운전|보증|큰 계약/.test(join(d.s)), `${say(p, now)} ${join(d.s)}`);
  }
});

test("음력 섣달에 태어나도 나이는 양력 생일로 센다", () => {
  const { view } = toView({ year: 1990, month: 12, day: 20, hour: 10, gender: "남", calendar: "lunar", longitude: 126.98 }, new Date(NOW));
  assert.equal(view.basis[0].v, "음력 1990년 12월 20일 → 양력 1991년 2월 4일");
  const rows = timing(view).sections.flatMap((s) => s.blocks).flatMap((b) => (b.k === "years" ? b.items : []));
  assert.equal(rows[0].year, "2027년(36세)");
});

test("지나온 해의 답은 생활의 말이고, 근거는 따로 있다", () => {
  for (const { p, now, view } of RUNS) for (const q of view.past) {
    assert(!/[一-龥]|자리와 정면|기운이/.test(q.why), `${say(p, now)} ${q.why}`);
    assert(/[一-龥]{2}/.test(q.basis), `${say(p, now)} ${q.basis}`);
  }
});

test("시각을 모르면 가장 많이 나온 쪽으로 읽고, 태어난 시를 아는 척하지 않는다", () => {
  for (const { p, now, view, base } of RUNS.filter((x) => x.p.hour === undefined)) {
    const count = new Map<string, number>();
    for (let i = 0; i < 12; i++) { const e = STEM_ELEMENT[build({ ...p, hour: i * 2, minute: 50 }, now).r.advanced.yongsin[0]]; count.set(e, (count.get(e) ?? 0) + 1); }
    assert.equal(count.get(STEM_ELEMENT[base.r.advanced.yongsin[0]]), Math.max(...count.values()), say(p, now));
    const bad = /.{0,30}(태어난 시 자리|여덟 글자 가운데|낮 12시로).{0,20}/.exec(JSON.stringify(view));
    assert(!bad, `${say(p, now)}\n${bad?.[0]}`);
  }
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
