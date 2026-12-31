// 2026-12-31 점신과 견준 레드팀의 결론: 새해의 말이 곳마다 같고, 미루라고 하지 않고, 나이와 처지에 맞는지 본다. 2027년 화면과 홈의 이달 한 줄도 여기서 본다.
import { strict as assert } from "node:assert";
import { test } from "node:test";
import type { Span } from "../src/report.ts";
import { toView, type View, type ViewBlock } from "../src/view.ts";
import { people } from "./people.ts";

const join = (s: Span[]) => s.map((x) => x.t).join("");
type Input = Parameters<typeof toView>[0];
const at = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d, 3));
const WINTER = at(2026, 12, 31), MAY = at(2027, 5, 20);
const run = ({ name: _, ...p }: Input, now: Date) => ({ p, now, ...toView(p as Input, now) });
const known = (n: number, seed: number) => people(n, seed).filter((p) => p.hour !== undefined) as Input[];
const ALL = [...known(420, 41).map((p) => run(p, WINTER)), ...known(160, 43).map((p) => run(p, MAY)), ...known(120, 47).map((p) => run(p, at(2027, 1, 20)))];
const UNKNOWN = [WINTER, MAY].flatMap((now, i) => (people(240, 53 + i).filter((p) => p.hour === undefined) as Input[]).map((p) => run(p, now)));
const work = (w: string, n: number, seed: number, from: number, to: number) => known(n, seed).filter((p) => p.year >= from && p.year <= to).map((p) => run({ ...p, situation: { ...p.situation, work: w } } as Input, WINTER));
const who = (x: { p: object; now: Date }) => `${JSON.stringify(x.p)} ${x.now.toISOString().slice(0, 10)}`;

const sections = (v: View) => v.parts.flatMap((x) => x.sections);
const blocks = (v: View): ViewBlock[] => sections(v).flatMap((s) => s.blocks);
const text = (b: ViewBlock): string => b.k === "p" ? `${b.h} — ${join(b.s)}` : b.k === "cards" ? [b.title, ...b.items.map((c) => `${c.k} ${c.v}`)].join("\n") : b.k === "decades" ? b.items.map((d) => join(d.s)).join("\n")
  : b.k === "years" ? [b.note, ...b.items.flatMap((y) => [y.topic, y.todo, y.watch])].join("\n") : b.items.map((m) => m.say).join("\n");
const body = (v: View) => [v.line, v.me, v.need, v.needWhy, v.habit, v.next, ...v.now, ...v.past.flatMap((q) => [q.q, q.why]), ...v.parts.flatMap((x) => [x.bridge, x.preview, join(x.aha)]), ...sections(v).map((s) => s.title), ...blocks(v).map(text)].join("\n");
const near = (s: string, re: RegExp) => new RegExp(`.{0,50}(?:${re.source}).{0,40}`).exec(s)?.[0];
const table = (v: View) => sections(v).find((s) => s.blocks.some((b) => b.k === "years"))!;
const rows = (v: View) => blocks(v).flatMap((b) => (b.k === "years" ? b.items : []));
const months = (v: View) => blocks(v).flatMap((b) => (b.k === "months" ? b.items : []));
const closing = (v: View) => blocks(v).map((b) => (b.k === "p" ? join(b.s) : "")).find((t) => t.startsWith("③"))!;
const hard = (v: View) => /조심|살핌/.test(rows(v)[0].verdict);
const CARE = "치료나 만기처럼 날짜가 정해진 일은 제때 하세요.";

test("요약에서 결정을 조심하라고 하면, 치료나 만기는 제때 하라는 말이 함께 있다", () => {
  let seen = 0, free = 0;
  for (const x of ALL) if (!x.view.minor) {
    const careful = /지키는 해예요|한 번 더 살피는 해예요|조건을 한 번 더 확인하세요/.test(x.view.next);
    if (careful) seen++; else free++;
    assert.equal(x.view.next.includes(CARE), careful, `${who(x)}\n${x.view.next}`);
  }
  assert(seen > 100 && free > 100, `${seen} ${free}`);
});

