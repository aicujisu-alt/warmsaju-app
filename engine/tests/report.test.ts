import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import { calculateSaju } from "../../../warmsaju/src/calculate.ts";
import { els, find, has, parseBody, rawText, type El } from "../src/dom.ts";
import { seoulOffsetSeconds } from "../src/intl.ts";
import { NAME, report as appReport } from "../src/app.ts";
import { toReport, type Block, type Span } from "../src/report.ts";
import { appText, WORDING } from "../src/wording.ts";
import { NOW, people } from "./people.ts";

const PEOPLE = people(500).map((p) => { const r = calculateSaju({ ...p, name: p.name && NAME, now: new Date(NOW) }); return { p, r, html: r.toHTML(), report: toReport(r) }; });
const letters = (s: string) => s.replace(/[^가-힣ㄱ-ㅎ一-龥0-9A-Za-z①-⑳]/g, "");
const join = (s: Span[]) => s.map((x) => x.t).join("");

function blockText(b: Block): string {
  switch (b.k) {
    case "p": return join(b.s);
    case "cards": return b.title + b.items.map((c) => c.k + c.v).join("");
    case "list": return b.items.join("");
    case "decades": return b.items.map((d) => d.age + d.head + d.ganzhi + d.verdict + d.basis + join(d.s)).join("");
    case "years": return b.title + b.items.map((y) => y.year + y.name + y.topic + y.todo + y.watch + y.basis).join("");
    case "months": return b.title + b.head.join("") + b.items.map((m) => m.month + m.range + m.ganzhi + m.tenGod + m.stage + m.verdict).join("");
  }
}

test("14장의 글자가 하나도 빠지거나 뒤바뀌지 않는다", () => {
  for (const { p, html, report } of PEOPLE) {
    const container = els(parseBody(html))[0];
    const want: string[] = [];
    let on = false;
    for (const n of els(container)) {
      if (has(n, "chapter-mark")) { on = true; want.push(rawText(find(n, "cm-title")!)); continue; }
      if (has(n, "closing")) break;
      if (!on || has(n, "wave")) continue;
      const skip = (e: El): string => (has(e, "ask-two") || has(e, "section-icon") ? "" : e.kids.map((k) => (typeof k === "string" ? k : k.tag === "br" ? "\n" : skip(k))).join(""));
      want.push(skip(n));
    }
    const got = report.parts.map((part) => part.title + join(part.aha) + part.sections.map((s) => String(s.no).padStart(2, "0") + s.name + s.title + s.blocks.map(blockText).join("")).join("")).join("");
    assert.equal(letters(got), letters(appText(want.join(""))), JSON.stringify(p));
  }
});

test("머리 부분도 HTML과 같은 말을 한다", () => {
  for (const { p, r, html, report } of PEOPLE) {
    const all = letters(appText(rawText(parseBody(html))));
    for (const s of [report.heroTitle + report.heroLine, join(report.meNote), report.closing, ...report.glance.map((g) => g.k + g.v), ...report.verify.map((v) => v.k + v.v), ...report.terms.map((v) => v.k + v.v), ...report.past.map((q) => q.year + q.q + q.why)])
      assert(all.includes(letters(s)), `${JSON.stringify(p)}\n${s}`);
    assert.equal(report.pillars.map((x) => x.stem + x.branch).join(""), ["hour", "day", "month", "year"].map((k) => r.pillars[k as "hour"]).join(""));
    assert.equal(report.parts.length, 7);
    assert.deepEqual(report.parts.flatMap((x) => x.sections.map((s) => s.no)), Array.from({ length: 14 }, (_, i) => i + 1));
  }
});

test("문구 교체표에 쓰이지 않는 항목이 없다", () => {
  const all = PEOPLE.map((x) => rawText(parseBody(x.html))).join("\n");
  for (const [from] of WORDING) assert(all.includes(from), `엔진에서 사라진 문구: ${from}`);
});

test("한국 시간대 대체물이 Node의 Intl과 같다", () => {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  for (let ms = Date.UTC(1900, 0, 1); ms < Date.UTC(2100, 0, 1); ms += 5 * 3600_000 * 7 + 61_000) {
    const v = Object.fromEntries(f.formatToParts(ms).map((p) => [p.type, +p.value]));
    assert.equal(seoulOffsetSeconds(ms), (Date.UTC(v.year, v.month - 1, v.day, v.hour, v.minute, v.second) - ms) / 1000, new Date(ms).toISOString());
  }
});

test("묶음 파일은 Intl 없는 환경에서도 같은 결과를 낸다", () => {
  const context = vm.createContext({});
  vm.runInContext("delete globalThis.Intl", context);
  vm.runInContext(readFileSync(new URL("../../app/src/main/assets/engine.js", import.meta.url), "utf8"), context);
  for (const { p } of PEOPLE) {
    context.a = JSON.stringify(p);
    assert.equal(vm.runInContext(`SajuApp.report(a, ${NOW})`, context), appReport(JSON.stringify(p), NOW));
  }
  assert.deepEqual(JSON.parse(vm.runInContext("SajuApp.lunarYear(1987)", context)).leapMonth, 6);
});

// QuickJS는 괄호를 미리 훑을 때 `${` 바로 뒤의 '/'를 나눗셈으로 읽어, 정규식에 '③' 같은 글자가 있으면 풀이를 하나도 만들지 못한다. Node는 읽으니 여기서 막는다.
test("묶음 파일에 앱 안의 엔진이 못 읽는 꼴이 없다", () => {
  const bad = /.{0,40}\$\{\s*\/(?![/*]).{0,40}/.exec(readFileSync(new URL("../../app/src/main/assets/engine.js", import.meta.url), "utf8"));
  assert(!bad, bad?.[0]);
});

test("어떤 이름이든 그대로 나온다", () => {
  for (const name of ["박<b>&'\"", "O'Neil \\ $& $1", "남궁 민수"]) {
    const { name: _, ...rest } = people(1)[0];
    const parsed = JSON.parse(appReport(JSON.stringify({ ...rest, name }), NOW));
    assert(JSON.stringify(parsed.parts).includes(JSON.stringify(`${name}님`).slice(1, -1)), name);
    assert(!JSON.stringify(parsed).includes(NAME));
  }
});
