import { memo } from "react";
import { Text, View, type StyleProp, type TextStyle } from "react-native";
import type { Ionicons as IoniconsFont } from "@expo/vector-icons";
import { emojiIcon, type IconKey } from "@sotdam/shared";
import glyphs from "./iconGlyphs.json";

/**
 * 선 아이콘(DESIGN §28, 웹 components/Icons.tsx 와 같은 그림). 그림 파일은 글꼴(assets/fonts/SotdamIcons.ttf) 하나로 담는다.
 * 만드는 법: tools/icons/build_font.py
 */
export const Ic = memo(function Ic({ name, size = 22, color, style, label }: { name: IconKey; label?: string; size?: number; color?: string; style?: StyleProp<TextStyle> }) {
  return (
    <Text
      accessible={!!label}
      accessibilityLabel={label}
      importantForAccessibility={label ? "yes" : "no"}
      allowFontScaling={false}
      selectable={false}
      style={[{ fontFamily: "SotdamIcons", fontSize: size, lineHeight: size, width: size, height: size, color: color ?? "#151412", textAlign: "center", includeFontPadding: false }, style]}
    >
      {String.fromCharCode((glyphs as Record<string, number>)[name] ?? glyphs.bowl)}
    </Text>
  );
});

/** 그림 글자로 적힌 자료(분류 · 재료 · 알림 …)를 선 아이콘으로 그린다 */
export const Glyph = ({ e, size = 22, color, style, fallback }: { e?: string | null; size?: number; color?: string; style?: StyleProp<TextStyle>; fallback?: IconKey }) =>
  <Ic name={emojiIcon(e, fallback)} size={size} color={color} style={style} />;

/** 준 별점(읽기 전용): 채운 별 n개 + 빈 별 */
export const StarRow = ({ n, size = 15 }: { n: number; size?: number }) => (
  <View style={{ flexDirection: "row", gap: 2 }}>{[1, 2, 3, 4, 5].map((k) => <Ic key={k} name={k <= n ? "starFill" : "star"} size={size} color={k <= n ? "#e59a00" : "#b9b5ac"} />)}</View>
);

/** 화면 코드가 쓰던 아이콘 이름 → 선 아이콘. 이름 뒤의 -outline 은 떼고 찾는다(하트 · 별 · 집 · 사람은 채움이 따로 있다) */
const MAP: Record<string, IconKey> = {
  heart: "heartFill", "heart-outline": "heart", star: "starFill", "star-outline": "star", home: "homeFill", "home-outline": "home",
  person: "user", search: "search", snow: "fridge", download: "download", "chevron-forward": "chevronRight", "chevron-back": "chevronLeft",
  "chevron-up": "chevronUp", "chevron-down": "chevronDown", "caret-up": "chevronUp", "caret-down": "chevronDown", "arrow-forward": "arrowRight", "arrow-back": "arrowLeft", "arrow-up": "chevronUp",
  close: "close", "close-circle": "close", add: "plus", "add-circle": "plus", remove: "minus", "remove-circle": "minus",
  checkmark: "check", "checkmark-circle": "check", "checkmark-done": "check", checkbox: "check", "radio-button-on": "check", "shield-checkmark": "shieldCheck",
  "lock-closed": "lock", wine: "bottle", images: "image", create: "pencil", camera: "camera", book: "book", library: "recipeBook", calendar: "calendar", tv: "video", videocam: "video", "videocam-off": "video",
  trash: "close", ticket: "ticket", sparkles: "sparkles", share: "share", "share-social": "share", restaurant: "pot", refresh: "refresh", gift: "gift", "folder-open": "box",
  cart: "cart", basket: "cart", bag: "cart", "bag-add": "cart", time: "clock", timer: "clock", alarm: "bell", ribbon: "graduation", "play-circle": "play", play: "play", pause: "pause", open: "arrowUpRight",
  notifications: "bell", "document-text": "document", document: "document", cube: "box", flask: "flask", "swap-horizontal": "refresh", "swap-vertical": "sliders", options: "sliders", funnel: "sliders", people: "users", newspaper: "book",
  "game-controller": "dice", flag: "flag", "ellipsis-horizontal": "more", earth: "globe", map: "pin", location: "pin", compass: "globe", chatbubbles: "comment", "chatbubble-ellipses": "comment", cafe: "mug", briefcase: "briefcase",
  water: "water", pizza: "bread", leaf: "leaf", flame: "flame", calculator: "calculator", mic: "mic", "mic-off": "mic", "cloud-offline": "help", "phone-portrait": "home", eye: "eye", "eye-off": "eye",
  "alert-circle": "help", warning: "help", "help-circle": "question", "information-circle": "help", list: "list", "list-circle": "list", grid: "apps", "volume-high": "speaker", "volume-mute": "speaker", "stop-circle": "pause",
  "thumbs-up": "heart", thermometer: "thermometer", "paper-plane": "send", send: "send", bulb: "help", language: "globe", hourglass: "clockThree", trophy: "trophy", shuffle: "dice", settings: "sliders", scan: "camera", barcode: "scale",
  pricetags: "tags", key: "key", "hardware-chip": "pot", "color-palette": "sun", clipboard: "document", speedometer: "scale", resize: "expand", receipt: "document", pint: "glass", "pie-chart": "scale", nutrition: "carrot",
  "git-commit": "drops", fish: "fish", film: "film", "file-tray-stacked": "jar", eyedrop: "drops", beaker: "flask",
};
type IoniconName = keyof typeof IoniconsFont.glyphMap;
export const iconKey = (name: string): IconKey => MAP[name] ?? MAP[name.replace(/-(outline|sharp)$/, "")] ?? "bowl";

/** 예전 이름 그대로 쓰는 아이콘(그림만 선 아이콘으로 바뀐다) */
type Props = { name: IoniconName; size?: number; color?: string; style?: StyleProp<TextStyle>; accessibilityLabel?: string };
const IoniconsView = ({ name, size = 22, color, style, accessibilityLabel }: Props) => <Ic name={iconKey(name)} size={size} color={color} style={style} label={accessibilityLabel} />;
export const Ionicons = Object.assign(IoniconsView, { glyphMap: {} as typeof IoniconsFont.glyphMap });
