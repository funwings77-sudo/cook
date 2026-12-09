#!/usr/bin/env python3
"""
솥담 콘텐츠를 화면 언어 전부로 미리 번역해 저장한다(Claude Message Batches API — 일반 호출의 절반 값).
2026-12-09 사용자 요청: "현재 선택이 가능한 언어로 모두 번역해서 저장해줘"(레시피·새 기능 화면·재료 사전·가이드·나라별 문서).

준비:  pip install anthropic          그리고  ant auth login   (또는 ANTHROPIC_API_KEY 환경변수)
쓰는 법(저장소 맨 위에서):
  python -I tools/i18n/batch_translate.py plan                 # 남은 번역 양과 대략의 비용
  python -I tools/i18n/batch_translate.py sample --n 3         # 몇 개만 바로 번역해 실제 토큰·비용을 재 본다
  python -I tools/i18n/batch_translate.py submit               # 남은 것을 일괄 작업으로 보낸다(여러 번 나눠 보내도 됨)
  python -I tools/i18n/batch_translate.py collect              # 끝난 일괄 작업의 결과를 받는다(아직이면 기다리지 않고 알려 줌)
  python -I tools/i18n/batch_translate.py build                # 받은 결과로 서버·앱이 읽는 파일을 만든다
공통 옵션: --kinds recipes,guides  --langs en,ja  --model claude-opus-5-5

- 번역 단위는 '글 묶음'(레시피 한 개, 가이드 한 개, 문서 몇십 줄 …)이고, 원문 해시가 같으면 다시 번역하지 않는다.
- 결과 검사: 문장 수가 원문과 같아야 하고, {이름} 자리표시·주소(URL)·숫자를 지켜야 한다. 어긋나면 버리고 다음 submit 때 다시 보낸다.
- 작업 기록: tools/i18n/work/ (git 제외) — state.json(보낸 일괄 작업) · results/<종류>.<언어>.jsonl(받은 번역)
- 만드는 파일:
    apps/api/src/main/resources/import/i18n/<종류>.<언어>.json.gz   (레시피·재료 사전·가이드·발효 스타일 — 서버가 시작할 때 읽는다)
    packages/shared/src/i18n/messages/<언어>.ts                      (화면 글자 — tools/i18n/merge.mjs 로 합침)
    docs/recipe-sources/i18n/<언어>/<파일>.md                         (나라별 출처 문서)
"""
from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import os
import re
import subprocess
import sys
import time
from collections import OrderedDict

sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
RES = os.path.join(REPO, "apps", "api", "src", "main", "resources")
WORK = os.path.join(HERE, "work")
RESULTS = os.path.join(WORK, "results")
STATE = os.path.join(WORK, "state.json")
OUT_I18N = os.path.join(RES, "import", "i18n")
MSG_DIR = os.path.join(REPO, "packages", "shared", "src", "i18n", "messages")
DOCS = os.path.join(REPO, "docs", "recipe-sources")

# 화면 언어(packages/shared/src/i18n.ts LOCALES 와 같게). 한국어는 원문이라 번역하지 않는다.
LANGS = OrderedDict([
    ("en", "English"), ("ja", "Japanese"), ("zh", "Simplified Chinese (Mainland China)"),
    ("zh-Hant", "Traditional Chinese (Taiwan/Hong Kong usage, written in Traditional characters)"),
    ("es", "Spanish"), ("fr", "French"), ("it", "Italian"), ("de", "German"), ("pt", "Brazilian Portuguese"),
    ("ru", "Russian"), ("tr", "Turkish"), ("th", "Thai"), ("hi", "Hindi (Devanagari script)"), ("fil", "Filipino (Tagalog)"),
])
DEFAULT_MODEL = "claude-opus-5-5"
# 일괄 작업 값(일반 값의 50%) — $/백만 토큰. 계획 단계의 대략 계산에만 쓴다(실제 값은 sample 로 잰다)
PRICE = {"claude-opus-5-5": (2.0, 10.0), "claude-sonnet-5-5": (1.0, 5.0), "claude-haiku-5-5": (0.05, 0.25)}
MAX_PER_BATCH = 20000  # 한 일괄 작업의 요청 수(최대 100,000 · 256MB 보다 넉넉히 작게)

