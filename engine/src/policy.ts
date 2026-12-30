// 나이와 판정에 어긋나는 문장만 바로잡는다(설계 §5의 2~5). 판정 값은 바꾸지 않는다.
// 고치거나 뺀 문장은 까닭과 함께 edits에 남긴다 — 까닭 없이 사라진 문장은 테스트가 잡는다.
import { tieredVerdictLabel } from "../../../warmsaju/src/html.ts";
import type { SajuResult } from "../../../warmsaju/src/types.ts";
import type { Block, Part, Section, Span } from "./report.ts";
import { join, lines, replace, sentences, tidy } from "./spans.ts";

// to가 빈 글이면 뺀 문장이다.
export type Edit = { why: string; from: string; to: string };
export const isMinor = (r: SajuResult) => r.currentAge < 19;

export const ELEMENT_NAME: Record<string, string> = { 목: "나무(목)", 화: "불(화)", 토: "흙(토)", 금: "쇠(금)", 수: "물(수)" };
export const STEM_ELEMENT: Record<string, string> = { 甲: "목", 乙: "목", 丙: "화", 丁: "화", 戊: "토", 己: "토", 庚: "금", 辛: "금", 壬: "수", 癸: "수" };

const ADULT = /결혼|배우자|아내|남편|자녀와|자녀를|자녀 자리|보험|연금|투자|계약|동업|보증|이직|재물|수입|창업|부업|큰돈|생활비|돈을 감당|다룰 돈|남의 돈|돈이 (돼|되)|돈이 화두|돈거래/;
const LOVE = /사랑|연애|연인|결혼|배우자|인연|자녀|이직|상대방|상대에게/;
const MINOR_WORDS: [string, string][] = [
  ["나와 배우자 자리", "나 자신의 자리"],
  ["직장·자리·명예", "역할·규칙·명예"],
  ["재물 감각형", "실속 감각형"],
  ["직장과 책임", "규칙과 책임"],
  ["직장·자리 쪽", "학교·맡은 역할 쪽"],
  ["나·동료 쪽", "나·친구 쪽"],
  ["일터·사회 자리", "학교·바깥 자리"],
];
const SENIOR_WORDS: [string, string][] = [
  ["무리한 확장·큰 계약·이직 강행은", "무리한 확장·큰 계약·이사는"],
  ["이사·이직 같은", "이사 같은"],
  ["수입을 늘릴 일(판매·이자 조건 바꾸기·규정에 어긋나지 않는 부업 등) 하나를 이 해에 시작하세요", "새는 돈을 막을 일(안 쓰는 구독·보험 정리, 이자 조건 바꾸기 등) 하나를 이 해에 해 보세요"],
];

