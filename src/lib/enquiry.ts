export function isCvUploadAvailable() {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export function isEnquiryTestMode() {
  return localDevelopmentAuthorised();
}

const HOSTING_INDICATORS = [
  "VERCEL",
  "VERCEL_ENV",
  "VERCEL_URL",
  "VERCEL_REGION",
  "VERCEL_PROJECT_ID",
  "NOW_REGION",
] as const;

/** Any hosting indicator counts, including an incomplete or unexpected value. */
export function isHostedDeployment() {
  return HOSTING_INDICATORS.some((name) => {
    const value = process.env[name];
    return value !== undefined && value.trim() !== "";
  });
}

/** Development tools need a local process with no hosting indicator. */
export function localDevelopmentAuthorised() {
  return process.env.NODE_ENV === "development" && !isHostedDeployment();
}

export function reviewFixtureEnabled() {
  return process.env.REVIEWS_FIXTURE === "local" && !isHostedDeployment();
}

/** A Places request needs an explicit approval. A stored key on its own does not fetch reviews. */
export function reviewsFetchEnabled() {
  if (process.env.NEXT_PHASE === "phase-production-build") return false;
  if (isHostedDeployment()) return false;
  const limit = Number(process.env.GOOGLE_REVIEWS_DAILY_LIMIT);
  return (
    process.env.GOOGLE_REVIEWS_FETCH === "approved" &&
    Boolean(process.env.GOOGLE_PLACES_API_KEY?.trim()) &&
    Number.isInteger(limit) &&
    limit > 0 &&
    limit <= 50
  );
}

/** Local synthetic submissions only. A hosted Vercel deployment ignores this switch. */
export function isEnquiryMockTransport() {
  if (isHostedDeployment()) return false;
  return process.env.ENQUIRY_TRANSPORT === "mock";
}

/** Shows the forms when a real provider key exists, or when a local mock is explicitly authorised. */
export function isEnquiryFormAvailable() {
  if (isHostedDeployment()) return isCvUploadAvailable();
  return isCvUploadAvailable() || isEnquiryMockTransport();
}

export function isEmployerDeliveryTest() {
  return (
    process.env.NODE_ENV === "development" &&
    process.env.ENQUIRY_DELIVER_TEST === "employer" &&
    Boolean(process.env.RESEND_API_KEY?.trim())
  );
}

export function isLocalFormPreview() {
  return isEnquiryTestMode();
}
