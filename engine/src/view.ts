// 화면에 필요한 값: 확인할 점, 계산 근거, 미리보기, 문단 나누기, '시각에 따라 달라요' 표시.
import { calculateSaju } from "../../../warmsaju/src/calculate.ts";
import { coreFrame, STEM_WIT } from "../../../warmsaju/src/core-frame.ts";
import { tieredVerdictLabel } from "../../../warmsaju/src/html.ts";
import { TEN_GOD_GROUP_NOTE } from "../../../warmsaju/src/constants.ts";
import { groupsOf } from "../../../warmsaju/src/fortune.ts";
import { resolveNearestMajorSolarTermUTC } from "../../../warmsaju/src/manse.ts";
import { gongmangState } from "../../../warmsaju/src/report-content.ts";
import type { PastHighlight, PillarKey, SajuInput, SajuResult } from "../../../warmsaju/src/types.ts";
import { adapt, ELEMENT_NAME, isMinor, STEM_ELEMENT, type Edit } from "./policy.ts";
import { toReport, type Block, type Card, type Decade, type MonthRow, type Part, type Report, type Span, type YearRow } from "./report.ts";
import { join, lines, sentenceRanges, sentences, slice } from "./spans.ts";
import { next12Months } from "../../../warmsaju/src/five-year.ts";
import { decision, habitOf, letterCount, tell, type Year } from "./story.ts";
import { BRIDGE, BRIDGE_CHILD, BRIDGE_PLAIN, CARE, CHILD, CHILDLESS, FLIP, HONEST, ING, ING_CHILD, NEED_NOTE, PAST, PAST_WITH, TERM_SAY } from "./story-text.ts";
import { josa } from "../../../warmsaju/src/text.ts";
import { toneAll } from "./tone.ts";

type Varies = { varies?: true };
export type ViewBlock =
  | ({ k: "p"; h: string; s: Span[] } & Varies)
  | { k: "cards"; title: string; items: (Card & Varies)[] }
  | { k: "decades"; items: (Omit<Decade, "age"> & Varies)[] }
  | { k: "years"; title: string; note: string; items: (Omit<YearRow, "todo" | "name"> & { todo: string; when: string; verdict: string } & Varies)[] }
  | { k: "months"; title: string; items: (Omit<MonthRow, "month"> & { say: string; now: boolean } & Varies)[] };
export type ViewSection = { name: string; title: string; blocks: ViewBlock[] } & Varies;
export type ViewPart = { title: string; bridge: string; preview: string; previewVaries: boolean; aha: Span[]; ahaVaries: boolean; sections: ViewSection[] };
export type Check = { title: string; text: string; options: { label: string; ganzhi: string }[]; edit?: true }; // edit는 태어난 시각을 고치는 버튼을 붙인다.

type Input = SajuInput & { year: number; month: number; day: number };
const pad = (n: number) => String(n).padStart(2, "0");
const kDate = (d: { year: number; month: number; day: number }) => `${d.year}년 ${d.month}월 ${d.day}일`;
const wall = (d: { hour: number; minute: number }) => `${pad(d.hour)}:${pad(d.minute)}`;
const wallMs = (d: { year: number; month: number; day: number; hour: number; minute: number }) => Date.UTC(d.year, d.month - 1, d.day, d.hour, d.minute);
const fromMs = (ms: number) => { const d = new Date(ms); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: d.getUTCHours(), minute: d.getUTCMinutes() }; };
// 엔진의 절기 시각은 UTC다. 화면에는 태어난 때 시계가 가리키던 시각으로 적는다(표준시가 다르던 해와 서머타임).
const clockOffset = (input: Input, r: SajuResult) => wallMs({ ...r.normalized.solar, hour: input.hour!, minute: input.minute ?? 0 }) - new Date(r.normalized.utc).getTime();
const TERMS = ["소한", "입춘", "경칩", "청명", "입하", "망종", "소서", "입추", "백로", "한로", "입동", "대설"];
const termName = (d: Date) => TERMS[new Date(d.getTime() + 9 * 3600_000).getUTCMonth()];
const PILLAR_PLAIN: Record<PillarKey, string> = { year: "태어난 해", month: "태어난 달", day: "태어난 날", hour: "태어난 시" };
const STEMS = "甲乙丙丁戊己庚辛壬癸";
const TIMES = ["", "한", "두", "세", "네", "다섯", "여섯", "일곱", "여덟", "아홉", "열", "열한", "열두"];
const needOf = (r: SajuResult) => STEM_ELEMENT[r.advanced.yongsin[0]];

const TERM_KO: Record<string, string> = { 격국: "격국 (사주의 짜임)", 용신: "용신 (필요한 기운)", 공망: "공망 (빈자리)", 길신: "길신 (돕는 별)" };

const isNotice = (s: Span[]) => join(s).startsWith("미리 알려 드릴 점");

export type Built = { input: Input; r: SajuResult; report: Report; parts: Part[]; notices: string[]; edits: Edit[]; year: Year };
// unknown은 시각을 모르는 사람의 풀이를 열두 시각으로 나누어 계산하는 중이라는 뜻이다.
export function build(input: Input, now: Date, unknown = false): Built {
  let r = calculateSaju({ ...input, applyLocalMeanTime: true, now });
  // 엔진은 해마다의 나이를 입력한 해로 센다. 음력 섣달생은 한 살이 어긋나므로 양력 날짜로 넘긴다.
  const born = input.calendar === "lunar" ? { ...input, ...r.normalized.solar, calendar: "solar" as const, leap: false } : input;
  const again = (more: object) => calculateSaju({ ...born, applyLocalMeanTime: true, now, ...more });
  if (born.year !== input.year) r = again({});
  // 65세 이상이 하는 일을 적지 않았으면 이직·승진 대신 쉬는 사람의 문구를 쓴다.
  if (r.currentAge >= 65 && !input.situation?.work) r = again({ situation: { ...input.situation, work: "은퇴·쉬는 중" } });
  // 아이에게는 결혼·자녀·일 입력이 뜻이 없다.
  if (isMinor(r) && input.situation) r = again({ situation: undefined });
  const report = toReport(r);
  const notices: string[] = [];
  const parts = report.parts.map((p) => ({ ...p, sections: p.sections.map((s) => ({ ...s, blocks: s.blocks.filter((b) => {
    if (b.k !== "p" || !isNotice(b.s)) return true;
    notices.push(join(b.s).replace(/^미리 알려 드릴 점 — /, ""));
    return false;
  }) })) }));
  const fair = adapt(parts, r), told = tell(fair.parts, r, unknown);
  return { input, r, report, notices, parts: told.parts, edits: [...fair.edits, ...told.edits], year: told.year };
}

