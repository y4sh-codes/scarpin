import { z } from "zod";
import { accountStatus, globalRole } from "../../db/schema";

export { signInSchema, signUpSchema } from "./credential-schema";

export const emptyAuthInput = z.strictObject({});

export const accountStatusSchema = z.enum(accountStatus.enumValues);

export const identitySchema = z.strictObject({
  id: z.uuid(),
  email: z.email(),
  fullName: z.string(),
  phone: z.string().nullable(),
  emailVerified: z.boolean(),
  role: z.enum(globalRole.enumValues),
  status: accountStatusSchema,
});

export type Identity = z.infer<typeof identitySchema>;
