// 2026-12-30 레드팀 P1 나머지: 한 사람이 받는 글이 서로 맞고, 저마다 다르고, 처음의 약속이 끝에서 되살아나는지 본다.
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { coreFrame } from "../../../warmsaju/src/core-frame.ts";
import { NAME } from "../src/app.ts";
import type { Span } from "../src/report.ts";
import { build, toView, type View, type ViewBlock } from "../src/view.ts";
import { NOW, people } from "./people.ts";

const join = (s: Span[]) => s.map((x) => x.t).join("");
type Input = Parameters<typeof toView>[0];
// 앱은 이름을 엔진에 넘기지 않고 자리표만 넘긴다.
const run = ({ name, ...p }: Input, now = new Date(NOW)) => ({ p, now, ...toView({ ...p, ...(name ? { name: NAME } : {}) } as Input, now) });
const KNOWN = people(1100, 7).filter((p) => p.hour !== undefined).map((p) => run(p as Input));
const ADULTS = KNOWN.filter((x) => !x.view.minor), CHILDREN = KNOWN.filter((x) => x.view.minor);
const UNKNOWN = people(240, 11).filter((p) => p.hour === undefined).map((p) => run(p as Input));
const SPRING = people(160, 13).filter((p) => p.hour !== undefined).map((p) => run(p as Input, new Date(Date.UTC(2027, 4, 20, 3))));
const ALL = [...KNOWN, ...UNKNOWN, ...SPRING];
const who = (p: object) => JSON.stringify(p);
const part = (v: View, title: string) => v.parts.find((x) => x.title === title)!;
const blocks = (v: View): ViewBlock[] => v.parts.flatMap((x) => x.sections).flatMap((s) => s.blocks);
const paras = (v: View, title: string) => part(v, title).sections.flatMap((s) => s.blocks).flatMap((b) => (b.k === "p" ? [b] : []));
const closing = (v: View) => paras(v, "마무리").map((b) => join(b.s));
const years = (v: View) => blocks(v).flatMap((b) => (b.k === "years" ? [b] : []))[0];
const share = (texts: string[]) => { const c = new Map<string, number>(); texts.forEach((t) => c.set(t, (c.get(t) ?? 0) + 1)); return Math.max(...c.values()) / texts.length; };

test("2-4 습관은 필요한 기운과 가장 많은 기운으로 고르고, 그 까닭을 센 글자로 댄다", () => {
  const COUNT = ["", "하나", "둘", "셋", "넷", "다섯", "여섯", "일곱", "여덟"], PLAIN: Record<string, string> = { 목: "나무", 화: "불", 토: "흙", 금: "쇠", 수: "물" };
  for (const { p, view } of ALL) {
    const n = view.elements, need = n.find((e) => view.need.startsWith(PLAIN[e.name]))!;
    const m = /^(여덟|시각을 뺀 여섯) 글자 가운데 (나무|불|흙|쇠|물)(?:[이가]|[와과] (?:나무|불|흙|쇠|물)[이가]) (.*?)(이고|로 가장 많지만|씩이에요)/.exec(view.habit);
    assert(m, `${who(p)}\n${view.habit}`);
    assert.equal(m[1] === "여덟", p.hour !== undefined, who(p));
    const most = n.find((e) => PLAIN[e.name] === m[2])!;
    assert.equal(COUNT[most.count], m[3].replace(/으$/, ""), `${who(p)}\n${view.habit}`);
    assert.equal(most.count, Math.max(...n.map((e) => e.count)), `${who(p)}\n${view.habit}`);
    assert.equal(m[4] === "씩이에요", need.count === most.count && need !== most, view.habit);
    if (!need.count) assert(view.habit.includes(`${PLAIN[need.name]}${PLAIN[need.name] === "나무" || need.name === "금" ? "가" : "이"} 없어요`), view.habit);
  }
  const advice = (v: View) => v.habit.replace(/^[^.]*\. /, "");
  assert(new Set(ADULTS.map((x) => advice(x.view))).size >= 20);
  assert(share(ADULTS.map((x) => advice(x.view))) <= 0.16, String(share(ADULTS.map((x) => advice(x.view)))));
  assert(share(CHILDREN.map((x) => advice(x.view))) <= 0.2, String(share(CHILDREN.map((x) => advice(x.view)))));
});

