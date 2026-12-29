// 엔진 결과(값 + HTML 리포트)를 앱 화면용 데이터로 바꾼다. 문장은 만들지 않고 옮기기만 한다.
import type { PillarKey, SajuResult } from "../../../warmsaju/src/types.ts";
import { els, find, has, isEl, parseBody, rawText, text, type El, type Node } from "./dom.ts";
import { appText } from "./wording.ts";

export type Span = { t: string; b?: true };
export type Card = { k: string; v: string };
export type Decade = { age: string; head: string; ganzhi: string; now: boolean; verdict: string; basis: string; s: Span[] };
export type YearRow = { year: string; name: string; topic: string; todo: string; watch: string; basis: string };
export type MonthRow = { month: string; range: string; ganzhi: string; tenGod: string; stage: string; verdict: string };
export type Block =
  | { k: "p"; s: Span[] }
  | { k: "note"; s: Span[] }
  | { k: "cards"; title: string; items: Card[] }
  | { k: "list"; items: string[] }
  | { k: "decades"; items: Decade[] }
  | { k: "years"; title: string; items: YearRow[] }
  | { k: "months"; title: string; head: string[]; items: MonthRow[] };
export type Section = { no: number; name: string; title: string; blocks: Block[] };
export type Part = { title: string; aha: Span[]; sections: Section[] };

const unknown = (where: string, n: El): never => {
  throw new Error(`${where}: 모르는 조각 <${n.tag} class="${n.cls.join(" ")}">`);
};
const need = (n: El, cls: string): El => find(n, cls) ?? unknown(`'${cls}'를 찾는 중`, n);
const t = (n: Node) => appText(text(n));

// 문단을 굵은 글씨 구간으로 나눈다.
export function spans(p: El): Span[] {
  const out: Span[] = [];
  const walk = (n: Node, b: boolean) => {
    if (!isEl(n)) out.push(b ? { t: n, b: true } : { t: n });
    else if (n.tag === "br") out.push({ t: "\n" });
    else if (["strong", "b"].includes(n.tag)) n.kids.forEach((k) => walk(k, true));
    else if (n.tag === "span" || n === p) n.kids.forEach((k) => walk(k, b));
    else unknown("문단", n);
  };
  walk(p, false);
  const joined: Span[] = [];
  for (const s of out) {
    const last = joined[joined.length - 1];
    const piece = s.t === "\n" ? "\n" : s.t.replace(/[ \t\r\n]+/g, " ");
    if (last && !!last.b === !!s.b) last.t += piece;
    else joined.push({ ...s, t: piece });
  }
  if (joined.length) {
    joined[0].t = joined[0].t.trimStart();
    joined[joined.length - 1].t = joined[joined.length - 1].t.trimEnd();
  }
  return joined.map((s) => ({ ...s, t: appText(s.t) })).filter((s) => s.t);
}

const cards = (grid: El, title: string): Block => ({
  k: "cards",
  title,
  items: els(grid).map((c) => (has(c, "g-card") ? { k: t(need(c, "g-k")), v: t(need(c, "g-v")) } : unknown("카드", c))),
});

function decade(item: El): Decade {
  const [head, ganzhi, basis, desc] = els(need(item, "daeun-body"));
  const verdict = els(ganzhi)[0];
  const own = ganzhi.kids.filter((n) => !isEl(n)).join("");
  return {
    age: t(need(item, "daeun-dot")),
    head: t(head),
    ganzhi: own.replace("★", "").trim(),
    now: own.includes("★"),
    verdict: verdict ? t(verdict).replace(/^·\s*/, "") : "",
    basis: t(basis),
    s: desc ? spans(desc) : [],
  };
}

function yearRow(row: El): YearRow {
  const head = need(row, "fy-head");
  const all = t(head);
  const year = t(need(head, "fy-y"));
  const name = t(need(head, "fy-n"));
  const watch = find(row, "fy-watch");
  return {
    year,
    name,
    topic: all.slice(all.indexOf(name) + name.length).replace(/^\s*—\s*/, ""),
    todo: t(need(row, "fy-do")),
    watch: watch ? t(watch) : "",
    basis: t(need(row, "fy-basis")),
  };
}

function months(wrap: El, title: string): Block {
  const table = els(wrap)[0];
  const [thead, tbody] = els(table);
  return {
    k: "months",
    title,
    head: els(els(thead)[0]).map(t),
    items: els(tbody).map((tr) => {
      const [m, ganzhi, tenGod, stage, verdict] = els(tr).map(t);
      const [month, range] = m.split(" · ");
      return { month, range, ganzhi, tenGod, stage, verdict };
    }),
  };
}

const paragraphs = (prose: El): Block[] =>
  els(prose).map((p) => (p.tag === "p" ? { k: "p" as const, s: spans(p) } : unknown("본문", p))).filter((b) => b.s.length);

