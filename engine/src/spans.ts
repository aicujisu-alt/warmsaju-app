import type { Span } from "./report.ts";

export const join = (s: Span[]) => s.map((x) => x.t).join("");

// 모양이 같은 이웃 조각을 합친다.
export const tidy = (s: Span[]) => s.reduce<Span[]>((out, x) => {
  const last = out[out.length - 1];
  if (last && !!last.b === !!x.b) last.t += x.t;
  else if (x.t) out.push({ ...x });
  return out;
}, []);

// [from, to) 구간만 잘라 낸다. 굵은 글씨는 그대로 따라온다.
export function slice(s: Span[], from: number, to = Infinity): Span[] {
  const out: Span[] = [];
  let at = 0;
  for (const x of s) {
    const t = x.t.slice(Math.max(0, from - at), Math.max(0, to - at));
    if (t) out.push({ ...x, t });
    at += x.t.length;
  }
  if (out.length) {
    out[0].t = out[0].t.trimStart();
    out[out.length - 1].t = out[out.length - 1].t.trimEnd();
  }
  return out.filter((x) => x.t);
}

// 문장 경계(마침표 뒤 빈칸, 줄바꿈)로 나눈 [시작, 끝) 목록.
export function sentenceRanges(text: string): [number, number][] {
  const out: [number, number][] = [];
  let from = 0;
  for (const m of text.matchAll(/(?<=[.!?]['"”’)]?)\s+|\n/g)) {
    if (m.index > from) out.push([from, m.index]);
    from = m.index + m[0].length;
  }
  if (from < text.length) out.push([from, text.length]);
  return out;
}
export const lines = (s: Span[]): Span[][] => {
  const text = join(s);
  let from = 0;
  return text.split("\n").map((l) => { const x = slice(s, from, from + l.length); from += l.length + 1; return x; }).filter((l) => l.length);
};
export const sentences = (s: Span[]) => sentenceRanges(join(s)).map(([a, b]) => slice(s, a, b));

export const replace = (s: Span[], from: string | RegExp, to: string | ((...m: string[]) => string)): Span[] =>
  s.map((x) => ({ ...x, t: typeof from === "string" ? x.t.split(from).join(to as string) : x.t.replace(from, to as string) }));
