import { z } from "zod";

/**
 * Bangladesh mobile number validation.
 *
 * Accepts the formats people actually write:
 *   +8801XXXXXXXXX, 8801XXXXXXXXX, 01XXXXXXXXX, 01XXX-XXXXXX, 01XXXXXXX
 * and always stores the value in the local `01XXXXXXXXX` form.
 */
const BD_MOBILE = /^(?:\+?88)?0?1[3-9]\d{8}$/;

export const bangladeshPhone = z
  .string()
  .trim()
  .regex(/^[0-9+\-\s()]{10,20}$/, "Enter a valid phone number.")
  .refine((value) => BD_MOBILE.test(value.replace(/[\s\-()]/g, "")), "Enter a valid Bangladesh mobile number.")
  .transform((value) => {
    const digits = value.replace(/[^\d+]/g, "").replace(/^\+/, "");
    const local = digits.replace(/^88/, "").replace(/^0+/, "");
    return `0${local}`;
  });

export const optionalPhone = z
  .union([z.literal(""), z.null()])
  .transform(() => undefined)
  .or(bangladeshPhone.optional());

export const email = z.string().trim().toLowerCase().email("Enter a valid email address.").max(190);

export const password = z
  .string()
  .min(8, "Use at least 8 characters.")
  .max(200, "That password is too long.")
  .regex(/[A-Za-z]/, "Include at least one letter.")
  .regex(/[0-9]/, "Include at least one number.");

export const locale = z.enum(["en", "bn"]);

export const hexColor = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Use a hex colour such as #0f766e.");

export const slug = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Use at least 3 characters.")
  .max(50)
  .regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/, "Use lowercase letters, numbers and dashes only.");

export const paginationQuery = z.object({
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
  q: z.string().trim().max(120).optional(),
});

export const idParamSchema = z.object({ id: z.string().min(1) });

/** Strips control characters that have no business in stored text. */
export function cleanText(value: string): string {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim();
}

export const shortText = (max: number, label = "This field") =>
  z.string().trim().min(1, `${label} is required.`).max(max, `${label} is too long.`).transform(cleanText);

export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, "This field is too long.")
    .transform(cleanText)
    .optional()
    .transform((value) => (value === "" ? undefined : value));