function section(el: El): Section {
  const [header, ...body] = els(el);
  const [no, ...name] = t(need(header, "section-num")).split(" · ");
  const blocks: Block[] = [];
  let caption = "";
  for (const n of body) {
    if (has(n, "prose")) blocks.push(...paragraphs(n));
    else if (has(n, "card-grid")) blocks.push(cards(n, ""));
    else if (has(n, "daeun-timeline")) blocks.push({ k: "decades", items: els(n).map(decade) });
    else if (has(n, "fy")) blocks.push({ k: "years", title: t(need(n, "fy-title")), items: els(n).filter((r) => has(r, "fy-row")).map(yearRow) });
    else if (has(n, "table-wrap")) { blocks.push(months(n, caption)); caption = ""; }
    else if (has(n, "mean-list")) blocks.push({ k: "list", items: els(n).map(t) });
    else if (has(n, "ask-two")) continue; // 상담용 빈칸 — 앱에는 상담자가 없다.
    else if (n.tag === "div" && !n.cls.length) caption = t(n);
    else unknown("장", n);
  }
  if (caption) throw new Error(`표 없는 제목: ${caption}`);
  return { no: Number(no), name: name.join(" · "), title: t(need(header, "section-title")), blocks };
}

const PILLARS: [PillarKey, string][] = [["hour", "태어난 시"], ["day", "태어난 날"], ["month", "태어난 달"], ["year", "태어난 해"]];

export function toReport(r: SajuResult) {
  const body = parseBody(r.toHTML());
  const parts: Part[] = [];
  let hero: El | undefined, verify: El | undefined, terms: El | undefined, glance: El | undefined, past: El | undefined, closing: El | undefined;
  let caption = "";
  const lastPart = () => parts[parts.length - 1];

  for (const n of els(els(body)[0])) {
    if (has(n, "hero")) hero = n;
    else if (has(n, "verify-panel")) verify = n;
    else if (has(n, "ohaeng-card-meta")) terms = n;
    else if (has(n, "glance")) glance = n;
    else if (has(n, "past-check")) past = n;
    else if (has(n, "closing")) closing = n;
    else if (["ohaeng-card", "toc", "wave", "footer"].some((c) => has(n, c))) continue; // 분포는 값으로, 목차·장식은 앱이 그린다.
    else if (has(n, "chapter-mark")) parts.push({ title: t(need(n, "cm-title")), aha: [], sections: [] });
    else if (has(n, "aha")) lastPart().aha = spans(els(els(n)[0])[0]);
    else if (has(n, "section")) lastPart().sections.push(section(n));
    else if (has(n, "card-grid")) { lastPart().sections.at(-1)!.blocks.push(cards(n, caption)); caption = ""; }
    else if (n.tag === "div" && !n.cls.length) caption = t(n);
    else unknown("리포트", n);
  }
  if (!hero || !verify || !terms || !glance || !closing) throw new Error("리포트 머리 부분이 빠졌다");

  const [heroTitle, heroLine] = t(need(hero, "hero-info")).split("\n");
  return {
    heroTitle,
    heroLine,
    dayPillar: r.pillars.day,
    pillars: PILLARS.map(([key, label]) => {
      const p = r.pillarDetails[key];
      return {
        key,
        label,
        stem: p.stem, stemKo: p.stemKo, stemElement: p.element.stem, stemTenGod: key === "day" ? "나" : r.tenGods[key].stem,
        branch: p.branch, branchKo: p.branchKo, branchElement: p.element.branch, branchTenGod: r.tenGods[key].branch,
        hidden: [p.hiddenStems.여기, p.hiddenStems.중기, p.hiddenStems.정기].filter((h): h is string => !!h).join(" "),
        stage: String((r.stages12 as Record<string, unknown>)[key] ?? ""),
        empty: r.gongmang.branches.includes(p.branch),
        guess: key === "hour" && r.input.hourUnknown,
      };
    }),
    meNote: spans(need(verify, "verify-me-note")),
    verify: els(need(verify, "verify-grid")).map((i) => ({ k: t(need(i, "verify-label")), v: t(need(i, "verify-value")) })),
    terms: els(need(terms, "ohaeng-meta")).map((i) => ({ k: t(need(i, "meta-label")), v: t(need(i, "meta-val")) })),
    glance: els(glance).filter((l) => has(l, "glance-line")).map((l) => {
      const k = t(need(l, "glance-k"));
      return { k, v: t(l).slice(k.length).trim() };
    }),
    past: past ? els(past).filter((q) => has(q, "past-q")).map((q) => {
      const year = t(need(q, "past-y")).replace(/^□\s*/, "");
      const why = t(need(q, "past-why"));
      const all = t(q);
      return { year, q: all.slice(all.indexOf(year) + year.length, all.length - why.length).replace(/^\s*—\s*/, "").trim(), why };
    }) : [],
    elements: ["목", "화", "토", "금", "수"].map((name) => ({ name, count: (r.fiveElements as Record<string, number>)[name] ?? 0 })),
    parts,
    closing: t(need(closing, "closing-title")),
  };
}
export type Report = ReturnType<typeof toReport>;
export { rawText };
