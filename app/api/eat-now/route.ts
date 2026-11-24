import { NextResponse } from "next/server";
import { getEatNow } from "@/lib/eat-now";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await getEatNow());
}
