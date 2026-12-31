import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateSaju } from "../../../warmsaju/src/calculate.ts";
import { splitBranchClashes } from "../../../warmsaju/src/hap.ts";
import { NAME } from "../src/app.ts";
import type { Block, Span } from "../src/report.ts";
import { STEM_ELEMENT } from "../src/policy.ts";
import { AFTER, KEEP, KEEP_CHILD } from "../src/story-text.ts";
import { tone } from "../src/tone.ts";
import { build, toView, type View, type ViewBlock } from "../src/view.ts";
import { NOW, people } from "./people.ts";

const join = (s: Span[]) => s.map((x) => x.t).join("");
const letters = (s: string) => s.replace(/[^가-힣一-龥0-9A-Za-z①-⑳]/g, "");
const day = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d, 3);
// 11~1월은 문구가 다른 '연말 분기'라 평소 날짜를 함께 돌린다.
const DATES = [NOW, day(2027, 2, 3), day(2027, 2, 4), day(2027, 5, 20), day(2026, 10, 31), day(2026, 11, 1)];
// 절반은 이름을 넣는다. 이름이 있으면 엔진이 '당신' 대신 'OO님'으로 써서 문장이 달라진다.
const sample = (n: number, seed: number) => people(n, seed).map(({ name, ...p }, i) => ({ ...p, ...((i >> 3) % 2 ? { name: NAME } : {}) }) as Parameters<typeof toView>[0]);
const RUNS = DATES.flatMap((ms, i) => sample(120, 100 + i).map((p) => ({ p, now: new Date(ms), ...toView(p, new Date(ms)) })));
const timing = (v: View) => v.parts.find((p) => p.title === "시기와 흐름")!;
const say = (p: object, now: Date) => `${JSON.stringify(p)} ${now.toISOString()}`;

const viewText = (b: ViewBlock): string => {
  switch (b.k) {
    case "p": return b.h + join(b.s);
    case "cards": return b.title + b.items.map((c) => c.k + c.v).join("");
    case "decades": return b.items.map((d) => d.head + d.ganzhi + d.verdict + d.basis + join(d.s)).join("");
    case "years": return b.title + b.note + b.items.map((y) => `${y.year}${y.topic}할일${y.todo}${y.when ? `결정하기좋은때${y.when}` : ""}${y.watch}${y.basis}`).join("");
    case "months": return b.title + b.items.map((m) => m.range + m.say + m.ganzhi + m.tenGod + m.stage).join("");
  }
};
const allText = (v: View) => letters(v.parts.map((p) => p.title + join(p.aha) + p.sections.map((s) => s.name + s.title + s.blocks.map(viewText).join("")).join("")).join("") + v.checks.map((c) => c.text).join(""));

