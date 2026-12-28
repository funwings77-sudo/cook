import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };
function base({ size = 24, ...rest }: P) {
  return { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true, ...rest };
}
export const HomeIcon = (p: P) => (<svg {...base(p)}><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /></svg>);
export const SearchIcon = (p: P) => (<svg {...base(p)}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>);
export const PotIcon = (p: P) => (<svg {...base(p)}><path d="M4 10h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z" /><path d="M2 10h20" /><path d="M9 6c0-1 1-2 1-3M14 6c0-1 1-2 1-3" /></svg>);
export const UserIcon = (p: P) => (<svg {...base(p)}><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>);
export const ArrowRight = (p: P) => (<svg {...base(p)}><path d="M5 12h14M13 6l6 6-6 6" /></svg>);
export const ArrowLeft = (p: P) => (<svg {...base(p)}><path d="M19 12H5M11 6l-6 6 6 6" /></svg>);
export const CheckIcon = (p: P) => (<svg {...base(p)}><path d="M5 12l5 5 9-10" /></svg>);
export const ClockIcon = (p: P) => (<svg {...base(p)}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>);
export const EyeIcon = ({ off, ...p }: P & { off?: boolean }) => (<svg {...base(p)}><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3" />{off && <path d="M4 4l16 16" />}</svg>);
export const HeartIcon = ({ filled, ...p }: P & { filled?: boolean }) => (<svg {...base(p)} fill={filled ? "currentColor" : "none"}><path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z" /></svg>);
export const MicIcon = (p: P) => (<svg {...base(p)}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>);
export const SpeakerIcon = ({ on, ...p }: P & { on?: boolean }) => (<svg {...base(p)}><path d="M4 9h3l5-4v14l-5-4H4z" />{on ? <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" /> : <path d="M16 9l5 6M21 9l-5 6" />}</svg>);
export const XIcon = (p: P) => (<svg {...base(p)}><path d="M6 6l12 12M18 6L6 18" /></svg>);
export const PlusIcon = (p: P) => (<svg {...base(p)}><path d="M12 5v14M5 12h14" /></svg>);
export const MinusIcon = (p: P) => (<svg {...base(p)}><path d="M5 12h14" /></svg>);
export const StarIcon = ({ filled, ...p }: P & { filled?: boolean }) => (<svg {...base(p)} fill={filled ? "currentColor" : "none"}><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" /></svg>);
export const LockIcon = (p: P) => (<svg {...base(p)}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>);
export const BreadIcon = (p: P) => (<svg {...base(p)}><path d="M5 11a4 4 0 0 1 2-7.5h10A4 4 0 0 1 19 11v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z" /><path d="M10 9v2M14 9v2" /></svg>);
export const JarIcon = (p: P) => (<svg {...base(p)}><path d="M8 3h8v3H8z" /><path d="M7 6h10l1 3v10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V9z" /><path d="M8 13c2 1 6 1 8 0" /></svg>);
export const ChevronDown = (p: P) => (<svg {...base(p)}><path d="M6 9l6 6 6-6" /></svg>);
export const ShieldIcon = (p: P) => (<svg {...base(p)}><path d="M12 3l8 3v6c0 4.5-3.5 8-8 9-4.5-1-8-4.5-8-9V6z" /><path d="M9 12l2 2 4-4" /></svg>);
export const BellIcon = (p: P) => (<svg {...base(p)}><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 21h4" /></svg>);
export const PanelIcon = (p: P) => (<svg {...base(p)}><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M9 4v16" /></svg>);
export const CameraIcon = (p: P) => (<svg {...base(p)}><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>);
export const SparkleIcon = (p: P) => (<svg {...base(p)}><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /><path d="M19 16l.7 1.8 1.8.7-1.8.7L19 21l-.7-1.8-1.8-.7 1.8-.7z" /></svg>);
export const ShareIcon = (p: P) => (<svg {...base(p)}><circle cx="18" cy="5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="19" r="2.5" /><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4" /></svg>);
export const PlayIcon = (p: P) => (<svg {...base(p)}><path d="M8 5.5v13l10-6.5z" fill="currentColor" /></svg>);
export const ChatIcon = (p: P) => (<svg {...base(p)}><path d="M4 5h16v11H9l-5 4z" /></svg>);
export const ListIcon = (p: P) => (<svg {...base(p)}><rect x="3" y="5" width="6" height="6" rx="1.5" /><rect x="3" y="13" width="6" height="6" rx="1.5" /><path d="M12 7h9M12 15h9" /></svg>);
export const GridIcon = (p: P) => (<svg {...base(p)}><rect x="4" y="4" width="7" height="7" rx="2" /><rect x="13" y="4" width="7" height="7" rx="2" /><rect x="4" y="13" width="7" height="7" rx="2" /><rect x="13" y="13" width="7" height="7" rx="2" /></svg>);
export const ArrowUpRight = (p: P) => (<svg {...base(p)}><path d="M7 17L17 7M8 7h9v9" /></svg>);
export const FlameIcon = (p: P) => (<svg {...base(p)}><path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.2 1-3.6 2-4.6.3 1.6 1.2 2.6 2.2 2.6C10.6 8.6 11.2 5.5 12 3z" /></svg>);
export const CartIcon = (p: P) => (<svg {...base(p)}><path d="M3 4h2l2.2 11h10.6L20 7H6.2" /><circle cx="9" cy="19.5" r="1.4" /><circle cx="17" cy="19.5" r="1.4" /></svg>);
export const SwapIcon = (p: P) => (<svg {...base(p)}><path d="M7 4L3 8l4 4M3 8h14M17 12l4 4-4 4M21 16H7" /></svg>);
export const CalendarIcon = (p: P) => (<svg {...base(p)}><rect x="4" y="5" width="16" height="15" rx="3" /><path d="M8 3v4M16 3v4M4 10h16" /></svg>);
export const SendIcon = (p: P) => (<svg {...base(p)}><path d="M5 12h13M12 5l7 7-7 7" /></svg>);
export const ChevronRight = (p: P) => (<svg {...base(p)}><path d="M9 6l6 6-6 6" /></svg>);
export const ChevronLeft = (p: P) => (<svg {...base(p)}><path d="M15 6l-6 6 6 6" /></svg>);
export const FilterIcon = (p: P) => (<svg {...base(p)}><path d="M4 5h16l-6 7.5V19l-4 1.5v-8z" /></svg>);
export const MoreIcon = (p: P) => (<svg {...base(p)}><circle cx="5" cy="12" r="1.3" fill="currentColor" /><circle cx="12" cy="12" r="1.3" fill="currentColor" /><circle cx="19" cy="12" r="1.3" fill="currentColor" /></svg>);
export const BulbIcon = (p: P) => (<svg {...base(p)}><path d="M9 18h6M10 21h4" /><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" /></svg>);
/** v8 홈 분류 원(DESIGN §17.4) */
export const BowlIcon = (p: P) => (<svg {...base(p)}><path d="M3 11h18a9 9 0 0 1-18 0z" /><path d="M8 7c0-1.5 1-2 1-3.5M12 7c0-1.5 1-2 1-3.5M16 7c0-1.5 1-2 1-3.5" /><path d="M9 20h6" /></svg>);
export const UtensilsIcon = (p: P) => (<svg {...base(p)}><path d="M7 3v8M4.5 3v5a2.5 2.5 0 0 0 5 0V3M7 11v10" /><path d="M17 21V3c-2 1.5-3 4-3 7v3h3" /></svg>);
export const FishIcon = (p: P) => (<svg {...base(p)}><path d="M3 12c3-4.5 7-6 11-6 3 0 5 2 7 6-2 4-4 6-7 6-4 0-8-1.5-11-6z" /><path d="M3 12l-1-3M3 12l-1 3" /><circle cx="16" cy="11" r="0.9" fill="currentColor" /></svg>);
export const LeafIcon = (p: P) => (<svg {...base(p)}><path d="M5 19c0-8 5-14 15-14 0 10-6 15-13 15" /><path d="M5 19c3-4 6-7 10-9" /></svg>);
export const ArrowUpRightIcon = (p: P) => (<svg {...base(p)}><path d="M7 17L17 7M9 7h8v8" /></svg>);
export const PeopleIcon = (p: P) => (<svg {...base(p)}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c1-3.5 3.5-5.5 6.5-5.5s5.5 2 6.5 5.5" /><path d="M15.5 4.8a3.5 3.5 0 0 1 0 6.4M17.5 14.8c2 .8 3.4 2.5 4 5.2" /></svg>);
export const GaugeIcon = (p: P) => (<svg {...base(p)}><path d="M12 3l9 9-9 9-9-9z" /><path d="M12 8v5" /><circle cx="12" cy="16" r="0.9" fill="currentColor" /></svg>);
/** 가져오기: 받침 위로 내려오는 화살표 */
export const ImportIcon = (p: P) => (<svg {...base(p)}><path d="M12 3v11M7.5 9.5L12 14l4.5-4.5" /><path d="M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" /></svg>);
export const FridgeIcon = (p: P) => (<svg {...base(p)}><rect x="6" y="2.5" width="12" height="19" rx="2.5" /><path d="M6 10h12M9 6v2M9 13v3" /></svg>);
