import { notFound, redirect } from "next/navigation";
import { localDevelopmentAuthorised } from "@/lib/enquiry";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string }>;
};

export default async function DevJobRedirectPage({ params }: Props) {
  if (!localDevelopmentAuthorised()) notFound();
  const { slug } = await params;
  redirect(`/jobs/preview/${slug}`);
}
