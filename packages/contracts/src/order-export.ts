import { z } from 'zod';

export const defaultOrderFields = [
  'order_id', 'created_at', 'status', 'channel', 'conversation_id', 'customer_name', 'customer_phone',
  'sku', 'product_name', 'quantity', 'delivery_city', 'delivery_branch', 'manager_note', 'confidence', 'updated_at',
] as const;
export const previousOrderTemplateFields = [...defaultOrderFields, 'unit_price', 'total_amount', 'currency', 'payment_method', 'payment_status', 'tracking_number'] as const;
export const previousItemTemplateFields = [...previousOrderTemplateFields, 'line_total'] as const;
export const orderTemplateFields = [...previousOrderTemplateFields, 'color', 'size'] as const;
export const itemTemplateFields = [...orderTemplateFields, 'line_total'] as const;
export const orderFields = [...itemTemplateFields, 'instagram_username', 'address', 'items', 'approved_at'] as const;
export type OrderField = typeof orderFields[number];
export const orderFieldsSchema = z.array(z.enum(orderFields).nullable()).min(1).max(256);
export const exportLayoutSchema = z.object({
  version: z.literal(1),
  rowMode: z.enum(['order', 'item']).optional(),
  headerRow: z.number().int().min(1).max(1000),
  headers: z.array(z.string().max(256)).min(1).max(256),
  fields: orderFieldsSchema,
}).strict().refine(({ headers, fields }) => {
  const used = fields.filter(Boolean);
  return fields.length === headers.length && used.length === new Set(used).size &&
    used.includes('order_id') && fields.every((f,i) => !f || headers[i]?.trim());
});
export type ExportLayout = z.infer<typeof exportLayoutSchema>;
export type ExportRowMode = NonNullable<ExportLayout['rowMode']>;
export function sameHeaders(a: readonly string[], b: readonly string[]) {
  return a.length === b.length && a.every((s,i) => b[i] === s);
}
export function columnLabel(index: number) {
  let name = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + (n - 1) % 26) + name;
  return name;
}
