import { SchemaScript } from "@/components/SchemaScript";
import { siteConfig } from "@/lib/constants";
import { createMetadata } from "@/lib/metadata";
import { getBreadcrumbSchema, getWebPageSchema } from "@/lib/schema";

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
          <p className="mt-4 text-sm text-navy-700">Added 26 November 2026</p>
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
          <h2>Registered office</h2>
          <p>
            The registered office address is not published on this website yet.
            It will be added on this page when the address that should be shown
            has been confirmed. That address may be an accountant&rsquo;s
            registered office service rather than a home address. Until then,
            this page does not complete the company&rsquo;s website disclosure.
          </p>
          <p>
            The public Companies House record remains available through the
            company number above. This website does not copy that address into
            its pages or its structured data.
          </p>
        </div>
      </section>
    </>
  );
}
