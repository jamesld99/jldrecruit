import Image from "next/image";
import { SchemaScript } from "@/components/SchemaScript";
import { siteConfig } from "@/lib/constants";
import { createMetadata } from "@/lib/metadata";
import { getBreadcrumbSchema, getWebPageSchema } from "@/lib/schema";

/** Replace this sentence only after Companies House shows the new office and James approves the exact words. */
const registeredOfficeDisclosure =
  "The registered office will be published on this page when it matches the current Companies House record and James has approved the wording. It will appear here only. It will not be shown as a place to visit, on a map, or as a recruitment office.";

export const metadata = createMetadata({
  title: "Company Information",
  description:
    "Company information for JLD Recruit Ltd, company number 17049874, registered in England and Wales.",
  path: "/company-information",
});

export default function CompanyInformationPage() {
  return (
    <>
      <SchemaScript
        data={[
          getWebPageSchema(
            "Company Information",
            "Company information for JLD Recruit Ltd.",
            "/company-information"
          ),
          getBreadcrumbSchema([
            { name: "Home", url: "/" },
            { name: "Company Information", url: "/company-information" },
          ]),
        ]}
      />

      <section className="gradient-hero py-16 lg:py-20">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <p className="mb-4 eyebrow-pill">Legal</p>
          <h1 className="text-4xl font-bold tracking-tight text-navy-900 sm:text-5xl">
            Company Information
          </h1>
        </div>
      </section>

      <section className="py-16 lg:py-20">
        <div className="legal-content mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <p>
            {siteConfig.legalName} is a family-run recruitment business. James
            handles enquiries directly. The business recruits across England,
            Scotland, Wales and Northern Ireland and does not invite clients or
            candidates to visit a public office.
          </p>
          <ul>
            <li>
              <strong>Registered name:</strong> {siteConfig.legalName}
            </li>
            <li>
              <strong>Registered in:</strong> England and Wales
            </li>
            <li>
              <strong>Company number:</strong>{" "}
              <a
                href={siteConfig.companiesHouseUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                {siteConfig.companiesHouseNumber}
              </a>
            </li>
            <li>
              <strong>Email:</strong>{" "}
              <a href={`mailto:${siteConfig.email}`}>{siteConfig.email}</a>
            </li>
            <li>
              <strong>Phone:</strong>{" "}
              <a href={`tel:${siteConfig.phone}`}>{siteConfig.phoneDisplay}</a>
            </li>
          </ul>
          <figure className="not-prose my-8">
            <a href={siteConfig.logo}>
              <Image
                src={siteConfig.logo}
                alt="Official logo of JLD Recruit Ltd"
                width={405}
                height={233}
                className="h-auto w-48"
              />
            </a>
            <figcaption className="mt-3 text-sm text-navy-700">
              Official logo of {siteConfig.legalName}, company number {siteConfig.companiesHouseNumber}.
            </figcaption>
          </figure>
          <h2>Registered office</h2>
          <p>
            {registeredOfficeDisclosure}
          </p>
          <p>The residential address is not published.</p>
        </div>
      </section>
    </>
  );
}
