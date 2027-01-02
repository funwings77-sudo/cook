import { serverApi } from "@/lib/api";
import { serverFirst } from "@/lib/serverFirst";
import { HomeClient } from "./HomeClient";

export default async function HomePage() {
  const [feed, puzzle] = await Promise.all([serverFirst("home", () => serverApi.home()), serverFirst("puzzle", () => serverApi.puzzles.today())]);
  return <HomeClient initial={feed} puzzle={puzzle} />;
}