SYSTEM = """You are the professional localization team of SOTDAM, a Korean recipe app for home cooks worldwide.
You receive a JSON object with `target` (the language to write), `kind` (what the text is), `context` (where it appears) and
`strings` (an array of Korean source strings; a few may already be in another language — translate those too unless they are
proper names, codes or URLs). Return `strings`: the same number of items in the same order, each the translation of the item at
that index. Never merge, split, drop, reorder or add items.

Rules:
- Write natural, friendly, concise text a home cook in that language would expect, not a word-for-word rendering.
- Keep every number, unit, temperature, time, fraction and range exactly (e.g. "180°C", "1큰술" → "1 tbsp", "2컵(400ml)" → "2 cups (400 ml)").
  Convert Korean measuring words to the target language's words (큰술 = tablespoon, 작은술 = teaspoon, 컵 = cup, 줌 = handful, 꼬집 = pinch, 약간 = a little / to taste, 적당량 = as needed).
- Dish names: use the name commonly used in the target language; for dishes with no such name, transliterate the original dish name
  and keep a short explanation if the Korean has one in parentheses (e.g. "도리지루(닭고기 꽃 국)" → "Torijiru (chicken soup with flower-shaped vegetables)").
  For Korean dishes use the standard romanization or the established name (김치찌개 → Kimchi jjigae / 泡菜汤 / キムチチゲ).
- Ingredient names: the everyday name shoppers in that country use.
- Keep placeholders like {n}, {name}, {price} exactly as written, keep URLs, e-mail addresses, file names, license names
  (CC BY-SA 4.0, KOGL Type 1, Public Domain …), ISO codes and Markdown syntax (#, |, **, [text](url), `code`, list markers) unchanged; translate the visible text around them.
- Keep legal and license wording faithful; do not soften or strengthen conditions.
- Do not add notes, explanations or quotation marks that are not in the source.
"""
SCHEMA = {"type": "object", "properties": {"strings": {"type": "array", "items": {"type": "string"}}},
          "required": ["strings"], "additionalProperties": False}


# ---------------------------------------------------------------- 공통 도구
def sha(*parts) -> str:
    h = hashlib.sha256()
    for p in parts:
        h.update(json.dumps(p, ensure_ascii=False, sort_keys=True).encode("utf-8"))
        h.update(b"\x00")
    return h.hexdigest()[:24]


def load_json(path: str, default=None):
    if not os.path.isfile(path):
        return default
    if path.endswith(".gz"):
        with gzip.open(path, "rt", encoding="utf-8") as f:
            return json.load(f)
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def save_json(path: str, data, gz: bool = False) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    if gz:
        with gzip.open(tmp, "wt", encoding="utf-8", compresslevel=9) as f:
            json.dump(data, f, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    else:
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=1)
    os.replace(tmp, path)


def flatten(obj) -> list[str]:
    """번역할 글(문자열 잎)을 정해진 순서로 모은다. 빈 문자열·None 은 건너뛴다."""
    out: list[str] = []

    def walk(o):
        if isinstance(o, str):
            if o.strip():
                out.append(o)
        elif isinstance(o, list):
            for v in o:
                walk(v)
        elif isinstance(o, dict):
            for k in o:  # 넣은 순서 그대로(sort 하지 않음)
                walk(o[k])

    walk(obj)
    return out


def unflatten(obj, strings: list[str]):
    """flatten 과 같은 순서로 번역을 끼워 넣은 새 객체"""
    it = iter(strings)

    def walk(o):
        if isinstance(o, str):
            return next(it) if o.strip() else o
        if isinstance(o, list):
            return [walk(v) for v in o]
        if isinstance(o, dict):
            return OrderedDict((k, walk(v)) for k, v in o.items())
        return o

    return walk(obj)


HOLE = re.compile(r"\{\w+\}")
URL = re.compile(r"https?://[^\s)\]>\"'`]+")
NUM = re.compile(r"\d+(?:[.,]\d+)?")


