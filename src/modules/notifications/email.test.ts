import { expect, spyOn, test } from "bun:test";
import {
  ChangeMessageVisibilityCommand,
  DeleteMessageCommand,
  ReceiveMessageCommand,
  type SQSClient,
} from "@aws-sdk/client-sqs";
import { DatabaseError } from "pg";
import { publishOutboxJob } from "../../lib/outbox-publisher";
import { createEmailConsumer } from "./consumer";
import { EmailProcessingError } from "./delivery";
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
    if (job.template === "team-joined")
      expect(rendered.html).toContain("&lt;Our Team&gt;");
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
  expect(await sendMessage()).toEqual({
    kind: "retry",
    providerStatus: 429,
    retryAfter: 120,
  });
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

test("preserves provider auth status and reports safe processing diagnostics", async () => {
  const logger = spyOn(console, "error").mockImplementation(() => {});
  const commands: unknown[] = [];
  const client = {
    async send(command: unknown) {
      commands.push(command);
      if (command instanceof ReceiveMessageCommand) {
        return {
          Messages: [
            {
              ReceiptHandle: "test-receipt",
              Body: JSON.stringify(registration),
            },
          ],
        };
      }
      return {};
    },
  } as unknown as SQSClient;
  const secret = "raw participant@example.com / private credential";
  const signal = new AbortController().signal;
  try {
    for (const status of [401, 403]) {
      const send = createResendSender(
        "test-key",
        async () => new Response(secret, { status }),
      );
      const outcome = await send(
        {
          from: "organizers@example.com",
          to: "participant@example.com",
          ...renderEmail(registration, "https://portal.example", {
            name: "Test Participant",
          }),
        },
        registration.deliveryKey,
        signal,
      );
      expect(outcome).toEqual({
        kind: "retry",
        providerStatus: status,
        retryAfter: 300,
      });
      await createEmailConsumer(
        client,
        "https://queue.example/email",
        async () => outcome,
      )(signal, signal);
      expect(JSON.parse(String(logger.mock.lastCall?.[0]))).toMatchObject({
        event: "email.provider_retry",
        status,
      });
    }
    const cause = new DatabaseError(secret, 0, "error");
    cause.code = "57014";
    await createEmailConsumer(
      client,
      "https://queue.example/email",
      async () => {
        throw new EmailProcessingError(
          "read_delivery",
          new Error(secret, { cause }),
        );
      },
    )(signal, signal);
    expect(JSON.parse(String(logger.mock.lastCall?.[0]))).toMatchObject({
      event: "email.processing_error",
      operation: "read_delivery",
      databaseCode: "57014",
    });
    expect(JSON.stringify(logger.mock.calls)).not.toContain(secret);
    expect(
      commands
        .filter((command) => command instanceof ChangeMessageVisibilityCommand)
        .map((command) => command.input.VisibilityTimeout),
    ).toEqual([300, 300, 15]);
  } finally {
    logger.mockRestore();
  }
});

test("notification outbox failures omit the delivery key from logs", async () => {
  const logger = spyOn(console, "error").mockImplementation(() => {});
  const database = {
    async transactionWithSignal(
      _signal: AbortSignal,
      callback: (tx: object) => Promise<unknown>,
    ) {
      return callback({ execute: async () => {} });
    },
  } as unknown as Parameters<typeof publishOutboxJob>[0]["database"];
  const client = {
    async send() {
      throw new Error("simulated SQS failure");
    },
  } as unknown as SQSClient;
  try {
    for (const payload of [undefined, registration]) {
      await publishOutboxJob({
        database,
        client,
        event: "email.outbox",
        queueUrl: "https://queue.example/email",
        claim: async () => ({
          deliveryKey: registration.deliveryKey,
          correlationId,
        }),
        parse: () => payload,
        save: async () => {},
      });
    }
    const logs = logger.mock.calls.map(([line]) => JSON.parse(String(line)));
    expect(logs).toMatchObject([
      { event: "email.outbox_invalid_payload", correlationId },
      { event: "email.outbox_retry", correlationId },
    ]);
    expect(JSON.stringify(logs)).not.toContain(registration.deliveryKey);
  } finally {
    logger.mockRestore();
  }
});
