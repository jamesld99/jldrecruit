import { notFound } from "next/navigation";
import { connection } from "next/server";
import {
  SeoLandingPage,
  createSeoMetadata,
  type SeoLandingContent,
} from "@/components/SeoLandingPage";
import { withFixtureRequest } from "@/lib/fixture-request";
import { getJobs } from "@/lib/jobs";
import { jobsForLocationPage, vacancyGroup } from "@/lib/location-jobs";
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

  const matches = jobsForLocationPage(page, await withFixtureRequest(() => getJobs()));
  const based = matches.filter((job) => vacancyGroup(page, job) === "workplace");
  const regional = matches.filter((job) => vacancyGroup(page, job) === "regional");
  const nearby = matches.filter((job) => vacancyGroup(page, job) === "nearby");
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
    regionalVacancies: regional.slice(0, 6).map(vacancyLink),
    nearbyVacancies: nearby.slice(0, 6).map(vacancyLink),
    nearbyHeading: `Other vacancies in ${page.region}`,
  };

  return <SeoLandingPage content={content} />;
}
