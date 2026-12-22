import { z } from "zod";

export { signInSchema, signUpSchema } from "./credential-schema";
export {
  accountStatusSchema,
  type Identity,
  identitySchema,
} from "./identity-schema";

export const emptyAuthInput = z.strictObject({});