test("일자리를 찾는 사람에게 하던 일을 마무리하라고 하지 않는다", () => {
  let seen = 0;
  for (const x of work("구직 중", 300, 59, 1965, 2006)) {
    seen++;
    assert(!/하던 일을 마무리|하던 일을 다지는/.test(x.view.next + closing(x.view)), `${who(x)}\n${x.view.next}\n${closing(x.view)}`);
  }
  assert(seen > 80, String(seen));
});

test("한 해의 할 일은 하나다. 요약·표·마무리·그해 화면이 같은 말을 하고, 본문은 다른 할 일을 보태지 않는다", () => {
  let summary = 0, kids = 0;
  for (const x of ALL) {
    const { view } = x, first = rows(view)[0], todo = view.year.todo;
    assert(first.todo.includes(todo) && !/좋은 때|다시 보셔도/.test(todo), `${who(x)}\n표 ${first.todo}\n화면 ${todo}`);
    assert(closing(view).includes(todo), `${who(x)}\n마무리 ${closing(view)}\n화면 ${todo}`);
    if (hard(view) && view.next.includes("해예요. ")) { summary++; assert(view.next.includes(todo), `${who(x)}\n요약 ${view.next}\n화면 ${todo}`); }
    if (view.minor) kids++;
    for (const b of table(view).blocks) if (b.k === "p") assert(!/(세요|맞아요|만해요)\.?$/m.test(join(b.s).replace(/\. /g, ".\n")), `${who(x)}\n${join(b.s)}`);
  }
  assert(summary > 200 && kids > 60, `${summary} ${kids}`);
});

test("계약과 이직, 자리를 옮기는 일은 미루라고 하지 않고 조건을 확인하라고 한다", () => {
  const bad = /(계약|이직|자리 이동|이사|거래처|기회가 보일수록|큰 결정)[^.\n]*(미루|늦추|서두르지 않)|다시 보셔도 늦지 않|서두를 일이 아니면/;
  let checked = 0;
  for (const x of [...ALL, ...work("직장인", 160, 61, 1965, 2004), ...work("자영업·사업", 160, 67, 1960, 2000), ...work("구직 중", 160, 71, 1965, 2004)]) {
    const all = body(x.view);
    assert(!bad.test(all), `${who(x)}\n${near(all, bad)}`);
    if (/조건을 한 번 더 확인/.test(all)) checked++;
  }
  assert(checked > 200, String(checked));
});

test("일을 내려놓은 예순 넘은 사람에게 벌고 키우고 다니는 말을 하지 않는다", () => {
  const bad = /영업력|자격과 (실력|받쳐)|조직을 이끄|동료와|직장과 책임|수입이 되다|돈이 되는 방식|돈이 된다|직장·자리 (쪽|이야기)|나·동료 쪽|자격증|IT·전자|금융·법률|무역·유통|부동산·건축|교육·출판|사업 감각|수익으로|협상이나|월급|수입 구조|단독 사업|책상 붙박이|잘 맞지 않는 일|있는 팀|조직 관리|조직 안에서도|마감이|버는 만큼|함께 만드는 동료|동업|동료·형제|발로 뛰는|돈이 따라와요|승부하는 재물|독립해서 일할/;
  let seen = 0;
  const old = known(700, 73).filter((p) => p.year <= 1961).map(({ situation, ...p }) => run({ ...p, ...(situation?.marital ? { situation: { marital: situation.marital } } : {}) } as Input, WINTER));
  for (const x of [...old, ...work("은퇴·쉬는 중", 300, 79, 1940, 1965)]) {
    seen++;
    const all = body(x.view);
    assert(!bad.test(all), `${who(x)}\n${near(all, bad)}`);
  }
  assert(seen > 250, String(seen));
});

test("가장 힘을 받는 10년은 어디까지 보고 고른 것인지 밝힌다", () => {
  let thirty = 0, older = 0;
  for (const x of ALL) if (!x.view.minor) {
    const aha = join(x.view.parts.find((p) => p.title === "시기와 흐름")!.aha), said = /(.{0,20})가장 (?:힘을 받는|고른) 10년은/.exec(aha);
    if (!said) continue;
    if (x.view.age <= 55) { thirty++; assert(said[1].endsWith("앞으로 30년 가운데 "), `${who(x)}\n${aha}`); }
    else { older++; assert(said[1].endsWith("앞으로의 10년들 가운데 "), `${who(x)}\n${aha}`); }
  }
  assert(thirty > 100 && older > 50, `${thirty} ${older}`);
});

