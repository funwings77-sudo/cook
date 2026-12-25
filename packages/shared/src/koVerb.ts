/**
 * 조리 글을 한 동작씩 나누고 "~해요"로 맺는다(DESIGN §22). 내용은 보태지 않는다 — 이어 준 말(-고, -은 뒤)만 끊는다.
 * 모르는 말끝은 나누지 않고 그대로 둔다.
 */
const HAN = /[가-힣]/;
const dec = (c: string): [number, number, number] => { const n = c.charCodeAt(0) - 0xac00; return [Math.floor(n / 588), Math.floor((n % 588) / 28), n % 28]; };
const enc = (a: number, b: number, c: number) => String.fromCharCode(0xac00 + a * 588 + b * 28 + c);
const V = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ";
const v = (x: string) => V.indexOf(x);
const NIEUN = 4, LIEUL = 8;

/** 어간 → "~아요/어요" (끓이 → 끓여요, 굽 → 구워요, 자르 → 잘라요) */
export function toYo(stem: string): string {
  const last = stem.at(-1)!, head = stem.slice(0, -1);
  const [c, w, f] = dec(last);
  if (last === "하") return head + "해요";
  if (last === "르" && head && !/(?:따|치|들)$/.test(head)) { // 자르 → 잘라, 누르 → 눌러
    const p = head.at(-1)!, [pc, pw] = dec(p);
    return head.slice(0, -1) + enc(pc, pw, LIEUL) + (pw === v("ㅏ") || pw === v("ㅗ") ? "라요" : "러요");
  }
  if (f) {
    if ("붓젓짓잇".includes(last)) return head + enc(c, w, 0) + "어요";
    if ("굽눕쉽".includes(last) || /[럽겁]/.test(last)) return head + enc(c, w, 0) + "워요";
    return stem + (w === v("ㅏ") || w === v("ㅗ") || w === v("ㅑ") ? "아요" : "어요");
  }
  if (w === v("ㅡ")) { // 끄 → 꺼, 담그 → 담가, 모으 → 모아
    const pw = head ? dec(head.at(-1)!)[1] : -1;
    return head + enc(c, pw === v("ㅏ") || pw === v("ㅗ") ? v("ㅏ") : v("ㅓ"), 0) + "요";
  }
  const map: Record<number, number> = { [v("ㅗ")]: v("ㅘ"), [v("ㅜ")]: v("ㅝ"), [v("ㅣ")]: v("ㅕ"), [v("ㅚ")]: v("ㅙ") };
  if (last === "푸") return head + "퍼요";
  if (map[w] !== undefined) return head + enc(c, map[w], 0) + "요";
  if (w === v("ㅟ") || w === v("ㅞ") || w === v("ㅢ")) return stem + "어요";
  return stem + "요";
}

// ㄴ이 붙으며 ㄹ이 빠진 말: 썬 → 썰, 만든 → 만들
const L_DROP: Record<string, string> = { 써: "썰", 드: "들", 푸: "풀", 터: "털", 더: "덜", 여: "열", 거: "걸" };
const L_WORD: Record<string, string> = { 가: "갈", 마: "말", 미: "밀", 다: "달" };
/** "볶은 · 끓인 · 썬 · 구운"의 어간 */
function stemOfPast(w: string): string | null {
  const last = w.at(-1)!;
  if (!HAN.test(last)) return null;
  if (/구운$/.test(w)) return w.slice(0, -2) + "굽";
  if (last === "은") {
    const p = w.at(-2);
    if (!p) return null;
    if (/(?:부|저|지)은$/.test(w)) return w.slice(0, -2) + ({ 부: "붓", 저: "젓", 지: "짓" } as Record<string, string>)[p];
    return dec(p)[2] ? w.slice(0, -1) : null;
  }
  const [c, vw, f] = dec(last);
  if (f !== NIEUN) return null;
  return lDrop(w.slice(0, -1) + enc(c, vw, 0));
}
function lDrop(s: string): string {
  const last = s.at(-1)!;
  if (L_WORD[s]) return L_WORD[s];
  if (/(?:돌돌|둥글게)마$/.test(s)) return s.slice(0, -1) + "말";
  return L_DROP[last] && !/(?:켜|펴|건너)$/.test(s) ? s.slice(0, -1) + L_DROP[last] : s;
}