// 긴 문단은 문장 경계에서 120자 안팎으로 나누고, 굵은 앞머리('재물의 크기 —')는 소제목으로 올린다.
function paragraphs(s: Span[]): { h: string; s: Span[] }[] {
  const out: { h: string; s: Span[] }[] = [];
  for (const line of lines(s)) {
    let h = "", rest = line;
    if (line[0].b && line.length === 1 && !/[.!?]$/.test(line[0].t)) [h, rest] = [line[0].t, []];
    else {
      const m = line[0].b && /^( ★지금)?\s*— /.exec(line[1]?.t ?? "");
      if (m) {
        h = line[0].t + (m[1] ? " · 지금" : "");
        rest = slice(line, line[0].t.length + m[0].length);
      }
    }
    if (!rest.length) { out.push({ h, s: [] }); continue; }
    const text = join(rest);
    let from = 0, end = 0;
    for (const [a, b] of sentenceRanges(text)) {
      if (b - from > 130 && a > from) { out.push({ h, s: slice(rest, from, end) }); h = ""; from = a; }
      end = b;
    }
    out.push({ h, s: slice(rest, from) });
  }
  return out;
}

// 엔진의 '유의'와 '주의'는 어느 쪽이 센지 말로 갈리지 않는다. 화면에서는 순조·무난·살핌·조심 한 벌로 쓴다.
const label = (verdict: string) => ({ 유의: "살핌", 주의: "조심" })[verdict] ?? verdict;
const longRange = (t: string) => t.replace(/(\d+)\/(\d+)/g, "$1월 $2일");

// '편재 · 양' → '돈과 활동의 기운(편재) · 자라기 시작하는 때(양)'
const easy = (basis: string) => basis.split(" · ").map((x) => x.split("/").map((t) => t.trim()).map((t) => (TERM_SAY[t] ? `${TERM_SAY[t]}(${t})` : t)).join(" / ")).join(" · ");

function viewBlocks(b: Block): ViewBlock[] {
  switch (b.k) {
    case "p": return paragraphs(b.s).map((x) => ({ k: "p", ...x }));
    case "list": return b.items.map((t) => ({ k: "p", h: "", s: [{ t }] }));
    case "cards": return [b];
    case "decades": return [{ k: "decades", items: b.items.map(({ age: _, ...d }) => {
      const [ages, from, ...signs] = d.head.split(/ · |, /);
      return { ...d, head: `${ages} · ${from}`, basis: easy([d.basis, ...signs].join(" · ")), verdict: /[가-힣]/.test(d.verdict) ? label(d.verdict) : "" };
    }) }]; // 어린 시절은 길흉을 매기지 않아 '—'이다.
    case "years": return [{ k: "years", title: b.title, note: "", items: b.items.map(({ name: _, ...y }) => {
      const m = /^할 일 — (.*?)(?: 결정하기 좋은 때 — (.*?)\.?)?$/.exec(y.todo);
      if (!m) throw new Error(`할 일의 꼴이 다르다: ${y.todo}`);
      const basis = y.basis.split(" · ");
      return { ...y, todo: m[1], when: m[2] ?? "", watch: y.watch.replace(/^살필 것 — /, ""), basis: easy(basis.slice(0, -1).join(" · ")), verdict: label(basis.at(-1)!) };
    }) }];
    case "months": return [{ k: "months", title: b.title, items: b.items.map(({ month: _, ...m }, i) => {
      return { ...m, tenGod: easy(m.tenGod), stage: easy(m.stage), verdict: label(m.verdict), range: longRange(m.range), say: m.say!, now: i === 0 };
    }) }];
  }
}

const paragraphText = (p: ViewPart) => p.sections.flatMap((s) => s.blocks).flatMap((b) => (b.k === "p" ? [b] : []));
const PREVIEW: Record<string, (p: ViewPart) => string> = {
  "나라는 사람": (p) => p.sections[0].title, // 여는 문장은 요약 맨 위에 이미 나온다.
  "몸과 마음": () => "지금 나이대에 먼저 챙길 것",
  "운을 여는 습관": (p) => /([가-힣]+\(.\)) 기운/.exec(paragraphText(p).map((b) => join(b.s)).join("\n"))![1] + " 기운을 살리는 하루 한 가지",
  "때": () => "10년 단위 흐름과 앞으로 12개월",
  "풀이 근거": (p) => /한 줄로 묶으면, (.*?\.)/.exec(paragraphText(p).map((b) => join(b.s)).join("\n"))![1],
};
const preview = (p: ViewPart): string =>
  p.aha.length && p.title !== "나라는 사람" ? join(sentences(p.aha)[0]) : PREVIEW[p.title]?.(p) ?? p.sections[0].title;

function bridge(title: string, r: SajuResult): string {
  if (isMinor(r)) return BRIDGE_CHILD[title] ?? "";
  const { group, strength } = coreFrame(r);
  return title === "때" ? `긴 이야기였죠. ${FLIP[group][strength]}` : BRIDGE[title]?.[group] ?? "";
}

