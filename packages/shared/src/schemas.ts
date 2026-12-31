import { z } from 'zod';

export const paymentMethodSchema = z.enum([
  'cash',
  'nequi_manual',
  'daviplata_manual',
]);

export const orderItemInputSchema = z.object({
  product_id: z.string().uuid('ID de producto inválido'),
  quantity: z.number().int().min(1, 'La cantidad mínima es 1').max(50),
});

export const createOrderInputSchema = z.object({
  merchant_id: z.string().uuid('Comercio inválido'),
  payment_method: paymentMethodSchema,
  delivery_address: z.string().trim().min(5, 'Ingresa una dirección válida'),
  delivery_landmark: z
    .string()
    .trim()
    .min(5, 'Ingresa un punto de referencia (ej. frente a la tienda)'),
  customer_notes: z.string().trim().max(300).optional(),
  items: z.array(orderItemInputSchema).min(1, 'Agrega al menos un producto'),
});

export type CreateOrderInput = z.infer<typeof createOrderInputSchema>;

// Formato de moneda COP sin decimales (ej: $3.500)
export function formatCOP(value: number): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(value);
}