import { redirect } from "next/navigation";

/** /fridge = 냉장고털기(지금 만들 수 있는 요리) */
export default function FridgePage() {
  redirect("/kitchen/cook-now");
}
