import { z } from "zod";

export const intentInputSchema = z.object({
  query: z.string().trim().min(1),
  category: z.string().trim().min(1).optional(),
  color: z.string().trim().min(1).optional(),
  size: z.string().trim().min(1).optional(),
  max_price: z.number().finite().positive().optional(),
  max_delivery_days: z.number().int().nonnegative().optional(),
  delivery_city: z.string().trim().min(1).optional(),
  delivery_deadline: z.string().datetime({ offset: true }).optional(),
  use_case: z.string().trim().min(1).optional(),
  gift: z.boolean().optional(),
});

export const policyInputSchema = z.object({
  action: z.enum([
    "offer_discount",
    "add_bundle",
    "fix_attributes",
    "prefer_variant",
    "retry_payment",
    "create_order",
  ]),
  discount: z.number().finite().optional(),
  order_value: z.number().finite().optional(),
  user_confirmed: z.boolean().optional().default(false),
});
