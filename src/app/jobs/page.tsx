import { Button } from "@/components/Button";
import { CTASection } from "@/components/CTASection";
import { JobCard } from "@/components/JobCard";
import { SchemaScript } from "@/components/SchemaScript";
import { withFixtureRequest } from "@/lib/fixture-request";
import { getJobs } from "@/lib/jobs";
import { createMetadata } from "@/lib/metadata";
import { getBreadcrumbSchema, getJobListSchema, getWebPageSchema } from "@/lib/schema";

export const dynamic = "force-dynamic";

export const metadata = createMetadata({
  title: "Current Jobs & Vacancies",
  description:
    "Browse current job vacancies with JLD Recruit Ltd. Lift engineering, fire & security, gate & door, refrigeration, vehicle technician and HGV roles UK-wide.",
  path: "/jobs",
  keywords: [
    "vehicle technician jobs",
    "MOT tester jobs Devon",
    "fire and security engineer jobs",
    "automotive jobs UK",
    "engineering jobs Cornwall",
  ],
});

export default async function JobsPage() {
  const jobs = await withFixtureRequest(() => getJobs());

  return (
    <>
      <SchemaScript
        data={[
          getWebPageSchema(
            "Current Jobs & Vacancies",
            "Live recruitment vacancies with JLD Recruit Ltd across lift engineering, fire & security, gate & door, refrigeration and automotive & HGV sectors.",
            "/jobs"
          ),
          getBreadcrumbSchema([
            { name: "Home", url: "/" },
            { name: "Jobs", url: "/jobs" },
          ]),
          getJobListSchema(jobs),
        ]}
      />

      <section className="gradient-hero pt-16 pb-10 lg:pt-20 lg:pb-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <h1 className="text-4xl font-bold tracking-tight text-navy-900 sm:text-5xl">
              Current Vacancies
            </h1>
            <p className="mt-5 text-lg leading-relaxed text-navy-600">
              Explore our latest opportunities across lift engineering, fire & security,
              HVAC, automotive, HGV and specialist engineering sectors.
            </p>
          </div>
        </div>
      </section>

      <section className="pb-20 pt-8 lg:pb-28 lg:pt-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="mb-6 text-2xl font-bold text-navy-900">Open roles</h2>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {jobs.map((job) => (
              <JobCard key={job.slug} job={job} />
            ))}
          </div>
          <div className="mt-12 rounded-2xl border border-brand-200 bg-brand-50/50 p-8 text-center">
            <h2 className="text-xl font-bold text-navy-900">
              Can&apos;t find the right role?
            </h2>
            <p className="mt-3 text-navy-600">
              Send us your CV or register your interest — we recruit across
              lift engineering, fire & security, gate & door, refrigeration and
              automotive & HGV sectors UK-wide.
            </p>
            <div className="mt-6 flex flex-col items-center justify-center gap-4 sm:flex-row">
              <Button href="/job-seekers" variant="primary">
                Job Seeker Information
              </Button>
              <Button href="/contact#candidates" variant="outline">
                Register Interest
              </Button>
            </div>
          </div>
        </div>
      </section>

      <CTASection />
    </>
  );
}
