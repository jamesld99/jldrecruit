import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import {
  deliverDiscovery,
  discoveryRecordForExpiry,
  planDiscovery,
} from "@/lib/discovery";
import { closingDateHasPassed, getVacancies, londonDateString } from "@/lib/vacancies";

async function runScheduledCheck(request: Request) {
  const secret = process.env.CRON_SECRET;

  if (!secret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const authHeader = request.headers.get("authorization");
  const token = authHeader?.replace(/^Bearer\s+/i, "");

  if (token !== secret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  revalidateTag("jobs");
  revalidateTag("google-reviews");
  revalidatePath("/");
  revalidatePath("/jobs");
  revalidatePath("/jobs/[slug]", "page");
  revalidatePath("/recruitment/[slug]", "page");
  revalidatePath("/locations/[slug]", "page");
  revalidatePath("/sitemap.xml");

  const today = londonDateString();
  const expired = getVacancies()
    .map((vacancy) => discoveryRecordForExpiry(vacancy.slug, vacancy.closingOn, today))
    .filter((record) => record !== null);
  const plan = planDiscovery(expired);
  const delivery = await deliverDiscovery();

  return NextResponse.json({
    revalidated: true,
    timestamp: new Date().toISOString(),
    expired: expired.filter((record) => closingDateHasPassed(record.version.replace("expired-", ""), today)).length,
    discovery: { sent: delivery.sent, planned: plan.indexingApi.length },
  });
}

export function GET(request: Request) {
  return runScheduledCheck(request);
}

export function POST(request: Request) {
  return runScheduledCheck(request);
}
