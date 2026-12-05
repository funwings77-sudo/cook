"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Loading } from "@/components/ui";
import { homeFor, useAuth } from "@/lib/auth";

export default function Home() {
  const { ready, user } = useAuth();
  const router = useRouter();
  useEffect(() => { if (ready) router.replace(homeFor(user)); }, [ready, user, router]);
  return <div className="mx-auto max-w-md px-6 py-24"><Loading rows={2} label="이동 중" /></div>;
}
