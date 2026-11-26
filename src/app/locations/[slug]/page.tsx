import { notFound } from "next/navigation";
import { connection } from "next/server";
import {
  SeoLandingPage,
  createSeoMetadata,
  type SeoLandingContent,
} from "@/components/SeoLandingPage";
import { getJobs } from "@/lib/jobs";
import { jobsForLocationPage } from "@/lib/location-jobs";
import { getLocationPage } from "@/lib/location-pages";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: Props) {
  await connection();
  const { slug } = await params;
  const page = getLocationPage(slug);
  if (!page) return {};

  const content: SeoLandingContent = {
    slug: page.slug,
    metaTitle: page.metaTitle,
    metaDescription: page.metaDescription,
    keywords: page.keywords,
    heroEyebrow: `${page.role} Recruitment`,
    heroTitle: page.heroTitle,
    heroDescription: page.heroDescription,
    overview: page.overview,
    roles: page.roles,
    faqs: page.faqs,
    relatedLinks: page.relatedLinks,
    pagePath: `/locations/${page.slug}`,
    breadcrumbParent: { name: "UK Coverage", url: "/uk-coverage" },
  };

  return createSeoMetadata(content);
}

export default async function LocationPage({ params }: Props) {
  await connection();
  const { slug } = await params;
  const page = getLocationPage(slug);

  if (!page) notFound();

  const matches = jobsForLocationPage(page, await getJobs()).slice(0, 6);
  const content: SeoLandingContent = {
    slug: page.slug,
    metaTitle: page.metaTitle,
    metaDescription: page.metaDescription,
    keywords: page.keywords,
    heroEyebrow: `${page.role} Recruitment`,
    heroTitle: page.heroTitle,
    heroDescription: page.heroDescription,
    overview: page.overview,
    roles: page.roles,
    faqs: page.faqs,
    relatedLinks: page.relatedLinks,
    pagePath: `/locations/${page.slug}`,
    breadcrumbParent: { name: "UK Coverage", url: "/uk-coverage" },
    currentVacancies: matches.map((job) => ({
      title: job.title,
      href: `/jobs/${job.slug}`,
      meta: [job.location, job.salary].filter(Boolean).join(" · "),
    })),
  };

  return <SeoLandingPage content={content} />;
}