test("6-3 없는 기운이 따로 있거나 이미 많은 기운을 골랐으면 까닭을 바로 말한다", () => {
  let other = 0, many = 0, plain = 0;
  for (const { p, view } of ALL) {
    const n = view.elements, need = n.find((e) => view.need.includes(`(${e.name})`))!;
    if (need.count && n.some((e) => !e.count)) { other++; assert.match(view.needWhy, /없는 기운을 채우는 것이 아니라/, who(p)); }
    else if (need.count === Math.max(...n.map((e) => e.count))) { many++; assert.match(view.needWhy, /글자 수/, who(p)); }
    else { plain++; assert.equal(view.needWhy, "", who(p)); }
    assert(!/채우는 하루/.test(part(view, "운을 여는 습관").preview), "없는 기운을 채운다고 말하지 않는다");
  }
  assert(other > 100 && many > 20 && plain > 100, `${other} ${many} ${plain}`);
});

// 같은 사람 안에서 만나면 안 되는 말들. 새 문장을 더할 때마다 여기에 짝을 적는다.
const PAIRS: Record<string, [RegExp, RegExp]> = {
  "하루 묵혔다 / 그때그때": [/하루 묵혔다 말하는/, /그때그때 (말로|조금씩)/],
  "금방 말로 / 쌓아 둔다": [/서운한 것도 금방 말로/, /내면에 쌓아두는|안으로 쌓아두는|속으로 근심을 쌓아|내부에 쌓아두다|본인 감정은 잘 드러내지 않|서운함을 (오래|혼자)|서운한 말을 오래 곱씹/],
  "변화 싫어함 / 자주 옮겨 다님": [/변화를 좋아하지 않아|루틴 안에서 안정감/, /여러 장소를 넘나드는|한 자리에 오래 붙어 있으면 답답|한곳에 오래 매이는 걸 답답|정체를 잘 못 견디/],
  "말할 때를 놓침 / 망설임 없음": [/말할 때를 놓치곤/, /망설임이 적고|(?<!꺼낼 때는 )돌려 말하지 않/],
  "오래 잰다 / 망설임 없음": [/준비만 하다 때를|답을 알면서도|조금만 더 보고/, /망설임이 적고/],
  "속마음을 늦게 / 얼굴에 다 나옴": [/기대에 맞추느라 속마음을 늦게/, /표정에 나와요|표현을 많이 해요|돌려 말하지 않/],
  "표현이 늦다 / 챙겨 준다": [/주는 표현이 늦어요/, /챙기는 스타일|작은 것도 챙기|표현을 많이 해요/],
  "'괜찮아'로 덮음 / 얼굴에 다 나옴": [/힘들어도 '괜찮아'부터/, /표정에 나와요|표현을 많이 해요/],
  "말이 많다 / 말수가 적다": [/말이 먼저 나가고|말이 많은 게 아니라/, /말수가 많지 않|조용하고 차분|말도 잘 고르고/],
  "하나에 오래 머무름 / 관심이 식음": [/좋아하는 것 하나에 오래 머무는/, /시간이 지나면 관심이 식는/],
  "걱정이 많다 / 걱정 안 함": [/걱정이 많은 게 아니라/, /걱정을 오래 안/],
};
const personal = (v: View) => [v.line, v.me, v.habit, v.closing, v.wit, ...v.parts.flatMap((x) => [x.bridge, join(x.aha), ...x.sections.flatMap((s) => s.blocks).flatMap((b) => (b.k === "p" ? [join(b.s)] : []))])].join("\n");

