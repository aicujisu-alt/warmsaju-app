// 2026-12-30 레드팀 P2: 표는 쉬운 말로 읽히고, 표시는 셋까지만 보이며, 일자리를 찾는 사람에게 이미 다니는 직장 이야기를 하지 않는다.
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { NAME } from "../src/app.ts";
import type { Span } from "../src/report.ts";
import { toView, type View, type ViewBlock } from "../src/view.ts";
import { NOW, people } from "./people.ts";

const join = (s: Span[]) => s.map((x) => x.t).join("");
type Input = Parameters<typeof toView>[0];
const run = ({ name, ...p }: Input, now = new Date(NOW)) => ({ p, now, ...toView({ ...p, ...(name ? { name: NAME } : {}) } as Input, now) });
const WINTER = people(500, 17).map((p) => run(p as Input)), SPRING = people(200, 19).map((p) => run(p as Input, new Date(Date.UTC(2027, 4, 20, 3))));
const ALL = [...WINTER, ...SPRING];
const who = (p: object) => JSON.stringify(p);
const sections = (v: View) => v.parts.flatMap((x) => x.sections);
const blocks = (v: View): ViewBlock[] => sections(v).flatMap((s) => s.blocks);
const text = (b: ViewBlock): string => b.k === "p" ? `${b.h}\n${join(b.s)}` : b.k === "cards" ? b.items.map((c) => `${c.k} ${c.v}`).join("\n") : b.k === "decades" ? b.items.map((d) => join(d.s)).join("\n")
  : b.k === "years" ? [b.note, ...b.items.flatMap((y) => [y.topic, y.todo, y.watch])].join("\n") : b.items.map((m) => m.say).join("\n");
const body = (v: View) => [v.line, v.need, v.needWhy, v.habit, v.next, ...v.now, ...v.past.flatMap((q) => [q.q, q.why]), ...v.parts.flatMap((x) => [x.bridge, x.preview, join(x.aha)]), ...blocks(v).map(text)].join("\n");

test("6-1 표의 근거는 쉬운 이름을 앞세우고, 옛 이름은 괄호에 둔다", () => {
  const god = "[가-힣 ]+의 기운\\((비견|겁재|식신|상관|편재|정재|편관|정관|편인|정인)\\)", stage = "[가-힣 ]+ 때\\((장생|목욕|관대|건록|제왕|쇠|병|사|묘|절|태|양)\\)", sal = "[가-힣 ]+ 표시\\([가-힣]+(살|귀인)\\)", hap = "[^ ]+\\(.\\)(·[^ ]+\\(.\\))? 합 → [가-힣]+\\(.\\)";
  const decade = new RegExp(`^${god} / ${god} · ${stage}( · ${hap})?( · ${sal})*$`), year = new RegExp(`^근거 · [一-龥]{2} · ${god} / ${god}( · ${hap})?$`);
  let signs = 0;
  for (const { p, view } of ALL) for (const b of blocks(view)) {
    if (b.k === "decades") for (const d of b.items) {
      assert.match(d.head, /^\d+~\d+세 · \d{4}년~$/, `${who(p)} ${d.head}`);
      assert.match(d.basis, decade, who(p));
      if (d.basis.includes("표시(")) signs++;
    }
    if (b.k === "years") for (const y of b.items) assert.match(y.basis, year, who(p));
    if (b.k === "months") for (const m of b.items) { assert.match(m.tenGod, new RegExp(`^${god}$`), who(p)); assert.match(m.stage, new RegExp(`^${stage}$`), who(p)); }
  }
  assert(signs > 1000, String(signs));
});

test("1-7 옛 책의 표시는 한 사람에게 셋까지, 현침살은 세 기둥부터 보인다", () => {
  let three = 0, needle = 0;
  for (const { p, view, base } of ALL) if (!view.minor) {
    const heads = sections(view).filter((s) => s.name === "옛 책에 나오는 표시").flatMap((s) => s.blocks).flatMap((b) => (b.k === "p" && b.h ? [b.h.split(" · ")[0]] : [])).filter((h) => /살$|귀인$|성$|^(백호|괴강|양인|도화.*)$/.test(h));
    assert(heads.length <= 3, `${who(p)} ${heads}`);
    if (heads.length === 3) three++;
    if (heads.includes("현침살")) { needle++; assert(Object.values(base.r.sals).filter((x) => x.specialSals.includes("현침살")).length >= 3, who(p)); }
  }
  assert(three > 100 && needle > 10, `${three} ${needle}`);
});

