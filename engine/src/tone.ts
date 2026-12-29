// 합쇼체('-습니다')와 해요체가 섞인 본문을 해요체로 맞춘다. 뜻은 건드리지 않는다.
import type { Span } from "./report.ts";

const code = (c: string) => c.charCodeAt(0) - 0xac00;
const jong = (c: string) => (code(c) >= 0 && code(c) < 11172 ? code(c) % 28 : 0);
const syllable = (cho: number, jung: number, end = 0) => String.fromCharCode(0xac00 + (cho * 21 + jung) * 28 + end);
const ㅂ = 17;

// '-이다'가 아니라 '이'로 끝나는 움직씨
const I_VERB = /(보|쓰|모|쌓|줄|출렁|움직|높|붙|숙|들|섞|놓|먹|속|기울|망설|반짝)입$/;
// 규칙으로 풀리지 않는 말
const SPECIAL: [RegExp, string][] = [
  [/아닙$/, "아니에"], [/(사는|온|하는|한|된|인|는|은) 겁$/, "$1 거예"], [/겁$/, "걸어"],
  [/([을를]) 삽$/, "$1 사"], [/삽$/, "살아"], [/압$/, "알아"], [/만듭$/, "만들어"], [/(^| )듭$/, "$1들어"], [/엽$/, "열어"], [/풉$/, "풀어"], [/놉$/, "놀아"], [/서툽$/, "서툴러"],
  [/따릅$/, "따라"], [/치릅$/, "치러"], [/흐릅$/, "흘러"], [/부릅$/, "불러"], [/오릅$/, "올라"], [/다릅$/, "달라"], [/빠릅$/, "빨라"], [/모릅$/, "몰라"], [/고릅$/, "골라"], [/이릅$/, "일러"],
  [/합$/, "해"], [/됩$/, "돼"], [/([았었겠])습$/, "$1어"],
  [/돕습$/, "도와"], [/듣습$/, "들어"], [/걷습$/, "걸어"], [/낫습$/, "나아"], [/짓습$/, "지어"], [/잇습$/, "이어"], [/그렇습$/, "그래"],
];
const ㅂ_IRREGULAR = /(쉽|어렵|뜨겁|차갑|무겁|가볍|부드럽|스럽|롭|답|덥|춥|맵|밉|눕|굽|깁|즐겁|두껍|가깝|아깝|고맙|반갑|새롭|날카롭|버겁|싱겁|어둡|귀엽|더럽)습$/;

// word는 '니다' 앞의 말. 앞 낱말까지 함께 받는다.
function stem(word: string): string {
  for (const [from, to] of SPECIAL) if (from.test(word)) return word.replace(from, to);
  const last = word.at(-1)!, head = word.slice(0, -1);
  if (last === "습") {
    const c = head.at(-1)!;
    if (ㅂ_IRREGULAR.test(word)) return head.slice(0, -1) + String.fromCharCode(c.charCodeAt(0) - ㅂ) + "워";
    const vowel = Math.floor((code(c) % 588) / 28);
    if (jong(c) === 20) return head + "어"; // 있어요, 태어났어요
    return head + (vowel === 0 || vowel === 2 || vowel === 8 ? "아" : "어"); // ㅏ ㅑ ㅗ
  }
  if (last === "입" && !I_VERB.test(word)) return head + (head && jong(head.at(-1)!) ? "이에" : "예");
  const n = code(last) - ㅂ, cho = Math.floor(n / 588), vowel = Math.floor((n % 588) / 28);
  // ㅗ→ㅘ, ㅜ→ㅝ, ㅡ→ㅓ, ㅣ→ㅕ. 'ㅏ ㅐ ㅓ ㅔ ㅕ'는 그대로, ㅟ는 '어'를 붙인다.
  const to = ({ 8: 9, 13: 14, 18: 4, 20: 6 } as Record<number, number>)[vowel] ?? vowel;
  return head + syllable(cho, to) + (vowel === 16 ? "어" : "");
}

export function tone(text: string, before = ""): string {
  const full = before + text;
  const out = full
    .replace(/((?:[가-힣]+ )?[가-힣)]*)니다(?![가-힣])/g, (_, w: string) => {
      if (w.endsWith(")입") || w === "입") return `${w.slice(0, -1)}이에요`;
      return stem(w) + "요";
    })
    // '…쌓이기 쉬운 흐름.'처럼 이름씨로 끊은 문장
    .replace(/(무렵|시절|구간|흐름|유년기)\.(?=\s|$)/g, (_, w: string) => w + (w === "유년기" ? "예요." : "이에요."));
  return out.slice(before.length);
}

// 굵은 글씨 바로 뒤에서 '입니다'가 시작하면 앞 글자의 받침을 본다.
export const toneSpans = (s: Span[]): Span[] => s.map((x, i) => ({ ...x, t: tone(x.t, i && /^입니다/.test(x.t) ? s[i - 1].t.slice(-1) : "") }));

// 화면 데이터 안의 모든 글에 쓴다.
export function toneAll<T>(x: T): T {
  if (typeof x === "string") return tone(x) as T;
  if (Array.isArray(x)) return (x.length && typeof x[0]?.t === "string" ? toneSpans(x) : x.map(toneAll)) as T;
  if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, toneAll(v)])) as T;
  return x;
}
