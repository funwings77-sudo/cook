"""넓게 읽기 시험 — python -X utf8 test_wide.py"""
import unittest

import wikibooks_originals as W
import wikibooks_wide as V


def read(lang, title, raw):
    return V.recipes(lang, title, "1", "1", W.clean(V.links_first(raw))[0], W)


class Wide(unittest.TestCase):
    def test_전각_괄호와_쌍반점_제목(self):
        r = read("ja", "料理本/肉じゃが", "== レシピ ==\n; 材料（4人分）\n:* [[../牛肉|牛肉]]（切り落とし） 300g\n:* じゃがいも 4個\n; 作り方\n:# 牛肉は食べやすい大きさに切る。\n:# 20分ほど煮込む。\n; ポイント\n:* 面取りをする\n")
        self.assertEqual(r[0]["i"], ["牛肉（切り落とし） 300g", "じゃがいも 4個"])
        self.assertEqual(len(r[0]["s"]), 2)

    def test_반죽과_소를_나눠_적은_글은_한_레시피(self):
        r = read("it", "Libro di cucina/Ricette/Torta", "== Ingredienti per la pasta ==\n* 300 g di farina\n* 2 uova\n== Preparazione della pasta ==\nImpastare la farina con le uova e far riposare.\n== Ingredienti per il ripieno ==\n* 200 g di ricotta\n== Preparazione del ripieno ==\nMescolare la ricotta e riempire la torta.\n")
        self.assertEqual((len(r), len(r[0]["i"]), len(r[0]["s"])), (1, 3, 2))

    def test_다른_요리는_나눈다(self):
        r = read("zh", "食谱/米浆", "==甜味==\n===食材===\n*米\n*糖\n===做法===\n#磨成細粉，加水與糖煮開。\n==鹹味==\n===食材===\n*米\n*肉\n===做法===\n#米先煮成稍微軟的白飯，再加肉。\n")
        self.assertEqual([x["t"] for x in r], ["米浆 — 甜味", "米浆 — 鹹味"])

    def test_틀에_든_숫자를_버리지_않는다(self):
        self.assertEqual(W.clean("Four à {{unité|180|°C}}, {{3/4}} tasse")[0], "Four à 180 °C, 3/4 tasse")

    def test_재료_목록이_없거나_순서가_없으면_넣지_않는다(self):
        self.assertEqual(read("da", "WikiKogebogen/Suppe", "===Suppe===\nNaar Suppen er afsiet, sættes den igjen paa Ilden med Ærter.\n"), [])
        self.assertEqual(read("fr", "Livre de cuisine/Irish stew", "== Ingrédients ==\n* 1 kg d'agneau\n* 2 oignons\n\n[[Catégorie:Ragoût]]"), [])

    def test_관련_글_링크는_순서가_아니다(self):
        r = read("fr", "Livre de cuisine/Foutou", "== Ingrédients ==\n* 1 kg d'igname\n* sel\n== Préparation ==\n# Cuire l'igname à l'eau puis piler.\n* [[Livre de cuisine/Cuisine ivoirienne|Cuisine ivoirienne]]\n")
        self.assertEqual(r[0]["s"], ["Cuire l'igname à l'eau puis piler."])

    def test_재료_표는_이름과_분량_칸을_읽는다(self):
        r = read("fa", "کتاب آشپزی/کیک", "== دستور شماره یک ==\nمواد لازم\n{| class=\"wikitable\"\n|-\n| '''ترتیب''' ||''' نام مادهٔ غذایی''' || '''مقدار'''\n|-\n|\" style=\"width:2em;\" \" |۱\n|\" style=\"width:8em;\" \" |کره\n|\" style=\"width:12em;\" \" |۱۰۰ گرم\n|-\n|\" style=\"width:2em;\" \" |۲\n|\" style=\"width:8em;\" \" |شکر\n|\" style=\"width:7em;\" \" | ۵۰ گرم\n|}\n== طرز تهیه ==\nکره و شکر را خوب مخلوط کنید و در فر بپزید.\n")
        self.assertEqual(r[0]["i"], ["کره: ۱۰۰ گرم", "شکر: ۵۰ گرم"])

    def test_도구_칸은_재료가_아니다(self):
        r = read("nl", "Kookboek/Marsepein", "==Wat heb je nodig==\n===Ingrediënten===\n* 50 gram amandelen\n* 50 gram {{Kb|poedersuiker}}\n\nEventueel kan er ook kristalsuiker of andere suiker met een grovere korrel gebruikt worden.\n===Benodigdheden===\n* kom\n* snijplank\n==Bereidingswijze==\n# Maal de amandelen fijn.\n# Kneed het mengsel goed door elkaar.\n")
        self.assertEqual((len(r), r[0]["i"], len(r[0]["s"])), (1, ["50 gram amandelen", "50 gram poedersuiker"], 2))

    def test_틀_칸의_사진이_뒤의_재료를_삼키지_않는다(self):
        r = read("fr", "Livre de cuisine/Pâte", "{{Photo cuisine\n|titre=Crêpes\n|photo=[[Image:Crepes.jpg|200px]]\n}}\nUne pâte.\n\n== Ingrédients ==\n[[Fichier:Autre.jpg|thumb|Crêpes.]]\n* 250 g de farine\n* 600 ml de lait\n\n== Préparation ==\n# Verser la farine et le lait dans un récipient puis mélanger.\n")
        self.assertEqual(r[0]["i"], ["250 g de farine", "600 ml de lait"])

    def test_온도표는_재료가_아니다(self):
        r = read("fa", "کتاب آشپزی/نان", "== دستور شماره یک ==\n* آرد ۳۰۰ گرم\n* شکر ۳۶ گرم\n* نمک ۵ گرم\n== دما و زمان ==\n* دمای فر ۱۸۰ درجه\n* زمان پخت ۱۲ دقیقه\n* دمای خمیر ۳۰ درجه\n\n۱. در داخل یک کاسه آرد و شکر و نمک را خوب مخلوط می‌کنیم و سپس خمیر را ورز می‌دهیم تا یکدست شود و در فر می‌پزیم. بعد از آن نان را سرد کرده و با چای برای مهمان سرو می‌کنیم.\n")
        self.assertEqual(r[0]["i"], ["آرد ۳۰۰ گرم", "شکر ۳۶ گرم", "نمک ۵ گرم"])

    def test_칵테일_모음은_하나씩_나눈다(self):
        one = "===%s===\n{{Cocktail\n|ingredienti=\n* 1/3 [[w:Gin|gin]]\n* 2/3 succo\n|mix=Shaker\n|bicchiere=Coppetta\n|note=Shakerare con ghiaccio e servire.\n|quando=sempre\n}}\n\n"
        r = V.cocktails("Libro di cucina/Cocktail", "1", "1", one % "[[w:Alba|Alba]]" + one % "Aperol Sour" + "==B==\n" + one % "Bruma", W)
        self.assertEqual([x["t"] for x in r], ["Alba", "Bruma"])
        self.assertEqual((r[0]["i"], r[0]["s"]), (["1/3 gin", "2/3 succo"], ["Mix: Shaker. Bicchiere: Coppetta.", "Shakerare con ghiaccio e servire."]))


if __name__ == "__main__":
    unittest.main()
