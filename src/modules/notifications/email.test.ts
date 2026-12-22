import { expect, test } from "bun:test";
import {
  ChangeMessageVisibilityCommand,
  DeleteMessageCommand,
  ReceiveMessageCommand,
  type SQSClient,
} from "@aws-sdk/client-sqs";
import { createEmailConsumer } from "./consumer";
import { createResendSender } from "./provider";
import { emailJob } from "./schema";
import { renderEmail } from "./templates";

const recipientUserId = "20fe838c-a679-45c5-a7d8-4fa5043e702b";
const reference = "40fe838c-a679-45c5-a7d8-4fa5043e702b";
const correlationId = "50fe838c-a679-45c5-a7d8-4fa5043e702b";
const common = { version: 1, recipientUserId, correlationId };
const registration = emailJob.parse({
  ...common,
  template: "registration-confirmation",
  deliveryKey: `registration-confirmation:${recipientUserId}`,
});

test("renders all five templates and escapes account and team names", () => {
  const file = { fileId: reference, submissionId: reference };
  const cases = [
    [registration, "/team"],
    [
      {
        ...common,
        ...file,
        template: "submission-clean",
        deliveryKey: `submission-clean:${reference}:${recipientUserId}`,
      },
      "/submission",
    ],
    [
      {
        ...common,
        ...file,
        template: "file-rejected",
        reason: "INVALID_PDF",
        deliveryKey: `file-rejected:${reference}:${recipientUserId}`,
      },
      "/submission",
    ],
    [
      {
        ...common,
        teamId: reference,
        template: "team-joined",
        deliveryKey: `team-joined:${reference}:${recipientUserId}`,
      },
      "/team",
    ],
    [
      {
        ...common,
        assignmentId: reference,
        template: "evaluator-assignment",
        deliveryKey: `evaluator-assignment:${reference}:${recipientUserId}`,
      },
      "/workspace",
    ],
  ] as const;
  for (const [value, path] of cases) {
    const job = emailJob.parse(value);
    const rendered = renderEmail(job, "https://portal.example/ignored", {
      name: "<script>alert(1)</script>",
      teamName: "<Our Team>",
    });
    expect(rendered.subject).toContain("InnoFusion");
    expect(rendered.text).toContain(`https://portal.example${path}`);
    expect(rendered.html).toContain(`href="https://portal.example${path}"`);
    expect(rendered.html).toContain("&lt;script&gt;");
    expect(rendered.html).not.toContain("<Our Team>");
    if (job.template === "file-rejected")
      expect(rendered.text).toContain("Export a fresh PDF");
  }
  expect(
    emailJob.safeParse({ ...registration, deliveryKey: "other" }).success,
  ).toBe(false);
  expect(
    emailJob.safeParse({ ...registration, email: "extra@example.com" }).success,
  ).toBe(false);
});

test("Resend retries ambiguous responses with the same idempotency key", async () => {
  const seen: string[] = [];
  const send = createResendSender("test-key", async (url, options) => {
    expect(url).toBe("https://api.resend.com/emails");
    seen.push(new Headers(options.headers).get("Idempotency-Key") ?? "");
    switch (seen.length) {
      case 1:
        throw new Error("simulated timeout after provider acceptance");
      case 2:
        return new Response(null, {
          status: 429,
          headers: { "Retry-After": "120" },
        });
      default:
        return Response.json({ id: "fake-provider-id" });
    }
  });
  const message = {
    from: "organizers@example.com",
    to: "participant@example.com",
    ...renderEmail(registration, "https://portal.example", {
      name: "Test Participant",
    }),
  };
  const signal = new AbortController().signal;
  const sendMessage = () => send(message, registration.deliveryKey, signal);
  expect((await sendMessage()).kind).toBe("retry");
  expect(await sendMessage()).toEqual({ kind: "retry", retryAfter: 120 });
  expect(await sendMessage()).toEqual({ kind: "sent", id: "fake-provider-id" });
  expect(seen).toEqual(Array(3).fill(registration.deliveryKey));
});

test("acknowledges durable outcomes and leaves failed messages for SQS redrive", async () => {
  const commands: unknown[] = [];
  let receive = 0;
  const client = {
    async send(command: unknown) {
      commands.push(command);
      if (command instanceof ReceiveMessageCommand) {
        receive++;
        return {
          Messages: [
            {
              ReceiptHandle: "test-receipt",
              Body:
                receive === 4 ? "bad payload" : JSON.stringify(registration),
              Attributes: { ApproximateReceiveCount: "3" },
            },
          ],
        };
      }
      return {};
    },
  } as unknown as SQSClient;
  const consume = createEmailConsumer(
    client,
    "https://queue.example/email",
    async () => {
      if (receive === 1) return { kind: "retry" };
      if (receive === 2) return { kind: "duplicate" };
      return { kind: "terminal", reason: "RECIPIENT_OR_EVENT_UNAVAILABLE" };
    },
  );
  const signal = new AbortController().signal;
  for (let attempt = 0; attempt < 4; attempt++) await consume(signal, signal);
  expect(
    commands.filter((command) => command instanceof DeleteMessageCommand),
  ).toHaveLength(1);
  expect(
    commands
      .filter((command) => command instanceof ChangeMessageVisibilityCommand)
      .map((command) => command.input.VisibilityTimeout),
  ).toEqual([60, 5, 5]);
});
