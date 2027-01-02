import type { Metadata } from "next";
import { tk } from "@sotdam/shared";
import { localeMeta } from "@/lib/serverLocale";
import { PlayRoomClient } from "./PlayRoomClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("놀이방"), description: tk("1분이면 끝나는 요리 놀이 54가지. 로그인 없이 누르기만 하면 돼요.") });
}

export default function PlayPage() {
  return <PlayRoomClient />;
}