const viewParts = (parts: Part[], r: SajuResult): ViewPart[] => parts.map((p) => {
  const part: ViewPart = { title: p.title, bridge: bridge(p.title, r), preview: "", previewVaries: false, aha: p.aha, ahaVaries: false, sections: p.sections.map(({ name, title, blocks }) => ({ name: name.replace("앞으로를 위한", "앞으로의"), title, blocks: blocks.flatMap(viewBlocks) })) };
  part.preview = preview(part);
  if (!part.preview) throw new Error(`미리보기가 비었다: ${p.title}`);
  return part;
});

// ── 태어난 시각을 모를 때: 열두 시진을 모두 계산해 가장 많이 나온 풀이를 보이고, 하나라도 다르면 표시한다 ──
// 지역 보정(약 -30분)과 서머타임(-60분)을 빼도 그날의 자시~해시가 되도록 짝수 시 50분을 쓴다.
const everyHour = (input: Input, now: Date) => Array.from({ length: 12 }, (_, i) => build({ ...input, hour: i * 2, minute: 50 }, now, true));

// 꼭 필요한 기운이 가장 많이 나온 시각들 가운데, 다른 시각과 겹치는 글이 가장 많은 하나를 고른다.
function usual(hours: Built[]): { base: Built; need: [string, number][] } {
  const count = new Map<string, number>();
  for (const h of hours) count.set(needOf(h.r), (count.get(needOf(h.r)) ?? 0) + 1);
  const need = [...count].sort((a, b) => b[1] - a[1]);
  const texts = hours.map((h) => new Set(h.parts.flatMap((p) => [join(p.aha), ...p.sections.flatMap((s) => s.blocks.flatMap((b) => (b.k === "p" ? [join(b.s)] : b.k === "decades" ? b.items.map((d) => d.verdict + join(d.s)) : [])))])));
  const shared = texts.map((t) => texts.reduce((n, o) => n + [...t].filter((x) => o.has(x)).length, 0));
  const base = hours.map((h, i) => ({ h, n: shared[i] })).filter((x) => needOf(x.h.r) === need[0][0]).reduce((a, x) => (x.n > a.n ? x : a)).h;
  return { base, need };
}

// 나이는 태어난 시각에 따라 한 살쯤 움직인다. 10년 구간은 숫자를 빼고 견준다.
const key = (x: object) => JSON.stringify(x);
const loose = (x: object | string) => JSON.stringify(x).replace(/\d+/g, "#");
const NEEDS_TIME = "여기는 태어난 시각을 알아야 말할 수 있어요.";
const MONTH_NEEDS_TIME = "태어난 시각을 알아야 말할 수 있어요";