const sourceTexts = (b: Block): string[] => {
  switch (b.k) {
    case "p": return join(b.s).split("\n");
    case "list": return b.items;
    case "cards": return b.items.flatMap((c) => [c.k, c.v]);
    // 근거 줄은 '편재 · 양'을 '돈과 활동의 기운(편재) · 자라기 시작하는 때(양)'으로 풀어 적는다.
    case "decades": return b.items.flatMap((d) => [...d.head.split(/ · |, /), ...d.basis.split(/ · | \/ /), join(d.s)]);
    case "years": return b.items.flatMap((y) => [y.topic, y.todo.replace("할 일 — ", ""), y.watch.replace("살필 것 — ", ""), ...y.basis.split(/ · |\//).slice(0, -1)]);
    case "months": return b.items.flatMap((m) => [m.ganzhi, m.tenGod, m.stage]);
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
    for (const w of why) assert(["90세 이후 주의 구간", "90세 이후 구간", "85세 이후 건강 구간", "건강 조언과 부딪히는 권유", "부록에 있는 말", ...(p.situation ? ["처지에 맞춘 말"] : [])].includes(w), `${say(p, now)} ${w}`);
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
  assert(at({ year: 1990, month: 5, day: 6, hour: 11, minute: 35 }).some((c) => c.title === "태어난 시각이 두 시의 경계에 있어요"));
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
    assert(blocks.some((b) => (b.k === "p" && /숨통이 트여요\. 미뤄도 되는 일은/.test(join(b.s))) || (b.k === "decades" && b.items.some((d) => /숨통이 트여요\. 미뤄도 되는 일은/.test(join(d.s))))), say(p, now));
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

// ── 2026-12-30 레드팀 P0 ──
const bodyText = (v: View) => v.parts.map((x) => [join(x.aha), ...x.sections.flatMap((s) => s.blocks).map(viewText)].join("\n")).join("\n");

test("새 이야기가 앞 소제목에 딸려 읽히지 않는다", () => {
  const heads: [RegExp, string][] = [[/가장 빛나는 환경은/, "힘이 나는 곳"], [/(기운이 \d+개(씩으)?로? 가장 많아요|기운이 많은 편이에요|기운에 (\d+개씩 )?고르게 나뉘어)/, "다섯 기운으로 보면"], [/진단이 아니/, "꼭 알아 두세요"], [/^사주의 .*'비어 있는 자리'에 걸려/, "비어 있는 자리"]];
  const seen = heads.map(() => 0);
  for (const { p, now, view } of RUNS) for (const s of view.parts.flatMap((x) => x.sections)) {
    let h = "";
    for (const b of s.blocks) if (b.k === "p") {
      if (b.h) h = b.h;
      heads.forEach(([re, head], i) => { if (re.test(join(b.s))) { seen[i]++; assert.equal(h, head, `${say(p, now)}\n${join(b.s)}`); } });
    }
  }
  // 돈 장에 남긴 빈자리 이야기는 달 자리가 정말 빈 사람(백에 하나)에게만 나온다.
  assert(seen.every((n, i) => n > (i === 3 ? 0 : 50)), String(seen));
});

test("이름을 넣어도 되풀이 문장이 남지 않는다", () => {
  assert(RUNS.some(({ p }) => p.name) && RUNS.some(({ p }) => !p.name));
  for (const { p, now, view } of RUNS) {
    const bad = /.{0,40}(의 재물 패턴|에게 더 잘 맞는 재물 전략).{0,10}/.exec(bodyText(view));
    assert(!bad, `${say(p, now)}\n${bad?.[0]}`);
  }
});

test("다듬지 않은 메모와 어긋난 '이에요'가 없다", () => {
  for (const { p, now, view } of RUNS) {
    const text = bodyText(view);
    const memo = /.{0,30}(비어 인연이 옅|자수성가 경향|영역의 공허|자립이 중요\.).{0,10}/.exec(text);
    assert(!memo, `${say(p, now)}\n${memo?.[0]}`);
    for (const m of text.matchAll(/.{0,20}([가-힣])이에요/g)) assert((m[1].charCodeAt(0) - 0xac00) % 28, `${say(p, now)}\n${m[0]}`);
  }
});

test("'변화가 잦은 짜임'은 충이 둘 이상일 때만 말하고, 아니면 걸린 글자를 댄다", () => {
  const KO = Object.fromEntries([..."甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥"].map((c, i) => [c, "갑을병정무기경신임계자축인묘진사오미신유술해"[i]]));
  const AT = { "태어난 해": "year", "태어난 달": "month", "태어난 날": "day", "태어난 시": "hour" } as const;
  let many = 0, named = 0;
  for (const { p, now, view, base: { r } } of RUNS) if (!view.minor) {
    const text = bodyText(view), d = r.pillarDetails;
    const n = r.stemRelations.filter((x) => x.type === "충").length + splitBranchClashes({ year: d.year.branch, month: d.month.branch, day: d.day.branch, hour: d.hour.branch }).open.length;
    // 시각을 모르면 시각에 따라 달라지는 문단은 비우므로, 있을 때만 맞는지 본다.
    const said = text.includes("변화가 잦은 짜임");
    if (said || p.hour !== undefined) assert.equal(said, n >= 2, `${say(p, now)} 충 ${n}`);
    if (n >= 2) many++;
    for (const m of text.matchAll(/(태어난 [해달날시])의 ([가-힣])\((.)\)[과와] (태어난 [해달날시])의 ([가-힣])\((.)\)/g)) {
      named++;
      for (const [at, ko, hanja] of [m.slice(1, 4), m.slice(4, 7)]) {
        const pillar = d[AT[at as keyof typeof AT]];
        assert([pillar.stem, pillar.branch].includes(hanja) && KO[hanja] === ko, `${say(p, now)} ${m[0]}`);
        assert(p.hour !== undefined || at !== "태어난 시", `${say(p, now)} ${m[0]}`);
      }
    }
  }
  assert(many > 50 && named > 100, `${many} ${named}`);
});

test("지난 기한을 주지 않고, 미루라는 말에는 날짜가 정해진 일의 예외를 붙인다", () => {
  const seen = [0, 0, 0];
  for (const { p, now, view } of RUNS) {
    const text = bodyText(view);
    for (const [m, age] of text.matchAll(/(\d+)세(?:가 되기)? 전에/g)) { seen[0]++; assert(Number(age) > view.age, `${say(p, now)} 만 ${view.age}세 '${m}'`); }
    for (const [m] of text.matchAll(/(?:\d세까지는 건강과 관계를 지키는|큰돈이 드는 일은 조건을 한 번 더 확인하고)[^.]*\.[^.]*\./g)) if (!view.minor) { seen[1]++; assert(/날짜가 정해진 일은/.test(m), `${say(p, now)}\n${m}`); }
    for (const [m] of text.matchAll(/숨통이 트여요\.[^.]*\./g)) { seen[2]++; assert(/기한이 있는 일은 제때/.test(m), `${say(p, now)}\n${m}`); }
    for (const [m] of text.matchAll(/[^.]*부업[^.]*\./g)) assert(/규정/.test(m), `${say(p, now)}\n${m}`);
  }
  assert(seen.every((n) => n > 30), String(seen));
});

test("스무 살이 넘은 학생을 청소년으로 대하지 않는다", () => {
  let seen = 0;
  for (const { p, now, view } of RUNS) if (view.age >= 20 && p.situation?.work === "학생") {
    seen++;
    const bad = /.{0,30}(용돈|반장|선생님|부모님과 상의|(?<![가-힣])이 아이|공부의 리듬).{0,20}/.exec(bodyText(view));
    assert(!bad, `${say(p, now)}\n${bad?.[0]}`);
  }
  assert(seen > 20, String(seen));
});

const cells = (v: View) => timing(v).sections.flatMap((s) => s.blocks).flatMap((b) => (b.k === "decades" ? b.items : []));

test("부모와 자녀를 글자 수로 단정하지 않고, 자녀가 없으면 자녀 이야기를 하지 않는다", () => {
  let grown = 0, child = 0, none = 0;
  for (const { p, now, view } of RUNS) {
    const all = JSON.stringify(view);
    assert(!/부모를 뜻하는 글자가 없|손길을 뜻하는 글자는 없|기대어 크기보다|자녀운은|인연의 때를 기다리/.test(all), say(p, now));
    if (all.includes("도움을 기다리기보다 먼저 해 보는 힘")) { grown++; assert(!view.minor, say(p, now)); }
    if (all.includes("혼자 해 보려는 마음이 이른 아이예요")) { child++; assert(view.minor, say(p, now)); }
    if (!view.minor && p.situation?.children === "없음") { none++; assert(!/자녀/.test(all), `${say(p, now)}\n${/.{0,60}자녀.{0,60}/.exec(all)?.[0]}`); }
  }
  assert(grown > 20 && child > 5 && none > 50, `${grown} ${child} ${none}`);
});

test("'조심'인 10년마다 지킬 것과 얻는 것을 짝지어 말한다", () => {
  const gains = Object.values(KEEP).flat(), childGains = Object.values(KEEP_CHILD);
  let ahead = 0, here = 0, long = 0;
  for (const { p, now, view } of RUNS) {
    const all = cells(view), at = all.findIndex((d) => d.now), used: string[] = [];
    all.forEach((d, i) => {
      if (d.verdict !== "조심" || i < at) return;
      const young = view.minor && parseInt(d.head) < 19, text = d.now ? bodyText(view) : join(d.s);
      const found = (young ? childGains : gains).filter((g) => text.includes(tone(g)));
      assert(found.length, `${say(p, now)}\n${d.head}: ${join(d.s)}`);
      if (d.now) here++; else { ahead++; used.push(found[0]); }
    });
    assert(new Set(used).size >= Math.min(used.length, 2), `${say(p, now)}\n같은 말만 되풀이한다: ${used[0]}`);
    const text = JSON.stringify(view);
    assert(!text.includes("당분간은") && !text.includes("숨 고르기 좋은 때"), say(p, now));
    if (text.includes("못 간다는 뜻이 아니라")) long++;
  }
  assert(ahead > 200 && here > 100 && long > 5, `${ahead} ${here} ${long}`);
});

test("마무리의 올해 줄은 삼가라는 말로 끝나지 않는다", () => {
  let seen = 0;
  for (const { p, now, view } of RUNS) if (!view.minor) {
    const line = view.parts.flatMap((x) => x.sections).flatMap((s) => s.blocks).map((b) => (b.k === "p" ? join(b.s) : "")).find((t) => t.startsWith("③"))!;
    const row = timing(view).sections.flatMap((s) => s.blocks).flatMap((b) => (b.k === "years" ? b.items : []))[0];
    if (row.verdict === "조심" || row.verdict === "살핌") { seen++; assert(Object.values(AFTER).some((t) => line.endsWith(tone(t))), `${say(p, now)}\n${line}`); }
    assert.equal(line.includes("태어난 시각을 알면"), !row.verdict, `${say(p, now)}\n${line}`);
  }
  assert(seen > 50, `${seen}`);
});

test("아이의 풀이에 거친 말과 어른의 상담 말투가 없다", () => {
  const bad = /썩듯|도망가지|폭발|갉아먹|꺼지는 느낌|한계에 다다|긴장돼|억울한|압도감|버거워하는 거죠|자기 비판|안주해|배신|퍼포먼스|에너지 관리|감정 경계|경계를 설정|패턴|정산하지|저 아이[이은]/;
  const seen = new Set<string>();
  for (const { p, now, view } of RUNS) if (view.minor) {
    seen.add(view.alias);
    const all = view.parts.map((x) => join(x.aha) + x.preview + x.sections.map((s) => s.title + "\n" + s.blocks.map(viewText).join("\n")).join("\n")).join("\n");
    assert(!bad.test(all), `${say(p, now)}\n${new RegExp(`.{0,40}(${bad.source}).{0,40}`).exec(all)?.[0]}`);
  }
  assert.equal(seen.size, 10);
});

test("부록의 표시는 저마다 이름을 단다", () => {
  const signs: Record<string, RegExp> = { 역마살: /집에 못 붙어 있는 팔자/, 화개살: /예술적 감각, 철학적 사유/, 천을귀인: /뜻밖의 도움을 받는 별/ };
  const seen: Record<string, number> = { 역마살: 0, 화개살: 0, 천을귀인: 0 };
  for (const { p, now, view } of RUNS) for (const s of view.parts.flatMap((x) => x.sections)) if (s.name === "옛 책에 나오는 표시") for (const b of s.blocks) if (b.k === "p") {
    for (const [name, about] of Object.entries(signs)) if (about.test(join(b.s))) { seen[name]++; assert.equal(b.h.split(" · ")[0], name, `${say(p, now)}\n${join(b.s)}`); assert(!join(b.s).startsWith(name + "(") && !join(b.s).startsWith(name + "이 "), join(b.s)); }
  }
  assert(Object.values(seen).every((n) => n > 20), JSON.stringify(seen));
});

test("1월 31일부터 입춘 전날까지 요약과 해 표가 같은 해, 같은 판정을 말한다", () => {
  for (const p of sample(40, 731)) {
    const at = (m: number, d: number) => {
      const v = toView(p, new Date(day(2027, m, d))).view;
      const years = timing(v).sections.flatMap((s) => s.blocks).find((b) => b.k === "years") as Extract<ViewBlock, { k: "years" }>;
      return { year: years.items[0].year, now: JSON.stringify(v).match(/(\d{4}년은|올해는) [^"]*흐름/)?.[0] };
    };
    const jan = at(1, 31);
    assert.match(jan.year, /^2027년/);
    for (const d of [1, 2, 3]) assert.deepEqual(at(2, d), jan, say(p, new Date(day(2027, 2, d))));
    assert.match(at(2, 4).year, /^2027년/);
  }
});
