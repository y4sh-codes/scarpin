import { z } from "zod";
import { accountStatusValues, globalRoleValues } from "./account-values";

export const accountStatusSchema = z.enum(accountStatusValues);

export const identitySchema = z.strictObject({
  id: z.uuid(),
  email: z.email(),
  fullName: z.string(),
  phone: z.string().nullable(),
  emailVerified: z.boolean(),
  role: z.enum(globalRoleValues),
  status: accountStatusSchema,
});

export type Identity = z.infer<typeof identitySchema>;
