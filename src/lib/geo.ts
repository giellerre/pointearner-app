import { Linking, Platform } from 'react-native';
import * as Location from 'expo-location';

export type Point = { lat: number; lng: number };

/** Coordinate dall'indirizzo, con il geocoder del telefono (nessuna chiave, nessun permesso su iOS). */
export async function geocode(address: string): Promise<Point | null> {
  if (Platform.OS === 'web' || !address.trim()) return null;
  try {
    const [r] = await Location.geocodeAsync(address);
    return r ? { lat: r.latitude, lng: r.longitude } : null;
  } catch {
    return null;
  }
}

/** Apre il locale in Google Maps (app se installata, altrimenti browser). */
export function openInGoogleMaps(name: string, address: string | null) {
  const q = encodeURIComponent([name, address].filter(Boolean).join(', '));
  Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${q}`);
}

/** Distanza in km (formula dell'emisenoverso). */
export function distanceKm(a: Point, b: Point) {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

export function formatKm(km: number) {
  return km < 1 ? `${Math.round(km * 1000 / 10) * 10} m` : `${km.toFixed(1).replace('.', ',')} km`;
}
