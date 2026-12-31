import type { OrderStatus, PaymentMethod } from '@grani/shared';

export interface OrderItemRow {
  id: string;
  order_id: string;
  product_id: string;
  product_name: string;
  unit_price: number;
  quantity: number;
  subtotal: number;
}

export interface MerchantOrder {
  id: string;
  order_code: string;
  customer_id: string;
  merchant_id: string;
  driver_id: string | null;
  zone_id: string;
  status: OrderStatus;
  payment_method: PaymentMethod;
  payment_verified: boolean;
  payment_verified_at: string | null;
  delivery_address: string;
  delivery_landmark: string;
  customer_notes: string | null;
  subtotal: number;
  delivery_fee: number;
  merchant_commission: number;
  total_amount: number;
  created_at: string;
  updated_at: string;
  order_items: OrderItemRow[];
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'Pendiente',
  accepted: 'Aceptado',
  preparing: 'Preparando',
  ready: 'Listo para recoger',
  picked_up: 'Recogido',
  on_the_way: 'En camino',
  delivered: 'Entregado',
  cancelled: 'Cancelado',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Efectivo',
  nequi_manual: 'Nequi (transferencia)',
  daviplata_manual: 'Daviplata (transferencia)',
};

export function isManualTransfer(method: PaymentMethod): boolean {
  return method === 'nequi_manual' || method === 'daviplata_manual';
}

export function isClosedStatus(status: OrderStatus): boolean {
  return status === 'delivered' || status === 'cancelled';
}

export function formatDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;

  return new Intl.DateTimeFormat('es-CO', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}
