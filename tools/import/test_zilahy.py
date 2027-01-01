"""질러히 요리책 읽기 시험 — python -X utf8 test_zilahy.py"""
import unittest

import wikibooks_originals as W
import zilahy as Z


def read(name, body, section="Levesek"):
    return Z.recipe(f"Zilahy Ágnes/{section}/{name}", "1", "2", "__NOTOC__<!-- '''Nem szerkeszthető!''' -->\n{{Szk-Zilahycím}}\n{{idézet|" + body + "| }}", W)


class Zilahy(unittest.TestCase):
    BODY = "'''A barna-leves'''\n\n(Erdélyi étel.)\n\nEgy edénybe tegyünk diónyi zsírt, két fej vereshagymát és egy csésze lisztet. Sózzuk meg.\n\nFőzzük fél óráig, aztán tört borssal és zöldpetrezselyemmel tálaljuk fel melegen."

    def test_본문에_나온_재료만_적고_분량은_비워_둔다(self):
        r, why = read("Barna-leves", self.BODY)
        self.assertIsNone(why)
        self.assertEqual(r["i"], ["zsír", "vöröshagyma", "liszt", "só", "bors", "zöldpetrezselyem"])  # '호두만 한(diónyi)' 은 재료가 아니다
        self.assertTrue(all(x["amount"] is None for x in r["ing"]))

    def test_비슷한_낱말을_재료로_잘못_읽지_않는다(self):
        self.assertEqual(Z.foods("A tésztát meggyúrjuk liszttel, tört borsót is teszünk, tea tészta mellé, kávé-pörkölőben, tojásnyi zsírral."), ["liszt", "zsír"])

    def test_제목과_단계(self):
        r, _ = read("Barna-leves", self.BODY)
        self.assertEqual((r["t"], len(r["s"]), r["course"]), ("Barna-leves", 2, "SOUP"))
        self.assertTrue(r["s"][0].startswith("(Erdélyi étel.) Egy edénybe"))

    def test_위험한_것과_레시피가_아닌_것은_뺀다(self):
        self.assertEqual(read("Uborka", self.BODY.replace("lisztet", "lisztet és timsót"), "Befőttek")[1], "UNSAFE")
        self.assertEqual(read("Kéménytűz", self.BODY, "Tanácsok")[1], "NOT_A_RECIPE")
        self.assertEqual(read("Keserűgomba", self.BODY, "Előételek")[1], "WILD_MUSHROOM")

    def test_출처에_저자와_책을_밝힌다(self):
        r, _ = read("Barna-leves", self.BODY)
        rec, why = W.record(r)
        self.assertIsNone(why)
        self.assertEqual((rec["country"], rec["sourceKey"], rec["textLanguage"]), ("HU", "WIKIBOOKS_HU_ZILAHY", "hu"))
        self.assertIn("1892", rec["source"]["attribution"])


if __name__ == "__main__":
    unittest.main()