// 끊어도 되는 동작 말(어간 끝). 상태(부드럽고 · 되고 · 끓고)와 들고 하는 말(잡고 · 쥐고)은 넣지 않는다
const DO = new RegExp("(?:" + [
  "넣", "담", "썰", "붓", "두르", "빼", "올리", "덮", "섞", "바르", "뿌리", "내", "깔", "벗기", "놓", "줄이", "끄", "떼", "다지", "끓이", "씻", "볶", "만들", "두", "자르", "풀", "얹", "말",
  "달구", "버리", "녹이", "건지", "갈", "굽", "채우", "펴", "옮기", "맞추", "꺼내", "짜", "닦", "데치", "으깨", "내리", "데우", "묻히", "헹구", "걷", "익히", "삶", "찢", "밀", "끼얹",
  "접", "불리", "식히", "빚", "없애", "털", "거르", "나누", "치대", "긁", "버무리", "다듬", "깎", "가르", "저미", "뒤집", "담그", "쌓", "파", "짓", "튀기", "펼치", "입히", "꽂", "붙이", "묶",
  "졸이", "젓", "더하", "곁들이", "감싸", "싸", "조리", "주무르", "누르", "찌", "뜯", "문지르", "켜", "고르", "돌리", "적시", "찧", "낮추", "도려내", "밭치", "절이", "끼우", "깨", "꿰", "쏟",
  "씌우", "지지", "합치", "덜", "무치", "휘젓", "빻", "부수", "뭉치", "굴리", "재우", "재", "말리", "부치", "쑤", "흩뿌리", "띄우", "조이", "굳히", "얼리", "개", "주", "펴", "우리", "우려내", "두드리", "까",
].join("|") + ")$");
const DO_HA = /(?:제거|간|등분|준비|예열|손질|토막|반죽|장식|양념|밑간|분리|냉장|냉동|휘핑|풀이|해감|세척|숙성|발효|가열|코팅|성형|굽기|칠|채썰기|썰기|믹싱|로스팅|시즈닝|혼합|추가|정리|배치|분할|^)하$/;
const okStem = (s: string) => (s.endsWith("하") ? DO_HA.test(s) : DO.test(s)) && !/(?:드러|나|이루|지)내$/.test(s) && !/(?:꺼지|갈라지|떨어지)$/.test(s);

/** "섞어준"처럼 도와주는 말은 떼고 맺는다 */
function finish(stem: string): string {
  const m = stem.match(/^(.*[가-힣])주$/);
  if (m && !dec(m[1].at(-1)!)[2] && !/(?:어|아|여|해|려|켜|펴|쳐|겨|줘|워|춰|궈|혀|려|라|러|내|와|둬|눠|져|셔|벼|펴|갸|까|파|싸|짜|빼|깨|떼|재)$/.test(m[1])) return toYo(stem);
  return m && !dec(m[1].at(-1)!)[2] ? m[1] + "요" : toYo(stem);
}

/** 문장 끝 "~한다/썬다/좋다" → "~해요/썰어요/좋아요". 모르면 그대로 */
export function politeEnd(s: string): string {
  const m = s.match(/^([\s\S]*?)([가-힣]+)다([.!?]?\)?[.!?]?)$/);
  if (!m) return s;
  const [, pre, w, tail] = m;
  const end = tail || ".";
  const last = w.at(-1)!, [c, vw, f] = dec(last);
  if (last === "는" && w.length > 1 && dec(w.at(-2)!)[2]) return pre + finish(w.slice(0, -1)) + end;
  if (last === "이") return pre + w.slice(0, -1) + (w.length > 1 && dec(w.at(-2)!)[2] ? "이에요" : "예요") + end;
  if (f === NIEUN && w !== "아니") return pre + finish(lDrop(w.slice(0, -1) + enc(c, vw, 0))) + end;
  if (/(?:있|없|좋|않|쉽|많|같)$/.test(w)) return pre + toYo(w) + end;
  if (/하$/.test(w)) return pre + toYo(w) + end;
  return s;
}

