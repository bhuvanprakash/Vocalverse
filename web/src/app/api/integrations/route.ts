import { NextResponse } from "next/server";
import { integrations } from "@/lib/server/registry";

export const dynamic = "force-dynamic";
export const GET = () => NextResponse.json(integrations());
