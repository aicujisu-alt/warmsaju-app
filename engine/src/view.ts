// 화면에 필요한 값: 확인할 점, 계산 근거, 미리보기, 문단 나누기, '시각에 따라 달라요' 표시.
import { calculateSaju } from "../../../warmsaju/src/calculate.ts";
import { STEM_WIT } from "../../../warmsaju/src/core-frame.ts";
import { resolveNearestMajorSolarTermUTC } from "../../../warmsaju/src/manse.ts";
import type { PillarKey, SajuInput, SajuResult } from "../../../warmsaju/src/types.ts";
import { adapt, isMinor, type Edit } from "./policy.ts";
import { toReport, type Block, type Card, type Decade, type MonthRow, type Part, type Report, type Span, type YearRow } from "./report.ts";
import { join, lines, sentenceRanges, sentences, slice } from "./spans.ts";

type Varies = { varies?: true };
export type ViewBlock =
  | ({ k: "p"; h: string; s: Span[] } & Varies)
  | { k: "cards"; title: string; items: (Card & Varies)[] }
  | { k: "decades"; items: (Omit<Decade, "age"> & Varies)[] }
  | { k: "years"; title: string; items: (Omit<YearRow, "todo"> & { todo: string; when: string; verdict: string } & Varies)[] }
  | { k: "months"; title: string; items: (Omit<MonthRow, "month"> & { now: boolean } & Varies)[] };
export type ViewSection = { name: string; title: string; blocks: ViewBlock[] };
export type ViewPart = { title: string; preview: string; aha: Span[]; ahaVaries: boolean; sections: ViewSection[] };
export type Check = { title: string; text: string; options: { label: string; ganzhi: string }[] };

type Input = SajuInput & { year: number; month: number; day: number };
const pad = (n: number) => String(n).padStart(2, "0");
const kDate = (d: { year: number; month: number; day: number }) => `${d.year}년 ${d.month}월 ${d.day}일`;
const wall = (d: { hour: number; minute: number }) => `${pad(d.hour)}:${pad(d.minute)}`;
const wallMs = (d: { year: number; month: number; day: number; hour: number; minute: number }) => Date.UTC(d.year, d.month - 1, d.day, d.hour, d.minute);
const fromMs = (ms: number) => { const d = new Date(ms); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: d.getUTCHours(), minute: d.getUTCMinutes() }; };
// 엔진의 절기 시각은 UTC다. 화면에는 동경 135도 한국 표준시로 적는다.
const kst = (ms: number) => { const d = fromMs(ms + 9 * 3600_000); return `${kDate(d)} ${wall(d)}`; };
const TERMS = ["소한", "입춘", "경칩", "청명", "입하", "망종", "소서", "입추", "백로", "한로", "입동", "대설"];
const termName = (d: Date) => TERMS[new Date(d.getTime() + 9 * 3600_000).getUTCMonth()];
const PILLAR_KO: Record<PillarKey, string> = { year: "연주", month: "월주", day: "일주", hour: "시주" };
const ELEMENT_KO: Record<string, string> = { 목: "나무(목)", 화: "불(화)", 토: "흙(토)", 금: "쇠(금)", 수: "물(수)" };
const STEMS = "甲乙丙丁戊己庚辛壬癸";
const elementOf = (stem: string) => "목목화화토토금금수수"[STEMS.indexOf(stem)];

const TERM_KO: Record<string, string> = { 격국: "격국 (사주의 짜임)", 용신: "용신 (필요한 기운)", 공망: "공망 (빈자리)", 길신: "길신 (돕는 별)" };

const isNotice = (s: Span[]) => join(s).startsWith("미리 알려 드릴 점");

