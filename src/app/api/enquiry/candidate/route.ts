import { NextResponse } from "next/server";
import {
  emailDocument,
  developmentFormPreview,
  enquiryAccepted,
  enquiryProblems,
  enquiryResponse,
  guardEnquiryRequest,
  honeypotFilled,
  readCurrentLocation,
  readCv,
  readEmail,
  readEnquiryForm,
  readField,
  readRelevantExperience,
  readRequiredPhone,
  mockDeliveryBlocked,
  sendEnquiryEmail,
  isFieldError,
} from "@/lib/enquiry-server";

export const runtime = "nodejs";

function invalid(request: Request, error: string, reason: "invalid" | "file" = "invalid") {
  return enquiryResponse(request, {
    ok: false,
    status: reason === "file" ? enquiryProblems.file.status : 400,
    error,
    reason,
  });
}

export function GET() {
  return new NextResponse(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const blocked = guardEnquiryRequest(request);
  if (blocked) return blocked;

  const body = await readEnquiryForm(request);
  if ("response" in body) return body.response;
  if (honeypotFilled(body.formData)) {
    return enquiryResponse(request, {
      ok: false,
      status: enquiryProblems.rejected.status,
      error: enquiryProblems.rejected.error,
      reason: "rejected",
    });
  }

  const formData = body.formData;
  const name = readField(formData, "name", { required: true, max: 100 });
  const email = readEmail(formData);
  const phone = readRequiredPhone(formData);
  const currentRole = readField(formData, "currentRole", { required: true, max: 120 });
  const currentLocation = readCurrentLocation(formData);
  const relevantExperience = readRelevantExperience(formData);
  const sector = readField(formData, "sector", { required: true, max: 120 });
  const message = readField(formData, "message", { required: true, max: 4000, multiline: true });

  if (isFieldError(name)) return invalid(request, name.error);
  if (isFieldError(email)) return invalid(request, email.error);
  if (isFieldError(phone)) return invalid(request, phone.error);
  if (isFieldError(currentRole)) return invalid(request, currentRole.error);
  if (isFieldError(currentLocation)) return invalid(request, currentLocation.error);
  if (isFieldError(relevantExperience)) return invalid(request, relevantExperience.error);
  if (isFieldError(sector)) return invalid(request, sector.error);
  if (isFieldError(message)) return invalid(request, message.error);

  const cv = await readCv(formData);
  if (isFieldError(cv)) return invalid(request, cv.error, "file");

  if (developmentFormPreview(request)) {
    return enquiryResponse(request, { ok: true, form: "candidate", testMode: true });
  }

  if (mockDeliveryBlocked(request)) {
    return enquiryResponse(request, {
      ok: false,
      status: enquiryProblems.unavailable.status,
      error: enquiryProblems.unavailable.error,
      reason: "unavailable",
    });
  }

  const document = emailDocument(
    "Candidate registration",
    "A candidate submitted a CV through the JLD Recruit website. The CV is attached.",
    [
      ["Name", name.value],
      ["Email", email.value],
      ["Phone", phone.value],
      ["Current role", currentRole.value],
      ["Where they currently live", currentLocation.value],
      ["Years of relevant experience", relevantExperience.value],
      ["Sector", sector.value],
      ["Message", message.value],
    ]
  );

  const sent = await sendEnquiryEmail({
    subject: `Candidate Registration — ${name.value}`,
    replyTo: email.value,
    text: document.text,
    html: document.html,
    attachments: [
      {
        filename: cv.filename,
        content: cv.content,
        contentType: cv.contentType,
      },
    ],
  });

  if (!enquiryAccepted(sent)) {
    return enquiryResponse(request, {
      ok: false,
      status: 502,
      error: "error" in sent && sent.error ? sent.error : enquiryProblems.unavailable.error,
      reason: "rejected",
    });
  }

  return enquiryResponse(request, { ok: true, form: "candidate" });
}
