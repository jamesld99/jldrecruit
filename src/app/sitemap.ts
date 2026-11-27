import type { MetadataRoute } from "next";
import { siteConfig } from "@/lib/constants";
import { withFixtureRequest } from "@/lib/fixture-request";
import { getJobs } from "@/lib/jobs";
import { locationPages } from "@/lib/location-pages";
import { getPublishedInsightArticles } from "@/lib/insights";
import { recruitmentPages } from "@/lib/recruitment-pages";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const jobs = await withFixtureRequest(() => getJobs());
  const staticRoutes = [
    "",
    "/employers",
    "/job-seekers",
    "/jobs",
    "/sectors",
    "/about",
    "/insights",
    "/uk-coverage",
    "/services/permanent-recruitment",
    "/contact",
    "/how-it-works",
    "/privacy-policy",
    "/terms-of-use",
    "/company-information",
  ];

  const recruitmentRoutes = recruitmentPages.map(
    (page) => `/recruitment/${page.slug}`
  );
  const locationRoutes = locationPages.map(
    (page) => `/locations/${page.slug}`
  );
  const insightEntries = getPublishedInsightArticles().map((article) => ({
    url: `${siteConfig.url}/insights/${article.slug}`,
    changeFrequency: "monthly" as const,
    priority: 0.8,
  }));
  const pageRoutes = [
    ...staticRoutes,
    ...recruitmentRoutes,
    ...locationRoutes,
  ];

  const pages = [...new Set(pageRoutes)].map((route) => ({
    url: `${siteConfig.url}${route}`,
    changeFrequency: route === "" ? "weekly" as const : "monthly" as const,
    priority: route === "" ? 1 : route === "/jobs" ? 0.9 : 0.8,
  }));

  const jobEntries = jobs.map((job) => ({
    url: `${siteConfig.url}/jobs/${job.slug}`,
    changeFrequency: "weekly" as const,
    priority: 0.8,
  }));

  return [...pages, ...insightEntries, ...jobEntries];
}