test("2-3·3-4 한 사람에게 반대되는 말을 함께 하지 않는다", () => {
  for (const { p, view } of ADULTS) {
    const text = personal(view);
    for (const [name, [a, b]] of Object.entries(PAIRS)) assert(!(a.test(text) && b.test(text)), `${name}\n${who(p)}\n${a.exec(text)?.[0]} ↔ ${b.exec(text)?.[0]}`);
  }
});

// 안내문: 누구에게나 똑같아야 하는 말. 단정이나 조언은 여기에 넣지 않는다.
const NOTICE = /점검 신호예요|의료 전문가와|한자로 적은 근거|흐름이에요\.$|병을 정하지는|지금 이 순간'에 있어요|지금 걷는 #년이에요|가볍게 참고하세요|눈에 띄면 반가워|진단이 아니에요|칸마다 적었어요|무렵부터 바뀌어|#일쯤 시작돼요|건너뛰고|떠올리며 읽어|먼 시기라|아직 #년 남았어요|밖의 얼굴이에요|넣지 않았어요|결정하기 좋은 때|처음에 "|한 줄만 바꿔|세 줄로 접어|긴 이야기였죠/;
test("2-3 단정과 조언은 다섯에 하나 넘게 함께 받는 글이 늘지 않는다", () => {
  const texts = ADULTS.map(({ view: v }) => [v.habit, ...v.parts.filter((x) => x.title !== "풀이 근거").flatMap((x) => [x.bridge, join(x.aha), ...x.sections.flatMap((s) => s.blocks).flatMap((b) =>
    b.k === "p" ? [join(b.s)] : b.k === "decades" ? b.items.map((d) => join(d.s)) : b.k === "years" ? b.items.map((y) => y.todo) : b.k === "months" ? b.items.map((m) => m.say) : [])])]
    .flatMap((t) => t.replace(/\d+/g, "#").split(/(?<=[.!?])\s+/)).filter((t) => t.replace(/\s/g, "").length >= 8 && !NOTICE.test(t)));
  const seen = new Map<string, number>();
  texts.forEach((x) => new Set(x).forEach((t) => seen.set(t, (seen.get(t) ?? 0) + 1)));
  const common = (t: string) => seen.get(t)! / texts.length > 0.2, size = (xs: string[]) => xs.reduce((a, t) => a + t.length, 0);
  const advice = (t: string) => /세요[.!]?$/.test(t), all = texts.flat();
  const rate = size(all.filter(common)) / size(all), adviceRate = size(all.filter((t) => advice(t) && common(t))) / size(all.filter(advice));
  // 상한은 2026-12-30에 잰 값에서 시작한다. 낮추는 쪽으로만 고친다.
  assert(rate <= 0.28 && adviceRate <= 0.37, `전체 ${rate.toFixed(3)} 조언 ${adviceRate.toFixed(3)}\n${[...seen].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([t, n]) => `${(n / texts.length * 100).toFixed(0)}% ${t}`).join("\n")}`);
});

test("3-5 부를 잇는 말은 짜임마다 다르고, 마무리는 첫 화면의 문장을 다시 불러 한 줄 바꾼다", () => {
  for (const title of ["나는 어떤 사람", "일과 돈", "사람들", "몸과 마음", "운을 여는 습관"]) {
    const byGroup = new Map<string, Set<string>>();
    for (const { view, base } of ADULTS) { const g = coreFrame(base.r).group; byGroup.set(g, (byGroup.get(g) ?? new Set()).add(part(view, title).bridge)); }
    assert.equal(byGroup.size, 5);
    for (const [g, s] of byGroup) assert.equal(s.size, 1, `${title} ${g}`);
    assert.equal(new Set([...byGroup.values()].flatMap((s) => [...s])).size, 5, title);
  }
  assert(new Set(ADULTS.map(({ view }) => part(view, "시기와 흐름").bridge)).size >= 12);
  const turned = new Map<string, string>();
  for (const { p, view } of ALL) {
    const first = paras(view, "마무리")[0], quote = /^처음에 "(.*?)"[이]?라고 했죠\. /.exec(join(first.s));
    assert(quote, `${who(p)}\n${join(first.s)}`);
    assert(view.line.includes(quote[1]), `${view.line}\n${quote[1]}`);
    const bold = first.s.filter((x) => x.b).map((x) => x.t).join("");
    assert(bold, join(first.s));
    if (!view.minor) { assert(turned.get(quote[1]) === undefined || turned.get(quote[1]) === bold); turned.set(quote[1], bold); }
    // 부의 머리글과 마무리 첫 줄이 같지 않다.
    for (const x of view.parts) assert(!join(first.s).startsWith(x.preview) && x.preview !== bold, who(p));
  }
  assert(turned.size >= 18, String(turned.size));
});

