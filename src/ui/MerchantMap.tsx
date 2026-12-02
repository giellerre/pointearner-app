import { forwardRef, useImperativeHandle, useRef } from 'react';
import { Platform } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import type { Point } from '@/lib/geo';
import { usePalette } from '@/ui/theme';

export type MapPlace = Point & { id: string; name: string; category: string };
export type MerchantMapHandle = { focus: (p: Point) => void };

type Props = { places: MapPlace[]; me: Point | null; selected: string | null; onSelect: (id: string) => void; height: number };

// Mappa nativa solo su iOS (Apple Maps, nessuna chiave). Su Android resta l'elenco finché non c'è la chiave Google.
export const mapAvailable = Platform.OS === 'ios';

export const MerchantMap = forwardRef<MerchantMapHandle, Props>(function MerchantMap({ places, me, selected, onSelect, height }, ref) {
  const c = usePalette();
  const map = useRef<MapView>(null);

  useImperativeHandle(ref, () => ({
    focus: (p) => map.current?.animateToRegion({ latitude: p.lat, longitude: p.lng, latitudeDelta: 0.01, longitudeDelta: 0.01 }, 400),
  }));

  const start = me ?? places[0] ?? { lat: 45.4642, lng: 9.19 };

  return (
    <MapView
      ref={map}
      style={{ height, borderRadius: 16 }}
      initialRegion={{ latitude: start.lat, longitude: start.lng, latitudeDelta: me ? 0.03 : 0.08, longitudeDelta: me ? 0.03 : 0.08 }}
      showsUserLocation={!!me}
      showsPointsOfInterests={false}
      accessibilityLabel="Mappa dei locali PointEarner"
    >
      {places.map((p) => (
        <Marker
          key={p.id}
          coordinate={{ latitude: p.lat, longitude: p.lng }}
          title={p.name}
          description={p.category}
          pinColor={p.id === selected ? c.ink : c.accent}
          onPress={() => onSelect(p.id)}
        />
      ))}
    </MapView>
  );
});
