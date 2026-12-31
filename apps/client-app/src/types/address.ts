export interface Coordinates {
  lat: number;
  lng: number;
}

export interface SavedAddress {
  id: string;
  label: string;
  address: string;
  landmark: string;
  lat: number | null;
  lng: number | null;
  is_default: boolean;
}

export const ARJONA_COORDINATES: Coordinates = { lat: 10.255, lng: -75.344 };
