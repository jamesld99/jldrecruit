import { headers } from "next/headers";
import { localRequestAuthorityValues, runWithFixtureRequest } from "@/lib/enquiry";

async function requestAllowsHeaders() {
  try {
    const headerList = await headers();
    return localRequestAuthorityValues(
      headerList.get("host"),
      "http://127.0.0.1/",
      headerList.get("x-forwarded-host"),
      headerList.get("forwarded")
    );
  } catch {
    return false;
  }
}

/** Reads this request, then runs the data lookup inside that decision. */
export async function withFixtureRequest<T>(fn: () => T) {
  const allowed = await requestAllowsHeaders();
  return runWithFixtureRequest(allowed, fn);
}