test("4-6 마무리는 오늘·이번 달·올해 세 줄이고, '하나만'은 마무리에서만 말한다", () => {
  for (const { p, now, view } of ALL) {
    const lines = closing(view).filter((t) => /^[①②③]/.test(t));
    assert.equal(lines.length, 3, `${who(p)}\n${closing(view).join("\n")}`);
    assert(lines[0].startsWith("① 오늘 — ") && lines[1].startsWith("② 이번 달 — "), lines.join("\n"));
    const calendar = now.getUTCFullYear(), first = years(view).items[0].year.slice(0, 4);
    assert(lines[2].startsWith(Number(first) === calendar ? "③ 올해 — " : `③ ${first}년 — `), `${first} ${lines[2]}`);
    assert(view.habit.includes(lines[0].slice("① 오늘 — ".length)), `${view.habit}\n${lines[0]}`);
    const rest = view.parts.filter((x) => x.title !== "마무리" && x.title !== "풀이 근거").flatMap((x) => [x.preview, x.bridge, join(x.aha), ...x.sections.flatMap((s) => s.blocks).flatMap((b) =>
      b.k === "p" ? [b.h, join(b.s)] : b.k === "decades" ? b.items.map((d) => join(d.s)) : b.k === "years" ? b.items.map((y) => y.todo) : b.k === "months" ? b.items.map((m) => m.say) : [])]).join("\n");
    assert(!/하나만|이것 하나/.test(rest), `${who(p)}\n${/.{0,40}(하나만|이것 하나).{0,30}/.exec(rest)?.[0]}`);
    assert((lines[2].match(/한 번 더/g) ?? []).length <= 2, lines[2]);
    // 한 해의 할 일은 하나다: 올해 줄은 표 첫 줄의 할 일을 그대로 쓰고, 다른 해의 할 일은 섞지 않는다.
    const todos = years(view).items.map((y) => y.todo.replace(/^조심할 10년[^.]*\. /, "").replace(/ (이 해엔|올해 남은 달엔) .*$/, ""));
    if (view.year.verdict) assert(lines[2].includes(view.year.todo) && todos[0].endsWith(view.year.todo), `${lines[2]}\n${todos[0]}`);
    for (const t of todos.slice(1)) if (t !== todos[0]) assert(!lines[2].includes(t), `${lines[2]}\n${t}`);
  }
  assert(share(ADULTS.map(({ view }) => closing(view).find((t) => t.startsWith("②"))!)) <= 0.18);
});

test("6-2·4-4 지키는 해에는 할 일을 먼저 말하고, 좋은 때는 '꼭 정해야 한다면'으로 말한다", () => {
  const seen = { hard: 0, good: 0 };
  for (const { p, view } of [...KNOWN, ...SPRING]) {
    const bad = /(올해는|\d{4}년은) (조심할|한 번 더 살필) 흐름/.exec(view.now.join("\n"));
    if (bad && view.cal) {
      seen.hard++;
      assert(view.next.startsWith(`${bad[1]} ${bad[2] === "조심할" ? "지키는" : "한 번 더 살피는"} 해예요. `), `${who(p)}\n${view.next}`);
      assert.match(view.next, view.minor ? /새로 시작한다면 .*나아요\./ : /꼭 정해야 한다면 .*나아요\./);
      assert(!/결정하기 좋은 때|새로 시작하기 좋은 때/.test(view.next), view.next);
    } else if (view.cal) { seen.good++; assert.match(view.next, /(결정|새로 시작)하기 좋은 때/); }
  }
  assert(seen.hard > 100 && seen.good > 100, JSON.stringify(seen));
});

