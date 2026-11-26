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
            The address below was supplied by the company&apos;s accountant for
            the registered office record. It is not shown as a JLD Recruit
            office, and clients and candidates should not visit it. Recruitment
            enquiries stay with James by phone or email. This page does not show
            a map.
          </p>
          <address>
            JLD Recruit Ltd
            <br />
            c/o Logic Accounts Limited
            <br />
            5 Wesley Lane
            <br />
            Saltash
            <br />
            PL12 6TT
          </address>
          <p>
            Confirmation that this address is the registered office on the
            Companies House record is still outstanding. The residential address
            is not published.
          </p>
        </div>
      </section>
    </>
  );
}
