import { NextResponse } from "next/server";
import { Resend } from "resend";
import { CURRENT_LOCATION_ERROR, currentLocationIsValid, isRelevantExperience } from "@/lib/candidate-questions";
import { siteConfig } from "@/lib/constants";
import { isEnquiryMockTransport, isHostedDeployment, localDevelopmentAuthorised, localRequestAuthority } from "@/lib/enquiry";
import { MAX_CV_BYTES, MAX_REQUEST_BYTES } from "@/lib/enquiry-limits";

const ALLOWED_CV_EXTENSIONS = [".pdf", ".doc", ".docx"] as const;

type AllowedCvExtension = (typeof ALLOWED_CV_EXTENSIONS)[number];

export type EnquiryForm = "employer" | "candidate" | "application";

export type EnquiryReason =
  | "unavailable"
  | "invalid"
  | "file"
  | "rate"
  | "rejected"
  | "closed";

type EnquiryFailure = {
  ok: false;
  status: number;
  error: string;
  reason: EnquiryReason;
};

type EnquirySuccess = {
  ok: true;
  form: EnquiryForm;
  testMode?: boolean;
};

export type FieldResult = { value: string } | { error: string };

export function isEnquiryTestMode() {
  return localDevelopmentAuthorised();
}

export function developmentFormPreview(request: Request) {
  return isEnquiryTestMode() && localRequestAuthority(request);
}

export function mockDeliveryBlocked(request: Request) {
  return isEnquiryMockTransport() && !localRequestAuthority(request);
}

export function isFieldError<T extends object>(result: T | { error: string }): result is { error: string } {
  return "error" in result;
}

