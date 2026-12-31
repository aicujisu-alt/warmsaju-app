// 판정은 그대로 두고 말만 바꾸는 층. 계산 기록처럼 읽히던 문장을 생활 이야기로 옮기고,
// 나이·처지·시각 모름에 맞지 않는 글을 고치거나 뺀다(설계 §11의 2차 평가). 바꾼 문장은 모두 edits에 남긴다.
import { BRANCH_ELEMENT, BRANCH_PAIR_RELATION_RULES, HANJA_TO_KO_BRANCH, HEAVENLY_STEMS, HEAVENLY_STEMS_KO, TEN_GOD_GROUP } from "../../../warmsaju/src/constants.ts";
import { coreFrame } from "../../../warmsaju/src/core-frame.ts";
import { fiveYearRows, next12Months, wolunOf, type FiveYearRow } from "../../../warmsaju/src/five-year.ts";
import { groupsOf, judgeGanzhi } from "../../../warmsaju/src/fortune.ts";
import { tieredVerdictLabel } from "../../../warmsaju/src/html.ts";
import { splitBranchClashes } from "../../../warmsaju/src/hap.ts";
import { gongmangState, SINSAL_DETAIL } from "../../../warmsaju/src/report-content.ts";
import { INNER_LINE, OUTER_LINE } from "../../../warmsaju/src/signature.ts";
import { josa } from "../../../warmsaju/src/text.ts";
import type { GanzhiFortune, PillarKey, SajuResult, WolunItem } from "../../../warmsaju/src/types.ts";
import { ELEMENT_NAME, isMinor, STEM_ELEMENT, type Edit } from "./policy.ts";
import type { Block, Part, Section, Span } from "./report.ts";
import { join, lines, replace, sentences, slice, tidy } from "./spans.ts";
import * as T from "./story-text.ts";

const GENERATES: Record<string, string> = { 목: "화", 화: "토", 토: "금", 금: "수", 수: "목" };
const CONTROLS: Record<string, string> = { 목: "토", 토: "수", 수: "화", 화: "금", 금: "목" };
export const roleOf = (me: string, el: string) =>
  el === me ? "비겁" : GENERATES[el] === me ? "인성" : GENERATES[me] === el ? "식상" : CONTROLS[me] === el ? "재성" : "관성";

// 표에 보이는 글자 수. 시각을 모르면 시주 두 글자를 빼고 여섯 글자만 센다.
export function letterCount(r: SajuResult, unknown: boolean): Record<string, number> {
  const n: Record<string, number> = { ...r.fiveElements }, { stem, branch } = r.pillarDetails.hour;
  if (unknown) { n[STEM_ELEMENT[stem]]--; n[BRANCH_ELEMENT[branch]]--; }
  return n;
}
const LETTER: Record<string, string> = { 목: "나무", 화: "불", 토: "흙", 금: "쇠", 수: "물" };
const COUNT = ["", "하나", "둘", "셋", "넷", "다섯", "여섯", "일곱", "여덟"];
// 오늘 해 볼 일: 필요한 기운과 가장 많은 기운으로 고르고, 그 까닭을 센 글자로 댄다.
export function habitOf(r: SajuResult, unknown: boolean): { why: string; todo: string } {
  const need = STEM_ELEMENT[r.advanced.yongsin[0]], n = letterCount(r, unknown), max = Math.max(...Object.values(n));
  // 가장 많은 기운이 둘 이상이면 필요한 기운이 아닌 쪽, 그 가운데서도 태어난 달의 기운을 먼저 본다.
  const top = Object.keys(n).filter((e) => n[e] === max), rest = top.filter((e) => e !== need), month = BRANCH_ELEMENT[r.pillarDetails.month.branch];
  const most = rest.includes(month) ? month : rest[0] ?? need;
  const have = most === need ? `${josa(COUNT[max], "으로/로")} 가장 많지만, 균형을 잡아 주는 기운이라 더 써도 좋아요.`
    : `${COUNT[max]}이고 ${n[need] ? `${josa(LETTER[need], "은/는")} ${ieyo(COUNT[n[need]])}` : `${josa(LETTER[need], "이/가")} 없어요`}.`;
  const both = most !== need && n[need] === max;
  return { why: `${unknown ? "시각을 뺀 여섯" : "여덟"} 글자 가운데 ${both ? `${josa(LETTER[most], "과/와")} ${josa(LETTER[need], "이/가")} ${COUNT[max]}씩이에요.` : `${josa(LETTER[most], "이/가")} ${have}`}`, todo: (isMinor(r) ? T.HABIT_CHILD : T.HABIT)[need][most] };
}

const p = (t: string): Block => ({ k: "p", s: [{ t }] });
const HOUR_WORDS = /태어난 시 자리|자녀·아랫사람 자리/;
const plain = (b: Block) => (b.k === "p" ? join(b.s) : "");

