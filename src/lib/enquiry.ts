export function isCvUploadAvailable() {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export function isEnquiryTestMode() {
  return localDevelopmentAuthorised();
}

/** A name Vercel or the older Now platform sets. An unknown future name still counts. */
export function isHostingVariable(name: string) {
  return name.startsWith("VERCEL") || name.startsWith("NOW_");
}

/** Any hosting variable counts, including an incomplete, unexpected or target-environment value. */
export function isHostedDeployment() {
  return Object.entries(process.env).some(([name, value]) => {
    return isHostingVariable(name) && typeof value === "string" && value.trim() !== "";
  });
}

/**
 * Local fixtures and mock delivery need this exact value.
 * A missing hosting variable is not enough, and a hosting variable always wins.
 */
function declaredLoopbackBind() {
  const bind = process.env.JLD_QA_BIND?.trim().toLowerCase();
  return bind === "127.0.0.1" || bind === "localhost" || bind === "::1";
}

/**
 * Local fixtures need the QA switch, an explicit loopback launch, and no hosting variable.
 * The request host is not enough to grant this.
 */
export function localQaAuthorised() {
  return process.env.JLD_LOCAL_QA === "authorised" && declaredLoopbackBind() && !isHostedDeployment();
}

function loopbackHostname(value: string) {
  const trimmed = value.trim().toLowerCase();
  const host = trimmed.startsWith("[") ? trimmed.slice(1, trimmed.indexOf("]")) : trimmed.split(":")[0];
  return host === "127.0.0.1" || host === "localhost" || host === "::1";
}

/** Extra refusal for a public-looking authority. It does not grant access on its own. */
export function localRequestAuthority(request: Request) {
  const values = [request.headers.get("host")];
  try {
    values.push(new URL(request.url).host);
  } catch {
    values.push("");
  }
  const forwarded = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  if (forwarded) values.push(forwarded);
  return values.every((value) => typeof value === "string" && value !== "" && loopbackHostname(value));
}

/** Development tools need the local QA switch and a development process with no hosting variable. */
export function localDevelopmentAuthorised() {
  return process.env.NODE_ENV === "development" && localQaAuthorised();
}

export function reviewFixtureEnabled() {
  return process.env.REVIEWS_FIXTURE === "local" && localQaAuthorised();
}

/**
 * The public site uses the Google link. A configured daily number is not a
 * shared request budget, so this release does not call the Places API.
 */
export function reviewsFetchEnabled() {
  return false;
}

/** Local synthetic submissions only. Hosting, or a missing local QA switch, refuses the mock. */
export function isEnquiryMockTransport() {
  return process.env.ENQUIRY_TRANSPORT === "mock" && localQaAuthorised();
}

/** Shows the forms when a real provider key exists, or when a local mock is explicitly authorised. */
export function isEnquiryFormAvailable() {
  if (isHostedDeployment()) return isCvUploadAvailable();
  return isCvUploadAvailable() || isEnquiryMockTransport();
}

export function isEmployerDeliveryTest() {
  return (
    localDevelopmentAuthorised() &&
    process.env.ENQUIRY_DELIVER_TEST === "employer" &&
    Boolean(process.env.RESEND_API_KEY?.trim())
  );
}

export function isLocalFormPreview() {
  return isEnquiryTestMode();
}