test("해가 바뀔 무렵에는 이미 저무는 해를 앞으로 올 해처럼 말하지 않는다", () => {
  let seen = 0;
  for (const x of ALL) for (const [m, list] of body(x.view).matchAll(/쉬운 (?:해|시기)는 ([\d, ]+)년이에요|마음이 움직인다면 ([\d, ]+)년이/g)) {
    const first = Number(rows(x.view)[0].year.slice(0, 4));
    seen++;
    for (const y of (list ?? m).match(/\d{4}/g)!) assert(Number(y) >= first, `${who(x)}\n${m}`);
  }
  assert(seen > 100, String(seen));
});

test("달마다의 한마디는 그달이 와도 바뀌지 않고, 이웃한 두 달이 같은 말을 하지 않는다", () => {
  let pairs = 0;
  // 그사이 열아홉이 되는 사람은 아이의 글에서 어른의 글로 바뀌는 것이 맞아 뺀다.
  const grown = (p: Input) => p.year <= 2006 || p.year >= 2010;
  for (const p of [...known(90, 83).filter(grown), ...(people(80, 89).filter((q) => q.hour === undefined) as Input[]).filter(grown).slice(0, 6)]) {
    const said = new Map<string, string>();
    for (const now of [at(2026, 12, 20), at(2027, 1, 20), at(2027, 2, 20), at(2027, 3, 20), at(2027, 6, 20), at(2027, 11, 20), at(2028, 2, 20)]) {
      const { view } = run(p, now), list = [...months(view), ...view.year.months].map((m) => [`${m.range} ${m.ganzhi}`, m.say] as const);
      for (const [when, say] of list) { if (said.has(when)) { pairs++; assert.equal(say, said.get(when), `${JSON.stringify(p)} ${now.toISOString().slice(0, 10)} ${when}`); } said.set(when, say); }
      if (p.hour !== undefined) for (const ms of [months(view), view.year.months]) ms.forEach((m, i) => assert(!i || m.say !== ms[i - 1].say, `${JSON.stringify(p)}\n${m.range} ${m.say}`));
    }
  }
  assert(pairs > 2000, String(pairs));
});

test("그해 화면은 할 일, 판정, 좋은 때, 열두 달을 갖추고 다른 곳과 같은 말을 한다", () => {
  const seen = { before: 0, during: 0, none: 0 };
  for (const x of [...ALL, ...UNKNOWN]) {
    const { view: { year }, view } = x, first = rows(view)[0];
    assert.equal(year.year, Number(first.year.slice(0, 4)), who(x));
    assert.equal(year.verdict, first.verdict, who(x));
    assert.equal(year.started, x.now >= at(2027, 2, 4), who(x));
    if (year.started) { seen.during++; assert.equal(year.note, "사주의 한 해는 2월 4일쯤 시작해요."); }
    else { seen.before++; assert.equal(year.note, "사주의 새해는 2월 4일쯤 시작해요.\n그때까지는 2026년 흐름이에요."); }
    assert.equal(year.months.length, 12, who(x));
    assert.match(year.months[0].range, /^2월 [34]일~/);
    assert.equal(year.months.filter((m) => m.now).length, year.started ? 1 : 0, who(x));
    assert(year.months.every((m, i, all) => !i || !m.past || all[i - 1].past), "지난 달은 앞에서부터 이어진다");
    for (const m of months(view)) { const same = year.months.find((y) => y.range === m.range && y.ganzhi === m.ganzhi); if (same) assert.deepEqual([same.say, same.verdict], [m.say, m.verdict], `${who(x)} ${m.range}`); }
    assert(year.story.every((t) => t && !/사주의 새해는|점검 신호|삼재|이어지는/.test(t)), `${who(x)}\n${year.story.join("\n")}`);
    if (x.p.hour !== undefined) assert(year.story.length >= 2 && year.story.some((t) => new RegExp(`^(${year.year}년은|올해는) `).test(t)), `${who(x)}\n${year.story.join("\n")}`);
    if (year.cal) {
      assert.equal(year.cal.title, view.minor ? "새로 시작하기 좋은 때" : "결정하기 좋은 때");
      assert(year.cal.start >= x.now.toISOString().slice(0, 10) && year.cal.start <= year.cal.end, JSON.stringify(year.cal));
      assert(year.when.includes(`${Number(year.cal.end.slice(5, 7))}월 ${Number(year.cal.end.slice(8))}일`), `${year.when} ${year.cal.end}`);
    } else { seen.none++; assert.match(year.when, /따로 없어요/); }
    assert.equal(year.care, !view.minor && /조심|살핌/.test(year.verdict) ? CARE : "", who(x));
    assert.match(year.honest, /우연과 같았어요/);
  }
  assert(seen.before > 10 && seen.during > 10 && seen.none > 0, JSON.stringify(seen));
});

