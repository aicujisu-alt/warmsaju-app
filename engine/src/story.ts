// 판정은 그대로 두고 말만 바꾸는 층. 계산 기록처럼 읽히던 문장을 생활 이야기로 옮기고,
// 나이·처지·시각 모름에 맞지 않는 글을 고치거나 뺀다(설계 §11의 2차 평가). 바꾼 문장은 모두 edits에 남긴다.
import { coreFrame } from "../../../warmsaju/src/core-frame.ts";
import { fiveYearRows, next12Months } from "../../../warmsaju/src/five-year.ts";
import { deriveElementGroups } from "../../../warmsaju/src/fortune.ts";
import { tieredVerdictLabel } from "../../../warmsaju/src/html.ts";
import { SINSAL_DETAIL } from "../../../warmsaju/src/report-content.ts";
import { josa } from "../../../warmsaju/src/text.ts";
import type { SajuResult } from "../../../warmsaju/src/types.ts";
import { ELEMENT_NAME, isMinor, STEM_ELEMENT, type Edit } from "./policy.ts";
import type { Block, Part, Section, Span } from "./report.ts";
import { join, lines, replace, sentences, slice, tidy } from "./spans.ts";
import * as T from "./story-text.ts";

const GENERATES: Record<string, string> = { 목: "화", 화: "토", 토: "금", 금: "수", 수: "목" };
const CONTROLS: Record<string, string> = { 목: "토", 토: "수", 수: "화", 화: "금", 금: "목" };
export const roleOf = (me: string, el: string) =>
  el === me ? "비겁" : GENERATES[el] === me ? "인성" : GENERATES[me] === el ? "식상" : CONTROLS[me] === el ? "재성" : "관성";

const p = (t: string): Block => ({ k: "p", s: [{ t }] });
const HOUR_WORDS = /태어난 시 자리|자녀·아랫사람 자리/;

