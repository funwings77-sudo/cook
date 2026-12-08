import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { Suspense } from "react";
import { SignupForm } from "./SignupForm";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("가입하기"), robots: { index: false } });
}

export default function SignupPage() {
  return <Suspense><SignupForm /></Suspense>;
}