// 셋 가운데 둘(열두 시각 중 여덟)도 못 채우는 길흉은 말하지 않고 비워 둔다.
function markVaries(parts: ViewPart[], others: ViewPart[][], edits: Edit[]) {
  const split = (n: number) => n < 8;
  const silence = (from: string) => { edits.push({ why: "시각 모름", from, to: "" }); };
  const heads = new Map<ViewBlock, string>(), silent = new Set<string>();
  const firstYear = parts.flatMap((p) => p.sections).flatMap((s) => s.blocks).flatMap((b) => (b.k === "years" ? [b.items[0].year.slice(0, 4)] : []))[0];
  parts.forEach((p, i) => {
    const timing = p.title === "때";
    // 여는 글은 열두 시각에서 가장 많이 나온 것을 쓴다.
    if (!timing) {
      const all = others.map((o) => o[i]), n = (o: ViewPart) => all.filter((x) => join(x.aha) === join(o.aha)).length;
      const top = all.reduce((a, o) => (n(o) > n(a) ? o : a), p);
      if (join(top.aha) !== join(p.aha)) { edits.push({ why: "시각 모름", from: join(p.aha), to: join(top.aha) }); p.aha = top.aha; p.preview = preview(p); }
    }
    if (others.some((o) => o[i].bridge !== p.bridge)) p.bridge = BRIDGE_PLAIN[p.title];
    p.previewVaries = others.some((o) => o[i].preview !== p.preview);
    p.ahaVaries = others.some((o) => join(o[i].aha) !== join(p.aha));
    if (timing && p.aha.length && split(others.filter((o) => loose(join(o[i].aha)) === loose(join(p.aha))).length)) {
      silence(join(p.aha));
      p.aha = [{ t: "언제가 가장 힘을 받는 때인지는 태어난 시각을 알아야 말할 수 있어요. 아래에는 시각이 달라도 대체로 같은 이야기를 적었어요." }];
      p.ahaVaries = false;
      p.preview = "시각을 몰라도 말할 수 있는 흐름";
      p.previewVaries = false;
    }
    p.sections.forEach((s) => {
      const blocks = others.map((o) => o[i].sections.filter((x) => x.name === s.name).flatMap((x) => x.blocks));
      const sets = (f: (b: ViewBlock) => string[]) => { const all = blocks.map((bs) => new Set(bs.flatMap(f))); return (k: string) => all.filter((x) => x.has(k)).length; };
      const exact = sets((b) => (b.k === "p" ? [key(b)] : b.k === "decades" ? b.items.map(loose) : b.items.map(key)));
      const same = sets((b) => (b.k === "p" ? [loose(join(b.s))] : []));
      const verdict = sets((b) => (b.k === "decades" ? b.items.map((d) => loose(d.ganzhi) + d.verdict) : b.k === "years" ? b.items.map((y) => y.year + y.verdict) : b.k === "months" ? b.items.map((m) => m.range + m.verdict) : []));
      // 때가 아닌 장에서는 열두 시각의 절반도 안 되는 문단을 뺀다. 장이 비면 그대로 두고 표시만 붙인다.
      // 세 줄로 남기는 마무리는 한 줄도 빼지 않는다. 줄마다 가장 많이 나온 것으로 적고, 표에서 비운 해라면 올해 줄도 함께 비운다.
      if (p.title === "마무리") s.blocks.forEach((b, j) => {
        if (b.k !== "p") return;
        const from = join(b.s);
        if (from.startsWith("③") && silent.has(firstYear)) b.s = [{ t: /^③ .*? — /.exec(from)![0] + "태어난 시각을 알면 더 좁혀 말할 수 있어요." }];
        else if (/^[②③]/.test(from)) {
          const row = blocks.flatMap((bs) => { const x = bs[j]; return x?.k === "p" ? [x.s] : []; }), n = (x: Span[]) => row.filter((o) => join(o) === join(x)).length;
          b.s = row.reduce((a, o) => (n(o) > n(a) ? o : a), b.s);
        }
        if (join(b.s) !== from) edits.push({ why: "시각 모름", from, to: join(b.s) });
      });
      else if (!timing && p.title !== "풀이 근거") {
        const rare = (b: ViewBlock) => b.k === "p" && b.s.length > 0 && exact(key(b)) < 6, left = s.blocks.filter((b) => !rare(b));
        if (left.some((b) => b.k !== "p" || b.s.length)) {
          s.blocks.forEach((b, j) => {
            if (b.k !== "p" || !rare(b)) return;
            silence(b.h + join(b.s));
            const next = s.blocks[j + 1]; // 소제목은 이어지는 문단이 물려받는다.
            if (b.h && next?.k === "p" && !next.h && next.s.length && !rare(next)) heads.set(next, b.h);
          });
          s.blocks = left;
        }
      }
      for (const b of s.blocks) {
        if (b.k === "p") {
          // 가족 글은 해·달·날의 글자만 세어 열두 시각이 같지만, 시 자리의 두 글자를 더하면 달라진다.
          if (!b.s.length || (exact(key(b)) === 12 && !/^(부모|형제·(동료|친구)|자녀)$/.test(b.h))) continue;
          b.varies = true;
          if (timing && split(same(loose(join(b.s))))) { silence(join(b.s)); b.s = [{ t: NEEDS_TIME }]; delete b.varies; }
        } else if (b.k === "decades") b.items.forEach((d) => {
          if (exact(loose(d)) === 12) return;
          d.varies = true;
          if (d.verdict && split(verdict(loose(d.ganzhi) + d.verdict))) { silence(join(d.s)); d.s = [{ t: "이 10년이 순조로울지는 태어난 시각을 알아야 말할 수 있어요." }]; d.verdict = ""; delete d.varies; }
        });
        else if (b.k === "years") b.items.forEach((y) => {
          if (exact(key(y)) === 12) return;
          y.varies = true;
          if (split(verdict(y.year + y.verdict))) { silent.add(y.year.slice(0, 4)); silence(y.todo); silence(y.watch); Object.assign(y, { todo: "이 해가 순조로울지는 태어난 시각을 알아야 말할 수 있어요.", watch: "", verdict: "" }); delete y.varies; }
        });
        else if (b.k === "months") b.items.forEach((m) => { if (exact(key(m)) < 12) { m.varies = true; if (split(verdict(m.range + m.verdict))) { m.verdict = ""; m.say = MONTH_NEEDS_TIME; delete m.varies; } } });
        else b.items.forEach((x) => { if (exact(key(x)) < 12) (x as Varies).varies = true; });
      }
      // 같은 안내를 잇달아 되풀이하지 않는다.
      const empty = (b?: ViewBlock) => b?.k === "p" && b.s[0]?.t === NEEDS_TIME;
      s.blocks = s.blocks.filter((b, j) => !(empty(b) && b.k === "p" && !b.h && empty(s.blocks[j - 1])));
      // 절반 넘게 달라지면 하나하나 붙이지 않고 장 제목에 한 번만 붙인다.
      s.blocks.forEach((b) => { if (b.k === "p" && heads.has(b)) b.h = heads.get(b)!; });
      const all = s.blocks.flatMap((b): Varies[] => (b.k === "p" ? (b.s.length ? [b] : []) : b.items)), marked = all.filter((x) => x.varies);
      if (marked.length > 1 && marked.length * 2 >= all.length) { s.varies = true; marked.forEach((x) => delete x.varies); }
    });
  });
}

const pillarText = (r: SajuResult, keys: PillarKey[]) => keys.map((k) => r.pillars[k]).join(" ");

