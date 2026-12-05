import type { Metadata } from "next";
import { MyTestersClient } from "./MyTestersClient";

export const metadata: Metadata = { title: "내 체험단" };

export default function MyTestersPage() {
  return <MyTestersClient />;
}
