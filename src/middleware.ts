import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const REDIRECT_301_MAP: Record<string, string> = {
  "/jobseekers": "/job-seekers",
  "/jobs/vehicle-technician-mot-plymouth": "/jobs",
  "/jobs/vehicle-technician-mot-exeter": "/jobs",
  "/jobs/vehicle-technician-mot-st-austell": "/jobs",
  "/jobs/vehicle-technician-mot-truro": "/jobs",
  "/services/temporary-recruitment": "/employers",
};

function normalizePath(pathname: string) {
  return pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
}

function withProductionHsts(response: NextResponse, request: NextRequest) {
  const host = request.headers.get("host")?.split(":")[0];
  if (host === "jldrecruit.co.uk" || host === "www.jldrecruit.co.uk") {
    response.headers.set("Strict-Transport-Security", "max-age=31536000");
  }
  return response;
}

export function middleware(request: NextRequest) {
  const pathname = normalizePath(request.nextUrl.pathname);
  const destination = REDIRECT_301_MAP[pathname];

  if (!destination) {
    return withProductionHsts(NextResponse.next(), request);
  }

  const url = request.nextUrl.clone();
  url.pathname = destination;
  url.search = "";

  return withProductionHsts(NextResponse.redirect(url, 301), request);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|txt|xml)$).*)"],
};
