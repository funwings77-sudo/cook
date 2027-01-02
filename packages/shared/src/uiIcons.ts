import type { IconKey } from "./iconPaths.ts";
import type { StepAction } from "./stepScene.ts";

/** 할 일 → 선 아이콘(DESIGN §28). 웹과 앱이 같이 쓴다 */
export const STEP_ACTION_ICON: Record<StepAction, IconKey> = {
  WASH: "water", PEEL: "knife", TRIM: "knife", DRY: "sun", CUT: "knife", BLEND: "bowl", MASH: "bowl", MIX: "drops", KNEAD: "hand", SHAPE: "hand", MARINATE: "bowl", SOAK: "water",
  DRAIN: "drops", WAIT: "clock", COOL: "clock", FRIDGE: "fridge", PREHEAT: "thermometer", OVEN: "flame", PAN: "flame", STIRFRY: "flame", FRY: "flame", HEAT: "flame", BOIL: "pot",
  BLANCH: "pot", SIMMER: "pot", STEAM: "pot", RICE: "rice", MICROWAVE: "clock", COOK: "pot", ADD: "bowl", TOP: "plus", COAT: "bowl", ROLL: "hand", FLIP: "refresh", OFF: "check", SPRINKLE: "salt", BRUSH: "drops", PLATE: "bowl", PREP: "list",
};

/** 놀이마다 쓰는 선 아이콘(DESIGN §28) */
const GAME_ICON: Record<string, IconKey> = {
  world: "globe", quest: "pin", cross: "pencil", story: "home", boss: "pot",
  cup: "bowl", type: "pot", fortune: "star", ladder: "list", updown: "arrowUpRight", rps: "hand", longer: "clock",
  stack: "cookie", heat: "flame", cut: "knife", jeon: "sun", catch: "boxOpen", whack: "pot", toast: "bread", run: "egg", pour: "glass", skewer: "skewer",
  pop: "drops", match3: "grid", sort: "bottle", merge: "bowl", fridge: "fridge", g2048: "rice", flood: "water",
  swap: "film", slide: "arrowRight", sudoku: "apps", mine: "spicy", lights: "bolt", hanoi: "box", shop: "cart", ttt: "check", bingo: "snowflake",
  odd: "eye", spot: "search", count: "calculator", cups: "rice", numbers: "megaphone", serve: "bell", pair: "heart",
  chosung: "comment", zoom: "help", shadow: "carrot", three: "cabbage", ox: "check", spell: "grid", search: "search", put: "pot", order: "recipeBook",
};
export const gameIcon = (code: string): IconKey => GAME_ICON[code] ?? "dice";