function checks(base: Built, hours: Built[], need: [string, number][], now: Date): Check[] {
  const { r, input } = base;
  const out: Check[] = [];
  const unknown = hours.length > 0;
  const minutes = (m: number) => {
    const d = fromMs(wallMs({ ...r.normalized.solar, hour: input.hour!, minute: input.minute ?? 0 }) + m * 60_000);
    return calculateSaju({ ...input, ...d, calendar: "solar", leap: false, applyLocalMeanTime: true, now });
  };
  // 경계 너머의 풀이가 얼마나 다른지, 어떻게 볼 수 있는지까지 알린다.
  const how = (other: SajuResult, m: number) => {
    const [a, b] = [needOf(r), needOf(other)].map((e) => ELEMENT_NAME[e]);
    return (a === b ? ` 꼭 필요한 기운은 어느 쪽이든 ${a} 기운이에요.` : ` 꼭 필요한 기운도 ${a}에서 ${b} 기운으로 바뀌어요.`)
      + (other.daeun.basis.direction !== r.daeun.basis.direction ? " 10년 흐름의 차례도 거꾸로 돼요." : "")
      + ` 다른 쪽 풀이는 태어난 시각을 ${Math.abs(m)}분 ${m < 0 ? "이르게" : "늦게"} 고치면 볼 수 있어요.`;
  };
  const compare = (keys: PillarKey[], m: number) => {
    for (const [d, label] of [[-m, "조금 이르면"], [m, "조금 늦으면"]] as const) {
      const other = minutes(d);
      const diff = keys.filter((k) => other.pillars[k] !== r.pillars[k]);
      if (diff.length) return { diff, how: how(other, d), options: [{ label: "지금 풀이", ganzhi: pillarText(r, diff) }, { label, ganzhi: pillarText(other, diff) }] };
    }
    return null;
  };

  const names = (keys: PillarKey[]) => `${keys.map((k, i) => (i < keys.length - 1 ? josa(PILLAR_PLAIN[k], "과/와") : PILLAR_PLAIN[k])).join(" ")}의 글자`;
  if (unknown) {
    out.push({
      title: "태어난 시각을 몰라요",
      text: "하루의 열두 시각을 모두 계산해서, 여러 시각에 두루 나온 이야기를 적었어요. 시각에 따라 갈리는 곳에는 '시각에 따라 달라요'를 붙였어요. 때의 좋고 나쁨은 열두 번 가운데 여덟 번 넘게 같을 때만 적고, 나머지는 비워 두었어요."
        + (need.length > 1 ? ` 꼭 필요한 기운은 ${ELEMENT_NAME[need[0][0]]} 기운일 가능성이 가장 커요. 열두 시각 가운데 ${TIMES[need[0][1]]} 번이 그랬어요.` : ` 꼭 필요한 기운은 열두 시각 모두 ${ELEMENT_NAME[need[0][0]]} 기운이에요.`)
        + " 시각을 알게 되면 '정보 수정'에서 넣어 주세요.",
      options: [],
    });
    const first = hours[0].r, last = hours[11].r;
    const diff = (["year", "month"] as PillarKey[]).filter((k) => first.pillars[k] !== last.pillars[k]);
    if (diff.length) {
      const term = resolveNearestMajorSolarTermUTC(new Date(first.normalized.utc), true);
      out.push({
        title: "절기가 바뀐 날에 태어났어요",
        text: `이날 시계로 ${wall(fromMs(term.getTime() + clockOffset(input, r)))} 무렵 ${termName(term)}이 들면서 ${names(diff)}가 바뀌었어요. 태어난 시각이 그 앞인지 뒤인지만 알아도 훨씬 정확해져요.`,
        options: [{ label: "절기 앞", ganzhi: pillarText(first, diff) }, { label: "절기 뒤", ganzhi: pillarText(last, diff) }],
      });
    }
  } else {
    const term = compare(["year", "month"], 15);
    if (term) out.push({
      title: "절기 경계에 태어났어요",
      text: `절기가 바뀌는 시각과 15분 안쪽이에요. 절기 시각은 계산법에 따라 몇 분씩 달라서 ${names(term.diff)}가 바뀔 수 있어요.${term.how}`,
      options: term.options, edit: true,
    });
    const hour = compare(["day", "hour"], 10);
    if (hour) out.push({
      title: "태어난 시각이 두 시의 경계에 있어요",
      text: `태어난 시각이 10분만 달라도 ${names(hour.diff)}가 바뀌어요.${hour.how}`,
      options: hour.options, edit: true,
    });
  }
  for (const n of base.notices) {
    if (n.startsWith("이 사주는 밤 11시")) {
      const i = STEMS.indexOf(r.pillars.day[0]), B = "子丑寅卯辰巳午未申酉戌亥";
      const before = STEMS[(i + 9) % 10] + B[(B.indexOf(r.pillars.day[1]) + 11) % 12];
      out.push({ title: "밤 11시대에 태어났어요", text: n, options: [{ label: "지금 풀이의 태어난 날", ganzhi: r.pillars.day }, { label: "자정에 날을 나누면", ganzhi: before }] });
    } else if (n.includes("드문 짜임")) out.push({ title: "한쪽으로 몰린 드문 짜임이에요", text: n, options: [] });
    else if (!/^태어난 시각(을 몰라|이 절기)/.test(n)) throw new Error(`모르는 안내문: ${n}`);
  }
  if (typeof input.longitude !== "number") out.push({ title: "태어난 곳을 몰라요", text: "서울을 기준으로 계산했어요. 지역에 따라 계산 시각이 10분 안팎으로 달라질 수 있어요.", options: [] });
  return out;
}

function basis({ input, r }: Built, unknown: boolean, now: Date): Card[] {
  const { solar, localMeanTime: lmt } = r.normalized;
  if (!lmt) throw new Error("지역 시각 보정이 빠졌다");
  const utc = new Date(r.normalized.utc).getTime();
  const out: Card[] = [];
  const add = (k: string, v: string) => out.push({ k, v });
  if (input.calendar === "lunar") add("입력한 날", `음력 ${input.year}년 ${input.leap ? "윤" : ""}${input.month}월 ${input.day}일 → 양력 ${kDate(solar)}`);
  else add("입력한 날", `양력 ${kDate(solar)}`);
  if (unknown) add("시계 시각", "모름 (하루의 열두 시각을 모두 계산)");
  else {
    const clock = wallMs({ ...solar, hour: input.hour!, minute: input.minute ?? 0 });
    const standard = utc + lmt.standardLongitude * 4 * 60_000;
    const steps = [`${wall(fromMs(clock))}`];
    const dst = Math.round((clock - standard) / 60_000);
    // 우리나라 서머타임은 늘 한 시간이었다. 30분은 1954년과 1961년에 표준시를 옮긴 만큼이다.
    if (dst) steps.push(`${Math.abs(dst) === 30 ? "표준시 변경" : "서머타임"} ${dst > 0 ? "−" : "+"}${Math.abs(dst)}분`);
    // 분에서 끊으면 '9:30 − 32분 = 8:57'처럼 어긋나 보인다. 초까지 적는다.
    const local = Math.round(lmt.offsetMinutes * 60);
    const second = Math.abs(local) % 60;
    steps.push(`지역 보정 ${local < 0 ? "−" : "+"}${Math.floor(Math.abs(local) / 60)}분${second ? ` ${second}초` : ""}`);
    add("시계 시각", steps[0]);
    add("보정", `${steps.slice(1).join(", ")} (동경 ${lmt.longitude}도${lmt.standardLongitude === 135 ? "" : `, 당시 표준시 ${Math.round(lmt.standardLongitude * 100) / 100}도 기준`})`);
    add("계산에 쓴 시각", `${lmt.day === solar.day ? "" : `${lmt.month}월 ${lmt.day}일 `}${wall(lmt)}${second ? `:${String((60 + Math.sign(local) * second) % 60).padStart(2, "0")}` : ""}`);
  }
  if (!unknown) {
    // 지역 보정을 하지 않는 만세력과 견줄 수 있게, 글자가 달라지면 함께 적는다.
    const flat = calculateSaju({ ...input, applyLocalMeanTime: false, now }).pillars, diff = (["day", "hour"] as const).filter((k) => flat[k] !== r.pillars[k]);
    if (diff.length) add("지역 보정 없이 세면", diff.map((k) => `${PILLAR_PLAIN[k]} ${flat[k]}`).join(", "));
  }
  const birth = new Date(utc);
  const [prev, next] = [false, true].map((f) => resolveNearestMajorSolarTermUTC(birth, f));
  const at = (d: Date) => { const c = fromMs(d.getTime() + clockOffset(input, r)); return `${termName(d)} ${kDate(c)} ${wall(c)}`; };
  add("앞뒤 절기", `${at(prev)}\n${at(next)}\n태어난 때의 시계 기준, 계산법에 따라 최대 15분쯤 달라요`);
  add("10년 흐름", `${unknown ? "약 " : ""}${r.daeun.startAge}세부터 · ${r.daeun.basis.direction === "forward" ? "순행" : "역행"}`);
  add("풀이 기준일", kDate(fromMs(now.getTime() + 9 * 3600_000)));
  return out;
}