export type Built = { r: SajuResult; report: Report; parts: Part[]; notices: string[]; edits: Edit[] };
export function build(input: Input, now: Date): Built {
  let r = calculateSaju({ ...input, applyLocalMeanTime: true, now });
  // 65세 이상이 하는 일을 적지 않았으면 이직·승진 대신 쉬는 사람의 문구를 쓴다.
  if (r.currentAge >= 65 && !input.situation?.work)
    r = calculateSaju({ ...input, applyLocalMeanTime: true, now, situation: { ...input.situation, work: "은퇴·쉬는 중" } });
  // 아이에게는 결혼·자녀·일 입력이 뜻이 없다.
  if (isMinor(r) && input.situation) r = calculateSaju({ ...input, applyLocalMeanTime: true, now, situation: undefined });
  const report = toReport(r);
  const notices: string[] = [];
  const parts = report.parts.map((p) => ({ ...p, sections: p.sections.map((s) => ({ ...s, blocks: s.blocks.filter((b) => {
    if (b.k !== "p" || !isNotice(b.s)) return true;
    notices.push(join(b.s).replace(/^미리 알려 드릴 점 — /, ""));
    return false;
  }) })) }));
  return { r, report, notices, ...adapt(parts, r) };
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

const longRange = (t: string) => t.replace(/(\d+)\/(\d+)/g, "$1월 $2일");

function viewBlocks(b: Block): ViewBlock[] {
  switch (b.k) {
    case "p": return paragraphs(b.s).map((x) => ({ k: "p", ...x }));
    case "list": return b.items.map((t) => ({ k: "p", h: "", s: [{ t }] }));
    case "cards": return [b];
    case "decades": return [{ k: "decades", items: b.items.map(({ age: _, ...d }) => ({ ...d, verdict: /[가-힣]/.test(d.verdict) ? d.verdict : "" })) }]; // 어린 시절은 길흉을 매기지 않아 '—'이다.
    case "years": return [{ k: "years", title: b.title, items: b.items.map((y) => {
      const m = /^할 일 — (.*?)(?: 결정하기 좋은 때 — (.*?)\.?)?$/.exec(y.todo);
      if (!m) throw new Error(`할 일의 꼴이 다르다: ${y.todo}`);
      return { ...y, todo: m[1], when: m[2] ?? "", watch: y.watch.replace(/^살필 것 — /, ""), verdict: y.basis.split(" · ").at(-1)! };
    }) }];
    case "months": return [{ k: "months", title: b.title, items: b.items.map(({ month: _, ...m }, i) => ({ ...m, range: longRange(m.range), now: i === 0 })) }];
  }
}

const PREVIEW: Record<string, (p: ViewPart) => string> = {
  "나라는 사람": (p) => p.sections[0].title, // 여는 문장은 요약 맨 위에 이미 나온다.
  "몸과 마음": () => "지금 나이대에 먼저 챙길 것",
  "운을 여는 습관": (p) => p.sections.flatMap((s) => s.blocks).flatMap((b) => (b.k === "cards" ? b.items : [])).filter((c) => /색|방위|시간/.test(c.k)).map((c) => (c.k === "방위" && c.v.length === 1 ? `${c.v}쪽` : c.v)).join(", "),
  "때": () => "10년 단위 흐름과 앞으로 12개월",
  "풀이 근거": (p) => {
    const all = p.sections.flatMap((s) => s.blocks).flatMap((b) => (b.k === "p" ? [join(b.s)] : []));
    return /한 줄로 묶으면 — (.*)/.exec(all.join("\n"))?.[1] ?? "";
  },
};
const preview = (p: ViewPart): string =>
  p.aha.length && p.title !== "나라는 사람" ? join(sentences(p.aha)[0]) : PREVIEW[p.title]?.(p) ?? p.sections[0].title;

const viewParts = (parts: Part[]): ViewPart[] => parts.map((p) => {
  const part: ViewPart = { title: p.title, preview: "", aha: p.aha, ahaVaries: false, sections: p.sections.map(({ name, title, blocks }) => ({ name, title, blocks: blocks.flatMap(viewBlocks) })) };
  part.preview = preview(part);
  if (!part.preview) throw new Error(`미리보기가 비었다: ${p.title}`);
  return part;
});

// ── 태어난 시각을 모를 때: 열두 시진을 모두 계산해 하나라도 다르면 표시한다 ──
// 지역 보정(약 -30분)과 서머타임(-60분)을 빼도 그날의 자시~해시가 되도록 짝수 시 50분을 쓴다.
const everyHour = (input: Input, now: Date) => Array.from({ length: 12 }, (_, i) => build({ ...input, hour: i * 2, minute: 50 }, now));

// 나이는 태어난 시각에 따라 한 살쯤 움직인다. 10년 구간은 숫자를 빼고 견준다.
const key = (x: object) => JSON.stringify(x);
const decadeKey = (d: object) => JSON.stringify(d).replace(/\d+/g, "#");

function markVaries(parts: ViewPart[], others: ViewPart[][]) {
  parts.forEach((p, i) => {
    p.ahaVaries = others.some((o) => join(o[i].aha) !== join(p.aha));
    p.sections.forEach((s) => {
      const same = others.map((o) => new Set(o[i].sections.filter((x) => x.name === s.name).flatMap((x) => x.blocks.flatMap((b) =>
        b.k === "p" ? [key(b)] : b.k === "decades" ? b.items.map(decadeKey) : b.items.map(key)))));
      const varies = (k: string) => same.some((set) => !set.has(k));
      for (const b of s.blocks) {
        if (b.k === "p") { if (b.s.length && varies(key(b))) b.varies = true; }
        else if (b.k === "decades") b.items.forEach((d) => { if (varies(decadeKey(d))) d.varies = true; });
        else (b.items as object[]).forEach((x) => { if (varies(key(x))) (x as Varies).varies = true; });
      }
    });
  });
}

const pillarText = (r: SajuResult, keys: PillarKey[]) => keys.map((k) => r.pillars[k]).join(" ");

function checks(input: Input, base: Built, hours: Built[], now: Date): Check[] {
  const { r } = base;
  const out: Check[] = [];
  const unknown = r.input.hourUnknown;
  const minutes = (m: number) => {
    const d = fromMs(wallMs({ ...r.normalized.solar, hour: input.hour!, minute: input.minute ?? 0 }) + m * 60_000);
    return calculateSaju({ ...input, ...d, calendar: "solar", leap: false, applyLocalMeanTime: true, now });
  };
  const compare = (keys: PillarKey[], m: number) => {
    for (const [d, label] of [[-m, "조금 이르면"], [m, "조금 늦으면"]] as const) {
      const other = minutes(d);
      const diff = keys.filter((k) => other.pillars[k] !== r.pillars[k]);
      if (diff.length) return { diff, options: [{ label: "지금 풀이", ganzhi: pillarText(r, diff) }, { label, ganzhi: pillarText(other, diff) }] };
    }
    return null;
  };

  if (unknown) {
    const count = new Map<string, number>();
    for (const h of hours) { const e = elementOf(h.r.advanced.yongsin[0]); count.set(e, (count.get(e) ?? 0) + 1); }
    const need = [...count].sort((a, b) => b[1] - a[1]);
    out.push({
      title: "태어난 시각을 몰라요",
      text: "시주는 비워 두고 본문은 낮 12시로 계산했어요. 하루의 열두 시각을 모두 견주어, 달라지는 곳에는 '시각에 따라 달라요'를 붙였어요. 10년 흐름이 바뀌는 나이도 한 살쯤 다를 수 있어요. 시각을 알게 되면 입력을 고쳐 주세요."
        + (need.length > 1 ? ` 꼭 필요한 기운도 시각에 따라 달라요. 열두 시각 가운데 ${need.map(([e, n]) => `${ELEMENT_KO[e]} ${n}번`).join(", ")}이에요.` : ""),
      options: [],
    });
    const first = hours[0].r, last = hours[11].r;
    const diff = (["year", "month"] as PillarKey[]).filter((k) => first.pillars[k] !== last.pillars[k]);
    if (diff.length) {
      const term = resolveNearestMajorSolarTermUTC(new Date(first.normalized.utc), true);
      out.push({
        title: "절기가 바뀐 날에 태어났어요",
        text: `이날 ${kst(term.getTime()).split(" ").at(-1)}(한국 표준시) 무렵 ${termName(term)}이 들면서 ${diff.map((k) => PILLAR_KO[k]).join("·")}가 바뀌었어요. 태어난 시각이 그 앞인지 뒤인지 알면 훨씬 정확해져요.`,
        options: [{ label: "절기 앞", ganzhi: pillarText(first, diff) }, { label: "절기 뒤", ganzhi: pillarText(last, diff) }],
      });
    }
  } else {
    const term = compare(["year", "month"], 15);
    if (term) out.push({
      title: "절기 경계에 태어났어요",
      text: `절기가 바뀌는 시각과 15분 안쪽이에요. 절기 시각은 계산법에 따라 몇 분씩 달라서 ${term.diff.map((k) => PILLAR_KO[k]).join("·")}가 바뀔 수 있어요. 두 가지를 함께 적어 둘게요.`,
      options: term.options,
    });
    const hour = compare(["day", "hour"], 10);
    if (hour) out.push({
      title: "시주가 바뀌는 경계에 태어났어요",
      text: `태어난 시각이 10분만 달라도 ${hour.diff.map((k) => PILLAR_KO[k]).join("·")}가 바뀌어요. 기록된 시각이 어림이라면 '${hour.options[1].label}' 쪽도 함께 봐 주세요.`,
      options: hour.options,
    });
  }
  for (const n of base.notices) {
    if (n.startsWith("이 사주는 밤 11시")) {
      const i = STEMS.indexOf(r.pillars.day[0]), B = "子丑寅卯辰巳午未申酉戌亥";
      const before = STEMS[(i + 9) % 10] + B[(B.indexOf(r.pillars.day[1]) + 11) % 12];
      out.push({ title: "밤 11시대에 태어났어요", text: n, options: [{ label: "지금 풀이의 일주", ganzhi: r.pillars.day }, { label: "자정에 날을 나누면", ganzhi: before }] });
    } else if (n.includes("드문 짜임")) out.push({ title: "한쪽으로 몰린 드문 짜임이에요", text: n, options: [] });
    else if (!/^태어난 시각(을 몰라|이 절기)/.test(n)) throw new Error(`모르는 안내문: ${n}`);
  }
  if (typeof input.longitude !== "number") out.push({ title: "태어난 곳을 몰라요", text: "서울을 기준으로 계산했어요. 지역에 따라 계산 시각이 10분 안팎으로 달라질 수 있어요.", options: [] });
  return out;
}

function basis(input: Input, r: SajuResult, now: Date): Card[] {
  const { solar, localMeanTime: lmt } = r.normalized;
  if (!lmt) throw new Error("지역 시각 보정이 빠졌다");
  const utc = new Date(r.normalized.utc).getTime();
  const out: Card[] = [];
  const add = (k: string, v: string) => out.push({ k, v });
  if (input.calendar === "lunar") add("입력한 날", `음력 ${input.year}년 ${input.leap ? "윤" : ""}${input.month}월 ${input.day}일 → 양력 ${kDate(solar)}`);
  else add("입력한 날", `양력 ${kDate(solar)}`);
  if (r.input.hourUnknown) add("시계 시각", "모름 (낮 12시로 계산)");
  else {
    const clock = wallMs({ ...solar, hour: input.hour!, minute: input.minute ?? 0 });
    const standard = utc + lmt.standardLongitude * 4 * 60_000;
    const steps = [`${wall(fromMs(clock))}`];
    const dst = Math.round((clock - standard) / 60_000);
    if (dst) steps.push(`서머타임 ${dst > 0 ? "−" : "+"}${Math.abs(dst)}분`);
    // 분에서 끊으면 '9:30 − 32분 = 8:57'처럼 어긋나 보인다. 초까지 적는다.
    const local = Math.round(lmt.offsetMinutes * 60);
    const second = Math.abs(local) % 60;
    steps.push(`지역 보정 ${local < 0 ? "−" : "+"}${Math.floor(Math.abs(local) / 60)}분${second ? ` ${second}초` : ""}`);
    add("시계 시각", steps[0]);
    add("보정", `${steps.slice(1).join(", ")} (동경 ${lmt.longitude}도${lmt.standardLongitude === 135 ? "" : `, 당시 표준시 ${lmt.standardLongitude}도 기준`})`);
    add("계산에 쓴 시각", `${lmt.day === solar.day ? "" : `${lmt.month}월 ${lmt.day}일 `}${wall(lmt)}${second ? `:${String((60 + Math.sign(local) * second) % 60).padStart(2, "0")}` : ""}`);
  }
  const birth = new Date(utc);
  const [prev, next] = [false, true].map((f) => resolveNearestMajorSolarTermUTC(birth, f));
  add("앞뒤 절기", `${termName(prev)} ${kst(prev.getTime())}\n${termName(next)} ${kst(next.getTime())}\n한국 표준시, 몇 분 다를 수 있어요`);
  add("10년 흐름", `${r.input.hourUnknown ? "약 " : ""}${r.daeun.startAge}세부터 · ${r.daeun.basis.direction === "forward" ? "순행" : "역행"}`);
  add("풀이 기준일", kDate(fromMs(now.getTime() + 9 * 3600_000)));
  return out;
}

export function toView(input: Input, now: Date) {
  const base = build(input, now);
  const { r, report } = base;
  const unknown = r.input.hourUnknown;
  const hours = unknown ? everyHour(input, now) : [];
  const parts = viewParts(base.parts);
  if (unknown) markVaries(parts, hours.map((h) => viewParts(h.parts)));
  const differs = (f: (x: Report) => unknown) => hours.some((h) => JSON.stringify(f(h.report)) !== JSON.stringify(f(report)));
  const hour = report.pillars[0];
  const nowLine = report.glance.find((g) => g.k === "지금")!.v.split(" · ");
  const minor = isMinor(r);
  return {
    edits: base.edits,
    view: {
      alias: report.heroTitle,
      line: report.heroLine,
      lineVaries: differs((x) => x.heroLine),
      age: r.currentAge,
      minor,
      notice: minor ? "아이의 사주는 보호자가 먼저 읽어 주세요. 돈과 결혼 이야기는 덜어 냈어요. 어른이 된 뒤에 다시 펼쳐 보세요." : "",
      asOf: kDate(fromMs(now.getTime() + 9 * 3600_000)),
      pillars: report.pillars.map((p) => ({ ...p, unknown: p === hour && unknown, guess: undefined })),
      meNote: report.meNote,
      // 시각을 모르면 시주 두 글자를 빼고 여섯 글자만 센다.
      elements: report.elements.map((e) => ({ name: e.name, count: e.count - (unknown ? [hour.stemElement, hour.branchElement].filter((x) => x === e.name).length : 0) })),
      terms: report.terms.map((t) => ({ k: TERM_KO[t.k] ?? t.k, v: t.v === "-" ? "없음" : t.v, varies: differs((x) => x.terms.find((y) => y.k === t.k)?.v) || undefined })),
      me: report.glance.find((g) => g.k === "나는")!.v,
      need: report.glance.find((g) => g.k === "꼭 필요한 기운")!.v,
      needVaries: differs((x) => x.glance.find((g) => g.k === "꼭 필요한 기운")?.v),
      now: nowLine.slice(0, -1),
      next: nowLine.at(-1)!,
      nowVaries: differs((x) => x.glance.find((g) => g.k === "지금")?.v),
      checks: checks(input, base, hours, now),
      basis: basis(input, r, now),
      past: report.past.map((q) => ({ ...q, varies: differs((x) => x.past.some((y) => y.year === q.year && y.q === q.q)) || undefined })),
      parts,
      closing: report.closing,
      wit: minor || r.currentAge < 20 ? "" : STEM_WIT[r.dayStem][1].split(" — ")[0],
    },
  };
}
export type View = ReturnType<typeof toView>["view"];
