import { NextResponse } from "next/server";
import { isHostedDeployment } from "@/lib/enquiry";
import { latestExpiryNotifications } from "@/lib/jobs";

export async function GET() {
  if (isHostedDeployment() || process.env.VACANCY_EXPIRY_FIXTURE !== "local") {
    return new NextResponse(null, { status: 404 });
  }

  return NextResponse.json(
    {
      planned: latestExpiryNotifications(),
      sent: false,
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