test("4-7 달력에 담을 날짜는 화면에 말한 좋은 때와 같고, 지난 날에서 시작하지 않는다", () => {
  const say = (d: string) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일`;
  for (const { p, now, view } of ALL) {
    if (!view.cal) { assert.match(view.next, /조건을 한 번 더 확인하세요|이어 가면 좋아요/, who(p)); continue; }
    const { start, end } = view.cal;
    assert(/^\d{4}-\d\d-\d\d$/.test(start) && /^\d{4}-\d\d-\d\d$/.test(end) && start <= end, `${start} ${end}`);
    const today = new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
    assert(start >= today, `${start} ${today}`);
    assert(view.next.includes(say(end)), `${view.next} ${end}`);
    assert(view.next.includes("지금부터") ? start === today : view.next.includes(say(start)), `${view.next} ${start}`);
  }
});

test("6-4 풀이가 갈리는 사주는 첫 줄에서 알리고, 시의 경계는 시각의 말로 적는다", () => {
  let rare = 0, edge = 0;
  for (const { p, view } of ALL) {
    const has = view.checks.some((c) => c.title.includes("드문 짜임"));
    if (has) rare++;
    assert.equal(view.notice.includes("이 사주는 풀이가 갈리는 짜임이에요"), has, who(p));
    assert(!view.checks.some((c) => c.title.includes("태어난 시의 경계")));
    if (view.checks.some((c) => c.title === "태어난 시각이 두 시의 경계에 있어요")) edge++;
  }
  assert(rare > 10 && edge > 10, `${rare} ${edge}`);
});

test("6-6 해마다 같은 때는 표 위에서 한 번만 말한다", () => {
  let once = 0, each = 0;
  for (const { p, view } of ALL) {
    const b = years(view), when = b.items.map((y) => y.when);
    if (b.note.includes("해마다")) {
      once++;
      assert.match(b.note, /(^|시작해요\. )해마다 \d+월 초부터 \d+월 초까지/, who(p));
      assert(when.every((w) => !w), who(p));
      if (b.items.some((y) => y.verdict === "조심" || y.verdict === "살핌")) assert.match(b.note, /꼭/);
    } else if (when.every(Boolean)) { each++; assert(new Set(when.map((w) => w.replace(/ \d+일/g, ""))).size > 1, `${who(p)} ${when}`); }
  }
  assert(once > 100 && each > 100, `${once} ${each}`);
});

test("1-2·1-3 10년 칸에도 합의 까닭을 적고, 지지를 더 무겁게 봤다고 밝힌다", () => {
  let named = 0;
  for (const { p, view, base } of KNOWN) {
    assert(paras(view, "풀이 근거").some((b) => /해의 좋고 나쁨도 .*지지.*더 무겁게 봤어요/.test(join(b.s))), who(p));
    for (const b of blocks(view)) if (b.k === "decades") for (const d of b.items) {
      const f = base.r.daeun.list.find((x) => x.startAge === parseInt(d.head))!.fortune;
      const joined = f.reasons.some((x) => /지지 .*? 원국의 .*?.국\(/.test(x.text));
      assert.equal(/ 합 → (나무|불|흙|쇠|물)\(.\)/.test(d.basis), joined, `${who(p)} ${d.head} ${d.basis}`);
      if (joined) named++;
    }
  }
  assert(named > 200, String(named));
});

test("3-6 지나온 때를 대신 판정하지 않는다", () => {
  for (const { p, view } of ALL) {
    const bad = /.{0,30}(버거웠을 거예요|등을 밀어 주던|바람이 등 뒤에 있던|맞바람).{0,20}/.exec(JSON.stringify(view));
    assert(!bad, `${who(p)}\n${bad?.[0]}`);
  }
});

test("3-7 돈 장에는 직업과 이어지는 '달 자리' 말고 빈자리 이야기가 없고, 나머지는 부록에 있다", () => {
  let month = 0, moved = 0;
  for (const { p, view } of ADULTS) {
    const money = paras(view, "일과 돈").map((b) => join(b.s)).join("\n"), appendix = paras(view, "풀이 근거").map((b) => b.h + join(b.s)).join("\n");
    assert(!/태어난 (해|날|시) 자리[^.]*(비어|빈자리)|빈자리가 풀려|비어 있는 자리'에 걸려, 그 부담/.test(money), `${who(p)}\n${money}`);
    if (/'비어 있는 자리'에 걸려/.test(money)) { month++; assert.match(money, /태어난 달 자리/); }
    if (view.pillars.some((x) => x.empty && x.key !== "month")) { moved++; assert.match(appendix, /공망|비어/, who(p)); }
  }
  assert(month > 0 && moved > 100, `${month} ${moved}`);
});

test("4-5 결혼 상태마다 가까운 사이의 글이 다르고, 사별한 사람에게 새 인연을 말하지 않는다", () => {
  const base = people(400, 21).filter((p) => p.hour !== undefined && p.year < 1990).slice(0, 60);
  const STATES = ["미혼", "기혼", "이혼", "사별"] as const;
  for (const p of base) {
    const say = STATES.map((marital) => personal(run({ ...p, situation: { ...p.situation, marital } } as Input).view));
    const lines = say.map((t) => new Set(t.split("\n")));
    STATES.forEach((s, i) => STATES.forEach((_, j) => { if (i !== j) assert([...lines[i]].some((l) => !lines[j].has(l)), `${s} ${who(p)}`); }));
    assert(!/새 인연|만남의 신호|아내 인연|남편 인연|배우자가 삶/.test(say[3]), `${who(p)}\n${/.{0,40}(새 인연|만남의 신호|아내 인연|남편 인연|배우자가 삶).{0,30}/.exec(say[3])?.[0]}`);
    assert(!/배우자와|부부|아내(?![는리])|남편/.test(say[2]), `${who(p)}\n${/.{0,40}(배우자와|부부|아내(?![는리])|남편).{0,30}/.exec(say[2])?.[0]}`);
  }
});

// 가족을 뜻하는 글자가 어디에 몇 개 있는지 만세력에서 따로 센다. 초안: docs/가족-글-초안.md
const FAMILY_GODS = { 부모: ["정인", "편인"], 형제: ["비견", "겁재"], 자녀: { 남: ["정관", "편관"], 여: ["식신", "상관"] } } as const;
function familyCell(x: ReturnType<typeof run>, who: "부모" | "형제" | "자녀"): { cell: string; n: number } {
  const { r } = build({ ...x.p, hour: x.p.hour ?? 12, minute: x.p.minute ?? 0 } as Input, x.now), gods = who === "자녀" ? FAMILY_GODS.자녀[x.p.gender as "남" | "여"] : FAMILY_GODS[who];
  const at = ([["해", "year"], ["달", "month"], ["날", "day"], ["시", "hour"]] as const).filter(([, k]) => k !== "hour" || x.p.hour !== undefined)
    .flatMap(([ko, k]) => [k === "day" ? "" : r.tenGods[k].stem, r.tenGods[k].branch].filter((g) => (gods as readonly string[]).includes(g)).map(() => ko));
  const front = at.filter((k) => k === "해" || k === "달").length;
  return { n: at.length, cell: at.length === 0 ? "없음" : at.length === 1 ? at[0] : at.length >= 3 ? "많음" : front === 2 ? "앞" : front ? "나뉨" : "뒤" };
}
const FAMILY_SAYS: [string, RegExp][] = [["나뉨", /앞자리와 뒷자리에 하나씩/], ["앞", /둘이 앞자리에 모여/], ["뒤", /둘이 뒷자리에 모여/], ["해", /태어난 해 자리/], ["달", /태어난 달 자리|뜻하는 달 자리/], ["날", /바로 곁에 있어요/], ["시", /시 자리에 있어요/], ["많음", /글자가 (셋|넷|다섯|여섯|일곱)이에요/]];
const familyText = (v: View, head: string) => {
  const bs = v.parts.flatMap((x) => x.sections).flatMap((s) => s.blocks).flatMap((b) => (b.k === "p" ? [b] : [])), i = bs.findIndex((b) => b.h === head);
  return i < 0 ? "" : join(bs[i].s).replace(/ ?자녀 자리\(태어난 시 자리\).*$/, "");
};

test("2-6 가족 글은 글자가 몇 개이고 어느 자리에 있는지로 고른다", () => {
  const count = ["", "하나", "둘", "셋", "넷", "다섯", "여섯", "일곱"];
  const seen = new Map<string, number>();
  for (const x of ALL) for (const who of ["부모", "형제", "자녀"] as const) {
    const text = familyText(x.view, who === "형제" ? (x.view.minor ? "형제·친구" : "형제·동료") : who);
    if (who === "자녀" && (x.view.minor || x.p.situation?.children === "없음")) { assert.equal(text, "", JSON.stringify(x.p)); continue; }
    const { cell, n } = familyCell(x, who), said = FAMILY_SAYS.find(([, re]) => re.test(text))?.[0] ?? "없음";
    assert(text, `${who} 글이 없다 ${JSON.stringify(x.p)}`);
    assert.equal(said, cell, `${who} ${JSON.stringify(x.p)}\n${text}`);
    if (cell === "많음") assert(text.includes(`글자가 ${count[n]}이에요`), `${n} ${text}`);
    if (who === "자녀") assert.equal(/아이가 있다면|자녀가 있다면/.test(text), x.p.situation?.children !== "있음", `${JSON.stringify(x.p)}\n${text}`);
    seen.set(who + cell, (seen.get(who + cell) ?? 0) + 1);
  }
  assert.equal(seen.size, 27, [...seen].join(" "));
});

test("2-6 가족 글은 가장 흔한 갈래도 네 사람 가운데 한 사람을 넘지 않는다", () => {
  for (const head of ["부모", "형제·동료", "자녀"]) {
    const rate = share(ADULTS.map((x) => familyText(x.view, head)).filter(Boolean).map((t) => t.replace(/(아이|자녀)가 있다면, /, "")));
    assert(rate <= 0.25, `${head} ${rate.toFixed(3)}`);
  }
});

test("2-6 시각을 모르면 시 자리를 말하지 않고, 시각에 따라 달라진다고 알린다", () => {
  for (const { p, view } of UNKNOWN) for (const s of view.parts.flatMap((x) => x.sections)) for (const b of s.blocks) if (b.k === "p" && /^(부모|형제·(동료|친구)|자녀)$/.test(b.h)) {
    assert(!/시 자리|뒷자리에 모여/.test(join(b.s)), `${JSON.stringify(p)}\n${join(b.s)}`);
    assert(b.varies || s.varies, `${JSON.stringify(p)}\n${join(b.s)}`);
  }
});

test("2-6 가족 글은 일을 쉬는 사람과 나이 든 사람에게도 맞는다", () => {
  let rest = 0, old = 0;
  for (const { p, view } of ALL) if (!view.minor) {
    const all = ["부모", "형제·동료", "자녀"].map((h) => familyText(view, h)).join("\n"), work = p.situation?.work;
    if (/은퇴|주부|학생/.test(work ?? "") || (view.age >= 65 && !work)) { rest++; assert(!/일하는|하는 일을/.test(all), `${JSON.stringify(p)}\n${all}`); }
    if (view.age >= 65) { old++; assert(!/젊을 때보다 나이가 들수록|아이/.test(all), `${JSON.stringify(p)}\n${all}`); }
  }
  assert(rest > 100 && old > 100, `${rest} ${old}`);
});