// 용신 칸: 계절 균형만 보고 넣은 글자가 이 사주에 부담인 쪽이면 그렇게 적는다.
function needCell(r: SajuResult): string {
  const { favorable, unfavorable } = groupsOf(r);
  const name = (x: string) => `${x} ${ELEMENT_NAME[STEM_ELEMENT[x]]}`;
  const [first, ...rest] = r.advanced.yongsin;
  const helps = rest.filter((x) => favorable.includes(STEM_ELEMENT[x])), season = rest.filter((x) => !favorable.includes(STEM_ELEMENT[x]));
  return [name(first), helps.length && `곁에서 돕는 글자 ${helps.map(name).join(", ")}`, season.length && `계절 균형으로만 보는 글자 ${season.map(name).join(", ")}${season.some((x) => unfavorable.includes(STEM_ELEMENT[x])) ? " (많으면 부담)" : ""}`].filter(Boolean).join("\n");
}

// 지나온 해: 계산 기록 대신 그해가 어떤 해였는지로 답한다. 근거는 작은 글씨로 따로 둔다.
function pastRow(h: PastHighlight, q: { year: string; q: string }) {
  const b = h.basis, bank = PAST[h.age < 20 ? "youth" : "adult"];
  const note = (g: string) => (h.age < 20 ? { 비겁: "나·친구", 식상: "재주·표현", 재성: "활동·용돈", 관성: "학교·규칙", 인성: "공부" }[g]! : TEN_GOD_GROUP_NOTE[g]);
  if (h.kind === "전환" && b.type === "기운") return {
    year: q.year, q: bank.전환[b.group], why: `${(h.age < 20 ? ING_CHILD : ING)[b.group]} 10년이 이때 시작됐어요.`, basis: `새 10년 ${h.daeunGanzhi} · ${note(b.group)} 쪽 기운`,
  };
  const kind = h.kind === "밝" ? "밝" : "험";
  return b.type === "충"
    ? { year: q.year, q: q.q, why: bank.충[b.pillar] + (h.withDaeun ? PAST_WITH.험 : ""), basis: `${h.seyunGanzhi} · ${PILLAR_PLAIN[b.pillar]} 자리와 부딪힘` }
    : { year: q.year, q: q.q, why: bank[kind][b.group] + (h.withDaeun ? PAST_WITH[kind] : ""), basis: `${h.seyunGanzhi} · ${note(b.group)} 쪽 기운` };
}

// 다섯 해 표 위의 한마디: 사주의 한 해가 언제 시작하는지. 좋은 때가 해마다 같은 달이면 그것도 여기서 한 번만 말한다.
function yearNotes(parts: ViewPart[], best: string, edits: Edit[]) {
  for (const s of parts.flatMap((p) => p.sections)) for (const b of s.blocks) if (b.k === "years") {
    // 11월~입춘 전날에는 같은 장의 글이 이미 말한다.
    if (!s.blocks.some((x) => x.k === "p" && join(x.s).includes("2월 4일쯤"))) b.note = "사주의 한 해는 2월 4일쯤 시작해요.";
    const months = b.items.map((y) => y.when.replace(/ \d+일/g, " 초").replace(/~/g, "부터 "));
    if (!months[0] || months.some((m) => m !== months[0])) continue;
    const same = `해마다 ${months[0].split(", ").map((m) => `${m}까지`).join(", ")}가 ${best}예요.` + (b.items.some((y) => /조심|살핌/.test(y.verdict)) ? " 조심이나 살핌인 해에도 꼭 정해야 할 일이 있으면 이때가 나아요." : "");
    b.note = `${b.note} ${same}`.trim();
    b.items.forEach((y) => { edits.push({ why: "해마다 같은 때", from: `결정하기 좋은 때 — ${y.when}`, to: same }); y.when = ""; });
  }
}

