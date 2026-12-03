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

/**
 * A complete loopback authority: 127.0.0.1, localhost or [::1], with the port omitted
 * or given as a decimal integer from 1 to 65535. A blank, nonnumeric or out-of-range
 * port is not loopback.
 */
function loopbackAuthority(value: string) {
  const trimmed = value.trim().toLowerCase();
  if (!trimmed || /[\s,/@\\]/.test(trimmed)) return false;

  let host = trimmed;
  let port: string | undefined;
  if (trimmed.startsWith("[")) {
    const end = trimmed.indexOf("]");
    if (end < 2) return false;
    host = trimmed.slice(1, end);
    const rest = trimmed.slice(end + 1);
    if (rest.length > 0) {
      if (!rest.startsWith(":")) return false;
      port = rest.slice(1);
    }
    if (host !== "::1") return false;
  } else if (trimmed === "::1") {
    host = "::1";
  } else {
    const colon = trimmed.indexOf(":");
    if (colon !== -1) {
      if (trimmed.indexOf(":", colon + 1) !== -1) return false;
      host = trimmed.slice(0, colon);
      port = trimmed.slice(colon + 1);
    }
  }

  if (port !== undefined && (!/^[1-9]\d{0,4}$/.test(port) || Number(port) > 65535)) return false;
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
 * Every authority on the request must be a valid loopback authority.
 * A missing forwarding header is not a denial. An explicitly empty header is malformed.
 * A duplicated, conflicting, quoted-but-broken, or invalid-port authority denies.
 * These headers never grant QA on their own.
 */
export function localRequestAuthorityValues(
  host: string | null,
  url: string,
  forwardedHost: string | null,
  forwarded: string | null
) {
  const values: string[] = [];
  if (!host || !loopbackAuthority(host)) return false;
  values.push(host);
  try {
    const urlHost = new URL(url).host;
    if (!urlHost || !loopbackAuthority(urlHost)) return false;
    values.push(urlHost);
  } catch {
    return false;
  }
  const forwardedHostsHeader = headerList(forwardedHost);
  const forwardedHostParameters = forwardedHosts(forwarded);
  if (!forwardedHostsHeader || !forwardedHostParameters) return false;
  values.push(...forwardedHostsHeader, ...forwardedHostParameters);
  return values.every((value) => loopbackAuthority(value));
}

export function localRequestAuthority(request: Request) {
  return localRequestAuthorityValues(
    request.headers.get("host"),
    request.url,
    request.headers.get("x-forwarded-host"),
    request.headers.get("forwarded")
  );
}

/** Development tools need the local QA switch and a development process with no hosting variable. */
export function localDevelopmentAuthorised() {
  return process.env.NODE_ENV === "development" && localFixtureSurfaceAllowed();
}

export function reviewFixtureEnabled() {
  return process.env.REVIEWS_FIXTURE === "local" && localFixtureSurfaceAllowed();
}

/**
 * Live retrieval stays off unless production is explicitly switched on.
 * Preview, development and any other value do not call Places.
 */
export function reviewsFetchEnabled() {
  return process.env.GOOGLE_REVIEWS_FETCH === "on" && process.env.VERCEL_ENV === "production";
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