// unknown은 태어난 시각을 모르는 사람이다. r은 가장 많이 나온 시각으로 계산한 결과라 시주에 기댄 말은 빼야 한다.
export type MonthSay = { m: WolunItem; say: string };
// row·todo·months는 해가 바뀔 무렵이면 다가오는 해, 아니면 올해의 것이다.
export type Year = { row: FiveYearRow; todo: string; months: MonthSay[] };
export function tell(parts: Part[], r: SajuResult, unknown: boolean): { parts: Part[]; edits: Edit[]; year: Year } {
  const edits: Edit[] = [];
  const minor = isMinor(r), age = r.currentAge, me = STEM_ELEMENT[r.dayStem];
  const { marital, children, work } = r.input.situation ?? {};
  const retired = work === "은퇴·쉬는 중", resting = retired || work === "전업주부", own = work === "자영업·사업" || work === "프리랜서";
  // 일을 내려놓은 예순 이후에게는 벌고 키우는 말 대신 돌보고 나누는 말을 한다.
  const elder = retired || (resting && age >= 60);
  const alone = marital === "이혼" || marital === "사별" || marital === "이혼·사별";
  const geuk = r.advanced.geukguk, core = coreFrame(r);
  const change = (why: string, s: Span[], f: (s: Span[]) => Span[]): Span[] => {
    const out = tidy(f(s));
    if (join(out) !== join(s)) edits.push({ why, from: join(s), to: join(out) });
    return out;
  };
  const drop = (why: string, b: Block) => {
    const t = b.k === "p" ? [join(b.s)] : b.k === "list" ? b.items : b.k === "cards" ? b.items.flatMap((c) => [c.k, c.v]) : [];
    t.filter((x) => x.trim()).forEach((from) => edits.push({ why, from, to: "" }));
  };
  // 여러 문단을 한 문장으로 모을 때 쓴다. to는 화면에 실제로 나오는 글이다.
  const fold = (why: string, b: Block, to: string) => { if (plain(b).trim()) edits.push({ why, from: plain(b), to }); };
  // 줄은 지키면서 문장 단위로 고른다. 여러 문장에 걸친 교체가 이어서 통하도록 조각을 합쳐 둔다.
  const keep = (s: Span[], ok: (sentence: string) => boolean) => tidy(lines(s).map((l) => sentences(l).filter((q) => ok(join(q)))).filter((l) => l.length)
    .flatMap((l, i) => [...(i ? [{ t: "\n" }] : []), ...l.flatMap((q, k) => [...(k ? [{ t: " " }] : []), ...q])]));
  const cut = (s: Span[], bad: RegExp) => keep(s, (q) => !bad.test(q));
  const each = (s: Span[], words: readonly (readonly [string | RegExp, string])[]) => words.reduce((acc, [from, to]) => replace(acc, from, to), s);

  // ── 때: 'OO 기운이 꺼리는 쪽' 대신 그 기운이 맡은 일로 말한다 ──
  const scenes = (s: Span[], child: boolean): Span[] => {
    const bank = child ? T.SCENE_CHILD : T.SCENE;
    const say = (el: string, good: boolean, size: 0 | 1 | 2) => bank[good ? "good" : "bad"][roleOf(me, el)][size];
    const place = (first: string) => (child ? T.PLACE_CHILD : resting || work === "구직 중" ? T.PLACE_RESTING : T.PLACE)[first];
    let out = replace(s, /(겉으로 드러난|바탕에 깔린) [가-힣]+\((.)\) 기운이 이 사주(를 돕는 쪽이라 힘이 됩니다|가 꺼리는 쪽이라 부담이 됩니다)/g,
      (_, pos, el, how) => say(el, how[0] === "를", pos[0] === "겉" ? 0 : 1));
    out = replace(out, /들어오는 흐름이 사주의 [^.]*? 한 덩어리로 묶여 [가-힣]+\((.)\) 기운이 크게 불어납니다 — 이 사주(를 돕는 쪽이라 힘이 큽니다|가 꺼리는 쪽이라 부담이 큽니다)/g,
      (_, el, how) => say(el, how[0] === "를", 2));
    out = replace(out, /겉과 바탕이 모두 [가-힣]+\((.)\) 기운이라 이 사주(를 돕는 힘이 큽니다|가 꺼리는 쪽의 부담이 큽니다)/g, (_, el, how) => say(el, how[0] === "를", 2));
    // 시각을 모르면 시주와 부딪히는 이야기는 하지 않는다.
    if (unknown) out = keep(out, (q) => !(HOUR_WORDS.test(q) && /정면으로 부딪힙니다|마찰이 생기기/.test(q)));
    out = replace(out, /들어오는 흐름이 사주의 ([^.]+?) 자리와 정면으로 부딪힙니다 — [^.]*/g, (_, at) => T.CLASH[child ? "child" : "adult"][at] ?? T.CLASH.adult[at]);
    out = replace(out, /들어오는 흐름이 사주의 ([^,.]+?) 자리[^.]*?마찰이 생기기 쉽습니다/g, (_, at) => `${place(at)} 별일 아닌 말에 서운해지기 쉬워요`);
    const flow = (energy: string) => T.ENERGY[energy];
    out = replace(out, /겉과 바탕 모두에 ([^,.]*?에너지)[이가] 흐릅니다/, (_, a) => together(flow(a), flow(a)));
    out = replace(out, /겉으로는 ([^,.]*?에너지)[이가], 바탕에는 ([^,.]*?에너지)[이가] 흐릅니다/, (_, a, b) => together(flow(a), flow(b)));
    out = replace(out, /(년)은 겉과 바탕 모두에 ([^,.]*?에너지)[이가] 흐르는 해예요/, (_, y, a) => `${y}에는 ${together(flow(a), flow(a))}`);
    out = replace(out, /(년)은 겉으로는 ([^,.]*?에너지)[이가], 바탕에는 ([^,.]*?에너지)[이가] 흐르는 해예요/, (_, y, a, b) => `${y}에는 ${together(flow(a), flow(b))}`);
    if (alone || age >= 65) out = replace(out, /직장·자리의 화두와 함께 인연·배우자 관련 일이 앞으로 나오는 해입니다\. 만남이든 [^.]*\./, "맡은 몫과 가까운 사람들 이야기가 함께 늘어나는 해예요. 부탁을 받으면 내 몸부터 살펴보고 답하세요.");
    if (retired) out = each(out, T.RETIRED);
    if (children === "없음") out = each(out, T.CHILDLESS);
    return each(out, T.TIMING);
  };

  // ── 때의 머리말: 가장 좋은 10년과 힘을 아낄 10년 ──
  const decades = r.daeun.list;
  const isNow = (d: (typeof decades)[number]) => d.startAge <= age && d.endAge >= age;
  const five = fiveYearRows(r, tieredVerdictLabel);
  const goodYears = () => five.filter((y) => y.verdict === "길").slice(0, 2).map((y) => `${y.year}년`);
  // 조심할 10년 안에 든 순조로운 해. 시각을 모르면 판정이 갈려서 잇지 않는다.
  const relief = (d?: (typeof decades)[number]) => (d && !unknown && !minor && d.fortune.verdict === "흉" ? five.filter((y) => y.verdict === "길" && y.age >= d.startAge && y.age <= d.endAge).map((y) => y.year) : []);
  const reliefText = (d?: (typeof decades)[number]) => { const ys = relief(d).slice(0, 2).map((y) => `${y}년`); return ys.length ? ` 그 안에서도 ${josa(ys.join("과 "), "은/는")} 숨통이 트여요. 미뤄도 되는 일은 그때로 잡고, 기한이 있는 일은 제때 정하고, 크기는 작게 잡으세요.` : ""; };
  const peaks = (s: Span[]): Span[] => {
    // 여든다섯이 넘어 시작하는 10년을 준비하라고 하지 않는다. 범위는 엔진(genPeaks)과 같게 앞으로 30년이다.
    const ahead = decades.filter((d) => d.endAge >= age && d.endAge > 15 && d.startAge <= age + 30 && (d.startAge < 85 || isNow(d)));
    if (!join(s)) return s;
    if (ahead.length < 2) return [{ t: "먼 앞날을 셈하기보다 오늘 하루를 편안히 보내는 것이 먼저예요." }];
    if (ahead.every((d) => d.fortune.score === ahead[0].fortune.score)) return [{ t: "앞으로의 10년들은 큰 굴곡 없이 비슷한 세기로 이어져요. 흐름보다 당신의 선택이 방향을 정해요." }];
    const pick = (list: typeof ahead, better: (a: number, b: number) => boolean) => list.reduce((a, d) => (better(d.fortune.score, a.fortune.score) ? d : a));
    const best = pick(ahead, (a, b) => a > b), hard = pick(ahead.slice(0, 3), (a, b) => a < b);
    const span = (d: (typeof decades)[number]): Span[] => (isNow(d) ? [{ t: "지금 걷는 " }, { t: `${d.startAge}~${d.endAge}세`, b: true }] : [{ t: `${d.startAge}~${d.endAge}세`, b: true }, { t: `(${d.startYear}년부터)` }]);
    const group = (d: (typeof decades)[number]) => TEN_GROUP[d.branchTenGod] ?? "비겁";
    const out: Span[] = [];
    if (best.fortune.verdict !== "흉") {
      const near = goodYears(), far = best.startAge - age > 15;
      if (far && near.length) out.push({ t: `가까이는 ` }, { t: near.join("과 "), b: true }, { t: `${decades.some((d) => relief(d).length) ? "은 숨통이 트이는" : "이 밀어 볼 만한"} 해예요. ` });
      // 지난 10년은 견주지 않았으니 어디까지 보고 골랐는지 밝힌다. 쉰다섯이 넘으면 여든다섯에서 끊겨 30년이 되지 않는다.
      out.push({ t: `${age <= 55 ? "앞으로 30년 가운데" : "앞으로의 10년들 가운데"} ${best.fortune.verdict === "평" ? "가장 고른 10년은" : "가장 힘을 받는 10년은"} ` }, ...span(best), { t: "예요. " });
      const first = elder || best.startAge >= 65 ? "그때 누릴 건강과 여윳돈" : T.USE[group(best)];
      out.push({ t: isNow(best) ? (age >= 60 ? "미뤄 둔 즐거움 하나를 지금 시작해 보세요. " : "벼르던 일 하나를 지금 시작해 보세요. ") : far ? `${first}부터 천천히 쌓아 가면 돼요. ` : `${first}부터 지금 쌓아 두세요. ` });
    } else {
      const good = decision(r);
      out.push({ t: "긴 오르막이라 속도를 줄이는 편이 맞아요. 못 간다는 뜻이 아니라, 천천히 갈수록 덜 잃는다는 뜻이에요. " });
      if (good) out.push({ t: good.now ? "지금부터 " : "가까이는 " }, { t: good.now ? good.to : good.range, b: true }, { t: `${good.now ? "까지가" : "이"} 숨통이 트이는 때예요. ` });
    }
    if (hard !== best && hard.fortune.verdict !== "길") {
      out.push({ t: `${hard.fortune.verdict === "흉" ? "힘을 아낄 10년은" : "숨을 고를 10년은"} ` }, ...span(hard), { t: `예요. ${isNow(hard) ? "지금은" : `${hard.startYear}년이 오기 전에`} ${(age >= 60 ? T.PREPARE_SENIOR : T.PREPARE)[group(hard)]}` });
    }
    return out;
  };

  // '조심'인 10년마다 지킬 것 하나와 얻는 것 하나를 짝지운다. 앞에서 짚은 어려움과 같은 쪽으로 고르고, 한 사람에게 같은 말을 되풀이하지 않는다.
  const kept = new Set<string>();
  const keepSay = (text: string, d: (typeof decades)[number], young: boolean): string => {
    const bad = (young ? T.SCENE_CHILD : T.SCENE).bad;
    const group = Object.keys(bad).find((g) => bad[g].some((t) => text.includes(t))) ?? TEN_GROUP[d.branchTenGod] ?? "비겁";
    const bank = young ? [T.KEEP_CHILD[group]] : T.KEEP[group], say = bank.find((t) => !kept.has(t)) ?? bank[0];
    kept.add(say);
    return say;
  };

  // ── 지금 날짜와 어긋나는 말 ──
  const today = r.reference.now.slice(0, 10), [year, month, day] = today.split("-").map(Number);
  const dates = (s: Span[]): Span[] => {
    const good = decision(r);
    let out = replace(s, /다음으로 결정하기 좋은 때\([^)]*\)에 하나만 해본다면 — [^\n]*/, !good ? "" : good.now ? `지금부터 ${good.to}까지가 결정하기 좋은 때예요.` : `다음으로 결정하기 좋은 때는 ${josa(good.range, "이에요/예요")}.`);
    out = replace(out, /남은 (\d+)년 흐름은 \d+월 \d+일까지 이어지고, 그다음 (\d+)년(은|에는)/, (_, a, b, un) => `사주의 새해는 양력 2월 4일쯤 시작돼요. 그때까지는 ${a}년 흐름이에요. 이어지는 ${b}년${un}`);
    return replace(out, /이번 달 안에 하나만 해본다면 — [^\n]*/, "");
  };
  // 한 달 남짓 뒤를 '다시 펼쳐 볼 때'로 알려 주지 않는다.
  const revisit = (list: string): string => {
    const later = list.replace(/\.$/, "").split(", 그리고 ").filter((x) => !/이 시작되기 전|에 움직이기 전/.test(x) || Date.UTC(+x.slice(0, 4), 1, 4) - Date.UTC(year, month - 1, day) > 45 * 864e5);
    return `${later.length ? later.join(", 그리고 ") : "다음 생일 무렵"}.`;
  };

  // ── 장마다 ──
  const groups = groupsOf(r);
  const triple = Object.entries(T.TRIPLES).find(([set]) => [...set].every((b) => Object.values(r.pillarDetails).some((x) => x.branch === b)));
  const sameInOut = r.tenGods.month.branch === r.tenGods.day.branch;
  const quiet = "丁己壬癸".includes(r.dayStem);
  const todos = new Map<number, string>(); // 해마다의 할 일. 요약과 마무리의 '올해', 그해 화면이 모두 이 글을 쓴다.
  // 해와 달의 판정 까닭. 표의 한마디를 까닭과 같은 쪽으로 고른다.
  const natal = { year: r.pillarDetails.year.branch, month: r.pillarDetails.month.branch, day: r.pillarDetails.day.branch, hour: r.pillarDetails.hour.branch };
  const fortuneOf = (ganzhi: string) => judgeGanzhi({ stem: ganzhi[0], branch: ganzhi[1], label: "세운", natal, monthBranch: natal.month, groups });
  // 글자가 합해 다른 기운으로 바뀐 때는 근거에 그 사실을 적는다.
  const merged = (f: GanzhiFortune) => { for (const x of f.reasons) { const m = /지지 (.).*? 원국의 (.*?)[과와] (.)국\(/.exec(x.text); if (m) return `${m[1]}·${m[2]} 합 → ${ELEMENT_NAME[m[3]]}`; } return ""; };
  const monthSay = (m: WolunItem, lastSay: string): string => {
    const level = m.fortune.verdict === "길" ? 0 : tieredVerdictLabel(m.fortune) === "무난" ? 1 : 2, bank = minor ? T.MONTH_CHILD : T.MONTH;
    const own = [m.stemTenGod, m.branchTenGod];
    let gods = own;
    if (level !== 1) {
      const top = m.fortune.reasons.filter((x) => (level ? x.delta < 0 : x.delta > 0)).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))[0];
      const at = /사주의 ([^.]+?) 자리와 정면으로 부딪힙니다/.exec(top?.plain ?? "")?.[1];
      if (at && T.MONTH_CLASH[at] && !(unknown && at.startsWith("자녀"))) { const say = T.MONTH_CLASH[at][minor ? 1 : 0]; if (say !== lastSay) return say; }
      const el = [...(top?.plain ?? "").matchAll(/[가-힣]+\((.)\) 기운/g)].at(-1)?.[1];
      if (el) { const pair = T.PAIR[roleOf(me, el)]; gods = [...own.filter((g) => pair.includes(g)), ...pair]; }
    }
    const says = gods.map((g) => bank[g][level]);
    return says.find((x) => x !== lastSay) ?? says[0];
  };
  // 앞 달과 같은 말을 피하는 차례를 늘 한 해 앞의 첫 달부터 센다. 보는 날부터 세면 '다음 달'의 말이 그달이 되었을 때 바뀐다.
  const monthsOf = (y: number): MonthSay[] => {
    let last = "";
    return [y - 1, y].flatMap((x) => (x === r.currentYear ? r.wolun : wolunOf(r, x))).map((m) => ({ m, say: (last = monthSay(m, last)) })).slice(-12);
  };

  // ── 마무리 ──
  const habit = habitOf(r, unknown), role = roleOf(me, STEM_ELEMENT[r.advanced.yongsin[0]]);
  const action = minor ? T.ACTION_CHILD[role] : T.ACTION[role][core.group];
  const inner = r.tenGods.day.branch;
  const turn = { said: sameInOut ? OUTER_LINE[inner] : INNER_LINE[inner], now: minor ? T.TURN_CHILD[inner] : (sameInOut ? T.TURN_OUTER : T.TURN_INNER)[inner] };
  const yearLine = (): string => {
    const row = five[0], level = tieredVerdictLabel(fortuneOf(row.basis.slice(0, 2)));
    if (minor) return todos.get(row.year)!;
    if (row.verdict === "흉") return `${level === "유의" ? "한 번 더 살피는" : "지키는"} 해예요. ${todos.get(row.year)} ${T.AFTER[row.group]}`;
    return `${row.verdict === "길" ? T.YEAR_GOOD[row.group] : T.YEAR_EVEN} ${todos.get(row.year)}` + (decades.some((d) => relief(d).includes(row.year)) ? " 큰 흐름은 힘을 아끼는 때라, 작게 시작하는 편이 오래가요." : "");
  };

  // 가족 글은 가족을 뜻하는 글자의 수와 자리로 고른다. 시각을 모르면 해·달·날의 글자만 센다.
  const family = (who: "부모" | "형제" | "자녀"): string => {
    const kin = who === "부모" ? "인성" : who === "형제" ? "비겁" : r.input.gender === "남" ? "관성" : "식상";
    const at = ([["해", "year"], ["달", "month"], ["날", "day"], ["시", "hour"]] as const).filter(([, k]) => !(unknown && k === "hour"))
      .flatMap(([ko, k]) => [r.tenGods[k].stem, r.tenGods[k].branch].filter((g) => TEN_GOD_GROUP[g] === kin).map(() => ko));
    const front = at.filter((k) => k === "해" || k === "달").length;
    const cell: T.FamilyCell = !at.length ? "없음" : at.length === 1 ? at[0] : at.length > 2 ? "많음" : (["뒤", "나뉨", "앞"] as const)[front];
    const text = (minor && who !== "자녀" ? T.FAMILY_CHILD : T.FAMILY)[who as "부모"][cell].replace("셋이에요", ieyo(COUNT[at.length]));
    // 자녀가 있는지 모르면 있다고도 없다고도 하지 않는다.
    if (who !== "자녀" || children === "있음") return text;
    return cell === "없음" ? `자녀 이야기는 이 사주만으로 말하기 어려워요. ${text.replace("자녀와는", "아이가 있다면,")}` : text.replace(". ", ". 아이가 있다면, ");
  };

  const paragraph = (s0: Span[], sec: Section): Span[] => {
    const kin = sec.no === 4 ? /^(부모|형제|자녀)(·동료)? — /.exec(join(s0)) : null;
    let s = kin ? change("가족 글", s0, (x) => {
      const palace = /자녀 자리\(.*$/.exec(join(x));
      return each([{ t: kin[1] + (kin[2] ?? ""), b: true }, { t: ` — ${family(kin[1] as "부모")}${palace ? ` ${palace[0]}` : ""}` }], resting || work === "학생" || work === "구직 중" ? T.FAMILY_REST : []);
    }) : s0;
    s = change("앱에 맞춘 말", s, (x) => each(x, T.PLAIN));
    // 해가 바뀔 무렵에는 저무는 해를 '무르익기 쉬운 해'로 꼽지 않는다.
    if (sec.no === 4) s = change("저무는 해", s, (x) => replace(x, / ([^.]*? 쉬운 (?:해|시기)는) ([\d, ]+)년입니다\./, (_, lead, list) => {
      const left = list.split(", ").filter((y) => Number(y) >= five[0].year);
      return left.length ? ` ${lead} ${left.join(", ")}년입니다.` : "";
    }));
    const all = join(s);
    if (sec.no === 1) s = change("앱에 맞춘 말", s, (x) => {
      const q = sentences(x);
      // '원석. 땅속에서 갓 캐낸 … 원석.'처럼 별명을 두 번 말하지 않는다.
      const y = q.length > 1 && join(q[0]) === `${T.ALIAS[r.dayStem]}.` ? slice(x, join(q[0]).length) : x;
      return sameInOut ? each(y, T.SAME) : y;
    });
    if (quiet && sec.no <= 2) s = change("서로 부딪히는 말", s, (x) => each(x, T.QUIET));
    if (sec.no === 4 && inner === "식신") s = change("앱에 맞춘 말", s, (x) => replace(x, /지속력이 약할 때가 있습니다\. .*?반복되기도 해요\./, T.LOVE_LONG));
    if (elder || age >= 65) s = change("처지에 맞춘 말", s, (x) => each(x, T.SENIOR));
    if (elder) s = change("처지에 맞춘 말", s, (x) => each(x, T.ELDER));
    if (elder && sec.no === 2 && /^잘 맞지 않는 일/.test(all)) s = change("처지에 맞춘 말", s, () => [{ t: "쉬이 지치는 자리", b: true }, { t: ` — ${T.TIRING[geuk] ?? T.TIRING.기타}` }]);
    if (sec.no === 2 && /^적합한 일/.test(all)) s = change("처지에 맞춘 말", s, (x) => {
      if (resting) return [{ t: "지금 해도 즐거울 일", b: true }, { t: ` — ${T.JOY[geuk] ?? T.JOY.기타}` }];
      if (geuk !== "관격") return x;
      if (own) return [{ t: "적합한 일", b: true }, { t: " — 규칙과 기준이 분명한 업종이 잘 맞아요. 관공서·학교·병원처럼 이름 있는 곳과 오래 거래할 때 특히 빛나요." }];
      return core.group === "비겁" ? replace(x, "이름 있는 기관이나 조직에서 일할 때 가장 빛납니다.", "그 안에서도 내 이름이 걸린 일을 맡을 때 가장 빛나요.") : x;
    });
    if (sec.no === 2 && resting) s = change("처지에 맞춘 말", s, (x) => cut(x, /^그중에서도|직함|조직의 큰돈/));
    if (sec.no === 2 && core.group === "인성") s = change("서로 부딪히는 말", s, (x) => replace(x, "무엇을 맡아도 판을 키워냅니다", "마음먹고 맡은 일은 판을 키워냅니다"));
    if (sec.no === 3 && (own || resting)) s = change("처지에 맞춘 말", s, (x) => replace(x, "조직 안에서 위치가 올라갈수록 재물도 따라옵니다.", own ? "맡은 일의 신용이 쌓일수록 재물도 따라와요." : "맡은 몫을 꾸준히 지킬수록 살림도 든든해져요."));
    if (sec.no === 4) s = change("처지에 맞춘 말", s, (x) => {
      let y = x;
      if (marital === "기혼") y = each(cut(y, /가볍게 사귀는 것을/), T.MARRIED);
      if (/^결혼·배우자/.test(all)) {
        y = each(y, T.SPOUSE);
        if (marital === "사별") y = replace(y, "결혼·배우자", "가까운 관계");
        else if (alone) {
          const when = /새 인연이나 관계의 결정이 무르익기 쉬운 해는 (.*?)년입니다/.exec(all)?.[1];
          y = [{ t: "가까운 관계", b: true }, { t: ` — 가까운 사람과는 서로 다른 점을 말로 맞춰 가는 편이 잘 맞아요. 새 인연을 서두를 까닭은 없어요.${when ? ` 마음이 움직인다면 ${when}년이 편한 때예요.` : ""}` }];
        }
      }
      return y;
    });
    if (sec.no === 11 && minor) s = change("19세 미만", s, (x) => {
      const baby = age < 7 && T.YEAR_BABY.find(([from]) => from.test(join(x)));
      return baby ? [{ t: baby[1] }] : each(x, age < 7 ? [...T.BABY, ...T.YEAR_CHILD] : T.YEAR_CHILD);
    });
    if (sec.no === 9 && minor && age < 7) s = change("19세 미만", s, (x) => each(x, T.BABY));
    if (sec.no === 8 || sec.no === 9 || sec.no === 10 || sec.no === 11) s = change("생활 이야기로 옮긴 말", s, (x) => dates(scenes(x, minor)));
    if (sec.no === 11) s = change("할 일을 하나로", s, (x) => cut(x, T.YEAR_ADVICE));
    if (sec.no === 12) s = change("용신의 까닭", s, (x) => {
      const role = roleOf(me, STEM_ELEMENT[r.advanced.yongsin[0]] ?? me);
      const y = T.NEED_WHY[role] ? replace(x, "그 힘을 덜어 흐르게 하는 이 기운이 필요합니다", T.NEED_WHY[role]) : x;
      const z = replace(y, / ([^ ]+) 기운이 곁에서 돕습니다\./, (_, list) => {
        const names = list.split("·"), good = names.filter((n) => groups.favorable.some((e) => ELEMENT_NAME[e] === n)), rest = names.filter((n) => !good.includes(n));
        return (good.length ? ` ${good.join("·")} 기운이 곁에서 돕습니다.` : "") + (rest.length ? ` ${rest.join("·")} 기운은 계절의 균형을 맞추는 만큼만 있으면 돼요.` : "");
      });
      return replace(Object.entries(T.SHAPE).reduce((acc, [from, to]) => replace(acc, from, to), z), /한 줄로 묶으면 — .*/, () => `한 줄로 묶으면, ${T.ROAD[geuk] ?? T.ROAD.기타} ${ieyo(T.ALIAS[r.dayStem]) + "."} ${T.STRENGTH[r.advanced.dayStrength.strength]}`);
    });
    if (sec.no === 14 && /^세 줄/.test(all)) s = change("세 줄로 다시 쓴 마무리", s, (x) => [
      { t: `처음에 "${turn.said}"이라고 했죠. ${minor ? "" : "이제 한 줄만 바꿔 볼게요. "}` }, { t: turn.now, b: true }, { t: "\n" },
      { t: "이것 하나만 남긴다면", b: true }, { t: `\n① 오늘 — ${sentences([{ t: habit.todo }]).map(join)[0]}\n② 이번 달 — ${action}\n③ ${five[0].year === year ? "올해" : `${five[0].year}년`} — ${yearLine()}\n` },
      { t: "다시 펼쳐 볼 때", b: true }, { t: ` — ${revisit(/③ 다시 펼쳐 볼 때 — (.*)$/m.exec(join(x))![1])}` },
    ]);
    if (children === "없음") s = change("처지에 맞춘 말", s, (x) => each(x, T.CHILDLESS));
    // 여덟 글자를 다 아는 것처럼 세지 않는다.
    if (unknown) s = change("시각 모름", s, (x) => {
      const y = cut(x, /태어난 시 자리/);
      return replace(replace(y, /사주 여덟 글자 가운데 (.*?) 기운이 \d+개(씩으)?로? 가장 많아요/, (_, e) => `${e} 기운이 많은 편이에요`), /사주 여덟 글자가 (.*?) 기운에 \d+개씩 고르게 나뉘어/, (_, e) => `${e} 기운에 고르게 나뉘어`);
    });
    if (minor) s = change("19세 미만", s, (x) => each(x, T.CHILD));
    return s;
  };

  const section = (sec: Section): Section | null => {
    // 지나온 이야기는 10년 단위 흐름의 칸마다 적는다.
    if (sec.no === 7) return sec.blocks.forEach((b) => fold("10년 흐름에 옮긴 말", b, decades.some((d) => d.endAge < age) ? PAST_NOTE : "")), null;
    // 습관: 낱말 카드 대신 오늘 할 일 하나. 음식과 시간은 건강 이야기와 부딪혀 뺀다.
    if (sec.no === 6) {
      return { ...sec, name: "운을 여는 습관", title: "하루에 하나, 작은 습관", blocks: [
        ...sec.blocks.flatMap((b): Block[] => {
          if (b.k === "p") return [{ ...b, s: change("앱에 맞춘 말", b.s, (x) => each(x, minor ? [...T.PLAIN, ...T.CHILD] : T.PLAIN)) }, { k: "p", s: [{ t: "오늘 해 볼 일", b: true }, { t: ` — ${habit.why} ${habit.todo}` }] }];
          if (b.k !== "cards") return [b];
          const seen = b.items.filter((c) => /색|방위|계절/.test(c.k));
          b.items.filter((c) => !seen.includes(c)).forEach((c) => edits.push({ why: "건강 조언과 부딪히는 권유", from: c.v, to: "" }, { why: "건강 조언과 부딪히는 권유", from: c.k, to: "" }));
          return [p("색과 방향은 가볍게 참고하세요. 눈에 띄면 반가워하는 정도면 충분해요."), { ...b, items: seen.map((c) => {
            const v = c.k === "방위" ? T.DIRECTION[c.v] ?? c.v : c.v;
            if (v !== c.v) edits.push({ why: "앱에 맞춘 말", from: c.v, to: v });
            return { ...c, v };
          }) }];
        }),
      ] };
    }
    // 부록: 아이에게는 옛 표시와 어른용 주의를 읽히지 않는다.
    if (sec.no === 13 && minor) return sec.blocks.forEach((b) => drop("19세 미만", b)), null;
    // 부딪히는 글자 이야기가 여럿이면 안심시키는 말로 시작하는 한 문단으로 모은다. 아이에게는 하나라도 쉬운 말로 바꾼다.
    const hits = sec.no === 4 ? sec.blocks.filter((b) => CLASHES.some((x) => x.test(plain(b)))) : [];
    // '변화가 잦은 짜임'은 충이 둘 이상일 때만 하는 말이다. 그때만 엔진이 '충돌이 많다는 것은'을 붙인다.
    const many = hits.some((b) => /^충돌이 많다는 것은/.test(plain(b)));
    const one = hits.length < (minor ? 1 : 2) ? "" : minor ? T.CLASH_ONE.child : !many ? caught(r, unknown)
      : T.CLASH_ONE.open + (hits.some((b) => CLASHES[0].test(plain(b))) ? T.CLASH_ONE.mind : "") + (hits.some((b) => CLASHES[1].test(plain(b))) ? T.CLASH_ONE.move : "") + T.CLASH_ONE.close;
    const blocks = sec.blocks.flatMap((b): Block[] => {
      if (one && hits.includes(b)) return fold("한 문단으로 모은 말", b, one), b === hits[0] ? [p(one)] : [];
      if (b.k === "p") {
        const all = join(b.s);
        if (sec.no === 2 && minor && !/^학업·시험/.test(all)) {
          const talent = T.TALENT_CHILD[geuk] ?? T.TALENT_CHILD.기타, say = talent[age < 13 ? 0 : 1];
          return fold("19세 미만", b, say), b === sec.blocks[0] ? [p(say)] : [];
        }
        if (sec.no === 3 && elder && /^재물(이 오는 길|을 지키는 법)/.test(all)) {
          const say = T.MONEY_SENIOR[GEUK_GROUP[geuk] ?? core.group];
          return fold("처지에 맞춘 말", b, say), /지키는/.test(all) ? [{ k: "p", s: [{ t: "살림을 지키는 법", b: true }, { t: ` — ${say}` }] }] : [];
        }
        // 빈자리 이야기는 부록에 있다. 돈 장에는 직업과 이어지는 '달 자리'만 남긴다.
        if (sec.no === 3 && /'비어 있는 자리'에 걸려/.test(all)) {
          const empty = gongmangState(r, "month") === "빔" && /걸려 있습니다\.$/.test(all);
          if (!empty || elder) return drop("부록에 있는 말", b), [];
          return [{ ...b, s: change("부록에 있는 말", b.s, (x) => replace(x, /사주의 태어난 .*가 '비어/, "사주의 태어난 달 자리가 '비어")) }];
        }
        if (sec.no === 3 && (elder ? /^태어난 (해|달|날|시) 자리는/ : /^태어난 (해|날|시) 자리는/).test(all)) return drop("부록에 있는 말", b), [];
        if (sec.no === 5 && parseInt(all) >= 85) return drop("85세 이후 건강 구간", b), [];
        if (sec.no === 9 && minor && /^(직장과 자리|역할과 자리|나란히 설|돈이 |배움이 )/.test(all)) return fold("19세 미만", b, nowChild), [];
        if (sec.no === 12 && minor && b === sec.blocks[0] && sec.blocks.length > 1) return drop("19세 미만", b), [];
        if (sec.no === 13 && /^도화\(사왕지\)/.test(all) && sec.blocks.some((x) => /^년살/.test(plain(x)))) return fold("되풀이", b, sentences([{ t: SINSAL_DETAIL.년살.note }]).map(join)[0]), [];
        if (sec.no === 5 && minor && /^(나이대별 흐름|\d+~\d+세)/.test(all)) return drop("19세 미만", b), [];
        const s = paragraph(sec.no === 13 ? change("겁주지 않는 말", b.s, stars) : b.s, sec);
        // 이름 없이 이어지는 표시에도 이름을 달아, 앞 표시에 딸려 읽히지 않게 한다.
        const star = sec.no === 13 && /^(역마살|화개살|천을귀인)(?:\([^)]*\))?이 (두 곳이나 )?있습니다\. /.exec(join(s));
        if (star) {
          edits.push({ why: "앱에 맞춘 말", from: star[0], to: star[1] });
          return [{ ...b, s: [{ t: star[1] + (star[2] ? " · 두 곳" : ""), b: true }, { t: " — " }, ...slice(s, star[0].length)] }];
        }
        return s.length ? [{ ...b, s }] : [];
      }
      if (b.k === "list") {
        const items = b.items.filter((t) => !unknown || !HOUR_WORDS.test(t) || (drop("시각 모름", { k: "list", items: [t] }), false));
        return items.length ? [{ ...b, items: items.map((t) => join(change("앱에 맞춘 말", [{ t }], (x) => each(x, children === "없음" ? [...T.PLAIN, ...T.CHILDLESS] : T.PLAIN)))) }] : [];
      }
      if (b.k === "cards" && sec.no === 2 && elder && age >= 60) return [{ ...b, title: "필요한 기운과 어울리는 즐길 거리", items: b.items.map((c) => {
        const v = T.PASTIME[/\((.)\)/.exec(c.k)![1]];
        edits.push({ why: "처지에 맞춘 말", from: c.v, to: v });
        return { ...c, v };
      }) }];
      if (b.k === "cards" && sec.no === 2 && retired) return [{ ...b, title: "필요한 기운과 가까운 분야" }];
      if (b.k === "decades") return [{ ...b, items: b.items.filter((d) => {
        const start = parseInt(d.age);
        if (start < 90 || d.now) return true;
        return edits.push({ why: "90세 이후 구간", from: d.head, to: "" }, { why: "90세 이후 구간", from: d.basis, to: "" }, { why: "90세 이후 구간", from: join(d.s), to: "" }), false;
      }).map((d, i) => {
        const start = parseInt(d.age), child = minor && start < 19, item = decades.find((x) => x.startAge === start)!, group = TEN_GROUP[item.branchTenGod] ?? "비겁";
        const early = child || start >= 75; // 어린 시절과 일흔다섯 이후에는 계약·운전 주의를 붙이지 않는다.
        let s = change("생활 이야기로 옮긴 말", d.s, (x) => each(scenes(early ? cut(x, start >= 75 ? T.LATE_CAUTION : T.SAL_CAUTION) : x, child), [...(i % 2 ? T.DECADE_B : T.DECADE_A), ...(minor ? T.CHILD : []), ...(minor && age < 7 ? T.BABY : [])]));
        s = change("생활 이야기로 옮긴 말", s, (x) => replace(x, THEME, `${(start < 19 ? T.ING_CHILD : T.ING)[group]} `));
        if (item.endAge < age) s = change("지나온 10년의 이야기", s, (x) => {
          if (item.endAge <= 15) return x.length ? x : [{ t: "세상을 처음 익히던 어린 시절이에요. 그때의 집안 분위기가 마음의 바탕이 됐어요." }];
          const life = T.LIFE[group][item.endAge <= 27 ? 0 : item.endAge <= 47 ? 1 : 2], tail = sentences(x).slice(1).map(join).join(" ");
          const say = life === lastLife ? T.LIFE_SAME : life;
          lastLife = life;
          return [{ t: say + (tail ? ` ${tail}` : "") }];
        });
        else if (item.endAge <= 15) s = change("19세 미만", s, (x) => replace(replace(x, "만들어지던 유년기.", "만들어지는 시기예요."), "자라난 환경과 분위기가 마음에 새겨지던 무렵이에요.", "집안 분위기가 마음에 오래 남으니, 편안한 하루를 만들어 주세요."));
        if (!d.now && d.verdict === "주의" && item.endAge >= age && s.length) s = change("조심할 10년에 얻는 것", s, (x) => [...x, { t: ` ${keepSay(join(x), item, child)}` }]);
        if (!d.now) s = change("조심할 10년 안의 순조로운 해", s, (x) => (x.length && reliefText(item) ? [...x, { t: reliefText(item) }] : x));
        if (d.now && !s.length) s = [{ t: "지금 걷는 10년이에요. 자세한 이야기는 바로 아래 '지금 이 순간'에 있어요." }];
        // 글 없이 '주의'만 남은 칸에는 딱지도 붙이지 않는다.
        const note = merged(item.fortune);
        return { ...d, s, verdict: join(s) ? d.verdict : "", basis: note ? `${d.basis} · ${note}` : d.basis };
      }) }];
      if (b.k === "years") {
        const samjae = b.items.filter((y) => y.watch.includes("삼재")).map((y) => parseInt(y.year));
        samjaeNote = samjae.length && !minor ? `${samjae.length > 1 ? `${samjae.join("·")}년` : `${samjae[0]}년`}은 띠로 세는 삼재에 들어요. 민속 풍습이라, 이 풀이의 좋고 나쁨에는 넣지 않았어요.` : "";
        const used = new Set<string>();
        let eased = false;
        return [{ ...b, items: b.items.map((y, i) => {
          const row = five[i], f = fortuneOf(/[一-龥]{2}/.exec(y.basis)![0]);
          let { todo, topic } = y;
          for (const [from, to] of [...T.TODO, ...(resting || (age >= 65 && !own) ? T.TODO_RESTING : []), ...(elder ? T.TODO_ELDER : [])]) todo = todo.split(from).join(to);
          if (elder) for (const [from, to] of T.TOPIC_ELDER) topic = topic.replace(from, to);
          if (minor && row.age < 20) {
            const level = row.verdict === "길" ? 0 : tieredVerdictLabel(f) === "무난" ? 1 : 2, bank = T.TODO_KIDS[row.age < 7 ? 0 : row.age < 13 ? 1 : 2];
            const [, stem, branch] = /· (..)\/(..) ·/.exec(y.basis)!;
            const own = [...new Set([row.group, TEN_GROUP[branch], TEN_GROUP[stem]])];
            const group = own.find((g) => !used.has(bank[g][level])) ?? own[0];
            used.add(bank[group][level]);
            todo = todo.replace(row.action, bank[group][level]);
            topic = `${T.TOPIC_CHILD[group]} 이야기`;
          }
          // 좋은 달이 없는 해에도 다음 해로 미루라고 하지 않는다.
          todo = todo.replace(/결정하기 좋은 때로 꼽을 달이 없어요 — 서두를 일이 아니면 \d+년에 다시 보셔도 늦지 않습니다\./,
            minor ? "새로 시작하기 좋은 때로 꼽을 달이 없어요 — 하던 것을 이어 가면 돼요." : "결정하기 좋은 때로 꼽을 달이 없어요 — 정해야 할 일은 형편과 조건을 보고 정하면 돼요.");
          todos.set(row.year, /^할 일 — (.*?)(?: (?:(?:이 해엔|올해 남은 달엔) )?(?:결정|새로 시작)하기 좋은 .*)?$/.exec(todo)![1]);
          // 조심할 10년 안의 순조로운 해는 두 표가 부딪혀 보이지 않게 한 번 이어 준다.
          if (!eased && decades.some((d) => relief(d).includes(row.year))) { eased = true; todo = todo.replace("할 일 — ", `할 일 — ${T.RELIEF} `); }
          if (todo !== y.todo) edits.push({ why: "처지에 맞춘 말", from: y.todo, to: todo });
          if (topic !== y.topic) edits.push({ why: minor ? "19세 미만" : "처지에 맞춘 말", from: y.topic, to: topic });
          const bank = minor ? T.WATCH_CHILD : T.WATCH, names = y.watch.replace(/^살필 것 — /, "").split(/[·,]\s*/).filter(Boolean);
          const watch = names.flatMap((n) => bank[n] ?? []).join(". ");
          if (names.length) edits.push({ why: minor ? "19세 미만" : "생활 이야기로 옮긴 말", from: names.join("·"), to: watch || samjaeNote });
          const note = merged(f);
          return { ...y, topic, todo, watch, basis: note ? y.basis.replace(/ · ([^·]+)$/, ` · ${note} · $1`) : y.basis };
        }) }];
      }
      if (b.k === "months") {
        const all = [...monthsOf(r.currentYear), ...monthsOf(r.currentYear + 1)];
        return [{ ...b, items: b.items.map((m) => {
          const [mm, dd] = m.range.split(/[/~]/).map(Number), w = all.find((x) => x.m.ganzhi === m.ganzhi && Number(x.m.startDate.slice(5, 7)) === mm && Number(x.m.startDate.slice(8, 10)) === dd);
          if (!w) throw new Error(`달을 찾지 못했다: ${m.range} ${m.ganzhi}`);
          return { ...m, say: w.say };
        }) }];
      }
      return [b];
    });
    if (sec.no === 4 && marital && T.CLOSE[marital]) {
      const at = blocks.findIndex((b) => /^(결혼·배우자|가까운 관계) — /.test(plain(b))), say = p(T.CLOSE[marital][core.group]);
      if (at < 0) blocks.push(say); else blocks.splice(at + 1, 0, say);
    }
    if (sec.no === 9 && minor && nowChild) blocks.push(p(nowChild));
    if (sec.no === 9 && blocks.length) { const d = decades.find(isNow); if (d?.fortune.verdict === "흉") blocks.push(p(keepSay(blocks.map(plain).join(" "), d, minor && d.startAge < 19))); }
    if (sec.no === 9 && blocks.length) { const say = reliefText(decades.find(isNow)); if (say) blocks.push(p(say.trim())); }
    // 순조로운 10년인데 몸은 쉬어 갈 때면, 두 말이 부딪히지 않게 잇는다.
    if (sec.no === 5 && decades.find(isNow)?.fortune.verdict === "길") blocks.forEach((b) => { if (b.k === "p" && /★지금/.test(join(b.s)) && /한풀 꺾여|예전만큼|재충전|쉼표/.test(join(b.s))) b.s = tidy([...b.s, { t: ` ${T.EASE}` }]); });
    // 개수는 가장 많은데 힘은 약한 까닭
    if (sec.no === 1 && !minor && r.advanced.dayStrength.strength === "weak" && Math.max(...Object.values(r.fiveElements as Record<string, number>)) === (r.fiveElements as Record<string, number>)[me] && !["비겁", "인성"].includes(TEN_GROUP[r.tenGods.month.branch])) blocks.push(p(`${ELEMENT_NAME[me]} 글자는 많지만 태어난 계절이 밀어주지 않아, 스스로 버티는 힘은 부드러운 편이에요.`));
    // 표에 안 보이는 큰 특징은 기질 장에서 한 번 짚는다.
    if (sec.no === 1 && triple && !(unknown && [...triple[0]].includes(r.pillarDetails.hour.branch))) blocks.push(p(`네 자리의 글자 가운데 셋이 한 덩어리로 묶여 있어요. 그래서 ${ELEMENT_NAME[triple[1]]} 기운은 표에 보이는 개수보다 훨씬 크게 움직여요.`));
    if (sec.no === 8 && Math.abs(r.advanced.dayStrength.score - 50) >= 40 && !/^종/.test(geuk)) blocks.unshift(p("한쪽으로 몰린 드문 짜임이라, 아래 좋고 나쁨은 옛 책의 풀이와 반대로 나올 수 있어요. 큰 결정은 여기에만 기대지 마세요."));
    if (sec.no === 8 && decades.some((d) => d.endAge < age)) blocks.unshift(p(PAST_NOTE));
    if (sec.no === 11 && samjaeNote) blocks.push(p(samjaeNote));
    if (sec.no === 4 && alone) return { ...sec, name: "가까운 사람들", title: T.TITLES[sec.title] ?? sec.title, blocks };
    if (sec.no === 13) return { ...sec, name: "옛 책에 나오는 표시", title: "성향과 조심할 점을 적어 둔 메모", blocks };
    return blocks.length ? { ...sec, title: (minor ? T.TITLES_CHILD : elder ? T.TITLES_ELDER : {})[sec.title] ?? T.TITLES[sec.title] ?? sec.title, blocks } : null;
  };
  const stars = (s0: Span[]): Span[] => {
    // 이름·뜻·주의를 한 문단으로 잇는다. '주의할 점'이 이름처럼 되풀이되지 않게 한다.
    const at = join(s0).indexOf("\n주의할 점 — ");
    const s = at < 0 ? s0 : [...slice(s0, 0, at), { t: " " }, ...slice(s0, at + "\n주의할 점 — ".length)];
    if (join(s) === "사주 속 표시(신살)의 뜻") return [...s, { t: " — 옛 책에서 성향을 적을 때 쓰던 표시예요. 앞날을 정하는 것은 아니에요." }];
    return T.STARS.reduce((acc, [name, note, caution]) => {
    const d = SINSAL_DETAIL[name];
    return replace(replace(replace(acc, `${name}(${d.hanja})`, name), d.note, note || d.note), d.caution, caution || d.caution);
  }, replace(s, /(살)\([一-龥]+\)/g, "$1"));
  };

  const seek = (s: Span[]) => (work === "구직 중" ? change("처지에 맞춘 말", s, (x) => each(x, T.SEEKING)) : s), seekText = (t: string) => join(seek([{ t }]));
  const seekIn = (b: Block): Block => b.k === "p" ? { ...b, s: seek(b.s) }
    : b.k === "decades" ? { ...b, items: b.items.map((d) => ({ ...d, s: seek(d.s) })) }
    : b.k === "years" ? { ...b, items: b.items.map((y) => ({ ...y, todo: seekText(y.todo), watch: seekText(y.watch) })) }
    : b.k === "months" ? { ...b, items: b.items.map((m) => ({ ...m, say: seekText(m.say!) })) } : b;

  let samjaeNote = "", lastLife = "";
  const current = decades.find(isNow), nowChild = minor && current ? T.NOW_CHILD[TEN_GROUP[current.branchTenGod] ?? "비겁"] : "";
  const told = parts.map((part, i): Part => {
    let aha = part.aha;
    if (i === 0) aha = minor ? [{ t: T.CORE_CHILD[core.group][core.strength] }] : change("별명마다 다른 장면", aha, (x) => replace(x, core.scene, T.SCENES[core.group + core.strength]?.[r.dayStem] ?? core.scene));
    else if (i === 1 && elder) aha = change("처지에 맞춘 말", aha, () => [{ t: T.AHA_RETIRED[core.group] }]);
    else if (part.title === "때" && !minor) aha = change("생활 이야기로 옮긴 말", aha, peaks);
    else if (i === 2 && minor) aha = change("19세 미만", aha, () => [{ t: T.PEOPLE_CHILD[core.group] }]);
    else if (part.title === "몸과 마음") aha = [{ t: minor ? T.MIND_CHILD[core.group] : core.group === "비겁" && "甲丙".includes(r.dayStem) ? T.MIND_OPEN : T.MIND[core.group] }];
    if (i === 0 && !minor) aha = change("앱에 맞춘 말", aha, (x) => each(x, T.FLIP_WORDS));
    if (i === 0 && elder) aha = change("처지에 맞춘 말", aha, (x) => each(x, T.ELDER));
    if (i === 0 && elder && T.TURN_SENIOR[core.group + core.strength]) aha = change("처지에 맞춘 말", aha, (x) => replace(x, core.flip, T.TURN_SENIOR[core.group + core.strength]));
    if (i === 0 && minor && join(part.aha)) edits.push({ why: "19세 미만", from: join(part.aha), to: join(aha) });
    return { ...part, aha: seek(aha), sections: part.sections.map(section).filter((x): x is Section => !!x).map((x) => ({ ...x, blocks: x.blocks.map(seekIn) })) };
  });

  // 마무리는 부록 앞에 따로 세우고, 참고 자료라는 안내는 맨 끝에 둔다.
  const basis = told.at(-1)!, closing = basis.sections.find((x) => x.no === 14)!;
  const isNote = (b: Block) => b.k === "p" && /^이 풀이는 전통 명리 이론에/.test(join(b.s));
  return {
    parts: [
      ...told.slice(0, -1),
      { title: "마무리", aha: [], sections: [{ ...closing, title: "이 사주가 건네는 말", blocks: closing.blocks.filter((b) => !isNote(b)) }] },
      { ...basis, sections: [...basis.sections.filter((x) => x !== closing), { no: 15, name: "읽는 법", title: "이 풀이를 참고하는 법", blocks: [...closing.blocks.filter(isNote), p(T.WEIGHT)] }] },
    ],
    edits,
    year: { row: five[0], todo: seekText(todos.get(five[0].year)!), months: monthsOf(five[0].year).map((x) => ({ ...x, say: seekText(x.say) })) },
  };

}

const TEN_GROUP: Record<string, string> = { 비견: "비겁", 겁재: "비겁", 식신: "식상", 상관: "식상", 편재: "재성", 정재: "재성", 편관: "관성", 정관: "관성", 편인: "인성", 정인: "인성" };
export const ieyo = (word: string) => word + ((word.charCodeAt(word.length - 1) - 0xac00) % 28 ? "이에요" : "예요");
const together = (a: string, b: string) => (a === b ? T.FLOW[a][1] : `${T.FLOW[a][0]}, ${T.FLOW[b][1]}`);
const GEUK_GROUP: Record<string, string> = { 관격: "관성", 재격: "재성", 인수격: "인성", 식상격: "식상", 비겁격: "비겁", 건록격: "비겁", 양인격: "비겁", 종왕격: "비겁" };
const PAST_NOTE = "지나온 10년이 어떤 시절이었는지도 칸마다 적었어요. 그때를 떠올리며 읽어 보세요.";
// 부딪히거나 조이는 글자를 말하는 문단들. [0]은 마음속, [1]은 바깥의 변화다.
const CLASHES = [/두 글자가 정면으로 맞서는 자리|두 번이나 정면으로 부딪힌다/, /바탕에 깔린 글자끼리도 정면으로|한번 흔들렸다 다시 짜이는|^충돌이 많다는 것은/, /서로 조이는 사이의 글자|소모와 엇갈림|미묘한 불편함/];
// 충이 하나뿐이거나 없는 사람에게는 걸린 글자를 대고 말한다. 태어난 날에 걸린 사이는 무거운 것 하나만 고른다.
const PILLAR: Record<PillarKey, string> = { year: "태어난 해", month: "태어난 달", day: "태어난 날", hour: "태어난 시" };
function caught(r: SajuResult, unknown: boolean): string {
  const d = r.pillarDetails, known = (k: PillarKey) => !unknown || k !== "hour";
  const stem = (k: PillarKey) => `${PILLAR[k]}의 ${HEAVENLY_STEMS_KO[HEAVENLY_STEMS.indexOf(d[k].stem as (typeof HEAVENLY_STEMS)[number])]}(${d[k].stem})`;
  const branch = (k: PillarKey) => `${PILLAR[k]}의 ${HANJA_TO_KO_BRANCH[d[k].branch]}(${d[k].branch})`;
  const say = (a: string, b: string, text: string) => `${josa(a, "과/와")} ${josa(b, "이/가")} ${text}`;
  const out: string[] = [], done: PillarKey[] = [];
  for (const { type, pillars: [a, b] } of r.stemRelations) if (type === "충" && known(a) && known(b)) out.push(say(stem(a), stem(b), T.CAUGHT.stem));
  for (const [a, b] of splitBranchClashes({ year: d.year.branch, month: d.month.branch, day: d.day.branch, hour: d.hour.branch }).open) if (known(a) && known(b)) {
    out.push(say(branch(a), branch(b), T.CAUGHT.branch));
    done.push(a, b);
  }
  for (const key of ["형", "해", "원진", "파"] as const) {
    const pairs = BRANCH_PAIR_RELATION_RULES.find((x) => x.key === key)!.pairs;
    const other = (["month", "year", "hour"] as const).find((k) => known(k) && !(done.includes("day") && done.includes(k)) && pairs.some((x) => x.join() === `${d.day.branch},${d[k].branch}` || x.join() === `${d[k].branch},${d.day.branch}`));
    if (other) { out.push(say(branch("day"), branch(other), T.CAUGHT[key])); break; }
  }
  return out.join(" ");
}
// 엔진 daeunTheme이 쓰는 말
const THEME = /(책임과 시험을 감당하는|자리와 인정을 쌓아가는|활동하고 거두는|표현하고 만들어내는|배우고 안으로 채우는|독립과 경쟁 속에서 나를 세우는|조용히 안을 다지는) (?=10년이|무난한|흐름이)/;

// 다음으로 결정하기 좋은 때. 이어진 달은 하나로 묶어 해마다의 표와 같은 기간을 말한다.
// 그다음 기간(then)까지 함께 알려 해마다의 표와 어긋나 보이지 않게 한다.
export function decision(r: SajuResult, from = 0): { now: boolean; range: string; to: string; start: string; end: string; then?: string } | null {
  const months = next12Months(r), i = months.findIndex((m, k) => k >= from && m.fortune.verdict === "길");
  if (i < 0) return null;
  let j = i;
  while (months[j + 1]?.fortune.verdict === "길") j++;
  const say = (d: string) => { const [, m, x] = d.split("-").map(Number); return `${m}월 ${x}일`; };
  const [a, b] = [months[i].startDate, months[j].endDate], y = (d: string) => d.slice(0, 4);
  const until = (y(a) === y(b) ? "" : `${y(b)}년 `) + say(b);
  // 달력에 담을 날짜는 지난 날에서 시작하지 않는다.
  return { now: i === 0, range: `${y(a)}년 ${say(a)}~${until}`, to: until, start: i ? a : r.reference.now.slice(0, 10), end: b, then: from ? undefined : decision(r, j + 1)?.range };
}