// 그해 화면: 할 일, 판정, 좋은 때, 열두 달. 글은 '시기와 흐름'에 이미 있는 것을 모아 쓴다. 표의 좋은 때를 지우는 yearNotes보다 먼저 부른다.
function yearView(parts: ViewPart[], { r, year: { row, todo, months } }: Built, hours: Built[], minor: boolean, today: string) {
  const sec = parts.flatMap((p) => p.sections).find((s) => s.blocks.some((b) => b.k === "years"))!;
  const first = sec.blocks.flatMap((b) => (b.k === "years" ? b.items : []))[0];
  const started = row.year === r.currentYear, hard = /조심|살핌/.test(first.verdict);
  const story = sec.blocks.flatMap((b) => (b.k === "p" ? [sentences(b.s).map(join).filter((t) => t !== NEEDS_TIME && !/사주의 새해는|^그때까지는|점검 신호|삼재|^민속 풍습/.test(t)).join(" ").replace(/^이어지는 /, "")] : [])).filter(Boolean);
  const day = (d: string) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`;
  const list = months.map(({ m, say }, i) => {
    const verdict = label(tieredVerdictLabel(m.fortune)), others = hours.map((h) => h.year.months[i]), same = others.filter((o) => label(tieredVerdictLabel(o.m.fortune)) === verdict).length;
    const silent = hours.length > 0 && same < 8;
    return { range: `${day(m.startDate)}~${day(m.endDate)}`, ganzhi: m.ganzhi, verdict: silent ? "" : verdict, say: silent ? MONTH_NEEDS_TIME : say, now: m.startDate <= today && today <= m.endDate, past: m.endDate < today, varies: (!silent && others.some((o) => o.say !== say)) || undefined };
  });
  // 표는 다가오는 해의 좋은 때를 하나만 적는다. 여기서는 열두 달이 아래 보이니 요약처럼 둘까지 적는다.
  const runs = months.flatMap(({ m }, i) => (list[i].verdict === "순조" && !list[i].past ? [{ i, m }] : []))
    .reduce<{ last: number; startDate: string; endDate: string }[]>((out, { i, m }) => { const p = out.at(-1); if (p && p.last === i - 1) { p.last = i; p.endDate = m.endDate; } else out.push({ last: i, startDate: m.startDate, endDate: m.endDate }); return out; }, []).slice(0, 2);
  const good = first.when ? (runs.length ? runs : row.good) : [];
  return {
    year: row.year,
    started,
    note: started ? "사주의 한 해는 2월 4일쯤 시작해요." : `사주의 새해는 2월 4일쯤 시작해요.\n그때까지는 ${r.currentYear}년 흐름이에요.`,
    // 시각을 몰라 비운 해는 표와 같은 안내를 쓴다.
    todo: first.verdict ? todo : first.todo,
    verdict: first.verdict,
    varies: sec.varies || first.varies || undefined,
    story,
    care: hard && !minor ? CARE : "",
    lead: hard ? (minor ? "새로 시작한다면" : "꼭 정해야 한다면") : minor ? "새로 시작하기 좋은 때" : "결정하기 좋은 때",
    when: good.map((g) => `${day(g.startDate)}~${day(g.endDate)}`).join(", ") || (minor ? "새로 시작하기 좋은 달이 따로 없어요. 하던 것을 이어 가면 돼요." : "받쳐 주는 달이 따로 없어요. 조건을 한 번 더 확인하고 정하면 돼요."),
    cal: good[0] ? { title: minor ? "새로 시작하기 좋은 때" : "결정하기 좋은 때", start: good[0].startDate > today ? good[0].startDate : today, end: good[0].endDate } : null,
    months: list,
    honest: HONEST,
  };
}

export function toView(input: Input, now: Date) {
  const unknown = input.hour === undefined;
  const hours = unknown ? everyHour(input, now) : [];
  const { base, need } = unknown ? usual(hours) : { base: build(input, now), need: [] };
  const { r, report } = base;
  const minor = isMinor(r);
  const childless = (row: ReturnType<typeof pastRow>) => {
    const say = (t: string) => (r.input.situation?.children === "없음" ? CHILDLESS.reduce((x, [from, to]) => x.replace(from, to), t) : t);
    return { ...row, q: say(row.q), why: say(row.why) };
  };
  const parts = viewParts(base.parts, r), edits = [...base.edits];
  if (unknown) markVaries(parts, hours.map((h) => viewParts(h.parts, h.r)), edits);
  const yearly = yearView(parts, base, hours, minor, r.reference.now.slice(0, 10));
  const differs = (f: (x: Report) => unknown) => hours.some((h) => JSON.stringify(f(h.report)) !== JSON.stringify(f(report)));
  const hour = report.pillars[0];
  const good = decision(r), year = r.seyun.find((x) => x.year === Number(/(\d{4})년은/.exec(report.glance.find((g) => g.k === "지금")!.v)?.[1] ?? r.currentYear));
  const nowLine = report.glance.find((g) => g.k === "지금")!.v.split(" · ").filter((x) => !x.startsWith("다음으로 결정하기"))
    .map((x) => {
      const head = /^(올해는|\d{4}년은)/.exec(x)?.[0];
      if (!head) return x;
      // 표에서 비운 해를 요약에서 단정하지 않는다.
      if (!yearly.verdict) return `${head} ${MONTH_NEEDS_TIME}`;
      return year && tieredVerdictLabel(year.fortune) === "유의" ? x.replace("조심할 흐름", "한 번 더 살필 흐름") : x;
    });
  const best = minor ? "새로 시작하기 좋은 때" : "결정하기 좋은 때";
  yearNotes(parts, best.replace("좋은", "편한"), edits);
  const habit = habitOf(r, unknown), letters = letterCount(r, unknown), need1 = needOf(r);
  const then = good?.then?.replace(`${(good.now ? base.r.reference.now : good.range).slice(0, 4)}년 `, "");
  // 지키는 해에는 좋은 때보다 할 일을 먼저 말한다. 할 일은 해마다의 표와 같은 글이고, 결정을 조심하라는 말에는 날짜가 정해진 일의 예외를 붙인다.
  const guard = year && yearly.verdict && ({ 주의: "지키는", 유의: "한 번 더 살피는" } as Record<string, string>)[tieredVerdictLabel(year.fortune)], when = nowLine.map((x) => /^(올해는|\d{4}년은)/.exec(x)?.[0]).find(Boolean);
  const head = guard && when ? `${when} ${guard} 해예요. ${yearly.todo} ` : "", care = minor ? "" : ` ${CARE}`;
  const next = !good ? `${head}${minor ? "앞으로 열두 달은 새로 벌이기보다 하던 것을 이어 가면 좋아요." : `앞으로 열두 달은 큰 결정 앞에서 조건을 한 번 더 확인하세요.${care}`}`
    : head ? `${head}${minor ? "새로 시작한다면" : "꼭 정해야 한다면"} ${good.now ? `지금부터 ${good.to}까지가` : josa(good.range, "이/가")} 나아요.${then ? ` 그다음은 ${josa(then, "이에요/예요")}.` : ""}${care}`
    : (good.now ? `지금부터 ${good.to}까지가 ${best}예요` : `다음으로 ${best}는 ${good.range}`) + (then ? `. 그다음은 ${then}` : "");
  // 홈의 이달 한 줄. until이 지나면 앱이 다시 계산한다.
  const month = parts.flatMap((p) => p.sections).flatMap((s) => s.blocks).flatMap((b) => (b.k === "months" ? b.items : []))[0];
  // 요약 맨 위의 주제 단추가 갈 곳. 일을 내려놓은 사람의 '일' 자리에는 재능과 즐길 거리가 있다.
  const topic = (k: string, name: RegExp) => { const part = parts.findIndex((p) => p.sections.some((s) => name.test(s.name))); return { k, part, section: parts[part].sections.findIndex((s) => name.test(s.name)) }; };
  const pastime = parts.some((p) => p.sections.some((s) => s.blocks.some((b) => b.k === "cards" && b.title.endsWith("즐길 거리"))));
  const topics = [...(minor ? [] : [topic("돈", /^재물/)]), topic(minor ? "배움" : pastime ? "재능" : "일", /^재능/), topic("사람", /^(사랑|가족|가까운)/), topic("건강", /^건강/)];
  const rare = base.notices.some((n) => n.includes("드문 짜임"));
  return {
    edits,
    base,
    view: toneAll({
      alias: report.heroTitle,
      line: minor ? CHILD.reduce((a, [from, to]) => a.replace(from, to), report.heroLine) : report.heroLine,
      lineVaries: differs((x) => x.heroLine),
      age: r.currentAge,
      minor,
      notice: [
        rare && "이 사주는 풀이가 갈리는 짜임이에요. 아래의 좋고 나쁨은 반대로 볼 수도 있으니, 큰 결정은 여기에만 기대지 마세요.",
        minor && "아이의 사주는 보호자가 먼저 읽어 주세요. 돈과 결혼 이야기는 덜어 냈어요. 아이가 자라며 한 번씩 다시 펼쳐 보세요.",
      ].filter(Boolean).join("\n"),
      asOf: kDate(fromMs(now.getTime() + 9 * 3600_000)),
      pillars: report.pillars.map((p) => ({ ...p, empty: p.empty ? (gongmangState(r, p.key) === "풀림" ? "빈자리(풀림)" : "빈자리") : "", unknown: p === hour && unknown, guess: undefined })),
      meNote: report.meNote,
      // 시각을 모르면 시주 두 글자를 빼고 여섯 글자만 센다.
      elements: report.elements.map((e) => ({ name: e.name, count: e.count - (unknown ? [hour.stemElement, hour.branchElement].filter((x) => x === e.name).length : 0) })),
      terms: report.terms.map((t) => ({ k: TERM_KO[t.k] ?? t.k, v: t.k === "용신" ? needCell(r) : t.v === "-" ? "없음" : t.v, varies: differs((x) => x.terms.find((y) => y.k === t.k)?.v) || undefined })),
      me: report.glance.find((g) => g.k === "나는")!.v,
      need: ELEMENT_NAME[needOf(r)],
      needWhy: letters[need1] && Object.values(letters).some((n) => !n) ? NEED_NOTE.other : letters[need1] === Math.max(...Object.values(letters)) ? NEED_NOTE.many : "",
      habit: `${habit.why} ${habit.todo}`,
      needVaries: differs((x) => x.glance.find((g) => g.k === "꼭 필요한 기운")?.v),
      now: nowLine,
      next,
      topics,
      year: yearly,
      month: { say: month.say === MONTH_NEEDS_TIME ? "" : month.say, until: next12Months(r)[0].endDate.slice(0, 10) },
      cal: good ? { title: best, start: good.start, end: good.end } : null,
      nowVaries: differs((x) => x.glance.find((g) => g.k === "지금")?.v),
      checks: checks(base, hours, need, now),
      basis: basis(base, unknown, now),
      // 시각을 모르면 태어난 시를 근거로 한 지난 해는 묻지 않는다.
      past: report.past.map((q, i) => ({ q, h: r.advanced.pastHighlights[i] })).filter(({ h }) => !(unknown && h.basis.type === "충" && h.basis.pillar === "hour"))
        .map(({ q, h }) => ({ ...childless(pastRow(h, q)), varies: differs((x) => x.past.some((y) => y.year === q.year && y.q === q.q)) || undefined })),
      parts: parts.map((p) => ({ ...p, title: (minor ? { "나라는 사람": "어떤 아이일까요" } : { "나라는 사람": "나는 어떤 사람" } as Record<string, string>)[p.title] ?? (p.title === "때" ? "시기와 흐름" : p.title) })),
      closing: minor ? report.closing.replace("당신만의", "아이만의") : report.closing,
      wit: minor || r.currentAge < 20 ? "" : STEM_WIT[r.dayStem][1].split(" — ")[0],
    }),
  };
}
export type View = ReturnType<typeof toView>["view"];
