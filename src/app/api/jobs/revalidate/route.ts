import { timingSafeEqual } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { fetchCanonicalLive, runDiscoveryCycle } from "@/lib/discovery";
import { readLedger } from "@/lib/discovery-ledger";
import { getVacancies, londonDateString } from "@/lib/vacancies";

function authorized(request: Request, secret: string) {
  const header = request.headers.get("authorization");
  const expected = `Bearer ${secret}`;
  if (!header || header.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(header), Buffer.from(expected));
}

function privateJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

async function runScheduledCheck(request: Request) {
  const secret = process.env.CRON_SECRET;

  if (!secret || !authorized(request, secret)) {
    return privateJson({ error: "Unauthorized" }, 401);
  }

  revalidateTag("jobs");
  revalidateTag("google-reviews");
  revalidatePath("/");
  revalidatePath("/jobs");
  revalidatePath("/jobs/[slug]", "page");
  revalidatePath("/recruitment/[slug]", "page");
  revalidatePath("/locations/[slug]", "page");
  revalidatePath("/sitemap.xml");

  const ledgerPath = process.env.DISCOVERY_LEDGER_PATH;
  const ledger = ledgerPath ? await readLedger(ledgerPath) : undefined;
  const cycle = await runDiscoveryCycle({
    vacancies: getVacancies(),
    today: londonDateString(),
    ledger,
    ledgerPath,
    allowSend: false,
    fetchLive: fetchCanonicalLive,
  });

  return privateJson({
    revalidated: true,
    timestamp: new Date().toISOString(),
    discovery: {
      sent: false,
      planned: cycle.plan.indexNow.urlList.length,
      verified: cycle.plan.ignored.length + cycle.plan.indexNow.urlList.length,
    },
  });
}

export function GET(request: Request) {
  return runScheduledCheck(request);
}

export function POST(request: Request) {
  return runScheduledCheck(request);
}
