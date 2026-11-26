import { notFound } from "next/navigation";
import { connection } from "next/server";
import {
  SeoLandingPage,
  createSeoMetadata,
  type SeoLandingContent,
} from "@/components/SeoLandingPage";
import { getJobs } from "@/lib/jobs";
import { jobsForLocationPage } from "@/lib/location-jobs";
import { getLocationPage, locationPages } from "@/lib/location-pages";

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

  const matches = jobsForLocationPage(page, await getJobs());
  const place = page.location.toLowerCase();
  const based = matches.filter((job) => job.location.toLowerCase().includes(place));
  const nearby = matches.filter((job) => !based.includes(job));
  const vacancyLink = (job: (typeof matches)[number]) => ({
    title: job.title,
    href: `/jobs/${job.slug}`,
    meta: [job.location, job.salary].filter(Boolean).join(" · "),
  });
  const siblingLinks = locationPages
    .filter((other) => other.role === page.role && other.slug !== page.slug && other.region === page.region)
    .slice(0, 3)
    .map((other) => ({
      label: `${other.role} recruitment in ${other.location}`,
      href: `/locations/${other.slug}`,
    }));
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
    relatedLinks: [...page.relatedLinks, ...siblingLinks],
    pagePath: `/locations/${page.slug}`,
    breadcrumbParent: { name: "UK Coverage", url: "/uk-coverage" },
    currentVacancies: based.slice(0, 6).map(vacancyLink),
    nearbyVacancies: nearby.slice(0, 6).map(vacancyLink),
  };

  return <SeoLandingPage content={content} />;
}