test("3-8 번역한 듯한 말이 없고, 아이에게는 보호자가 할 일을 말한다", () => {
  const care: Record<string, RegExp> = { 辛: /제 탓부터 하는 아이예요[\s\S]*작은 실수도 오래 마음에 두는 아이예요|작은 실수도 오래 마음에 두는 아이예요[\s\S]*제 탓부터 하는 아이예요/, 癸: /속상함까지 제 것처럼 안고 와요[\s\S]*남의 기분에 금방 물드는 아이예요|남의 기분에 금방 물드는 아이예요[\s\S]*속상함까지 제 것처럼 안고 와요/ };
  const seen = { 辛: 0, 癸: 0 } as Record<string, number>;
  for (const { p, view, base } of ALL) {
    const all = body(view), bad = /.{0,30}(퍼포먼스|에너지 관리|감정 경계|경계를 설정|케어 분야|자존감을 갉아먹|따뜻한 시선).{0,20}/.exec(all);
    assert(!bad, `${who(p)}\n${bad?.[0]}`);
    if (view.minor && care[base.r.dayStem]) { seen[base.r.dayStem]++; assert.match(all, care[base.r.dayStem], who(p)); assert(!/10분만 혼자 걸으세요|여기까지만 들을게|잘한 일 하나를 적어 두면|말해 줄지 떠올려|일이 훨씬 잘/.test(all), who(p)); }
  }
  assert(seen.辛 > 5 && seen.癸 > 5, JSON.stringify(seen));
});

test("4-8 다섯 해 표가 있는 장에서 사주의 한 해가 언제 시작하는지 한 번 말한다", () => {
  let note = 0, above = 0;
  for (const { p, view } of ALL) for (const s of sections(view)) for (const b of s.blocks) if (b.k === "years") {
    const said = s.blocks.filter((x) => x.k === "p" && join(x.s).includes("2월 4일쯤")).length;
    assert.equal(said + (b.note.match(/2월 4일쯤/g)?.length ?? 0), 1, `${who(p)} ${b.note}`);
    if (said) above++; else { note++; assert(b.note.startsWith("사주의 한 해는 2월 4일쯤 시작해요."), b.note); }
  }
  assert(note > 150 && above > 300, `${note} ${above}`);
});

test("1-8 표준시가 바뀐 날을 서머타임이라고 부르지 않는다", () => {
  const steps = (month: number, day: number, year: number, hour: number, minute: number) => toView({ year, month, day, hour, minute, gender: "여", longitude: 126.98 } as Input, new Date(NOW)).view.basis.find((x) => x.k === "보정")!.v;
  assert.match(steps(3, 20, 1954, 23, 40), /^표준시 변경 [−+]30분, 지역 보정/);
  for (const [y, m, ds] of [[1954, 3, [20, 21]], [1961, 8, [9, 10]]] as const) for (const d of ds) for (let h = 0; h < 24; h++) for (const min of [0, 15, 29, 30, 45, 59]) assert(!steps(m, d, y, h, min).includes("서머타임"), `${y}-${m}-${d} ${h}:${min} ${steps(m, d, y, h, min)}`);
  assert.match(steps(8, 1, 1987, 14, 30), /^서머타임 −60분/);
});

test("5-8 다른 쪽 풀이를 볼 수 있는 확인할 점에는 시각을 고치는 버튼이 붙는다", () => {
  let button = 0;
  for (const { p, view } of ALL) for (const c of view.checks) {
    assert.equal(!!c.edit, c.text.includes("다른 쪽 풀이는"), `${who(p)} ${c.title}`);
    if (c.edit) { button++; assert.match(c.text, /다른 쪽 풀이는 태어난 시각을 \d+분 (이르게|늦게) 고치면 볼 수 있어요\.$/); assert(!c.text.includes("정보 수정")); }
  }
  assert(button > 50, String(button));
});

test("4-3 일자리를 찾는 사람에게 취업을 늦추라거나 이미 다니는 직장 이야기를 하지 않는다", () => {
  let n = 0, old = 0;
  for (const p of people(500, 23)) {
    if (p.year! > 2006) continue;
    n++;
    const { view } = run({ ...p, situation: { marital: "미혼", children: n % 2 ? "있음" : "없음", work: "구직 중" } } as Input), all = body(view);
    if (view.age >= 65) { old++; assert(!/경로당|손주/.test(view.habit), who(p)); }
    const bad = /.{0,30}(이사·이직|이직 강행|승진이나|자리 이동은|맡은 일의 결과|맡은 자리에서 해낸|맡은 일을 (더 늘리|하나씩 나눠)|맡은 일 하나|기회가 보일수록 한 박자|조직 안에서 위치가|부업|큰 계약은 한 박자|책임이 커지지만 조심할|지금 일에 바로|일터에서 별일|지금 일하는 방식|일하는 모습으로|일하는 자리에서).{0,20}/.exec(all);
    assert(!bad, `${who(p)}\n${bad?.[0]}`);
    for (const [m] of all.matchAll(/큰돈이 드는 결정·무리한 일정은 \d+세까지는[^]{0,140}/g)) assert(m.includes("일자리를 찾는 일은 늦추지 않아도 돼요."), `${who(p)}\n${m}`);
  }
  assert(n > 250 && old > 40, `${n} ${old}`);
});