/** 문장으로 나누기(괄호 안 · 소수점은 안 나눈다) */
export function sentencesOf(text: string): string[] {
  const out: string[] = [];
  let depth = 0, from = 0;
  const src = text.replace(/\s+/g, " ").trim();
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if ("([（".includes(ch)) depth++;
    else if (")]）".includes(ch)) depth = Math.max(0, depth - 1);
    else if (/[.!?。！？।]/.test(ch) && !depth) {
      const wide = "。！？".includes(ch);
      if ((wide || src[i + 1] === " ") && !/(?:^|\s)\d{1,2}$/.test(src.slice(from, i)) && i - from > 2) { out.push(src.slice(from, i + 1).trim()); from = i + 1; }
    }
  }
  const rest = src.slice(from).trim();
  if (rest) out.push(rest);
  // 괄호로만 된 문장은 앞 문장에 붙인다
  return out.reduce<string[]>((a, x) => { if (a.length && /^[(（※*]/.test(x)) a[a.length - 1] += " " + x; else a.push(x); return a; }, []);
}

const PREP = /(?:씻|벗기|깎|다듬|썰|자르|가르|다지|헹구|불리|담그|손질하|제거하|빼|떼|저미|데치|절이|재우|건지|밭치)$/;
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean);
/** 한 문장 → 한 동작씩. isFood: 낱말이 재료인지(생략된 '무엇을'을 이어 줄 때만 쓴다) */
export function clausesOf(sentence: string, isFood: (s: string) => boolean = () => false): string[] {
  const parts: { text: string; prep: boolean }[] = [];
  let from = 0;
  const re = /([가-힣]+?)(?:(고)|( (?:뒤|후|다음)(?:에|에는)?))(,? )(?!나[서면]|난 |있|싶|나 )/g;
  for (const m of sentence.matchAll(re)) {
    const at = m.index, end = at + m[0].length;
    if (at < from) continue;
    const upto = sentence.slice(0, end);
    if ((upto.match(/[(（]/g)?.length ?? 0) > (upto.match(/[)）]/g)?.length ?? 0)) continue;
    const stem = m[2] ? m[1] : stemOfPast(m[1]);
    if (!stem || !okStem(stem) || /지 $/.test(sentence.slice(from, at))) continue;
    const left = sentence.slice(from, at), right = sentence.slice(end);
    // 뒤가 한 낱말이면("4등분한다") '무엇은'을 이어 줄 수 있을 때만 끊는다
    const topic = /^([^,]{1,24}?)(?:은|는) /.exec(left);
    if (words(left).length < 1 || (words(right).length < 2 && !(topic && isFood(topic[1]) && /하|등분/.test(right) && PREP.test(stem)))) continue;
    // "소금을 넣고 삶은 물에": 뒤가 꾸미는 말이면 한 덩어리
    const [n1, n2 = ""] = words(right);
    if (m[2] && /[가-힣]/.test(n1) && !/[,]$/.test(n1) && /(?:은|는|[^\s]?[간건군긴깐깬낀난낸넌넨논눈닌단던돈된둔든딘란런론룬른린만먼면문민번변본분빈뺀산선센손순신썬안언연온운원윈인잔전존준진짠찐찬천촌춘친칸킨탄턴튄튼편푼핀한헌현혼환훈흰])$/.test(n1) && !/^(?:뒤|후|다음)/.test(n2) && stemOfPast(n1) && okStem(stemOfPast(n1)!)) continue;
    parts.push({ text: (left + finish(stem) + ".").trim(), prep: PREP.test(stem) });
    from = end;
  }
  const lastText = politeEnd(sentence.slice(from).trim());
  if (lastText) parts.push({ text: lastText, prep: false });
  // 끊으면서 사라진 '무엇을'을 앞에서 이어 준다: "감자는 껍질을 벗기고 4등분한다" → "감자는 4등분해요"
  let subj = "";
  parts.forEach((p, i) => {
    const own = [...p.text.matchAll(/(?:^|[\s,])((?:[^\s,]+, ?)*(?:[^\s,]+ ){0,2}?[^\s,]+?)(은|는|을|를)(?= )/g)].find((m) => isFood(m[1]));
    if (own) { subj = p.prep || own[2] === "은" || own[2] === "는" ? own[1].trim() + own[2] : ""; return; }
    if (i && subj && !/(?:을|를|은|는|이|가)(?= )/.test(p.text) && !isFood(p.text)) p.text = `${subj} ${p.text}`;
    else if (i && !/(?:은|는)(?= )/.test(p.text) === false) subj = "";
    if (!p.prep) subj = /(?:은|는)$/.test(subj) ? subj : "";
  });
  return parts.map((p) => p.text.replace(/^(?:그리고|그런 다음|이어서|그 다음)\s+/, ""));
}
