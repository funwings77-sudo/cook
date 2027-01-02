package com.sotdam.api.worldmap;

import com.sotdam.api.recipe.RecipeIndex;
import java.util.regex.Pattern;

/** 지도 핀의 음식 종류. 레시피에 적힌 종류 · 제목 · 재료로 정하고, 알 수 없으면 ETC(지어내지 않는다) */
enum FoodType {
    SOUP, RICE, MEAT, SEA, SIDE, BAKE, DRINK, ETC;

    // '게' · '굴' · '닭'처럼 짧은 말은 다른 낱말에 섞이지 않게 앞뒤를 본다
    private static final Pattern SEAFOOD = Pattern.compile("생선|새우|연어|참치|대구(?!경)|고등어|오징어|문어|낙지|주꾸미|조개|홍합|바지락|가리비|전복|랍스터|바닷가재|꽃게|대게|게살|굴(?=[\\s,|()]|$)|멸치|청어|정어리|숭어|도미|농어|광어|가자미|갈치|꽁치|장어|해물|해산물|어묵|송어|잉어|명태|동태|황태|철갑상어|앤초비|안초비");
    private static final Pattern MEATY = Pattern.compile("소고기|쇠고기|돼지|닭|양고기|오리(?!엔|지|너|건)|칠면조|토끼고기|베이컨|소시지|갈비|삼겹|등심|안심|고기|미트볼|스테이크|불고기|족발|간 고기|염소");

    static FoodType of(RecipeIndex.Row r) {
        String c = r.course() == null ? "" : r.course();
        switch (c) {
            case "DRINK" -> { return DRINK; }
            case "BREAD", "DESSERT" -> { return BAKE; }
            case "SOUP", "NOODLE" -> { return SOUP; }
            case "RICE" -> { return RICE; }
            case "SIDE", "SALAD", "SAUCE", "PRESERVE" -> { return SIDE; }
            default -> { }
        }
        if ("BAKING".equals(r.category())) return BAKE;
        if (!"MAIN".equals(c) || r.untranslated()) return ETC;
        for (String t : new String[] {r.title(), r.ingredientNames()}) {
            boolean sea = SEAFOOD.matcher(t).find(), meat = MEATY.matcher(t).find();
            if (sea != meat) return sea ? SEA : MEAT;
            if (sea) return t.equals(r.title()) ? SEA : MEAT;
        }
        return ETC;
    }
}
