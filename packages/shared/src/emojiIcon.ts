import { ingredientEmoji } from "./dishArt";
import type { IconKey } from "./iconPaths";

/**
 * 그림 글자(이모지) → 선 아이콘(DESIGN §28). 목록 · 빈 화면 · 재료 칸에 이모지를 그리지 않고 같은 굵기의 선 아이콘으로 보여 준다.
 * 자료(서버 · 번역 · 재료 그림 규칙)에는 이모지가 그대로 남아 있고, 그릴 때만 바꾼다.
 */
const GROUPS: [IconKey, string][] = [
  ["pot", "🍲 🥘 🍛 ♨ 🫕"], ["rice", "🍚 🍙 🍘 🍱 🍣"], ["noodles", "🍜 🍝 🥢"], ["bowl", "🥣 🥄 🍽 🍴 🥟 🍢 🍡 🫔"], ["spicy", "🌶 🫚"],
  ["bread", "🍞 🥖 🥐 🥪 🥞 🧇 🍔 🌮 🌯 🫓 🧈 🍕"], ["cake", "🍰 🎂 🧁 🥧 🍮 🍨 🍦 🍧"], ["cookie", "🍪 🍩 🍫 🍬 🍭 🥠"],
  ["fish", "🐟 🐠 🦑 🦪 🦐 🦞 🦀 🍤 🐙 🍥"], ["drumstick", "🍗 🥩 🥓 🍖 🌭"], ["egg", "🥚 🍳"],
  ["cabbage", "🥬 🥗 🥦 🫑 🍆 🌽"], ["onion", "🧅 🧄"], ["carrot", "🥕"], ["potato", "🥔 🍠 🎃 🫘 🥜 🌰 🍄"], ["cucumber", "🥒"],
  ["strawberry", "🍓 🍎 🍏 🍅 🍒 🍇 🍑 🍉 🍈 🍌 🍍 🫐 🥭 🍐"], ["lemon", "🍋 🍊 🥝 🥑"], ["leaf", "🌿 🌱 🍃 🌶️🌿 ☘ 🍀"], ["wheat", "🌾"], ["salt", "🧂"],
  ["jar", "🫙 🍯 🥫"], ["water", "💧 🧊"], ["glass", "🥛 🥤 🧋 🧃 🍹"], ["tea", "🍵 ☕"], ["bottle", "🍶 🍷 🍺 🍻 🥂 🍾 🫗"], ["cube", "⬜ 🧀"],
  ["cart", "🛒"], ["box", "📦 🗃"], ["boxOpen", "📥"], ["book", "📖 📚 📕 📗"], ["document", "📰 📄 🧾 📜 📋"], ["pencil", "📝 ✏ 🖊"], ["calendar", "🗓 📅"],
  ["camera", "📷 📸"], ["image", "🖼"], ["film", "🎬 🎞"], ["video", "📺 🎥 📹"], ["graduation", "🎓 🏫"], ["comment", "💬 🗨"], ["briefcase", "💼 🏢"],
  ["snowflake", "❄ 🧊❄"], ["stamp", "🛂"], ["send", "📨 📮 💌 ✉"], ["check", "✅ ✓ ✔"], ["calculator", "🧮"], ["ticket", "🎟 🎫"], ["gift", "🎉 🎁 🎊"],
  ["chef", "👩‍🍳 🧑‍🍳 👨‍🍳 🎎"], ["globe", "🌏 🌍 🌎 🗺"], ["hand", "👋 👍 🤝 🙌"], ["clock", "🕰 ⏳ ⏱ ⏰ ⌛"], ["sparkles", "✦ ✨"], ["trophy", "🏆 🥇 🏁"],
  ["tags", "🏷"], ["thermometer", "🌡"], ["eye", "👀 👁"], ["heart", "🤍 ♡"], ["heartFill", "♥ ❤ 💛"], ["flask", "🧪 ⚗"], ["megaphone", "📣 📢"], ["bell", "🔔"],
  ["search", "🔍 🔎"], ["play", "▶"], ["key", "🔑"], ["flame", "🔥"], ["refresh", "🔁 🔄"], ["starFill", "⭐ ★ 🌟"], ["bolt", "⚡"], ["home", "🏡 🏠"],
  ["scale", "⚖ 💰 💳"], ["shield", "🛡"], ["lock", "🔒 🔞"], ["speaker", "🔊 🔇"], ["pin", "📍 📌 🏞"], ["question", "🥲 😢"], ["apps", "🧺"], ["help", "💡"], ["soap", "🧴 🧼"], ["users", "👥 👪"],
];
const bare = (s: string) => s.replace(/\uFE0F/g, "").trim();
const MAP = new Map<string, IconKey>();
for (const [key, list] of GROUPS) for (const e of list.split(" ")) if (!MAP.has(bare(e))) MAP.set(bare(e), key);

/** 모르는 그림 글자는 그릇 */
export const emojiIcon = (emoji: string | null | undefined, fallback: IconKey = "bowl"): IconKey => (emoji ? MAP.get(bare(emoji)) : undefined) ?? fallback;

/** 재료 이름 → 선 아이콘. 그림 글자 규칙(ingredientEmoji)에 없는 것만 이름으로 더 본다 */
const BY_NAME: [IconKey, RegExp][] = [
  ["jar", /된장|고추장|쌈장|춘장|청국장|미소|젓갈|액젓/], ["cucumber", /호박$/],
  ["wheat", /떡|쌀|보리|밀|메밀|귀리|조청|누룩/], ["leaf", /김$|미역|다시마|파래|나물|쑥|냉이|달래|깻잎|차$/], ["fish", /굴|조개|바지락|홍합|꼬막|명태|대구|고등어|오징어|멸치|전복|게$/],
  ["cabbage", /대파|쪽파|시금치|배추|상추|브로콜리|무$|순무|갓$|부추/], ["cube", /두부|묵|치즈/], ["salt", /소금|후추|가루/], ["water", /^물$|육수/],
];
export const ingredientIcon = (name: string): IconKey => {
  const n = name.replace(/\([^)]*\)/g, "").trim();
  return BY_NAME.find(([, re]) => re.test(n))?.[0] ?? emojiIcon(ingredientEmoji(n), "bowl");
};
