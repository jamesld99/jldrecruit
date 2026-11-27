import { notFound, redirect } from "next/navigation";
import { localDevelopmentAuthorised } from "@/lib/enquiry";
import { withFixtureRequest } from "@/lib/fixture-request";

export const dynamic = "force-dynamic";

export default async function DevJobsRedirectPage() {
  return withFixtureRequest(async () => {
    if (!localDevelopmentAuthorised()) notFound();
    redirect("/jobs/preview");
  });
}