// unknown은 태어난 시각을 모르는 사람이다. r은 가장 많이 나온 시각으로 계산한 결과라 시주에 기댄 말은 빼야 한다.
export function tell(parts: Part[], r: SajuResult, unknown: boolean): { parts: Part[]; edits: Edit[] } {
  const edits: Edit[] = [];
  const minor = isMinor(r), age = r.currentAge, me = STEM_ELEMENT[r.dayStem];
  const { marital, children, work } = r.input.situation ?? {};
  const retired = work === "은퇴·쉬는 중", resting = retired || work === "전업주부", own = work === "자영업·사업" || work === "프리랜서";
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
  // 줄은 지키면서 문장 단위로 고른다. 여러 문장에 걸친 교체가 이어서 통하도록 조각을 합쳐 둔다.
  const keep = (s: Span[], ok: (sentence: string) => boolean) => tidy(lines(s).map((l) => sentences(l).filter((q) => ok(join(q)))).filter((l) => l.length)
    .flatMap((l, i) => [...(i ? [{ t: "\n" }] : []), ...l.flatMap((q, k) => [...(k ? [{ t: " " }] : []), ...q])]));
  const cut = (s: Span[], bad: RegExp) => keep(s, (q) => !bad.test(q));
  const each = (s: Span[], words: readonly (readonly [string | RegExp, string])[]) => words.reduce((acc, [from, to]) => replace(acc, from, to), s);

  // ── 때: 'OO 기운이 꺼리는 쪽' 대신 그 기운이 맡은 일로 말한다 ──
  const scenes = (s: Span[], child: boolean): Span[] => {
    const bank = child ? T.SCENE_CHILD : T.SCENE;
    const say = (el: string, good: boolean, size: 0 | 1 | 2) => bank[good ? "good" : "bad"][roleOf(me, el)][size];
    const place = (first: string) => (child ? T.PLACE_CHILD : resting ? T.PLACE_RESTING : T.PLACE)[first];
    let out = replace(s, /(겉으로 드러난|바탕에 깔린) [가-힣]+\((.)\) 기운이 이 사주(를 돕는 쪽이라 힘이 됩니다|가 꺼리는 쪽이라 부담이 됩니다)/g,
      (_, pos, el, how) => say(el, how[0] === "를", pos[0] === "겉" ? 0 : 1));
    out = replace(out, /들어오는 흐름이 사주의 [^.]*? 한 덩어리로 묶여 [가-힣]+\((.)\) 기운이 크게 불어납니다 — 이 사주(를 돕는 쪽이라 힘이 큽니다|가 꺼리는 쪽이라 부담이 큽니다)/g,
      (_, el, how) => say(el, how[0] === "를", 2));
    out = replace(out, /겉과 바탕이 모두 [가-힣]+\((.)\) 기운이라 이 사주(를 돕는 힘이 큽니다|가 꺼리는 쪽의 부담이 큽니다)/g, (_, el, how) => say(el, how[0] === "를", 2));
    // 시각을 모르면 시주와 부딪히는 이야기는 하지 않는다.
    if (unknown) out = keep(out, (q) => !(HOUR_WORDS.test(q) && /정면으로 부딪힙니다|마찰이 생기기/.test(q)));
    out = replace(out, /들어오는 흐름이 사주의 ([^.]+?) 자리와 정면으로 부딪힙니다 — [^.]*/g, (_, at) => T.CLASH[child ? "child" : "adult"][at] ?? T.CLASH.adult[at]);
    out = replace(out, /들어오는 흐름이 사주의 ([^,.]+?) 자리[^.]*?마찰이 생기기 쉽습니다/g, (_, at) => `${place(at)} 별일 아닌 말에 서운해지기 쉬워요`);
    const flow = (energy: string) => T.GOD[T.ENERGY[energy]];
    out = replace(out, /겉과 바탕 모두에 ([^,.]*?에너지)[이가] 흐릅니다/, (_, a) => together(flow(a), flow(a)));
    out = replace(out, /겉으로는 ([^,.]*?에너지)[이가], 바탕에는 ([^,.]*?에너지)[이가] 흐릅니다/, (_, a, b) => together(flow(a), flow(b)));
    out = replace(out, /(년)은 겉과 바탕 모두에 ([^,.]*?에너지)[이가] 흐르는 해예요/, (_, y, a) => `${y}에는 안팎으로 ${josa(flow(a), "이/가")} 중심이에요`);
    out = replace(out, /(년)은 겉으로는 ([^,.]*?에너지)[이가], 바탕에는 ([^,.]*?에너지)[이가] 흐르는 해예요/, (_, y, a, b) => `${y}에는 ${josa(flow(a), "이/가")} 눈에 띄고, 속에서는 ${josa(flow(b), "이/가")} 움직여요`);
    if (retired) out = each(out, T.RETIRED);
    return each(out, T.TIMING);
  };

  // ── 때의 머리말: 가장 좋은 10년과 힘을 아낄 10년 ──
  const decades = r.daeun.list;
  const isNow = (d: (typeof decades)[number]) => d.startAge <= age && d.endAge >= age;
  const goodYears = () => fiveYearRows(r, tieredVerdictLabel).filter((y) => y.verdict === "길").slice(0, 2).map((y) => `${y.year}년`);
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
      if (far && near.length) out.push({ t: `가까이는 ` }, { t: near.join("과 "), b: true }, { t: `이 밀어 볼 만한 해예요. ` });
      out.push({ t: `${best.fortune.verdict === "평" ? "가장 고른 10년은" : "가장 힘을 받는 10년은"} ` }, ...span(best), { t: "예요. " });
      const first = best.startAge >= 65 ? "그때 누릴 건강과 여윳돈" : T.USE[group(best)];
      out.push({ t: isNow(best) ? (age >= 60 ? "미뤄 둔 즐거움 하나를 지금 시작해 보세요. " : "벼르던 일 하나를 지금 시작해 보세요. ") : far ? `${first}부터 천천히 쌓아 가면 돼요. ` : `${first}부터 지금 쌓아 두세요. ` });
    } else out.push({ t: "당분간은 크게 벌이기보다 가진 것을 지키는 쪽이 편한 흐름이에요. " });
    if (hard !== best && hard.fortune.verdict !== "길") {
      out.push({ t: `${hard.fortune.verdict === "흉" ? "힘을 아낄 10년은" : "숨을 고를 10년은"} ` }, ...span(hard), { t: `예요. ${isNow(hard) ? "지금은" : `${hard.startYear}년이 오기 전에`} ${(age >= 60 ? T.PREPARE_SENIOR : T.PREPARE)[group(hard)]}` });
    }
    return out;
  };

  // ── 지금 날짜와 어긋나는 말 ──
  const today = r.reference.now.slice(0, 10), [year, month, day] = today.split("-").map(Number);
  const dates = (s: Span[]): Span[] => {
    const good = decision(r);
    let out = good ? replace(s, /다음으로 결정하기 좋은 때\([^)]*\)에 하나만 해본다면 — /, good.now ? `지금부터 ${good.to}까지가 결정하기 좋은 때예요. 하나만 해 본다면, ` : `다음으로 결정하기 좋은 때는 ${josa(good.range, "이에요/예요")}. 그때 하나만 해 본다면, `) : s;
    out = replace(out, /남은 (\d+)년 흐름은 \d+월 \d+일까지 이어지고, 그다음 (\d+)년(은|에는)/, (_, a, b, un) => `사주의 새해는 양력 2월 4일쯤 시작돼요. 그때까지는 ${a}년 흐름이에요. 이어지는 ${b}년${un}`);
    return replace(out, /이번 달 안에 하나만 해본다면 — /, "이번 달 안에 하나만 해 본다면, ");
  };
  // 한 달 남짓 뒤를 '다시 펼쳐 볼 때'로 알려 주지 않는다.
  const revisit = (s: Span[]): Span[] => replace(s, /③ 다시 펼쳐 볼 때 — (.*)$/m, (_, list) => {
    const later = list.replace(/\.$/, "").split(", 그리고 ").filter((x) => !/이 시작되기 전|에 움직이기 전/.test(x) || Date.UTC(+x.slice(0, 4), 1, 4) - Date.UTC(year, month - 1, day) > 45 * 864e5);
    return `③ 다시 펼쳐 볼 때 — ${later.length ? later.join(", 그리고 ") : "다음 생일 무렵"}.`;
  });

  // ── 장마다 ──
  const { unfavorable } = deriveElementGroups(r.dayStem, r.advanced.dayStrength.strength, geuk, r.advanced.dayStrength.score);
  const triple = Object.entries(T.TRIPLES).find(([set]) => [...set].every((b) => Object.values(r.pillarDetails).some((x) => x.branch === b)));
  const sameInOut = r.tenGods.month.branch === r.tenGods.day.branch;

  const paragraph = (s0: Span[], sec: Section): Span[] => {
    let s = change("앱에 맞춘 말", s0, (x) => each(x, T.PLAIN));
    const all = join(s);
    if (sec.no === 1) s = change("앱에 맞춘 말", s, (x) => {
      const q = sentences(x);
      // '원석. 땅속에서 갓 캐낸 … 원석.'처럼 별명을 두 번 말하지 않는다.
      let y = q.length > 1 && /^[가-힣 ]{2,8}\.$/.test(join(q[0])) ? slice(x, join(q[0]).length) : x;
      if (sameInOut) y = replace(y, "정면 돌파보다 우회 전략을 쓰고, 무기가 될 때까지는 속을 잘 드러내지 않아요.", "정면 돌파보다 우회 전략을 써요.");
      return y;
    });
    if (sec.no === 2 && /^적합한 일/.test(all)) s = change("처지에 맞춘 말", s, (x) => {
      if (resting) return [{ t: "지금 해도 즐거울 일", b: true }, { t: ` — ${T.JOY[geuk] ?? T.JOY.기타}` }];
      if (geuk !== "관격") return x;
      if (own) return [{ t: "적합한 일", b: true }, { t: " — 규칙과 기준이 분명한 업종이 잘 맞아요. 관공서·학교·병원처럼 이름 있는 곳과 오래 거래할 때 특히 빛나요." }];
      return core.group === "비겁" ? replace(x, "이름 있는 기관이나 조직에서 일할 때 가장 빛납니다.", "조직 안에서도 내 이름이 걸린 일을 맡을 때 가장 빛나요.") : x;
    });
    if (sec.no === 2 && resting) s = change("처지에 맞춘 말", s, (x) => cut(x, /^그중에서도|직함|조직의 큰돈/));
    if (sec.no === 2 && core.group === "인성") s = change("서로 부딪히는 말", s, (x) => replace(x, "무엇을 맡아도 판을 키워냅니다", "마음먹고 맡은 일은 판을 키워냅니다"));
    if (sec.no === 3 && (own || resting)) s = change("처지에 맞춘 말", s, (x) => replace(x, "조직 안에서 위치가 올라갈수록 재물도 따라옵니다.", own ? "맡은 일의 신용이 쌓일수록 재물도 따라와요." : "맡은 몫을 꾸준히 지킬수록 살림도 든든해져요."));
    if (sec.no === 4) s = change("처지에 맞춘 말", s, (x) => {
      let y = x;
      if (marital === "기혼") y = each(cut(y, /가볍게 사귀는 것을/), T.MARRIED);
      if (/^결혼·배우자/.test(all)) {
        y = each(y, T.SPOUSE);
        if (marital === "이혼·사별") {
          const when = /새 인연이나 관계의 결정이 무르익기 쉬운 해는 (.*?)년입니다/.exec(all)?.[1];
          y = [{ t: "가까운 관계", b: true }, { t: ` — 가까운 사람과는 서로 다른 점을 말로 맞춰 가는 편이 잘 맞아요. 새 인연을 서두를 까닭은 없어요.${when ? ` 마음이 움직인다면 ${when}년이 편한 때예요.` : ""}` }];
        }
      }
      return y;
    });
    if (sec.no === 8 || sec.no === 9 || sec.no === 10 || sec.no === 11) s = change("생활 이야기로 옮긴 말", s, (x) => dates(scenes(x, minor)));
    if (sec.no === 12) s = change("용신의 까닭", s, (x) => {
      const role = roleOf(me, STEM_ELEMENT[r.advanced.yongsin[0]] ?? me);
      const y = T.NEED_WHY[role] ? replace(x, "그 힘을 덜어 흐르게 하는 이 기운이 필요합니다", T.NEED_WHY[role]) : x;
      return replace(y, /한 줄로 묶으면 — .*/, () => `한 줄로 묶으면, ${T.ROAD[geuk] ?? T.ROAD.기타} ${ieyo(T.ALIAS[r.dayStem]) + "."} ${T.STRENGTH[r.advanced.dayStrength.strength]}`);
    });
    if (sec.no === 14) s = change("지금 날짜에 맞춘 말", s, (x) => each(revisit(x), minor ? T.TODO_CHILD : resting ? T.TODO_RESTING : []));
    // 여덟 글자를 다 아는 것처럼 세지 않는다.
    if (unknown) s = change("시각 모름", s, (x) => {
      const y = cut(x, /태어난 시 자리/);
      return replace(replace(y, /사주 여덟 글자 가운데 (.*?) 기운이 \d+개(씩으)?로? 가장 많아요/, (_, e) => `${e} 기운이 많은 편이에요`), /사주 여덟 글자가 (.*?) 기운에 \d+개씩 고르게 나뉘어/, (_, e) => `${e} 기운에 고르게 나뉘어`);
    });
    if (minor) s = change("19세 미만", s, (x) => each(x, T.CHILD));
    return s;
  };

  const section = (sec: Section): Section | null => {
    // 습관: 낱말 카드 대신 오늘 할 일 하나. 음식과 시간은 건강 이야기와 부딪혀 뺀다.
    if (sec.no === 6) {
      const need = STEM_ELEMENT[r.advanced.yongsin[0]] ?? /\((.)\)/.exec(sec.blocks.map((b) => (b.k === "p" ? join(b.s) : "")).join(""))![1];
      return { ...sec, name: "운을 여는 습관", title: "하루에 하나, 작은 습관", blocks: [
        ...sec.blocks.flatMap((b): Block[] => {
          if (b.k === "p") return [{ ...b, s: change("앱에 맞춘 말", b.s, (x) => each(x, T.PLAIN)) }, { k: "p", s: [{ t: "오늘부터 하나만", b: true }, { t: ` — ${T.HABIT[need]}` }] }];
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
    const blocks = sec.blocks.flatMap((b): Block[] => {
      if (b.k === "p") {
        const all = join(b.s);
        if (sec.no === 4 && children === "없음" && /^자녀 — /.test(all)) return drop("처지에 맞춘 말", b), [];
        if (sec.no === 5 && minor && /^(나이대별 흐름|\d+~\d+세)/.test(all)) return drop("19세 미만", b), [];
        const s = paragraph(sec.no === 13 ? change("겁주지 않는 말", b.s, stars) : b.s, sec);
        return s.length ? [{ ...b, s }] : [];
      }
      if (b.k === "list" && unknown) { const items = b.items.filter((t) => !HOUR_WORDS.test(t) || (drop("시각 모름", { k: "list", items: [t] }), false)); return items.length ? [{ ...b, items }] : []; }
      if (b.k === "cards" && sec.no === 2 && retired) return [{ ...b, title: "필요한 기운과 가까운 분야" }];
      if (b.k === "decades") return [{ ...b, items: b.items.filter((d) => {
        const start = parseInt(d.age);
        if (start < 90 || d.now) return true;
        return edits.push({ why: "90세 이후 구간", from: d.head, to: "" }, { why: "90세 이후 구간", from: d.basis, to: "" }, { why: "90세 이후 구간", from: join(d.s), to: "" }), false;
      }).map((d, i) => {
        const child = minor && parseInt(d.age) < 19;
        let s = change("생활 이야기로 옮긴 말", d.s, (x) => each(scenes(child ? cut(x, T.SAL_CAUTION) : x, child), [...(i % 2 ? T.DECADE_B : T.DECADE_A), ...(minor ? T.CHILD : [])]));
        if (d.now) { const [a, b] = d.basis.split(" · ")[0].split(" / "); s = change("생활 이야기로 옮긴 말", s, (x) => replace(x, "지금 걷는 10년이에요.", `지금 걷는 10년이에요. ${together(T.GOD[a], T.GOD[b])}.`)); }
        // 글 없이 '주의'만 남은 칸에는 딱지도 붙이지 않는다.
        return { ...d, s, verdict: join(s) ? d.verdict : "" };
      }) }];
      if (b.k === "years") return [{ ...b, items: b.items.map((y) => {
        const words = resting || (age >= 65 && !own) ? T.TODO_RESTING : minor ? T.TODO_CHILD : [];
        const todo = words.reduce((acc, [from, to]) => acc.split(from).join(to), y.todo);
        if (todo !== y.todo) edits.push({ why: "처지에 맞춘 말", from: y.todo, to: todo });
        return { ...y, todo };
      }) }];
      return [b];
    });
    // 표에 안 보이는 큰 특징은 기질 장에서 한 번 짚는다.
    if (sec.no === 1 && triple && !(unknown && [...triple[0]].includes(r.pillarDetails.hour.branch))) blocks.push(p(`네 자리의 글자 가운데 셋이 한 덩어리로 묶여 있어요. 그래서 ${ELEMENT_NAME[triple[1]]} 기운은 표에 보이는 개수보다 훨씬 크게 움직여요.`));
    if (sec.no === 8 && Math.abs(r.advanced.dayStrength.score - 50) >= 40 && !/^종/.test(geuk)) blocks.unshift(p("한쪽으로 몰린 드문 짜임이라, 아래 좋고 나쁨은 옛 책의 풀이와 반대로 나올 수 있어요. 큰 결정은 여기에만 기대지 마세요."));
    if (sec.no === 11 && sec.blocks.some((b) => b.k === "years" && b.items.some((y) => y.watch.includes("삼재")))) blocks.push(p("삼재는 띠로 세는 민속 풍습이에요. 이 풀이의 좋고 나쁨에는 넣지 않았어요."));
    if (sec.no === 13) return { ...sec, name: "옛 책에 나오는 표시", title: "성향과 조심할 점을 적어 둔 메모", blocks };
    return blocks.length ? { ...sec, title: T.TITLES[sec.title] ?? sec.title, blocks } : null;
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

  const told = parts.map((part, i): Part => {
    let aha = part.aha;
    if (i === 0) aha = minor ? [{ t: T.CORE_CHILD[core.group][core.strength] }] : change("별명마다 다른 장면", aha, (x) => replace(x, core.scene, T.SCENES[core.group + core.strength]?.[r.dayStem] ?? core.scene));
    else if (i === 1 && retired) aha = change("처지에 맞춘 말", aha, () => [{ t: T.AHA_RETIRED[core.group] }]);
    else if (part.title === "때" && !minor) aha = change("생활 이야기로 옮긴 말", aha, peaks);
    if (i === 0 && minor && join(part.aha)) edits.push({ why: "19세 미만", from: join(part.aha), to: join(aha) });
    return { ...part, aha, sections: part.sections.map(section).filter((x): x is Section => !!x) };
  });

  // 마무리는 부록 앞에 따로 세우고, 참고 자료라는 안내는 맨 끝에 둔다.
  const basis = told.at(-1)!, closing = basis.sections.find((x) => x.no === 14)!;
  const isNote = (b: Block) => b.k === "p" && /^이 풀이는 전통 명리 이론에/.test(join(b.s));
  return {
    parts: [
      ...told.slice(0, -1),
      { title: "마무리", aha: [], sections: [{ ...closing, title: "이 사주가 건네는 말", blocks: closing.blocks.filter((b) => !isNote(b)) }] },
      { ...basis, sections: [...basis.sections.filter((x) => x !== closing), { no: 15, name: "읽는 법", title: "이 풀이를 참고하는 법", blocks: closing.blocks.filter(isNote) }] },
    ],
    edits,
  };

}

const TEN_GROUP: Record<string, string> = { 비견: "비겁", 겁재: "비겁", 식신: "식상", 상관: "식상", 편재: "재성", 정재: "재성", 편관: "관성", 정관: "관성", 편인: "인성", 정인: "인성" };
export const ieyo = (word: string) => word + ((word.charCodeAt(word.length - 1) - 0xac00) % 28 ? "이에요" : "예요");
const together = (a: string, b: string) => (a === b ? `안팎으로 ${josa(a, "이/가")} 중심이에요` : `눈에 띄는 일은 ${a}, 속에서 움직이는 일은 ${ieyo(b)}`);

// 다음으로 결정하기 좋은 때. 이어진 달은 하나로 묶어 해마다의 표와 같은 기간을 말한다.
export function decision(r: SajuResult): { now: boolean; range: string; to: string } | null {
  const months = next12Months(r), i = months.findIndex((m) => m.fortune.verdict === "길");
  if (i < 0) return null;
  let j = i;
  while (months[j + 1]?.fortune.verdict === "길") j++;
  const say = (d: string) => { const [, m, x] = d.split("-").map(Number); return `${m}월 ${x}일`; };
  const [from, to] = [months[i].startDate, months[j].endDate], y = (d: string) => d.slice(0, 4);
  const until = (y(from) === y(to) ? "" : `${y(to)}년 `) + say(to);
  return { now: i === 0, range: `${y(from)}년 ${say(from)}~${until}`, to: until };
}
