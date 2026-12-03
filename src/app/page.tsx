import { Button } from "@/components/Button";
import { SectionHeading } from "@/components/SectionHeading";
import { SectorCard } from "@/components/SectorCard";
import { CTASection } from "@/components/CTASection";
import { GoogleReviews } from "@/components/GoogleReviews";
import { GoogleReviewsLive } from "@/components/GoogleReviewsLive";
import { LinkedInUpdates } from "@/components/LinkedInUpdates";
import { RecruitmentSolutions } from "@/components/RecruitmentSolutions";
import { SchemaScript } from "@/components/SchemaScript";
import { WhyChooseSection } from "@/components/WhyChooseSection";
import { EnquiryForms } from "@/components/EnquiryForms";
import { homepageMetaDescription, primarySectors, siteConfig } from "@/lib/constants";
import { isEmployerDeliveryTest, isEnquiryFormAvailable, isLocalFormPreview, reviewsFetchEnabled } from "@/lib/enquiry";
import { withFixtureRequest } from "@/lib/fixture-request";
import { currentReviewViewToken, localReviewFixture, publicReviewLink } from "@/lib/google-reviews";
import { getJobs } from "@/lib/jobs";
import { createMetadata } from "@/lib/metadata";
import { getWebPageSchema } from "@/lib/schema";

export const dynamic = "force-dynamic";

export const metadata = createMetadata({
  title: "Engineering & Automotive Recruitment UK | JLD Recruit",
  description: homepageMetaDescription,
  path: "/",
  absoluteTitle: true,
});

export default async function HomePage() {
  const { jobs, fixtureReviews } = await withFixtureRequest(async () => ({
    jobs: await getJobs(),
    fixtureReviews: localReviewFixture(),
  }));
  const reviewLink = publicReviewLink();
  const reviewsEnabled = reviewsFetchEnabled();

  return (
    <>
      <SchemaScript
        data={[
          getWebPageSchema(
            siteConfig.heroHeadline,
            siteConfig.description,
            "/"
          ),
        ]}
      />

      <section className="gradient-hero relative">
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div className="absolute -left-32 top-20 h-96 w-96 rounded-full bg-brand-300/20 blur-3xl" />
          <div className="absolute -right-32 top-40 h-80 w-80 rounded-full bg-brand-400/15 blur-3xl" />
        </div>
        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8 lg:py-28">
          <div className="grid items-start gap-12 lg:grid-cols-2 lg:gap-16">
            <div>
              <p className="mb-4 eyebrow-pill">
                UK-wide specialist recruitment agency
              </p>
              <h1 className="text-4xl font-bold tracking-tight text-navy-900 sm:text-5xl lg:leading-[1.1]">
                {siteConfig.heroHeadline}
              </h1>
              <p className="mt-6 text-lg leading-relaxed text-navy-600 sm:text-xl">
                {siteConfig.heroSubheadline}
              </p>
              <div className="mt-8 flex flex-col gap-4 sm:flex-row">
                <Button href="/contact" variant="primary">
                  Submit Vacancy
                </Button>
                <Button href="/jobs" variant="outline">
                  View Jobs
                </Button>
              </div>
              <p className="mt-6 text-sm font-medium text-brand-600">
                Direct access to James &middot; Headhunting included
              </p>
              <p className="mt-3 text-sm leading-relaxed text-navy-700">
                Tell James what you need and where the work is based. He&apos;ll explain how the search would work.
              </p>
            </div>
            <div className="rounded-2xl border border-brand-200 bg-white p-6 card-shadow sm:p-8">
              <EnquiryForms
                defaultTab="employer"
                emailDeliveryAvailable={isEnquiryFormAvailable()}
                previewOnly={isLocalFormPreview()}
                employerDeliveryTest={isEmployerDeliveryTest()}
              />
            </div>
          </div>
        </div>
      </section>

      <section className="gradient-section py-20 lg:py-28" aria-labelledby="key-sectors">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeading
            id="key-sectors"
            eyebrow="Key Sectors"
            title="Sectors we recruit for"
            description="Specialist recruitment for lift engineering, fire & security, gate & door, refrigeration & HVAC and automotive & HGV across the United Kingdom."
          />
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {primarySectors.map((sector) => (
              <SectorCard key={sector.slug} sector={sector} compact />
            ))}
          </div>
          <div className="mt-10 text-center">
            <Button href="/sectors" variant="outline">
              View All Sectors
            </Button>
          </div>
        </div>
      </section>

      <WhyChooseSection />

      {fixtureReviews?.mode === "reviews" ? (
        <GoogleReviews data={fixtureReviews.data} fixture />
      ) : reviewLink ? (
        <GoogleReviewsLive
          link={reviewLink}
          enabled={reviewsEnabled}
          viewToken={reviewsEnabled ? currentReviewViewToken() : ""}
        />
      ) : null}

      <RecruitmentSolutions
        introDescription="Permanent recruitment is our service. Fixed-fee, exclusive and retained campaigns available for skilled engineering and automotive hires."
      />

      <LinkedInUpdates jobs={jobs} />

      <CTASection
        primaryLabel="Submit Vacancy"
        secondaryLabel="Hire Staff"
      />
    </>
  );
}
