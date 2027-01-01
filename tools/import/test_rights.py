"""python tools/import/test_rights.py — 권리 규칙과 지금 공개 파일을 검사한다."""
import csv
import hashlib
import json
import os
import unittest

import rights as R

HERE = os.path.dirname(os.path.abspath(__file__))
RES = os.path.join(HERE, "..", "..", "apps", "api", "src", "main", "resources")


class Rules(unittest.TestCase):
    def test_license_status(self):
        for text, want in {"CC0": "APPROVED", "Public domain": "APPROVED", "CC BY 4.0": "ATTRIBUTION_REQUIRED", "CC BY-SA 3.0": "SHARE_ALIKE",
                           "CC BY-NC 4.0": "RESTRICTED", "CC BY-NC-SA 4.0": "RESTRICTED", "CC BY-ND 2.0": "RESTRICTED", "공공누리 제1유형(출처표시)": "ATTRIBUTION_REQUIRED",
                           "공공누리 제4유형": "RESTRICTED", "All rights reserved": "UNVERIFIED", "": "UNVERIFIED", "GFDL": "UNVERIFIED"}.items():
            self.assertEqual(R.license_status(text), want, text)

    def rec(self, **kw):
        return {"originalId": "X", "sourceKey": "WIKIBOOKS", "title": "x", "steps": [{"text": "a"}], "cover": None,
                "source": {"kind": "OPEN_LICENSE", "name": "n", "url": "u", "license": "CC BY-SA 4.0", "attribution": "a"}, **kw}

    def test_gate(self):
        credit = {"author": "A", "license": "CC BY 4.0", "licenseUrl": "l", "sourceUrl": "s"}
        ok = self.rec(cover="/seed/public/commons/a.webp", coverCredit=dict(credit))
        no_photo = self.rec(cover="/seed/public/commons/a.webp", coverCredit=dict(credit, license="CC BY-NC 4.0"))
        no_author = self.rec(cover="/seed/public/commons/a.webp", coverCredit=dict(credit, author=None))
        no_credit = self.rec(cover="/seed/public/world/a.jpg")
        unknown = self.rec(sourceKey="BLOG")
        keep, out, photos = R.gate([ok, no_photo, no_author, no_credit, unknown])
        self.assertEqual((len(keep), len(out), photos), (4, 1, 3))
        self.assertEqual([bool(r["cover"]) for r in keep], [True, False, False, False])


class PublishedFile(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(os.path.join(RES, "import", "public-recipes.json"), encoding="utf-8") as f:
            cls.rs = json.load(f)["recipes"]

    def test_only_cleared(self):
        for r in self.rs:
            self.assertIn(R.recipe_status(r), R.PUBLIC_OK, r["originalId"])
            self.assertIn(R.photo_status(r), R.PUBLIC_OK | {"NONE"}, r["originalId"])
            self.assertTrue(R.step_photos_ok(r), r["originalId"])
            self.assertNotIn(r["originalId"], R.EXCLUDED)
            if r["sourceKey"] in R.SOURCES:
                self.assertIn(R.kind_of(R.provider_of(r)), ("CLEAR", "PUBLIC"), r["originalId"])

    def test_ledger_matches(self):
        with open(os.path.join(HERE, "rights-ledger.csv"), encoding="utf-8", newline="") as f:
            rows = list(csv.reader(f))
        self.assertEqual(rows[0], R.LEDGER_HEAD)
        self.assertEqual(rows[1:], [[str(x) for x in row] for row in R.ledger_rows(self.rs)])

    def test_photo_files(self):
        """쓰는 사진은 모두 있고, 쓰지 않는 사진은 없다(주소로 열리는데 작가 표시가 없게 된다)"""
        used = {r["cover"] for r in self.rs if r.get("cover")} | {s["image"] for r in self.rs for s in r["steps"] if s.get("image")}
        root = os.path.join(RES, "static")
        have = {os.path.join(d, n)[len(root):].replace(os.sep, "/") for d, _, ns in os.walk(os.path.join(root, "seed", "public")) for n in ns}
        self.assertEqual((used - have, have - used), (set(), set()))

    def test_one_photo_one_dish(self):
        """다른 요리에 같은 사진이 보이지 않게, 표지 사진 하나는 요리 하나에만 쓴다(같은 원본 · 같은 파일 내용도 하나로 본다)"""
        seen, twice = {}, []
        for r in self.rs:
            if not r.get("cover"):
                continue
            c = r.get("coverCredit") or {}
            with open(os.path.join(RES, "static", *r["cover"].strip("/").split("/")), "rb") as f:
                keys = {r["cover"], hashlib.md5(f.read()).hexdigest()} | ({c["sourceUrl"]} if c.get("site") == "Wikimedia Commons" else set())
            twice += [(k, seen[k], r["originalId"]) for k in keys if k in seen]
            seen.update(dict.fromkeys(keys, r["originalId"]))
        self.assertEqual(twice, [])



class Originals(unittest.TestCase):
    """번역하지 않은 원문 레시피 파일(public-recipes-originals.jsonl.gz)"""

    def test_published_file(self):
        import wikibooks_originals as W
        head, recs = W.load()
        self.assertEqual(len(recs), len({r["originalId"] for r in recs}))
        keys = {s["key"] for s in head["sources"]}
        for r in recs:
            self.assertEqual(R.recipe_status(r), "SHARE_ALIKE", r["originalId"])
            self.assertIn(r["sourceKey"], keys)
            self.assertTrue(r["textLanguage"] and r["textLanguage"] != "ko", r["originalId"])
            self.assertTrue(r["source"]["url"].startswith("https://") and r["source"]["attribution"], r["originalId"])
            self.assertTrue(r["ingredients"] and r["steps"] and not r.get("cover"), r["originalId"])
            text = " ".join([r["title"]] + [i["name"] for i in r["ingredients"]] + [s["text"] for s in r["steps"]])
            self.assertFalse(W.FORBID.search(text) or W.HAZARD.search(text), r["originalId"])
        with open(W.LEDGER, encoding="utf-8-sig", newline="") as f:
            self.assertEqual(sum(1 for _ in csv.reader(f)) - 1, len(recs))


if __name__ == "__main__":
    unittest.main()