export const enquiryProblems: Record<EnquiryReason, { status: number; error: string }> = {
  unavailable: {
    status: 503,
    error: "Online submission is not available at the moment. Please email James directly.",
  },
  invalid: {
    status: 400,
    error: "Check the required details and try again.",
  },
  file: {
    status: 400,
    error: "CV must be a PDF or Word file (.pdf, .doc, or .docx) of 4 MB or smaller.",
  },
  rate: {
    status: 429,
    error:
      "Too many submissions were sent from this connection. Please wait before trying again, or email James directly.",
  },
  rejected: {
    status: 400,
    error: "This form could not be submitted. Please email James directly.",
  },
  closed: {
    status: 404,
    error: "This vacancy is not open for applications.",
  },
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^[0-9+().\-\s]{8,40}$/;
const EXPLICIT_ANSWERS = new Set(["not applicable", "to be confirmed"]);
const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT = 8;
const MAX_RATE_KEYS = 500;
const recentSubmissions = new Map<string, number[]>();

function clientAddress(request: Request) {
  if (!isHostedDeployment()) return "local";
  const platform = request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  if (!platform) return "unknown";
  return platform.slice(0, 80);
}

function rememberSubmission(address: string, now: number) {
  const recent = (recentSubmissions.get(address) || []).filter((time) => now - time < RATE_WINDOW_MS);
  if (recent.length >= RATE_LIMIT) return false;
  recent.push(now);
  recentSubmissions.delete(address);
  recentSubmissions.set(address, recent);
  while (recentSubmissions.size > MAX_RATE_KEYS) {
    const oldest = recentSubmissions.keys().next().value;
    if (!oldest) break;
    recentSubmissions.delete(oldest);
  }
  return true;
}

function extractEmailAddress(value: string) {
  const angleMatch = value.match(/<([^<>@\s]+@[^<>@\s]+)>/);
  if (angleMatch) return angleMatch[1];

  const spacedMatch = value.match(/([^\s@]+@[^\s@]+\.[^\s@]+)$/);
  if (spacedMatch) return spacedMatch[1];

  if (EMAIL_PATTERN.test(value)) return value;

  return null;
}

export function getEnquiryFromEmail() {
  const configured = process.env.ENQUIRY_FROM_EMAIL?.trim().replace(/^["']|["']$/g, "");
  const toEmail = getEnquiryToEmail();
  let emailAddress =
    (configured && extractEmailAddress(configured)) || siteConfig.enquiryFromEmail;

  if (emailAddress.toLowerCase() === toEmail.toLowerCase()) {
    emailAddress = siteConfig.enquiryFromEmail;
  }

  return `JLD Recruit Website <${emailAddress}>`;
}

export function getEnquiryToEmail() {
  const configured = process.env.ENQUIRY_TO_EMAIL?.trim().replace(/^["']|["']$/g, "");

  if (configured && EMAIL_PATTERN.test(configured)) return configured;

  return siteConfig.email;
}

export function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function wantsJson(request: Request) {
  return (request.headers.get("accept") || "").includes("application/json");
}

export function enquiryResponse(request: Request, result: EnquirySuccess | EnquiryFailure) {
  if (wantsJson(request)) {
    if (result.ok) return NextResponse.json({ ok: true, testMode: result.testMode === true });
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  const path = result.ok ? "/enquiry/submitted" : "/enquiry/problem";
  const current = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || request.headers.get("host") || current.host;
  const proto =
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
    current.protocol.replace(":", "") ||
    "https";
  let url: URL;
  try {
    url = new URL(path, `${proto}://${host}`);
  } catch {
    url = new URL(path, current);
  }
  if (result.ok) {
    url.searchParams.set("form", result.form);
    if (result.testMode) url.searchParams.set("test", "1");
  } else url.searchParams.set("reason", result.reason);

  return NextResponse.redirect(url, 303);
}

function failure(reason: EnquiryReason, error = enquiryProblems[reason].error): EnquiryFailure {
  return { ok: false, status: enquiryProblems[reason].status, error, reason };
}

function allowedHosts(request: Request) {
  const hosts = new Set<string>([new URL(siteConfig.url).host]);

  for (const header of [request.headers.get("x-forwarded-host"), request.headers.get("host")]) {
    const host = header?.split(",")[0]?.trim();
    if (host) hosts.add(host);
  }

  return hosts;
}

function hostOf(value: string | null) {
  if (!value) return null;

  try {
    return new URL(value).host;
  } catch {
    return null;
  }
}

export function guardEnquiryRequest(request: Request): NextResponse | null {
  const contentLength = request.headers.get("content-length");
  if (contentLength && Number(contentLength) > MAX_REQUEST_BYTES) {
    return enquiryResponse(request, failure("file"));
  }

  const hosts = allowedHosts(request);
  const sourceHost = hostOf(request.headers.get("origin")) || hostOf(request.headers.get("referer"));
  if (!sourceHost || !hosts.has(sourceHost)) {
    return enquiryResponse(request, failure("rejected"));
  }

  if (!rememberSubmission(clientAddress(request), Date.now())) {
    return enquiryResponse(request, failure("rate"));
  }

  return null;
}

export async function readEnquiryForm(request: Request) {
  try {
    return { formData: await request.formData() };
  } catch {
    return { response: enquiryResponse(request, failure("file")) };
  }
}

export function honeypotFilled(formData: FormData) {
  const value = formData.get("fax_number");
  return typeof value === "string" && value.trim().length > 0;
}

export function readField(
  formData: FormData,
  name: string,
  options: { required?: boolean; max: number; multiline?: boolean }
): FieldResult {
  const raw = formData.get(name);
  if (typeof raw !== "string") {
    return options.required
      ? { error: enquiryProblems.invalid.error }
      : { value: "" };
  }

  const value = (options.multiline ? raw.replace(/\u0000/g, "") : raw.replace(/[\u0000\r\n]+/g, " "))
    .trim();

  if (options.required && value.length === 0) {
    return { error: enquiryProblems.invalid.error };
  }

  if (value.length > options.max) {
    return { error: "One of the details is too long. Please shorten it and try again." };
  }

  return { value };
}

export function readEmail(formData: FormData, name = "email"): FieldResult {
  const field = readField(formData, name, { required: true, max: 254 });
  if (isFieldError(field)) return field;
  if (!EMAIL_PATTERN.test(field.value)) return { error: "Enter a valid email address." };
  return field;
}

export function isExplicitAnswer(value: string) {
  return EXPLICIT_ANSWERS.has(value.trim().toLowerCase());
}

export function readPhone(formData: FormData): FieldResult {
  const field = readField(formData, "phone", { required: true, max: 40 });
  if (isFieldError(field)) return field;
  if (isExplicitAnswer(field.value) || PHONE_PATTERN.test(field.value)) return field;
  return { error: "Enter a phone number, Not applicable, or To be confirmed." };
}

function missingOrInvalid(field: FieldResult) {
  return isFieldError(field) && field.error === enquiryProblems.invalid.error;
}

export function readRequiredPhone(formData: FormData): FieldResult {
  const field = readField(formData, "phone", { required: true, max: 40 });
  if (missingOrInvalid(field)) return { error: "Enter a valid phone number." };
  if (isFieldError(field)) return field;
  if (!PHONE_PATTERN.test(field.value)) return { error: "Enter a valid phone number." };
  return field;
}

export function readCurrentLocation(formData: FormData): FieldResult {
  const field = readField(formData, "currentLocation", { required: true, max: 120 });
  if (isFieldError(field)) {
    return missingOrInvalid(field) ? { error: CURRENT_LOCATION_ERROR } : field;
  }
  if (!currentLocationIsValid(field.value)) {
    return { error: CURRENT_LOCATION_ERROR };
  }
  return field;
}

export function readRelevantExperience(formData: FormData): FieldResult {
  const field = readField(formData, "relevantExperience", { required: true, max: 40 });
  if (isFieldError(field)) {
    return missingOrInvalid(field)
      ? { error: "Select how many years of relevant experience you have." }
      : field;
  }
  if (!isRelevantExperience(field.value)) {
    return { error: "Select how many years of relevant experience you have." };
  }
  return field;
}

function extensionFor(filename: string): AllowedCvExtension | null {
  const lower = filename.toLowerCase();
  return ALLOWED_CV_EXTENSIONS.find((extension) => lower.endsWith(extension)) ?? null;
}

function containsText(bytes: Uint8Array, value: string) {
  const sample = Buffer.from(bytes).toString("latin1");
  return sample.includes(value);
}

function signatureMatches(bytes: Uint8Array, extension: AllowedCvExtension) {
  if (extension === ".pdf") {
    const head = Buffer.from(bytes.subarray(0, Math.min(bytes.length, 1024))).toString("latin1");
    return head.includes("%PDF-");
  }

  if (extension === ".docx") {
    const zip = bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07);
    return zip && containsText(bytes, "word/document.xml");
  }

  return bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0;
}

function safeFilename(filename: string, extension: AllowedCvExtension) {
  const base = filename.split(/[/\\]/).pop() || `cv${extension}`;
  const cleaned = base.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+/, "").slice(0, 120);
  return cleaned.toLowerCase().endsWith(extension) ? cleaned : `cv${extension}`;
}

export async function readCv(formData: FormData): Promise<
  { filename: string; contentType: string; content: string } | { error: string }
> {
  const cv = formData.get("cv");

  if (!(cv instanceof File) || cv.size === 0) {
    return { error: "A CV file is required." };
  }

  if (cv.size > MAX_CV_BYTES) {
    return { error: enquiryProblems.file.error };
  }

  const extension = extensionFor(cv.name);
  if (!extension) return { error: enquiryProblems.file.error };

  const bytes = new Uint8Array(await cv.arrayBuffer());
  if (bytes.length < 4 || !signatureMatches(bytes, extension)) {
    return { error: enquiryProblems.file.error };
  }

  const contentType =
    extension === ".pdf"
      ? "application/pdf"
      : extension === ".doc"
        ? "application/msword"
        : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

  return {
    filename: safeFilename(cv.name, extension),
    contentType,
    content: Buffer.from(bytes).toString("base64"),
  };
}

export function emailDocument(title: string, intro: string, rows: Array<[string, string]>) {
  const text = [title.toUpperCase(), "", intro, "", ...rows.map(([label, value]) => `${label}: ${value}`)].join(
    "\n"
  );
  const html = `
    <div style="font-family: Arial, sans-serif; color: #1e293b; line-height: 1.6;">
      <h2 style="margin: 0 0 16px; color: #0f172a;">${escapeHtml(title)}</h2>
      <p style="margin: 0 0 16px;">${escapeHtml(intro)}</p>
      <table style="border-collapse: collapse; width: 100%; max-width: 640px;">
        ${rows
          .map(
            ([label, value]) => `
          <tr>
            <th style="text-align: left; padding: 8px 12px 8px 0; vertical-align: top; white-space: nowrap;">${escapeHtml(label)}</th>
            <td style="padding: 8px 0;">${escapeHtml(value).replace(/\n/g, "<br />")}</td>
          </tr>`
          )
          .join("")}
      </table>
    </div>
  `.trim();

  return { text, html };
}

export async function sendEnquiryEmail(
  input: {
    subject: string;
    replyTo: string;
    text: string;
    html: string;
    attachments?: Array<{ filename: string; content: string; contentType: string }>;
  },
  send?: (message: {
    from: string;
    to: string[];
    replyTo: string;
    subject: string;
    text: string;
    html: string;
    attachments?: Array<{ filename: string; content: string; contentType: string }>;
  }) => Promise<{ data?: { id?: string | null } | null; error?: unknown }>
) {
  if (isEnquiryMockTransport()) {
    return { ok: true as const, id: "local-qa" };
  }

  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return { error: enquiryProblems.unavailable.error };

  const message = {
    from: getEnquiryFromEmail(),
    to: [getEnquiryToEmail()],
    replyTo: input.replyTo,
    subject: input.subject.replace(/[\r\n]+/g, " ").slice(0, 200),
    text: input.text,
    html: input.html,
    attachments: input.attachments,
  };
  let result: { data?: { id?: string | null } | null; error?: unknown };
  try {
    result = send ? await send(message) : await new Resend(apiKey).emails.send(message);
  } catch {
    console.error("Enquiry email was not accepted by the sending service.");
    return { error: "The submission could not be sent. Please try again or email James directly." };
  }

  const id = typeof result.data?.id === "string" ? result.data.id.trim() : "";
  if (result.error || !id) {
    console.error("Enquiry email was not accepted by the sending service.");
    return { error: "The submission could not be sent. Please try again or email James directly." };
  }

  return { ok: true as const, id };
}

export function enquiryAccepted(result: { ok?: boolean; id?: string; error?: string }) {
  return result.ok === true && typeof result.id === "string" && result.id.trim() !== "";
}
