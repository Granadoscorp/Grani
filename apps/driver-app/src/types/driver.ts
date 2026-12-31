import type { OrderStatus, PaymentMethod, Profile } from '@grani/shared';

export type DriverProfile = Pick<
  Profile,
  'id' | 'role' | 'full_name' | 'phone' | 'is_active' | 'avatar_url'
>;

export interface MerchantSummary {
  name: string;
  address: string;
  landmark: string | null;
  phone: string;
}

export interface DriverOrder {
  id: string;
  order_code: string;
  merchant_id: string;
  driver_id: string | null;
  status: OrderStatus;
  payment_method: PaymentMethod;
  payment_verified: boolean;
  delivery_address: string;
  delivery_landmark: string;
  customer_notes: string | null;
  total_amount: number;
  created_at: string;
  merchant: MerchantSummary | null;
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

export function isDriverAuthorized(profile: DriverProfile | null): boolean {
  return profile !== null && profile.role === 'driver' && profile.is_active === true;
}

export function formatDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;

  return new Intl.DateTimeFormat('es-CO', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
}
