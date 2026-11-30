import { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { markOnboarded } from '@/lib/onboarding';
import { Body, Button } from '@/ui/components';
import { radius, readable, space, type, usePalette } from '@/ui/theme';

type Step = { icon: keyof typeof Ionicons.glyphMap; title: string; text: string };

const STEPS: Step[] = [
  { icon: 'cafe-outline', title: 'Benvenuto in PointEarner', text: 'La tessera fedeltà del quartiere, in un solo QR. Gratis, per sempre.' },
  { icon: 'qr-code-outline', title: 'Mostra il QR in cassa', text: 'Il personale lo scansiona e i punti arrivano subito. Se il QR non si legge, detta il codice di 6 cifre che trovi sotto.' },
  { icon: 'wallet-outline', title: 'Una tessera per ogni locale', text: 'I punti valgono nel locale dove li guadagni. Le trovi tutte nella scheda Tessere, con quanto manca al premio.' },
  { icon: 'gift-outline', title: 'Ritira il premio', text: 'Il premio lo decide il locale. Quando hai abbastanza punti, chiedilo in cassa.' },
];

export default function Benvenuto() {
  const c = usePalette();
  const [i, setI] = useState(0);
  const step = STEPS[i];
  const last = i === STEPS.length - 1;

  function finish() {
    markOnboarded();
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={[{ flex: 1, padding: space.lg, gap: space.lg }, readable]}>
        <View style={{ flexDirection: 'row', gap: space.xs }} accessibilityLabel={`Passo ${i + 1} di ${STEPS.length}`}>
          {STEPS.map((s, k) => (
            <View key={s.title} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: k <= i ? c.accent : c.line }} />
          ))}
        </View>

        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.lg }}>
          <View style={{ width: 120, height: 120, borderRadius: radius.lg, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={step.icon} size={56} color={c.accent} />
          </View>
          <Text style={[type.title, { color: c.ink, textAlign: 'center' }]} accessibilityRole="header">{step.title}</Text>
          <Body muted style={{ textAlign: 'center' }}>{step.text}</Body>
        </View>

        <View style={{ gap: space.sm }}>
          <Button title={last ? 'Inizia' : 'Avanti'} onPress={() => (last ? finish() : setI(i + 1))} />
          {!last ? <Button title="Salta" variant="secondary" onPress={finish} /> : null}
        </View>
      </View>
    </SafeAreaView>
  );
}
