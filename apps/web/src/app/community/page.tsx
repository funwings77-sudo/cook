import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { Suspense } from "react";
import { CommunityClient } from "./CommunityClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("커뮤니티"), description: tk("요리·제빵·발효 궁금한 것을 묻고 답해요. 구독 회원은 전문가에게 물을 수 있어요.") });
}

export default function CommunityPage() {
  return <Suspense><CommunityClient /></Suspense>;
}
