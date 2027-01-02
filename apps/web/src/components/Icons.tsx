import type { SVGProps } from "react";
import { ICON_PATHS, emojiIcon, type IconKey } from "@sotdam/shared";

type P = Omit<SVGProps<SVGSVGElement>, "name"> & { size?: number };
/** 24칸을 꽉 채우는 면 그림이라 예전 선 그림보다 커 보인다 → 보이는 크기를 조금 줄여 맞춘다 */
const fit = (size: number) => (size >= 22 ? size - 3 : size >= 16 ? size - 1 : size);

/** 선 아이콘(DESIGN §28, 그림: Flaticon UIcons — packages/shared/src/iconPaths.ts). exact 면 준 크기 그대로 */
export function Ic({ name, size = 24, exact, strokeWidth: _w, fill: _f, ...rest }: P & { name: IconKey; exact?: boolean }) {
  const s = exact ? size : fit(size);
  return <svg width={s} height={s} viewBox="0 0 24 24" fill="currentColor" aria-hidden {...rest} className={`shrink-0 ${rest.className ?? ""}`}><path d={ICON_PATHS[name]} /></svg>;
}
/** 그림 글자(이모지) 자리에 그리는 선 아이콘. 글자 크기 대신 size(px) */
export function Glyph({ e, size = 24, className, fallback }: { e?: string | null; size?: number; className?: string; fallback?: IconKey }) {
  return <Ic name={emojiIcon(e, fallback)} size={size} exact className={`inline-block align-[-0.15em] ${className ?? ""}`} />;
}

const mk = (name: IconKey) => (p: P) => <Ic name={name} {...p} />;
/** 꺼짐 표시: 그림 위에 빗금 하나 */
function Off({ name, size = 24, className }: P & { name: IconKey }) {
  const s = fit(size);
  return <svg width={s} height={s} viewBox="0 0 24 24" fill="currentColor" aria-hidden className={`shrink-0 ${className ?? ""}`}><path d={ICON_PATHS[name]} /><path d="M3 3l18 18" stroke="#fff" strokeWidth="5" /><path d="M3 3l18 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>;
}

export const HomeIcon = ({ filled, ...p }: P & { filled?: boolean }) => <Ic name={filled ? "homeFill" : "home"} {...p} />;
export const SearchIcon = ({ filled, ...p }: P & { filled?: boolean }) => <Ic name={filled ? "searchFill" : "search"} {...p} />;
export const UserIcon = ({ filled, ...p }: P & { filled?: boolean }) => <Ic name={filled ? "userFill" : "user"} {...p} />;
export const FridgeIcon = ({ filled, ...p }: P & { filled?: boolean }) => <Ic name={filled ? "fridgeFill" : "fridge"} {...p} />;
export const ImportIcon = ({ filled, ...p }: P & { filled?: boolean }) => <Ic name={filled ? "downloadBold" : "download"} {...p} />;
export const PotIcon = mk("pot");
export const ArrowRight = mk("arrowRight");
export const ArrowLeft = mk("arrowLeft");
export const CheckIcon = mk("check");
export const ClockIcon = mk("clock");
export const EyeIcon = ({ off, ...p }: P & { off?: boolean }) => (off ? <Off name="eye" {...p} /> : <Ic name="eye" {...p} />);
export const HeartIcon = ({ filled, ...p }: P & { filled?: boolean }) => <Ic name={filled ? "heartFill" : "heart"} {...p} />;
export const MicIcon = mk("mic");
export const SpeakerIcon = ({ on, ...p }: P & { on?: boolean }) => (on ? <Ic name="speaker" {...p} /> : <Off name="speaker" {...p} />);
export const XIcon = mk("close");
export const PlusIcon = mk("plus");
export const MinusIcon = mk("minus");
export const StarIcon = ({ filled, ...p }: P & { filled?: boolean }) => <Ic name={filled ? "starFill" : "star"} {...p} />;
export const LockIcon = mk("lock");
export const BreadIcon = mk("bread");
export const JarIcon = mk("jar");
export const ChevronDown = mk("chevronDown");
export const ChevronUp = mk("chevronUp");
export const ShieldIcon = mk("shieldCheck");
export const BellIcon = mk("bell");
export const PanelIcon = mk("list");
export const CameraIcon = mk("camera");
export const SparkleIcon = mk("sparkles");
export const ShareIcon = mk("share");
export const PlayIcon = mk("play");
export const PauseIcon = mk("pause");
export const ChatIcon = mk("comment");
export const ListIcon = mk("list");
export const GridIcon = mk("grid");
export const ArrowUpRight = mk("arrowUpRight");
export const ArrowUpRightIcon = ArrowUpRight;
export const FlameIcon = mk("flame");
export const CartIcon = mk("cart");
export const SwapIcon = mk("refresh");
export const CalendarIcon = mk("calendar");
export const SendIcon = mk("send");
export const ChevronRight = mk("chevronRight");
export const ChevronLeft = mk("chevronLeft");
export const FilterIcon = mk("sliders");
export const MoreIcon = mk("more");
export const BulbIcon = mk("help");
export const BowlIcon = mk("bowl");
export const UtensilsIcon = mk("bowl");
export const FishIcon = mk("fish");
export const LeafIcon = mk("leaf");
export const PeopleIcon = mk("users");
export const GaugeIcon = mk("chef");
/** 준 별점(읽기 전용): 채운 별 n개 + 빈 별 */
export const StarRow = ({ n, size = 15 }: { n: number; size?: number }) => (
  <span aria-hidden className="inline-flex gap-0.5 align-[-2px] text-star">{[1, 2, 3, 4, 5].map((k) => <Ic key={k} name={k <= n ? "starFill" : "star"} size={size} exact className={k <= n ? "" : "text-sd-stroke-contrast"} />)}</span>
);
