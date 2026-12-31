export type UserRole = 'customer' | 'merchant' | 'driver' | 'admin';

export type PaymentMethod = 'cash' | 'nequi_manual' | 'daviplata_manual';

export type OrderStatus =
  | 'pending'
  | 'accepted'
  | 'preparing'
  | 'ready'
  | 'picked_up'
  | 'on_the_way'
  | 'delivered'
  | 'cancelled';

export interface Zone {
  id: string;
  name: string;
  slug: string;
  base_delivery_fee: number;
  is_active: boolean;
}

export interface Profile {
  id: string;
  role: UserRole;
  full_name: string;
  phone: string | null;
  zone_id: string | null;
  is_active: boolean;
  avatar_url?: string | null;
}

export interface Merchant {
  id: string;
  owner_id: string;
  zone_id: string;
  name: string;
  category: string;
  address: string;
  landmark: string | null;
  phone: string;
  is_open: boolean;
  is_active: boolean;
  logo_url?: string | null;
  banner_url?: string | null;
}

export interface Product {
  id: string;
  merchant_id: string;
  name: string;
  category?: string | null;
  description: string | null;
  price: number;
  compare_at_price?: number | null;
  image_url: string | null;
  is_available: boolean;
}