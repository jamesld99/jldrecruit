import { AsyncLocalStorage } from "async_hooks";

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

const listeningAddresses: string[] = [];
let fixtureAuthorityOverride: boolean | null = null;
const fixtureRequest = new AsyncLocalStorage<boolean>();

/** Records the address Node is actually listening on. A declared flag is not this address. */
export function recordListeningAddress(address: string) {
  if (!listeningAddresses.includes(address)) listeningAddresses.push(address);
}

export function resetListeningAddresses() {
  listeningAddresses.length = 0;
}

/** The check uses this to simulate a loopback or public request without opening a socket. */
export function setFixtureAuthorityForTests(allowed: boolean | null) {
  fixtureAuthorityOverride = allowed;
}

function refreshListeningAddresses() {
  const handles = (
    process as NodeJS.Process & {
      _getActiveHandles?: () => Array<{ address?: () => unknown }>;
    }
  )._getActiveHandles?.();
  if (!handles) return;
  for (const handle of handles) {
    if (typeof handle?.address !== "function") continue;
    try {
      const address = handle.address();
      if (
        address &&
        typeof address === "object" &&
        "address" in address &&
        typeof address.address === "string"
      ) {
        recordListeningAddress(address.address);
      }
    } catch {
      // A closing handle has no address.
    }
  }
}

/** True only when every recorded socket is loopback. A wildcard or an unknown socket refuses. */
export function loopbackListenerConfirmed() {
  refreshListeningAddresses();
  return (
    listeningAddresses.length > 0 &&
    listeningAddresses.every((address) => address === "127.0.0.1" || address === "::1")
  );
}

/** Binds this request only. A public host refuses fixtures and does not grant them. */
export function bindFixtureRequest(allowed: boolean) {
  fixtureRequest.enterWith(allowed);
}

function requestAllowsFixture() {
  if (fixtureAuthorityOverride !== null) return fixtureAuthorityOverride;
  return fixtureRequest.getStore() === true;
}

/** Keeps the request decision around the data read. The host is not a grant. */
export function runWithFixtureRequest<T>(allowed: boolean, fn: () => T) {
  return fixtureRequest.run(allowed, fn);
}

/**
 * HTML and data fixtures need the QA switch, a loopback socket, and a loopback request.
 * The request host cannot grant this on its own, and a public-looking host refuses it.
 */
export function localFixtureSurfaceAllowed() {
  return localQaAuthorised() && loopbackListenerConfirmed() && requestAllowsFixture();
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
  return process.env.NODE_ENV === "development" && localFixtureSurfaceAllowed();
}

export function reviewFixtureEnabled() {
  return process.env.REVIEWS_FIXTURE === "local" && localFixtureSurfaceAllowed();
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
  return process.env.ENQUIRY_TRANSPORT === "mock" && localQaAuthorised() && loopbackListenerConfirmed();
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
