// Validation for saved receipts (plan "Field rules"). Money is whole cents; blank optional fields are null.
import { z } from "zod";
import { CATEGORIES } from "../../../shared/categories.js";
import type { ReceiptInput } from "../../../shared/types.js";
import { stripCardDigits } from "./payment.js";
import { IMAGE_ID_RE } from "./upload.js";

export const MAX_ITEMS = 200;

const cents = z.number().refine(Number.isSafeInteger, "must be a whole number of cents");

/** Trimmed text up to `max` characters; blank → null. */
const text = (max: number) =>
  z
    .string()
    .max(max, `must be at most ${max} characters`)
    .nullable()
    .transform((v) => v?.trim() || null);

function isRealIsoDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toISOString().slice(0, 10) === s;
}

const lineItem = z.object({
  name: text(200),
  quantity: z.number().positive("must be more than 0").nullable(),
  unitPriceCents: cents.nullable(),
  /** Required: a row without a known amount is deleted on the verify form instead (plan "Field rules"). */
  totalCents: cents,
});

/** Unknown keys (including id and createdAt) are dropped. */
export const receiptInputSchema = z.object({
  merchant: text(200),
  date: z.string().refine(isRealIsoDate, "must be a real date written YYYY-MM-DD").nullable(),
  // Required on save, even when the scan left it null (Shang, 3 Dec; carried from review task-03).
  currency: z.string().regex(/^[A-Z]{3}$/, "must be a three-letter code such as SGD"),
  items: z.array(lineItem).max(MAX_ITEMS, `must have at most ${MAX_ITEMS} items`),
  subtotalCents: cents.nullable(),
  taxCents: cents.nullable(),
  /** May be blank (Shang, 2 Dec): such receipts are left out of spending totals. */
  totalCents: cents.nullable(),
  // The type only, never card digits, also for what the user types (Shang, 3 Dec).
  paymentMethod: text(200).transform((v) => (v === null ? null : stripCardDigits(v).trim() || null)),
  category: z.enum(CATEGORIES, { error: `must be one of: ${CATEGORIES.join(", ")}` }),
  imageId: z.string().regex(IMAGE_ID_RE, "is not an uploaded image").nullable(),
  note: text(1000),
}) satisfies z.ZodType<ReceiptInput, unknown>;

/** A stored receipt, as read back from receipts.json. */
export const receiptSchema = receiptInputSchema.extend({
  id: z.string().min(1),
  createdAt: z.string().refine((s) => !Number.isNaN(Date.parse(s)), "must be a timestamp"),
});

export type ParseResult = { ok: true; value: ReceiptInput } | { ok: false; message: string };

/** The first problem, as "<field path>: <message>", for a 400 VALIDATION_ERROR. */
export function parseReceiptInput(body: unknown): ParseResult {
  const r = receiptInputSchema.safeParse(body);
  if (r.success) return { ok: true, value: r.data };
  const issue = r.error.issues[0]!;
  const where = issue.path.length ? issue.path.join(".") : "body";
  return { ok: false, message: `${where}: ${issue.message}` };
}
