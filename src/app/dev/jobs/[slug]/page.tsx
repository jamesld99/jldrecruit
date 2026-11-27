import { notFound, redirect } from "next/navigation";
import { localDevelopmentAuthorised } from "@/lib/enquiry";
import { withFixtureRequest } from "@/lib/fixture-request";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string }>;
};

export default async function DevJobRedirectPage({ params }: Props) {
  const { slug } = await params;
  return withFixtureRequest(async () => {
    if (!localDevelopmentAuthorised()) notFound();
    redirect(`/jobs/preview/${slug}`);
  });
}
