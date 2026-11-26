export function isCvUploadAvailable() {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export function isEnquiryTestMode() {
  return process.env.NODE_ENV === "development";
}

/** Local synthetic submissions only. Production stays on the normal mail path. */
export function isEnquiryMockTransport() {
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
