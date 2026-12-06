import { WeeklyPlan } from "@/features/plan/WeeklyPlan";

/** 예전 경로(/meal-plan): 탭 '식단'과 같은 주간 식단 화면을 뒤로 가기와 함께 보여 준다. */
export default function MealPlanScreen() {
  return <WeeklyPlan back />;
}
