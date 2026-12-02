import { forwardRef } from 'react';
import type { Point } from '@/lib/geo';

export type MapPlace = Point & { id: string; name: string; category: string };
export type MerchantMapHandle = { focus: (p: Point) => void };

// Sul web la mappa nativa non c'è: resta l'elenco con il link a Google Maps.
export const mapAvailable = false;

export const MerchantMap = forwardRef<MerchantMapHandle, { places: MapPlace[]; me: Point | null; selected: string | null; onSelect: (id: string) => void; height: number }>(
  function MerchantMap() {
    return null;
  },
);
