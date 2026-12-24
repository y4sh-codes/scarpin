import { expect, test } from "bun:test";
import { signUpSchema } from "./credential-schema";

test("registration requires at least six phone digits and allows formatting", () => {
  const credentials = {
    email: "participant@example.com",
    password: "test-password",
    fullName: "Test Participant",
  };
  for (const phone of ["1-----", "+1 (234)", "12.34-5"]) {
    expect(signUpSchema.safeParse({ ...credentials, phone }).success).toBe(
      false,
    );
  }
  for (const phone of [undefined, "123456", "+91 (12345) 67890"]) {
    expect(signUpSchema.safeParse({ ...credentials, phone }).success).toBe(
      true,
    );
  }
});
