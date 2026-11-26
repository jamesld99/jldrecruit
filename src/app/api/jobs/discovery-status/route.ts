import { NextResponse } from "next/server";
import { localQaAuthorised, localRequestAuthority } from "@/lib/enquiry";
import { latestExpiryNotifications } from "@/lib/jobs";

export async function GET(request: Request) {
  if (
    !localQaAuthorised() ||
    process.env.VACANCY_EXPIRY_FIXTURE !== "local" ||
    !localRequestAuthority(request)
  ) {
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
