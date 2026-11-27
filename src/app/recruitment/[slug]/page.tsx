import { notFound } from "next/navigation";
import { connection } from "next/server";
import {
  SeoLandingPage,
  createSeoMetadata,
  type SeoLandingContent,
} from "@/components/SeoLandingPage";
import { withFixtureRequest } from "@/lib/fixture-request";
import { getJobs } from "@/lib/jobs";
import { jobsForRecruitmentPage } from "@/lib/location-jobs";
import { getRecruitmentPage } from "@/lib/recruitment-pages";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: Props) {
  await connection();
  const { slug } = await params;
  const page = getRecruitmentPage(slug);
  if (!page) return {};

  const content: SeoLandingContent = {
    ...page,
    heroEyebrow: page.heroEyebrow,
    pagePath: `/recruitment/${page.slug}`,
    breadcrumbParent: { name: "Sectors", url: "/sectors" },
  };

  return createSeoMetadata(content);
}

export default async function RecruitmentPage({ params }: Props) {
  await connection();
  const { slug } = await params;
  const page = getRecruitmentPage(slug);

  if (!page) notFound();

  const matches = jobsForRecruitmentPage(page.slug, await withFixtureRequest(() => getJobs())).slice(0, 6);
  const content: SeoLandingContent = {
    ...page,
    pagePath: `/recruitment/${page.slug}`,
    breadcrumbParent: { name: "Sectors", url: "/sectors" },
    currentVacancies: matches.map((job) => ({
      title: job.title,
      href: `/jobs/${job.slug}`,
      meta: [job.location, job.salary].filter(Boolean).join(" · "),
    })),
  };

  return <SeoLandingPage content={content} />;
}
