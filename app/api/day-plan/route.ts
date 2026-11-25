import { NextResponse } from "next/server";
import { getDayPlan } from "@/lib/day-plan";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await getDayPlan());
}
