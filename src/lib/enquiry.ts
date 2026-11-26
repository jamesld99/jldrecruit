export function isCvUploadAvailable() {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export function isEnquiryTestMode() {
  return process.env.NODE_ENV === "development";
}

export function isHostedDeployment() {
  return process.env.VERCEL_ENV === "production" || process.env.VERCEL_ENV === "preview";
}

export function reviewFixtureEnabled() {
  return process.env.REVIEWS_FIXTURE === "local" && !isHostedDeployment();
}

/** A Places request needs an explicit approval. A stored key on its own does not fetch reviews. */
export function reviewsFetchEnabled() {
  return process.env.GOOGLE_REVIEWS_FETCH === "approved" && Boolean(process.env.GOOGLE_PLACES_API_KEY?.trim());
}

/** Local synthetic submissions only. A hosted Vercel deployment ignores this switch. */
export function isEnquiryMockTransport() {
  if (isHostedDeployment()) return false;
  return process.env.ENQUIRY_TRANSPORT === "mock";
}

/** Shows the forms when mail can be delivered, when the local mock is on, or on a machine that is not Vercel. */
export function isEnquiryFormAvailable() {
  return isCvUploadAvailable() || isEnquiryMockTransport() || !process.env.VERCEL_ENV;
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
