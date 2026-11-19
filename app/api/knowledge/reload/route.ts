import { NextResponse } from "next/server";
import { seedFromDisk } from "@/lib/knowledge";

export async function POST() {
  return NextResponse.json({ loaded: await seedFromDisk() });
}
