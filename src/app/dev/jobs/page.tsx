import { notFound, redirect } from "next/navigation";
import { localDevelopmentAuthorised } from "@/lib/enquiry";

export const dynamic = "force-dynamic";

export default function DevJobsRedirectPage() {
  if (!localDevelopmentAuthorised()) notFound();
  redirect("/jobs/preview");
}
