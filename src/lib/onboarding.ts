import { Share } from 'react-native';
import { APP_STORE_URL, ONBOARDING_KEY } from './config';

export function markOnboarded() {
  try {
    localStorage.setItem(ONBOARDING_KEY, '1');
  } catch {
    // se non si salva, le schede si rivedono al prossimo avvio: nessun danno
  }
}

export function isOnboarded() {
  try {
    return localStorage.getItem(ONBOARDING_KEY) === '1';
  } catch {
    return true;
  }
}

// Invita un amico: messaggio con il link all'App Store
export async function inviteFriend() {
  const message = `Uso PointEarner per fare punti nei locali dove torno sempre: è gratis. Scaricala qui: ${APP_STORE_URL}`;
  try {
    await Share.share({ message });
  } catch {
    // condivisione annullata o non disponibile
  }
}
