import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { Suspense } from "react";
import { LoginForm } from "./LoginForm";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("로그인"), robots: { index: false } });
}

export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>;
}
