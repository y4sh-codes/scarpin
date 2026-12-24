import type { EmailJob } from "./schema";

const rejectionGuidance = {
  FORMAT_MISMATCH:
    "Export the file as a valid PDF, PPT, or PPTX and contact the organizers for help with your submission.",
  SIZE_MISMATCH:
    "Check that the source file is complete and contact the organizers for help with your submission.",
  CHECKSUM_MISMATCH:
    "The uploaded file differed from the original. Keep the original file and contact the organizers.",
  OBJECT_CHANGED:
    "The uploaded file changed during verification. Keep the original file and contact the organizers.",
  MALWARE_DETECTED:
    "Check the file with your antivirus software and contact the organizers before sharing it again.",
  UNSCANNABLE_CONTENT:
    "Remove password protection or unsupported embedded content, then contact the organizers.",
  INVALID_PDF:
    "Export a fresh PDF that opens correctly and contact the organizers.",
  INVALID_PRESENTATION:
    "Export a valid presentation that opens correctly and contact the organizers.",
} satisfies Record<
  Extract<EmailJob, { template: "file-rejected" }>["reason"],
  string
>;

const entities: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => entities[character]);
}

export function renderEmail(
  job: EmailJob,
  appOrigin: string,
  recipient: { name: string; teamName?: string },
) {
  let subject: string;
  let message: string;
  let path: string;
  switch (job.template) {
    case "submission-clean":
      subject = "Your InnoFusion submission is verified";
      message =
        "Your file passed verification and your project is marked Submitted.";
      path = "/submission";
      break;
    case "file-rejected":
      subject = "Your InnoFusion submission needs attention";
      message = `Your file did not pass verification. ${rejectionGuidance[job.reason]}`;
      path = "/submission";
      break;
    case "team-joined":
      subject = "You joined an InnoFusion team";
      message = `You are now a member of ${recipient.teamName ?? "your team"}.`;
      path = "/team";
      break;
    case "evaluator-assignment":
      subject = "You have a new InnoFusion evaluation assignment";
      message = "Sign in to your evaluator workspace to view the assignment.";
      path = "/workspace";
      break;
    case "registration-confirmation":
      subject = "Your InnoFusion registration is confirmed";
      message =
        "Your registration is complete. Sign in to create or join a team. Check the portal for submission updates.";
      path = "/team";
      break;
  }

  const origin = new URL(appOrigin).origin;
  const url = new URL(path, origin).href;
  const greeting = `Hello ${recipient.name},`;
  return {
    subject,
    text: `${greeting}\n\n${message}\n\nOpen InnoFusion: ${url}\n`,
    html: `<p>${escapeHtml(greeting)}</p><p>${escapeHtml(message)}</p><p><a href="${escapeHtml(url)}">Open InnoFusion</a></p>`,
  };
}
