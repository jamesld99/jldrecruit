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
  if (!trimmed || /[\s,/]/.test(trimmed)) return false;
  const host = trimmed.startsWith("[") ? trimmed.slice(1, trimmed.indexOf("]")) : trimmed.split(":")[0];
  return host === "127.0.0.1" || host === "localhost" || host === "::1";
}

function headerList(value: string | null) {
  if (value === null) return [];
  const parts = value.split(",").map((part) => part.trim());
  return parts.some((part) => part === "") ? null : parts;
}

function forwardedParameters(element: string) {
  const params: string[] = [];
  let current = "";
  let quoted = false;
  for (const char of element) {
    if (char === '"') {
      quoted = !quoted;
      current += char;
      continue;
    }
    if (char === ";" && !quoted) {
      params.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  if (quoted) return null;
  params.push(current);
  return params;
}

/** Every host parameter, including duplicates and blank values. Malformed input refuses the request. */
function forwardedHosts(value: string | null) {
  if (value === null) return [];
  const hosts: string[] = [];
  for (const element of value.split(",")) {
    if (element.trim() === "") return null;
    const params = forwardedParameters(element);
    if (!params) return null;
    let seenHost = false;
    for (const param of params) {
      if (param.trim() === "") continue;
      const separator = param.indexOf("=");
      const name = (separator === -1 ? param : param.slice(0, separator)).trim().toLowerCase();
      if (name !== "host") continue;
      if (separator === -1 || seenHost) return null;
      seenHost = true;
      let raw = param.slice(separator + 1).trim();
      if (raw.startsWith('"')) {
        if (raw.length < 2 || !raw.endsWith('"') || raw.slice(1, -1).includes('"')) return null;
        raw = raw.slice(1, -1);
      }
      if (!raw.trim()) return null;
      hosts.push(raw.trim());
    }
  }
  return hosts;
}

/**
 * Every host authority on the request must be loopback.
 * A list is malformed when it contains a blank entry, and conflicting when any entry is not loopback.
 * Headers never grant QA on their own.
 */
export function localRequestAuthority(request: Request) {
  const values: string[] = [];
  const host = request.headers.get("host");
  if (!host || !loopbackHostname(host)) return false;
  values.push(host);
  try {
    const urlHost = new URL(request.url).host;
    if (!urlHost || !loopbackHostname(urlHost)) return false;
    values.push(urlHost);
  } catch {
    return false;
  }
  const forwardedHost = headerList(request.headers.get("x-forwarded-host"));
  const forwarded = forwardedHosts(request.headers.get("forwarded"));
  if (!forwardedHost || !forwarded) return false;
  values.push(...forwardedHost, ...forwarded);
  return values.every((value) => loopbackHostname(value));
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
