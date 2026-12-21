/**
 * 글자 인식 결과를 요리 글에 맞게 다듬는다(순수 함수 · 기기 안).
 * - 요리 낱말 사전과 한 글자만 다른 낱말은 사전 낱말로 고친다(고충가루 → 고춧가루)
 * - 재료 줄 끝의 '1009' 처럼 g 가 9 로 읽힌 분량을 고친다(100g)
 * - 한글 줄에 섞인 짧은 영문 대문자 잡음(FELL 등)을 지운다
 * 고친 곳 수를 함께 돌려줘서 화면에 '고친 곳이 있어요'라고 알릴 수 있게 한다.
 */

const WORDS = [
  // 양념 · 조미료
  "고춧가루", "고추장", "된장", "쌈장", "간장", "진간장", "국간장", "양조간장", "참기름", "들기름", "식용유", "올리브유",
  "설탕", "황설탕", "소금", "꽃소금", "굵은소금", "후춧가루", "후추", "식초", "올리고당", "물엿", "꿀", "맛술", "미림", "청주",
  "멸치액젓", "까나리액젓", "액젓", "새우젓", "굴소스", "케첩", "마요네즈", "다진마늘", "다진 마늘", "다진생강", "참깨", "통깨", "깨소금",
  "전분", "감자전분", "밀가루", "부침가루", "튀김가루", "빵가루", "카레가루", "버터", "치즈", "우유", "생크림",
  // 재료
  "돼지고기", "소고기", "닭고기", "닭가슴살", "삼겹살", "목살", "베이컨", "햄", "소시지", "스팸", "참치", "어묵", "두부", "달걀", "계란",
  "김치", "배추", "양배추", "양파", "대파", "쪽파", "마늘", "생강", "고추", "청양고추", "홍고추", "파프리카", "피망", "당근", "감자",
  "고구마", "애호박", "호박", "가지", "오이", "무", "콩나물", "숙주", "시금치", "버섯", "표고버섯", "느타리버섯", "팽이버섯", "새송이버섯",
  "깻잎", "상추", "부추", "미나리", "토마토", "밥", "찬밥", "떡", "떡국떡", "떡볶이떡", "국수", "소면", "당면", "라면", "우동면",
  "멸치", "다시마", "오징어", "새우", "조개", "바지락", "홍합", "고등어", "연어", "김", "미역",
  // 분량 · 조리
  "큰술", "작은술", "숟가락", "티스푼", "컵", "종이컵", "공기", "꼬집", "한줌", "약간", "적당량", "그램", "밀리리터",
  "재료", "양념", "만드는 법", "만드는법", "센불", "중불", "약불", "중약불", "볶는다", "끓인다", "넣는다", "섞는다", "두른다", "썬다", "다진다",
];

const HANGUL = /[\uac00-\ud7a3]/;

/** 한글 음절 단위 편집 거리(작은 낱말용) */
function distance(a: string, b: string): number {
  const x = [...a], y = [...b];
  const row = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= y.length; j++) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (x[i - 1] === y[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[y.length];
}

const DICT = [...new Set(WORDS.map((w) => w.replace(/\s/g, "")))];
const BY_LEN = new Map<number, string[]>();
for (const w of DICT) BY_LEN.set([...w].length, [...(BY_LEN.get([...w].length) ?? []), w]);

/** 낱말 앞부분(조사 앞)에서 사전 낱말과 한 글자만 다르면 고친다. 3글자 이상 낱말만(짧은 낱말은 잘못 고치기 쉽다) */
function fixWord(token: string): string {
  const m = token.match(/^([\uac00-\ud7a3]+)(.*)$/);
  if (!m) return token;
  const [, head, tail] = m;
  const chars = [...head];
  // 앞부분이 이미 사전 낱말이면(돼지고기를 · 김치를) 그대로 둔다
  for (let len = chars.length; len >= 2; len--) if (DICT.includes(chars.slice(0, len).join(""))) return token;
  // 조사가 붙은 경우(고충가루를 · 고축가루,)도 본다: 앞에서부터 사전 길이만큼 잘라 비교
  for (let len = Math.min([...head].length, 6); len >= 3; len--) {
    const part = [...head].slice(0, len).join("");
    const rest = [...head].slice(len).join("");
    const hits = (BY_LEN.get(len) ?? []).filter((w) => distance(part, w) === 1);
    if (hits.length === 1) return hits[0] + rest + tail;
  }
  return token;
}

/** 재료 줄 끝 분량: 숫자 뒤 g 가 9 로 읽힌 경우(1009 → 100g, 2509 → 250g). '1009' 처럼 끝이 09 · 59 · 00 9 꼴만 */
function fixGram(line: string): string {
  return line.replace(/(^|\s)(\d{1,3}0|\d{1,2}5)9(\s*)$/, (_, sp, num, end) => `${sp}${num}g${end}`);
}

export function fixCookingText(text: string): { text: string; fixes: number } {
  let fixes = 0;
  const out = text.split("\n").map((raw) => {
    let line = raw;
    if (HANGUL.test(line)) {
      // 한글 줄의 짧은 영문 대문자 · 기호 잡음
      const cleaned = line.replace(/(^|\s)[A-Z]{2,5}(?=\s|$)/g, "").replace(/\s{2,}/g, " ").trimEnd();
      if (cleaned !== line) { fixes++; line = cleaned; }
      const words = line.split(/(\s+)/).map((tok) => {
        if (!tok.trim()) return tok;
        const f = fixWord(tok);
        if (f !== tok) fixes++;
        return f;
      });
      line = words.join("");
      const g = fixGram(line);
      if (g !== line) { fixes++; line = g; }
    }
    return line;
  });
  return { text: out.join("\n"), fixes };
}
