import { headers } from "next/headers";
import { localRequestAuthority, runWithFixtureRequest } from "@/lib/enquiry";

async function requestAllowsHeaders() {
  try {
    const headerList = await headers();
    const host = headerList.get("host") ?? "";
    const forwarded = headerList.get("x-forwarded-host");
    const request = new Request("http://localhost/", {
      headers: {
        host,
        ...(forwarded ? { "x-forwarded-host": forwarded } : {}),
      },
    });
    return localRequestAuthority(request);
  } catch {
    return false;
  }
}

/** Reads this request, then runs the data lookup inside that decision. */
export async function withFixtureRequest<T>(fn: () => T) {
  const allowed = await requestAllowsHeaders();
  return runWithFixtureRequest(allowed, fn);
}