def problems(src: str, dst: str, kind: str) -> str | None:
    if not isinstance(dst, str) or (src.strip() and not dst.strip()):
        return "empty"
    if sorted(HOLE.findall(src)) != sorted(HOLE.findall(dst)):
        return "placeholder"
    for u in URL.findall(src):
        if u.rstrip(".,;") not in dst:
            return "url"
    if kind != "docs":  # 문서는 표 정렬 등으로 숫자 표기가 바뀔 수 있어 느슨하게
        miss = [n for n in set(NUM.findall(src)) if n not in dst and n.replace(".", ",") not in dst]
        if len(miss) > max(1, len(set(NUM.findall(src))) // 3):
            return "numbers"
    return None


# ---------------------------------------------------------------- 번역할 것 모으기(종류별)
class Unit:
    __slots__ = ("kind", "id", "hash", "payload", "context")

    def __init__(self, kind, uid, payload, context, extra_hash=None):
        self.kind, self.id, self.payload, self.context = kind, uid, payload, context
        self.hash = extra_hash or sha(payload)

    @property
    def strings(self):
        return flatten(self.payload)


def units_recipes():
    doc = load_json(os.path.join(RES, "import", "public-recipes.json"))
    for r in doc["recipes"]:
        # 서버(PublicRecipeImporter.upsert)와 똑같이 빈 재료·단계·팁을 뺀다 — 번역 순서가 화면의 재료·단계 순서와 맞아야 한다
        payload = OrderedDict([
            ("title", (r.get("title") or "").strip()), ("summary", (r.get("summary") or "").strip()),
            ("ingredients", [OrderedDict([("name", i["name"].strip()), ("note", (i.get("note") or "").strip())])
                             for i in r.get("ingredients") or [] if i and (i.get("name") or "").strip()]),
            ("steps", [s["text"].strip() for s in r.get("steps") or [] if s and (s.get("text") or "").strip()]),
            ("tips", [x for x in r.get("tips") or [] if x and x.strip()]),
        ])
        ctx = f"A recipe from {r.get('country') or 'unknown country'} (source: {(r.get('source') or {}).get('name', '')}). " \
              "Items are, in order: title, summary, each ingredient's name then its note (if any), each step, each tip."
        # 원문 해시(public-recipes 의 hash)를 같이 둔다: 서버는 레시피의 sourceHash 와 같을 때만 이 번역을 쓴다
        yield Unit("recipes", r["originalId"], payload, ctx, extra_hash=r.get("hash") or sha(payload))


def units_ingredient_guides():
    doc = load_json(os.path.join(RES, "import", "ingredient-guides.json"))
    keep = ("name", "choose", "prep", "eat")
    for g in doc["guides"]:
        payload = OrderedDict((k, g[k]) for k in keep if k in g)
        yield Unit("ingredient-guides", str(g["id"]), payload, "A seasonal ingredient guide: name, how to choose, how to store/prepare, how to eat.")


def units_guides():
    for fn in ("guides.json", "guides-v4.json"):
        for g in load_json(os.path.join(RES, "seed", fn)):
            payload = OrderedDict([("title", g.get("title") or ""), ("summary", g.get("summary") or ""), ("region", g.get("region") or ""),
                                   ("tags", list(g.get("tags") or [])),
                                   ("sections", [OrderedDict([("heading", s.get("heading") or ""), ("text", s.get("text") or ""), ("tip", s.get("tip") or "")])
                                                 for s in g.get("sections") or []])])
            yield Unit("guides", g["slug"], payload, f"A cooking/fermentation technique guide ({g.get('type')}).")


def units_ferment_styles():
    for s in load_json(os.path.join(RES, "seed", "ferment-styles.json")):
        yield Unit("ferment-styles", s["code"], OrderedDict([("name", s.get("name") or ""), ("description", s.get("description") or "")]),
                   "A fermented drink/food style in a homebrewing calculator.")


def units_ui():
    keys = load_json(os.path.join(REPO, "packages", "shared", "src", "i18n", "keys.json"))
    # 묶음: 80개씩(열쇠 순서가 바뀌어도 같은 묶음이 되도록 열쇠 해시로 나눈다)
    buckets: dict[int, list[str]] = {}
    for k in keys:
        buckets.setdefault(int(hashlib.md5(k.encode("utf-8")).hexdigest(), 16) % max(1, len(keys) // 80), []).append(k)
    for b, ks in sorted(buckets.items()):
        ks.sort()
        yield Unit("ui", f"ui-{b:03d}", OrderedDict((k, k) for k in ks),
                   "Short user-interface labels, buttons and messages of a cooking app (web + mobile). Keep them short.")


DOC_CHUNK = 90  # 줄


def units_docs():
    if not os.path.isdir(DOCS):
        return
    for fn in sorted(os.listdir(DOCS)):
        if not fn.endswith(".md") or fn.startswith("README"):
            continue
        text = open(os.path.join(DOCS, fn), encoding="utf-8").read()
        human = text.split("\n## 원본 데이터", 1)[0]
        lines = human.split("\n")
        for i in range(0, len(lines), DOC_CHUNK):
            part = lines[i:i + DOC_CHUNK]
            yield Unit("docs", f"{fn}#{i // DOC_CHUNK:04d}", list(part),
                       f"Lines {i + 1}-{i + len(part)} of a Markdown research report ({fn}) on commercially usable recipe/photo/video sources. "
                       "Each item is one Markdown line; YAML front-matter lines: translate only the value of title/country.")


KINDS = OrderedDict([("recipes", units_recipes), ("ingredient-guides", units_ingredient_guides), ("guides", units_guides),
                     ("ferment-styles", units_ferment_styles), ("ui", units_ui), ("docs", units_docs)])


def ui_have(lang: str) -> dict:
    path = os.path.join(MSG_DIR, f"{lang}.ts")
    have = {}
    if os.path.isfile(path):
        for m in re.finditer(r'^\s*("(?:[^"\\]|\\.)*")\s*:\s*("(?:[^"\\]|\\.)*"),?\s*$', open(path, encoding="utf-8").read(), re.M):
            try:
                have[json.loads(m.group(1))] = json.loads(m.group(2))
            except ValueError:
                pass
    return have


# ---------------------------------------------------------------- 기록
def results_path(kind: str, lang: str) -> str:
    return os.path.join(RESULTS, f"{kind}.{lang}.jsonl")


def done_map(kind: str, lang: str) -> dict:
    """받은 번역: id → {hash, strings}(같은 id는 마지막 것)"""
    out = {}
    p = results_path(kind, lang)
    if os.path.isfile(p):
        with open(p, encoding="utf-8") as f:
            for line in f:
                try:
                    d = json.loads(line)
                    out[d["id"]] = d
                except ValueError:
                    pass
    return out


def load_state() -> dict:
    return load_json(STATE, {"batches": []})


def pending(kinds, langs):
    """(unit, lang, 남은 글 목록) — ui 는 이미 번역된 열쇠를 뺀다"""
    state = load_state()
    in_flight = {(c["kind"], c["lang"], c["id"], c["hash"]) for b in state["batches"] if b.get("status") != "collected" for c in b["items"].values()}
    for kind in kinds:
        units = list(KINDS[kind]())
        for lang in langs:
            done = done_map(kind, lang)
            have = ui_have(lang) if kind == "ui" else None
            for u in units:
                d = done.get(u.id)
                if d and d["hash"] == u.hash:
                    continue
                if (kind, lang, u.id, u.hash) in in_flight:
                    continue
                if have is not None:
                    missing = OrderedDict((k, v) for k, v in u.payload.items() if not have.get(k))
                    if not missing:
                        continue
                    u = Unit("ui", u.id, missing, u.context, extra_hash=u.hash)
                yield u, lang


def request_params(u: Unit, lang: str, model: str) -> dict:
    strings = u.strings
    chars = sum(len(s) for s in strings)
    return {
        "model": model,
        "max_tokens": min(64000, 4000 + chars * 4),
        "output_config": {"effort": "low", "format": {"type": "json_schema", "schema": SCHEMA}},
        "system": [{"type": "text", "text": SYSTEM, "cache_control": {"type": "ephemeral"}}],
        "messages": [{"role": "user", "content": json.dumps({"target": LANGS[lang], "kind": u.kind, "context": u.context, "strings": strings},
                                                            ensure_ascii=False)}],
    }


def custom_id(u: Unit, lang: str) -> str:
    return re.sub(r"[^a-zA-Z0-9_-]", "_", f"{u.kind[:6]}-{lang}-{hashlib.sha1(u.id.encode('utf-8')).hexdigest()[:20]}-{u.hash[:10]}")[:64]


def accept(u_kind: str, uid: str, uhash: str, lang: str, src: list[str], text: str) -> str | None:
    """번역 결과를 검사해 기록한다. 문제가 있으면 이유"""
    try:
        got = json.loads(text)["strings"]
    except (ValueError, KeyError, TypeError):
        return "json"
    if len(got) != len(src):
        return f"count {len(got)}!={len(src)}"
    for s, d in zip(src, got):
        why = problems(s, d, u_kind)
        if why:
            return f"{why}: {s[:60]!r} -> {str(d)[:60]!r}"
    os.makedirs(RESULTS, exist_ok=True)
    with open(results_path(u_kind, lang), "a", encoding="utf-8") as f:
        f.write(json.dumps({"id": uid, "hash": uhash, "src": src, "strings": got}, ensure_ascii=False) + "\n")
    return None


def client():
    try:
        import anthropic  # noqa: PLC0415
    except ImportError:
        sys.exit("anthropic 패키지가 없어요:  pip install anthropic")
    return anthropic.Anthropic()


def message_text(msg) -> str:
    return next((b.text for b in msg.content if b.type == "text"), "")


# ---------------------------------------------------------------- 명령
def cmd_plan(a):
    tot_req = tot_chars = 0
    rows = {}
    for u, lang in pending(a.kinds, a.langs):
        c = sum(len(s) for s in u.strings)
        r = rows.setdefault((u.kind, lang), [0, 0])
        r[0] += 1
        r[1] += c
        tot_req += 1
        tot_chars += c
    for (k, l), (n, c) in sorted(rows.items()):
        print(f"{k:18s} {l:8s} 요청 {n:6d} · 글자 {c:9d}")
    # 대략: 한글 1자 ≈ 0.9 토큰(입력), 번역 출력 ≈ 입력의 1.6배 + 생각(낮음) 20% + 고정 프롬프트 700토큰
    tin = tot_chars * 0.9 + tot_req * 900
    tout = tot_chars * 0.9 * 1.6 * 1.2 + tot_req * 60
    print(f"\n합계 요청 {tot_req} · 원문 글자 {tot_chars:,} · 입력 약 {tin / 1e6:.1f}M · 출력 약 {tout / 1e6:.1f}M 토큰")
    for m, (pi, po) in PRICE.items():
        print(f"  {m:18s} 일괄 작업 대략 ${tin / 1e6 * pi + tout / 1e6 * po:,.0f}")
    print("정확한 값은 sample 로 몇 개를 실제로 번역해 잰 뒤 계산해요.")


def cmd_sample(a):
    c = client()
    picked = []
    seen = set()
    for u, lang in pending(a.kinds, a.langs):
        if (u.kind, lang) in seen and len(picked) >= a.n:
            continue
        if sum(1 for p in picked if p[0].kind == u.kind) >= a.n:
            continue
        seen.add((u.kind, lang))
        picked.append((u, lang))
        if len(picked) >= a.n * len(a.kinds):
            break
    tin = tout = chars = 0
    for u, lang in picked:
        msg = c.messages.create(**request_params(u, lang, a.model))
        if msg.stop_reason == "refusal":
            print(f"  거절 {u.kind} {u.id} {lang}")
            continue
        why = accept(u.kind, u.id, u.hash, lang, u.strings, message_text(msg))
        us = msg.usage
        tin += us.input_tokens + (us.cache_creation_input_tokens or 0) + (us.cache_read_input_tokens or 0)
        tout += us.output_tokens
        chars += sum(len(s) for s in u.strings)
        print(f"  {u.kind} {u.id} → {lang}: 입력 {us.input_tokens} 출력 {us.output_tokens} {'OK' if not why else '버림 ' + why}")
    if chars:
        print(f"\n원문 1,000자당: 입력 {tin / chars * 1000:.0f} · 출력 {tout / chars * 1000:.0f} 토큰. 이 비율로 plan 의 양을 다시 계산하면:")
        allc = sum(sum(len(s) for s in u.strings) for u, _ in pending(a.kinds, a.langs))
        for m, (pi, po) in PRICE.items():
            print(f"  {m:18s} 일괄 작업 약 ${allc * tin / chars / 1e6 * pi + allc * tout / chars / 1e6 * po:,.0f}")


def cmd_submit(a):
    from anthropic.types.message_create_params import MessageCreateParamsNonStreaming  # noqa: PLC0415
    from anthropic.types.messages.batch_create_params import Request  # noqa: PLC0415
    c = client()
    state = load_state()
    todo = list(pending(a.kinds, a.langs))
    if a.limit:
        todo = todo[: a.limit]
    print(f"보낼 요청 {len(todo)}")
    for i in range(0, len(todo), MAX_PER_BATCH):
        chunk = todo[i:i + MAX_PER_BATCH]
        reqs, items = [], {}
        for u, lang in chunk:
            cid = custom_id(u, lang)
            if cid in items:
                continue
            items[cid] = {"kind": u.kind, "lang": lang, "id": u.id, "hash": u.hash, "src": u.strings}
            reqs.append(Request(custom_id=cid, params=MessageCreateParamsNonStreaming(**request_params(u, lang, a.model))))
        b = c.messages.batches.create(requests=reqs)
        state["batches"].append({"id": b.id, "model": a.model, "created": time.strftime("%Y-%m-%d %H:%M:%S"), "status": "submitted", "items": items})
        save_json(STATE, state)
        print(f"  일괄 작업 {b.id} · 요청 {len(reqs)}")


def cmd_collect(a):
    c = client()
    state = load_state()
    usage = [0, 0]
    for b in state["batches"]:
        if b.get("status") == "collected":
            continue
        info = c.messages.batches.retrieve(b["id"])
        if info.processing_status != "ended":
            rc = info.request_counts
            print(f"  {b['id']}: 진행 중(처리 {rc.processing} · 끝남 {rc.succeeded + rc.errored + rc.canceled + rc.expired})")
            continue
        ok = bad = 0
        reasons: dict[str, int] = {}
        for res in c.messages.batches.results(b["id"]):
            it = b["items"].get(res.custom_id)
            if not it:
                continue
            if res.result.type != "succeeded":
                bad += 1
                reasons[res.result.type] = reasons.get(res.result.type, 0) + 1
                continue
            msg = res.result.message
            usage[0] += msg.usage.input_tokens + (msg.usage.cache_read_input_tokens or 0) + (msg.usage.cache_creation_input_tokens or 0)
            usage[1] += msg.usage.output_tokens
            if msg.stop_reason in ("refusal", "max_tokens"):
                bad += 1
                reasons[msg.stop_reason] = reasons.get(msg.stop_reason, 0) + 1
                continue
            why = accept(it["kind"], it["id"], it["hash"], it["lang"], it["src"], message_text(msg))
            if why:
                bad += 1
                reasons[why.split(":")[0]] = reasons.get(why.split(":")[0], 0) + 1
            else:
                ok += 1
        b["status"] = "collected"
        b["result"] = {"ok": ok, "bad": bad, "reasons": reasons}
        b["items"] = {}  # 기록을 가볍게(결과는 results/ 에 있다)
        save_json(STATE, state)
        print(f"  {b['id']}: 받음 {ok} · 버림 {bad} {reasons}  (버린 것은 다음 submit 때 다시 보내요)")
    if usage[0]:
        print(f"이번에 받은 토큰: 입력 {usage[0]:,} · 출력 {usage[1]:,}")


def cmd_build(a):
    n = 0
    for kind in a.kinds:
        units = {u.id: u for u in KINDS[kind]()}
        for lang in a.langs:
            done = done_map(kind, lang)
            if kind == "ui":
                part = {}
                for d in done.values():
                    for k, v in zip(d["src"], d["strings"]):
                        part[k] = v
                if part:
                    p = os.path.join(WORK, f"ui.{lang}.json")
                    save_json(p, part)
                    if not os.path.isfile(os.path.join(MSG_DIR, f"{lang}.ts")):
                        with open(os.path.join(MSG_DIR, f"{lang}.ts"), "w", encoding="utf-8") as f:
                            f.write(f"// 화면 글자 번역({lang})\nconst m: Record<string, string> = {{\n}};\nexport default m;\n")
                    subprocess.run(["node", os.path.join(HERE, "merge.mjs"), lang, p], check=True)
                continue
            if kind == "docs":
                files: dict[str, dict[int, list[str]]] = {}
                for uid, u in units.items():
                    d = done.get(uid)
                    fn, idx = uid.split("#")
                    lines = unflatten(u.payload, d["strings"]) if d and d["hash"] == u.hash else None
                    files.setdefault(fn, {})[int(idx)] = lines
                for fn, parts in files.items():
                    if any(v is None for v in parts.values()):
                        continue  # 덜 된 문서는 만들지 않는다
                    src = open(os.path.join(DOCS, fn), encoding="utf-8").read()
                    tail = "\n## 원본 데이터" + src.split("\n## 원본 데이터", 1)[1] if "\n## 원본 데이터" in src else ""
                    body = "\n".join(line for k in sorted(parts) for line in parts[k])
                    out = os.path.join(DOCS, "i18n", lang, fn)
                    os.makedirs(os.path.dirname(out), exist_ok=True)
                    with open(out, "w", encoding="utf-8") as f:
                        f.write(f"<!-- {lang} translation of ../../{fn} (tools/i18n/batch_translate.py, AI) — 원문이 기준이에요 -->\n" + body + tail)
                    n += 1
                continue
            data = OrderedDict()
            for uid, u in units.items():
                d = done.get(uid)
                if d and d["hash"] == u.hash and len(d["strings"]) == len(u.strings):
                    t = unflatten(u.payload, d["strings"])
                    t["h"] = u.hash
                    data[uid] = t
            if data:
                save_json(os.path.join(OUT_I18N, f"{kind}.{lang}.json.gz"), data, gz=True)
                n += 1
                print(f"  {kind}.{lang}: {len(data)}/{len(units)}")
    print(f"파일 {n}개를 만들었어요")


def cmd_export(a):
    """API 없이(Claude Code 에이전트가) 번역할 몫을 파일로: <dir>/<종류>.<언어>.NN.jsonl — 한 줄에 {id, hash, kind, context, strings}.
    --chars: 파일 하나의 원문 글자 수(에이전트 한 번 몫)"""
    os.makedirs(a.dir, exist_ok=True)
    files = []
    for kind in a.kinds:
        for lang in a.langs:
            part, size, idx = [], 0, 0
            def flush():
                nonlocal part, size, idx
                if part:
                    idx += 1
                    fn = os.path.join(a.dir, f"{kind}.{lang}.{idx:02d}.jsonl")
                    with open(fn, "w", encoding="utf-8") as f:
                        for row in part:
                            f.write(json.dumps(row, ensure_ascii=False) + "\n")
                    files.append((fn, size))
                part, size = [], 0
            for u, l in pending([kind], [lang]):
                s = u.strings
                part.append({"id": u.id, "hash": u.hash, "kind": u.kind, "context": u.context, "strings": s})
                size += sum(len(x) for x in s)
                if size >= a.chars:
                    flush()
            flush()
    for fn, size in files:
        print(f"{size:>8,}  {fn}")
    print(f"파일 {len(files)}개")


def cmd_ingest(a):
    """에이전트가 쓴 번역(<내보낸 파일>.out.jsonl — 한 줄에 {id, strings})을 검사해 results/ 에 넣는다"""
    import glob
    ok = bad = 0
    for out in sorted(glob.glob(os.path.join(a.dir, "*.out.jsonl"))):
        src_fn = out[:-len(".out.jsonl")] + ".jsonl"
        if not os.path.isfile(src_fn):
            continue
        kind, lang = os.path.basename(src_fn).split(".")[:2]
        src = {}
        with open(src_fn, encoding="utf-8") as f:
            for line in f:
                d = json.loads(line)
                src[d["id"]] = d
        with open(out, encoding="utf-8") as f:
            for n, line in enumerate(f, 1):
                line = line.strip()
                if not line:
                    continue
                try:
                    d = json.loads(line)
                    s = src[d["id"]]
                except (ValueError, KeyError) as e:
                    print(f"  {os.path.basename(out)}:{n} 읽기 실패 {e!s:.60}")
                    bad += 1
                    continue
                why = accept(s["kind"], s["id"], s["hash"], lang, s["strings"], json.dumps({"strings": d.get("strings")}, ensure_ascii=False))
                if why:
                    print(f"  {os.path.basename(out)} {s['id'][:40]}: {why}")
                    bad += 1
                else:
                    ok += 1
    print(f"받음 {ok} · 문제 {bad}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["plan", "sample", "submit", "collect", "build", "export", "ingest"])
    ap.add_argument("--dir", default=os.path.join(WORK, "manual"))
    ap.add_argument("--chars", type=int, default=40000)
    ap.add_argument("--kinds", default=",".join(KINDS))
    ap.add_argument("--langs", default=",".join(LANGS))
    ap.add_argument("--model", default=DEFAULT_MODEL)
    ap.add_argument("--n", type=int, default=2)
    ap.add_argument("--limit", type=int, default=0)
    a = ap.parse_args()
    a.kinds = [k for k in a.kinds.split(",") if k]
    a.langs = [l for l in a.langs.split(",") if l]
    bad = [k for k in a.kinds if k not in KINDS] + [l for l in a.langs if l not in LANGS]
    if bad:
        sys.exit(f"모르는 값: {bad}")
    {"plan": cmd_plan, "sample": cmd_sample, "submit": cmd_submit, "collect": cmd_collect, "build": cmd_build,
     "export": cmd_export, "ingest": cmd_ingest}[a.cmd](a)


if __name__ == "__main__":
    main()
