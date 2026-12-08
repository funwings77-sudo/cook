import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { MyTestersClient } from "./MyTestersClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("내 체험단") });
}

export default function MyTestersPage() {
  return <MyTestersClient />;
}
