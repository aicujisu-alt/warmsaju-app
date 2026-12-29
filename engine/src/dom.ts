// 엔진이 만든 HTML만 읽는 작은 파서. 태그·클래스·글자만 남긴다.
export type El = { tag: string; cls: string[]; kids: Node[] };
export type Node = El | string;

const VOID = new Set(["br", "meta", "link", "img", "hr", "input"]);
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: "\u00a0" };

const decode = (s: string) =>
  s.replace(/&(#?\w+);/g, (all, name: string) => {
    if (ENTITIES[name] === undefined) throw new Error(`모르는 HTML 문자 ${all}`);
    return ENTITIES[name];
  });

export function parseBody(html: string): El {
  const src = html.slice(html.indexOf("<body>") + 6, html.lastIndexOf("</body>")).replace(/<!--[\s\S]*?-->/g, "");
  const root: El = { tag: "body", cls: [], kids: [] };
  const stack = [root];
  for (const [, tagPart, text] of src.matchAll(/<([^>]+)>|([^<]+)/g)) {
    const top = stack[stack.length - 1];
    if (text !== undefined) {
      top.kids.push(decode(text));
    } else if (tagPart[0] === "/") {
      const tag = tagPart.slice(1).trim();
      if (top.tag !== tag) throw new Error(`닫는 태그가 어긋남: <${top.tag}> … </${tag}>`);
      stack.pop();
    } else {
      const tag = /^[a-z0-9]+/.exec(tagPart)![0];
      const cls = /\bclass="([^"]*)"/.exec(tagPart)?.[1].split(/\s+/).filter(Boolean) ?? [];
      const el: El = { tag, cls, kids: [] };
      top.kids.push(el);
      if (!VOID.has(tag)) stack.push(el);
    }
  }
  if (stack.length !== 1) throw new Error(`닫히지 않은 태그 <${stack[stack.length - 1].tag}>`);
  return root;
}

export const isEl = (n: Node): n is El => typeof n !== "string";
export const els = (n: El): El[] => n.kids.filter(isEl);
export const has = (n: El, cls: string) => n.cls.includes(cls);

export function find(n: El, cls: string): El | undefined {
  for (const k of els(n)) {
    if (has(k, cls)) return k;
    const inner = find(k, cls);
    if (inner) return inner;
  }
  return undefined;
}

export function rawText(n: Node): string {
  if (!isEl(n)) return n;
  return n.tag === "br" ? "\n" : n.kids.map(rawText).join("");
}

// 화면에 보이는 글자: HTML처럼 빈칸을 하나로 줄이되 <br>은 줄바꿈으로 남긴다.
export function text(n: Node): string {
  const s = isEl(n) ? n.kids.map((k) => (isEl(k) && k.tag === "br" ? "\u0001" : isEl(k) ? rawText(k) : k)).join("") : n;
  return s.replace(/[ \t\r\n]+/g, " ").replace(/ ?\u0001 ?/g, "\n").trim();
}
