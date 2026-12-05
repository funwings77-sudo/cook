import { router, type Href } from "expo-router";
import type { NotificationType } from "@sotdam/shared";
import { isV4Notification, v4NotificationFallback } from "./v4labels";

/**
 * 알림·푸시의 link(웹 경로 또는 sotdam:// 주소)를 앱 화면으로 바꾼다.
 * 앱에 없는 화면(스튜디오·콘솔 등)은 null → 알림함에 머문다.
 */
export function linkToHref(link?: string | null): Href | null {
  if (!link) return null;
  let path = link.trim();
  path = path.replace(/^sotdam:\/\//, "/").replace(/^https?:\/\/[^/]+/, "").split("#")[0];
  const [pathname, query = ""] = path.split("?");
  const qs = new URLSearchParams(query);
  const seg = pathname.split("/").filter(Boolean);
  const [a, b, c] = seg;
  switch (a) {
    case undefined:
      return "/";
    case "recipes":
    case "recipe":
      return b ? { pathname: "/recipe/[id]", params: { id: b } } : "/search";
    case "classes":
      return b ? { pathname: "/classes/[id]", params: { id: b } } : "/classes";
    case "experiences":
      return b ? { pathname: "/experiences/[id]", params: { id: b } } : "/experiences";
    case "cook":
      return b ? { pathname: "/cook/[id]", params: { id: b } } : null;
    case "checkout":
      // /checkout/{orderNo} · /checkout/success?orderNo=
      if (b && b !== "success" && b !== "fail") return { pathname: "/checkout-result", params: { orderNo: b } };
      return qs.get("orderNo") ? { pathname: "/checkout-result", params: { orderNo: qs.get("orderNo")! } } : null;
    case "checkout-result":
      return qs.get("orderNo") ? { pathname: "/checkout-result", params: { orderNo: qs.get("orderNo")!, status: qs.get("status") ?? "" } } : null;
    // ── v4
    case "lives":
      if (b === "mine") return "/lives/mine";
      return b ? { pathname: "/lives/[id]", params: { id: b } } : "/lives";
    case "testers":
    case "tester-campaigns":
      if (b === "mine") return "/testers/mine";
      return b ? { pathname: "/testers/[id]", params: { id: b } } : "/testers";
    case "magazine":
      return b ? { pathname: "/magazine/[slug]", params: { slug: b } } : "/magazine";
    case "brew-recipes":
      return b ? { pathname: "/brew-recipes/[id]", params: { id: b } } : "/brew-recipes";
    case "drinks":
      return b ? { pathname: "/drinks/[slug]", params: { slug: b } } : "/drinks";
    case "shop":
    case "products":
      return b && /^\d+$/.test(b) ? { pathname: "/products/[id]", params: { id: b } } : null;
    case "barcode":
      return "/barcode";
    case "coupons":
      return "/coupons";
    case "inventory":
      return "/inventory";
    case "tastings":
      return "/tastings";
    case "me":
      if (b === "lives") return "/lives/mine";
      if (b === "coupons") return "/coupons";
      if (b === "testers" || b === "tester-applications") return "/testers/mine";
      if (b === "tastings") return "/tastings";
      if (b === "inventory") return "/inventory";
      if (b === "brew-recipes") return "/brew-recipes";
      if (b === "orders" || b === "payments") return { pathname: "/orders", params: { tab: "orders" } };
      if (b === "bookings") return { pathname: "/orders", params: { tab: "bookings" } };
      if (b === "notifications") return "/inbox";
      // BATCH_STEP · STARTER_FEED: /me/batches/{id}
      if (b === "batches") return c ? { pathname: "/batch/[id]", params: { id: c } } : "/kitchen";
      if (b === "pantry" || b === "cooks") return "/kitchen";
      if (b === "shopping") return "/shopping";
      if (b === "meal-plan" || b === "plan") return "/meal-plan";
      if (b === "collections") return c ? { pathname: "/collections/[id]", params: { id: c } } : "/collections";
      if (b === "recipes") return "/my-recipes";
      if (b === "applications") return "/jobs/applications";
      if (b === "certificates") return "/certificates";
      if (b === "feed" || b === "following") return "/following";
      // TEAM_INVITE: /me/team → 나 화면의 초대 배너
      return "/me";
    case "plan":
    case "meal-plan":
      return "/meal-plan";
    case "shopping":
      return "/shopping";
    case "community":
      // NEW_ANSWER · ANSWER_ACCEPTED: /community/threads/{id}
      if (b === "threads" && c) return { pathname: "/community/[id]", params: { id: c } };
      if (b && /^\d+$/.test(b)) return { pathname: "/community/[id]", params: { id: b } };
      return "/community";
    case "certificates":
      return b ? { pathname: "/certificates/[code]", params: { code: b } } : "/certificates";
    case "jobs":
      return b ? { pathname: "/jobs/[id]", params: { id: b } } : "/jobs";
    case "creators":
    case "creator":
    case "c":
      return b ? { pathname: "/creators/[handle]", params: { handle: b } } : null;
    case "guides":
      return b ? { pathname: "/guides/[slug]", params: { slug: b } } : "/guides";
    case "ingredients":
      return b ? { pathname: "/ingredients/[slug]", params: { slug: b } } : "/search";
    case "seasonal":
      return "/seasonal";
    case "ranking":
      return "/ranking";
    case "shorts":
      return "/shorts";
    case "tools":
      return "/tools";
    case "batches":
      return b ? { pathname: "/batch/[id]", params: { id: b } } : "/kitchen";
    case "kitchen":
      if (b === "inventory") return "/inventory";
      if (b === "tastings") return "/tastings";
      if (b === "batches" && c) return { pathname: "/batch/[id]", params: { id: c } };
      return "/kitchen";
    case "search":
      return qs.get("q") ? { pathname: "/search", params: { q: qs.get("q")! } } : "/search";
    case "pricing":
    case "subscribe":
    case "paywall":
      return "/paywall";
    default:
      return null;
  }
}

export function openLink(link?: string | null): boolean {
  const href = linkToHref(link);
  if (!href) return false;
  router.push(href);
  return true;
}

/** 알림 열기: 링크가 없거나 앱에 없는 화면이면 종류별 기본 화면으로(v4). */
export function openNotification(type: NotificationType | string | undefined, link?: string | null): boolean {
  if (openLink(link)) return true;
  if (type && isV4Notification(type as NotificationType)) return openLink(v4NotificationFallback[type as keyof typeof v4NotificationFallback]);
  return false;
}