export function adapt(parts: Part[], r: SajuResult): { parts: Part[]; edits: Edit[] } {
  const edits: Edit[] = [];
  const drop = (why: string, from: string) => { if (from.trim()) edits.push({ why, from, to: "" }); };
  const apply = (why: string, s: Span[], f: (s: Span[]) => Span[]): Span[] => {
    const out = tidy(f(s));
    if (join(out) !== join(s)) edits.push({ why, from: join(s), to: join(out) });
    return out;
  };
  const swapAll = (s: Span[], words: [string | RegExp, string][]) => words.reduce((acc, [from, to]) => replace(acc, from, to), s);
  const minor = isMinor(r);
  const working = ["직장인", "자영업·사업", "프리랜서", "구직 중"].includes(r.input.situation?.work ?? "");
  const senior = r.currentAge >= 65 && !working;

  // ── 모든 사람: 사실과 어긋난 문장 ──
  const everyone = (s0: Span[]): Span[] => apply("사실과 어긋난 문장", s0, (s) => {
    const all = join(s);
    // 두 시기의 이름을 '등 여러 결이 갈마드는'으로 잇던 비문
    const joint = /^( — )?(.*?는), (.*?는) 등 여러 결이 갈마드는 (일|시간|날)[^.]*\./;
    const tail: Record<string, string> = { 일: "번갈아 찾아오고 다른 일도 섞이던 무렵이에요.", 시간: "번갈아 오고 다른 일도 섞이던 구간이에요.", 날: "번갈아 이어지고 다른 일도 섞이던 시절이에요." };
    let out = replace(s, joint, (_, dash = "", a, b, n) => `${dash}${a} ${n}과 ${b} ${n}이 ${tail[n]}`);
    const primary = STEM_ELEMENT[r.advanced.yongsin[0]];
    if (all.includes("가장 필요한 기운이") && primary) {
      if (primary !== "수") out = replace(out, "그 열기를 식혀 온도를 바로잡는 이 기운을", primary === "금" ? "그 열기를 식힐 물의 뿌리가 되어 주는 이 기운을" : "그 열기를 견디게 해 주는 이 기운을");
      if (primary !== "화") out = replace(out, "그 냉기를 녹여 온도를 바로잡는 이 기운을", primary === "목" ? "그 냉기를 녹일 불의 땔감이 되어 주는 이 기운을" : "그 추위를 견디게 해 주는 이 기운을");
      // 가장 필요한 기운을 '곁에서 돕는 기운'으로 되풀이하지 않는다.
      const name = ELEMENT_NAME[primary];
      out = replace(out, / ([^ ]+) 기운이 곁에서 돕습니다\./, (_, list) => {
        const rest = list.split("·").filter((n) => n !== name);
        return rest.length ? ` ${rest.join("·")} 기운이 곁에서 돕습니다.` : "";
      });
    }
    return out;
  });

  // 해마다의 판정 이름을 본문과 표에서 같게, 화두 문장은 판정 쪽으로
  const yearVerdict = (all: string) => {
    const y = /^(\d{4})년은 (?:주의가 필요한 해|이 사주에 순한 해|크게 밀어주지도)/.exec(all)?.[1];
    return r.seyun.find((s) => s.year === (y ? Number(y) : r.currentYear))?.fortune;
  };
  let bad = false;
  const yearly = (s0: Span[]): Span[] => apply("판정과 어긋난 문장", s0, (s) => {
    const all = join(s);
    if (/주의가 필요한 해입니다/.test(all)) {
      bad = true;
      const f = yearVerdict(all);
      return f && tieredVerdictLabel(f) === "유의" ? replace(s, "주의가 필요한 해입니다", "한 번 더 살펴볼 해입니다") : s;
    }
    if (!bad) return s;
    return [
      ["공부와 시험운이 받쳐주는 해입니다. 배움이 유난히 잘 붙는 시기이니 기초를 이때 다져두면 오래 갑니다.", "공부와 시험이 화두가 되는 해입니다. 욕심내기보다 기초를 차근히 다져 두면 오래 갑니다."],
      ["도장 찍을 일이 생기고 배움이 실속으로 이어지며, 윗사람의 도움도 이 해의 결이에요.", "도장 찍을 일이 생기는 해라, 서류는 한 번 더 읽고 움직이세요."],
      ["표현하고 만들어내는 힘이 트이는 해입니다.", "표현하고 만들어내는 일이 화두가 되는 해입니다."],
      ["시작하는 일, 내놓는 결과물이 눈에 띄는 시기예요.", "새로 벌이기보다 내놓던 것을 다듬는 쪽이 맞아요."],
    ].reduce((acc, [from, to]) => replace(acc, from, to), s);
  });

  const peak = (s0: Span[]): Span[] => apply("판정과 어긋난 문장", s0, (s) => {
    const age = /가장 힘을 받는 10년은.*?(\d+)~\d+세/.exec(join(s))?.[1];
    const best = r.daeun.list.find((d) => d.startAge === Number(age));
    return best?.fortune.verdict === "흉" ? replace(s, "가장 힘을 받는 10년은", "그나마 덜 거센 10년은") : s;
  });
  const older = (s: Span[]) => (senior ? apply("65세 이상", s, (x) => swapAll(x, SENIOR_WORDS)) : s);

  // 어른의 돈·계약·결혼 문장을 문장 단위로 뺀다.
  const childSafe = (s: Span[]): Span[] => apply("19세 미만", s, (x) =>
    // 세 줄 처방처럼 줄바꿈으로 나뉜 글은 줄을 지킨다.
    lines(swapAll(x, MINOR_WORDS)).map((line) => sentences(line).filter((q) => !ADULT.test(join(q))))
      .filter((line) => line.length)
      .flatMap((line, i) => [...(i ? [{ t: "\n" }] : []), ...line.flatMap((q, k) => [...(k ? [{ t: " " }] : []), ...q])]));
  const labelOnly = (s: Span[]) => s.length > 0 && s.every((x) => x.b || !x.t.replace(/[—\s]/g, ""));

  const block = (b: Block, sec: Section): Block | null => {
    if (b.k === "p") {
      let s = everyone(b.s);
      if (sec.no === 11) s = yearly(s);
      s = older(s);
      const all = join(s);
      if (minor) {
        if (sec.no === 2 && /^(적합한 일|잘 맞지 않는 일)/.test(all)) return drop("19세 미만", all), null;
        if (sec.no === 4 && !/^(부모|형제)/.test(all) && LOVE.test(all)) return drop("19세 미만", all), null;
        if (sec.no === 4 && /^(결혼·배우자|자녀)/.test(all)) return drop("19세 미만", all), null;
        if (sec.no === 4 && /^(부모|형제)/.test(all)) return { ...b, s }; // 다음 층(story.ts)이 아이의 글로 통째로 바꾼다.
        const before = labelOnly(s);
        s = childSafe(s);
        if (!before && labelOnly(s) && s.length) return drop("19세 미만", join(s)), null;
      }
      return s.length ? { ...b, s } : null;
    }
    if (b.k === "cards" && minor && sec.no === 2) return b.items.forEach((c) => drop("19세 미만", c.k + c.v)), drop("19세 미만", b.title), null;
    if (b.k === "decades") {
      return { ...b, items: b.items.map((d) => {
        const start = Number(d.age);
        let s = everyone(d.s);
        if (minor && start < 19) s = childSafe(s);
        if (start >= 90 && d.verdict === "주의") { drop("90세 이후 주의 구간", join(s)); s = []; }
        s = older(s);
        return { ...d, s };
      }) };
    }
    if (b.k === "years") {
      const swap = (t: string) => {
        const words = [...(minor ? [...MINOR_WORDS, ["돈 쪽", "용돈·물건 쪽"]] : []), ...(senior ? SENIOR_WORDS : [])] as [string, string][];
        return words.reduce((acc, [from, to]) => acc.split(from).join(to), t);
      };
      return { ...b, items: b.items.map((y) => {
        const next = { ...y, topic: swap(y.topic), todo: swap(y.todo) };
        const why = minor ? "19세 미만" : "65세 이상";
        if (next.topic !== y.topic) edits.push({ why, from: y.topic, to: next.topic });
        if (next.todo !== y.todo) edits.push({ why, from: y.todo, to: next.todo });
        return next;
      }) };
    }
    if (b.k === "list" && minor) {
      const items = b.items.filter((t) => !ADULT.test(t) || (drop("19세 미만", t), false));
      return items.length ? { ...b, items } : null;
    }
    return b;
  };

  const out = parts.map((p, i): Part => {
    let aha = everyone(i === 5 ? peak(p.aha) : p.aha);
    let title = p.title;
    if (minor) {
      title = { "일과 돈": "재능과 배움", "사람들": "가족과 친구" }[p.title] ?? p.title;
      if (i === 1 || i === 5 || ADULT.test(join(aha)) || /돈/.test(join(aha))) { drop("19세 미만", join(aha)); aha = []; }
      else aha = childSafe(aha);
    }
    const sections = p.sections.flatMap((sec): Section[] => {
      if (minor && sec.no === 3) {
        const flat = (b: Block) => (b.k === "p" ? join(b.s) : "");
        sec.blocks.forEach((b) => drop("19세 미만", flat(b)));
        return [];
      }
      if (minor && sec.no === 7 && sec.blocks.length === 1 && sec.blocks[0].k === "p" && join(sec.blocks[0].s).startsWith("아직 지나온")) {
        drop("한 줄뿐인 장", join(sec.blocks[0].s));
        return [];
      }
      const blocks = sec.blocks.map((b) => block(b, sec)).filter((b): b is Block => !!b);
      if (!blocks.length) return [];
      if (minor && sec.no === 2) return [{ ...sec, name: "재능과 적성", blocks }];
      if (minor && sec.no === 4) return [{ ...sec, name: "가족과 친구", title: "가까운 사람들과의 결", blocks }];
      return [{ ...sec, blocks }];
    });
    return { title, aha, sections };
  });
  return { parts: out, edits };
}
