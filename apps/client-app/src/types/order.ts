import type { Merchant, OrderStatus, PaymentMethod, Product, Zone } from '@grani/shared';

export const MAX_ITEM_QUANTITY = 50;

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface CartState {
  merchant: Merchant;
  zone: Zone;
  items: CartItem[];
}

export interface CreatedOrderSummary {
  id: string;
  order_code: string;
  status: OrderStatus;
  payment_method: PaymentMethod;
  subtotal: number;
  delivery_fee: number;
  total_amount: number;
}

export const PAYMENT_METHOD_OPTIONS: ReadonlyArray<{
  value: PaymentMethod;
  label: string;
  description: string;
}> = [
  {
    value: 'cash',
    label: 'Efectivo',
    description: 'Pagas al recibir tu pedido.',
  },
  {
    value: 'nequi_manual',
    label: 'Nequi (transferencia manual)',
    description: 'El comercio o repartidor verificará tu comprobante antes de finalizar.',
  },
  {
    value: 'daviplata_manual',
    label: 'Daviplata (transferencia manual)',
    description: 'El comercio o repartidor verificará tu comprobante antes de finalizar.',
  },
];

export function getPaymentMethodLabel(method: PaymentMethod): string {
  return PAYMENT_METHOD_OPTIONS.find((option) => option.value === method)?.label ?? method;
}

export interface CustomerOrderMerchant {
  name: string;
}

export interface CustomerOrder {
  id: string;
  order_code: string;
  customer_id: string;
  merchant_id: string;
  status: OrderStatus;
  payment_method: PaymentMethod;
  payment_verified: boolean;
  total_amount: number;
  created_at: string;
  updated_at: string;
  merchant: CustomerOrderMerchant | null;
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

export const ORDER_PROGRESS_STEPS: ReadonlyArray<{
  status: Exclude<OrderStatus, 'cancelled'>;
  label: string;
}> = [
  { status: 'pending', label: 'Pendiente' },
  { status: 'accepted', label: 'Aceptado' },
  { status: 'preparing', label: 'Preparando' },
  { status: 'ready', label: 'Listo' },
  { status: 'picked_up', label: 'Recogido' },
  { status: 'on_the_way', label: 'En camino' },
  { status: 'delivered', label: 'Entregado' },
];

export function isOrderStatus(value: unknown): value is OrderStatus {
  return (
    value === 'pending' ||
    value === 'accepted' ||
    value === 'preparing' ||
    value === 'ready' ||
    value === 'picked_up' ||
    value === 'on_the_way' ||
    value === 'delivered' ||
    value === 'cancelled'
  );
}

export function getOrderStepIndex(status: OrderStatus): number {
  return ORDER_PROGRESS_STEPS.findIndex((step) => step.status === status);
}

export function formatDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;

  return new Intl.DateTimeFormat('es-CO', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}
