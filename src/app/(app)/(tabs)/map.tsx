import { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/errors';
import { distanceKm, formatKm, geocode, openInGoogleMaps, type Point } from '@/lib/geo';
import type { Card as CardT } from '@/lib/types';
import { Body, Button, Empty, Label, Notice, Title } from '@/ui/components';
import { MerchantMap, mapAvailable, type MerchantMapHandle } from '@/ui/MerchantMap';
import { radius, readable, space, type, usePalette } from '@/ui/theme';

type Row = { id: string; name: string; category: string; address: string; lat: number | null; lng: number | null };
type Place = Row & { point: Point | null };

const cache = new Map<string, Point | null>();

async function withPoints(rows: Row[]): Promise<Place[]> {
  const out: Place[] = [];
  for (const r of rows) {
    if (r.lat != null && r.lng != null) out.push({ ...r, point: { lat: r.lat, lng: r.lng } });
    else {
      if (!cache.has(r.address)) cache.set(r.address, await geocode(r.address));
      out.push({ ...r, point: cache.get(r.address) ?? null });
    }
  }
  return out;
}

export default function MapScreen() {
  const c = usePalette();
  const { height } = useWindowDimensions();
  const mapRef = useRef<MerchantMapHandle>(null);
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [cards, setCards] = useState<Record<string, number>>({});
  const [me, setMe] = useState<Point | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const [m, k] = await Promise.all([supabase.rpc('map_merchants'), supabase.rpc('my_cards')]);
    const e = m.error ?? k.error;
    if (e) {
      setError(friendlyError(e));
      return;
    }
    setError(null);
    setCards(Object.fromEntries(((k.data as CardT[]) ?? []).map((x) => [x.merchant_id, x.balance])));
    setPlaces(await withPoints((m.data as Row[]) ?? []));
  }, []);

  const locate = useCallback(async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;
      const pos = await Location.getLastKnownPositionAsync() ?? await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      if (pos) setMe({ lat: pos.coords.latitude, lng: pos.coords.longitude });
    } catch {
      // senza posizione l'elenco resta in ordine alfabetico
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
      locate();
    }, [load, locate]),
  );

  const sorted = useMemo(() => {
    if (!places) return null;
    const rows = places.map((p) => ({ ...p, km: me && p.point ? distanceKm(me, p.point) : null }));
    return me ? rows.sort((a, b) => (a.km ?? 1e9) - (b.km ?? 1e9)) : rows;
  }, [places, me]);

  const pins = useMemo(() => (places ?? []).flatMap((p) => (p.point ? [{ id: p.id, name: p.name, category: p.category, ...p.point }] : [])), [places]);

  function select(p: Place) {
    setSelected(p.id);
    if (p.point) mapRef.current?.focus(p.point);
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <ScrollView
        contentContainerStyle={[{ padding: space.lg, gap: space.lg }, readable]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={c.accent} />}
      >
        <Title sub="Dove fare punti con PointEarner">Locali</Title>
        {error ? <Notice tone="error">{error}</Notice> : null}

        {mapAvailable && pins.length > 0 ? (
          <MerchantMap ref={mapRef} places={pins} me={me} selected={selected} onSelect={(id) => setSelected(id)} height={Math.round(height * 0.4)} />
        ) : null}

        {sorted && sorted.length === 0 ? <Empty title="Nessun locale, per ora">I primi locali compariranno qui appena attivano PointEarner.</Empty> : null}

        {sorted?.map((p) => {
          const on = p.id === selected;
          const points = cards[p.id];
          return (
            <Pressable
              key={p.id}
              onPress={() => select(p)}
              accessibilityRole="button"
              accessibilityLabel={`${p.name}, ${p.category}${p.km != null ? `, a ${formatKm(p.km)}` : ''}`}
              style={{ gap: space.sm, padding: space.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: on ? c.accent : c.line, backgroundColor: c.surface }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
                <Label>{p.category}</Label>
                {p.km != null ? <Label>{formatKm(p.km)}</Label> : null}
              </View>
              <Text style={[type.h2, { color: c.ink }]} numberOfLines={2}>{p.name}</Text>
              <Body muted style={type.small}>{p.address}</Body>
              {points != null ? (
                <Pressable onPress={() => router.push(`/card/${p.id}`)} accessibilityRole="link" hitSlop={8}>
                  <Text style={[type.small, { color: c.accent, fontWeight: '600' }]}>La tua tessera: {points} punti</Text>
                </Pressable>
              ) : null}
              <Button title="Apri in Google Maps" variant="secondary" onPress={() => openInGoogleMaps(p.name, p.address)} />
            </Pressable>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}