test("홈의 이달 한 줄은 표의 첫 달과 같은 말이고, 언제까지인지 안다", () => {
  let blank = 0;
  for (const x of [...ALL, ...UNKNOWN]) {
    const { month } = x.view, now = months(x.view)[0];
    if (/태어난 시각을 알아야/.test(now.say)) { blank++; assert.equal(month.say, ""); } else assert.equal(month.say, now.say, who(x));
    assert(month.until >= x.now.toISOString().slice(0, 10), `${month.until} ${who(x)}`);
    assert(now.range.endsWith(`~${Number(month.until.slice(5, 7))}월 ${Number(month.until.slice(8))}일`), `${now.range} ${month.until}`);
    assert(!/생길 수 있어요/.test(month.say), `걱정만 남기는 말: ${month.say}`);
  }
  assert(blank > 5, String(blank));
});

test("시각을 몰라 그해를 말할 수 없으면, 요약도 그해를 단정하지 않는다", () => {
  let silent = 0;
  for (const x of UNKNOWN) if (!x.view.year.verdict) {
    silent++;
    assert.match(x.view.year.todo, /태어난 시각을 알아야/);
    assert(!/(올해는|\d{4}년은) (지키는|한 번 더 살피는|조심할|받쳐주는|한 번 더 살필)/.test([x.view.next, ...x.view.now].join("\n")), `${who(x)}\n${x.view.now.join("\n")}\n${x.view.next}`);
  }
  assert(silent > 3, String(silent));
});

test("요약 맨 위의 주제 단추는 그 이야기가 있는 장으로 간다", () => {
  const seen = new Set<string>();
  for (const x of [...ALL, ...UNKNOWN, ...work("은퇴·쉬는 중", 60, 97, 1945, 1965)]) {
    const { view } = x, keys = view.topics.map((t) => t.k).join("·");
    seen.add(keys);
    assert.equal(keys, view.minor ? "배움·사람·건강" : view.age >= 60 && /즐길 거리/.test(body(view)) ? "돈·재능·사람·건강" : "돈·일·사람·건강", who(x));
    const want: Record<string, RegExp> = { 돈: /재물/, 일: /재능/, 재능: /재능/, 배움: /재능/, 사람: /사랑|가족|가까운/, 건강: /건강/ };
    for (const t of view.topics) assert.match(view.parts[t.part].sections[t.section].name, want[t.k], `${who(x)} ${t.k}`);
  }
  assert.equal(seen.size, 3, [...seen].join(" / "));
});

test("그해 화면의 좋은 때는 아래 열두 달의 '순조'와 같은 달이고, 두 때까지 적는다", () => {
  let two = 0;
  for (const x of ALL) {
    const { year } = x.view, runs: string[][] = [];
    year.months.forEach((m, i) => { if (m.past || m.verdict !== "순조") return; const [a, b] = m.range.split("~"); if (i && !year.months[i - 1].past && year.months[i - 1].verdict === "순조") runs.at(-1)![1] = b; else runs.push([a, b]); });
    if (runs.length) assert.equal(year.when, runs.slice(0, 2).map((r) => r.join("~")).join(", "), who(x)); else assert.match(year.when, /따로 없어요/);
    if (runs.length > 1) two++;
  }
  assert(two > 100, String(two));
});
