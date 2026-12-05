import type { Metadata } from "next";
import { Suspense } from "react";
import { SignupForm } from "./SignupForm";

export const metadata: Metadata = { title: "가입하기", robots: { index: false } };

export default function SignupPage() {
  return <Suspense><SignupForm /></Suspense>;
}
