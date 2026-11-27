import type { Metadata } from "next";
import { siteConfig } from "./constants";

type PageMeta = {
  title: string;
  description: string;
  path: string;
  keywords?: string[];
  noIndex?: boolean;
  absoluteTitle?: boolean;
};

export function createMetadata({
  title,
  description,
  path,
  keywords = [],
  noIndex = false,
  absoluteTitle = false,
}: PageMeta): Metadata {
  const fullTitle = absoluteTitle
    ? title
    : title === siteConfig.name
      ? `${siteConfig.name} | ${siteConfig.tagline}`
      : `${title} | ${siteConfig.name}`;

  const defaultKeywords = [
    "recruitment agency UK",
    "automotive recruitment agency",
    "engineering recruitment agency",
    "technical recruitment agency",
    "permanent recruitment",
  ];

  return {
    title: fullTitle,
    description,
    applicationName: siteConfig.shortName,
    keywords: [...defaultKeywords, ...keywords],
    metadataBase: new URL(siteConfig.url),
    alternates: {
      canonical: path,
    },
    appleWebApp: {
      capable: true,
      title: siteConfig.legalName,
      statusBarStyle: "default",
    },
    openGraph: {
      title: fullTitle,
      description,
      url: `${siteConfig.url}${path}`,
      siteName: siteConfig.name,
      locale: "en_GB",
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
    },
    robots: {
      index: !noIndex,
      follow: true,
    },
    other: {
      "jld-release": process.env.VERCEL_GIT_COMMIT_SHA || "local",
    },
  };
}
