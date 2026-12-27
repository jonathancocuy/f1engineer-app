import {
  Inter_400Regular,
  Inter_500Medium,
} from '@expo-google-fonts/inter';
import {
  PlusJakartaSans_700Bold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { useKeepAwake } from 'expo-keep-awake';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LogBox, StatusBar } from 'react-native';
import { applyStoredLanguageOverride } from '../i18n';
import { syncAll } from '../sync/lapSync';
import { startTelemetryTransport } from '../telemetry/transport';
import { colors } from '../theme/colors';

SplashScreen.preventAutoHideAsync().catch(() => {});

// The tabs group is the Stack's only root screen, so a back gesture with no
// further history to pop (e.g. the OS edge-swipe on the first tab reached)
// surfaces this as a dev-only warning instead of just exiting the app, per
// its own text ("won't be shown in production"). Harmless, just noisy.
LogBox.ignoreLogs(["The action 'GO_BACK' was not handled by any navigator"]);

export default function RootLayout() {
  const { t } = useTranslation();
  useKeepAwake();
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    PlusJakartaSans_700Bold,
  });
  const [languageReady, setLanguageReady] = useState(false);

  // Started once here (not in the "live" screen) so telemetry keeps flowing into
  // the store no matter which screen is on top.
  useEffect(() => startTelemetryTransport(), []);

  // Best-effort catch-up sync on launch; `syncAll` itself no-ops without a session or network.
  useEffect(() => {
    syncAll().catch(() => {});
  }, []);

  useEffect(() => {
    ScreenOrientation.unlockAsync().catch(() => {});
  }, []);

  useEffect(() => {
    applyStoredLanguageOverride().finally(() => setLanguageReady(true));
  }, []);

  useEffect(() => {
    if (fontsLoaded && languageReady) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded, languageReady]);

  if (!fontsLoaded || !languageReady) return null;

  return (
    <>
      <StatusBar barStyle="light-content" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.text,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="telemetry" options={{ title: t('nav.telemetry') }} />
        <Stack.Screen name="car" options={{ title: t('nav.car') }} />
        <Stack.Screen name="tyres" options={{ title: t('nav.tyres') }} />
        <Stack.Screen name="positions" options={{ title: t('nav.positions') }} />
        <Stack.Screen name="track-sessions" options={{ title: t('history.sessionsTitle') }} />
        <Stack.Screen name="session" options={{ title: t('history.sessionTitle') }} />
        <Stack.Screen name="analysis" options={{ title: t('nav.analysis') }} />
        <Stack.Screen name="environment" options={{ title: t('nav.environment') }} />
        <Stack.Screen name="race" options={{ title: t('nav.race') }} />
        <Stack.Screen name="setup" options={{ title: t('nav.setup') }} />
        <Stack.Screen
          name="engineer"
          options={{
            headerShown: false,
            presentation: 'transparentModal',
            animation: 'fade',
            contentStyle: { backgroundColor: 'transparent' },
          }}
        />
      </Stack>
    </>
  );
}
