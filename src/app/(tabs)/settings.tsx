import Ionicons from '@expo/vector-icons/Ionicons';
import type { Session } from '@supabase/supabase-js';
import { useEffect, useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { countDirtyLaps } from '../../db/laps';
import { getLanguageOverride, setLanguageOverride, SUPPORTED_LANGUAGES, type SupportedLanguage } from '../../i18n';
import { supabase } from '../../lib/supabase';
import { syncAll } from '../../sync/lapSync';
import { isRecording, recordedPacketCount, startRecording, stopRecording } from '../../telemetry/recorder';
import { getRelayHost, setRelayHost } from '../../telemetry/transport';
import { colors, fonts } from '../../theme/colors';
import { floatingTabBarClearance } from '../../theme/layout';

type LanguageOption = SupportedLanguage | 'auto';
const OPTIONS: LanguageOption[] = ['auto', ...SUPPORTED_LANGUAGES];

type IconName = ComponentProps<typeof Ionicons>['name'];

function SectionHeader({ icon, color, label }: { icon: IconName; color: string; label: string }) {
  return (
    <View style={styles.sectionHeader}>
      <View style={[styles.sectionIcon, { backgroundColor: color }]}>
        <Ionicons name={icon} size={14} color={colors.background} />
      </View>
      <Text style={styles.sectionLabel}>{label}</Text>
    </View>
  );
}

export default function SettingsScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [selected, setSelected] = useState<LanguageOption>('auto');
  const [languagePickerOpen, setLanguagePickerOpen] = useState(false);
  const [recordingOn, setRecordingOn] = useState(isRecording);
  const [packetCount, setPacketCount] = useState(0);
  const [savedInfo, setSavedInfo] = useState<{ name: string; count: number } | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [relayHost, setRelayHostInput] = useState('');
  const [savedRelayHost, setSavedRelayHost] = useState('');
  const [relayEditing, setRelayEditing] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState(false);
  const [dirtyCount, setDirtyCount] = useState(0);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncDone, setSyncDone] = useState(false);

  useEffect(() => {
    getLanguageOverride().then((override) => setSelected(override ?? 'auto'));
  }, []);

  useEffect(() => {
    getRelayHost().then((host) => {
      setRelayHostInput(host ?? '');
      setSavedRelayHost(host ?? '');
    });
  }, []);

  const relayDirty = relayHost !== savedRelayHost;

  const refreshDirtyCount = () => {
    countDirtyLaps().then(setDirtyCount);
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    refreshDirtyCount();
  }, [session]);

  useEffect(() => {
    if (!recordingOn) return;
    const interval = setInterval(() => setPacketCount(recordedPacketCount()), 500);
    return () => clearInterval(interval);
  }, [recordingOn]);

  const choose = (option: LanguageOption) => {
    setSelected(option);
    setLanguageOverride(option === 'auto' ? null : option);
  };

  const toggleRecording = async () => {
    if (recordingOn) {
      setRecordingOn(false);
      try {
        const result = await stopRecording();
        if (result) {
          const name = result.uri.split('/').pop() ?? result.uri;
          setSavedInfo({ name, count: result.packetCount });
          setSaveFailed(false);
        }
      } catch {
        setSaveFailed(true);
      }
    } else {
      startRecording();
      setPacketCount(0);
      setSavedInfo(null);
      setSaveFailed(false);
      setRecordingOn(true);
    }
  };

  const saveRelayHost = async () => {
    const trimmed = relayHost.trim();
    await setRelayHost(trimmed || null);
    setSavedRelayHost(trimmed);
    setRelayHostInput(trimmed);
    setRelayEditing(false);
  };

  const signIn = async () => {
    setAuthBusy(true);
    setAuthError(false);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setAuthBusy(false);
    if (error) {
      setAuthError(true);
      return;
    }
    setPassword('');
    syncAll()
      .catch(() => {})
      .finally(refreshDirtyCount);
  };

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  const syncNow = async () => {
    setSyncBusy(true);
    setSyncDone(false);
    await syncAll().catch(() => {});
    refreshDirtyCount();
    setSyncBusy(false);
    setSyncDone(true);
    setTimeout(() => setSyncDone(false), 2000);
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingTop: insets.top, paddingBottom: floatingTabBarClearance(insets.bottom) }}
    >
      <Text style={styles.largeTitle}>{t('nav.settings')}</Text>

      <SectionHeader icon="person" color={colors.throttle} label={t('settings.accountLabel')} />
      {session ? (
        <View style={styles.group}>
          <View style={styles.row}>
            <Text style={styles.rowTitle}>{session.user.email}</Text>
            <Pressable onPress={signOut} hitSlop={8}>
              <Ionicons name="log-out-outline" size={20} color={colors.deltaLosing} />
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.group}>
          <View style={[styles.row, styles.divider]}>
            <TextInput
              style={styles.fieldInput}
              value={email}
              onChangeText={setEmail}
              placeholder={t('settings.account.emailPlaceholder')}
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              returnKeyType="next"
            />
          </View>
          <View style={styles.row}>
            <TextInput
              style={styles.fieldInput}
              value={password}
              onChangeText={setPassword}
              placeholder={t('settings.account.passwordPlaceholder')}
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
              returnKeyType="done"
              onSubmitEditing={signIn}
            />
            <Pressable onPress={signIn} disabled={authBusy || !email.trim() || !password} hitSlop={8}>
              {authBusy ? (
                <ActivityIndicator color={colors.throttle} size="small" />
              ) : (
                <Ionicons name="arrow-forward-circle" size={24} color={email.trim() && password ? colors.throttle : colors.textMuted} />
              )}
            </Pressable>
          </View>
        </View>
      )}
      {authError ? <Text style={styles.hint}>{t('settings.account.signInError')}</Text> : null}

      {session ? (
        <>
          <SectionHeader icon="cloud-done" color={colors.cold} label={t('settings.syncLabel')} />
          <View style={styles.group}>
            <View style={styles.row}>
              <Text style={styles.rowTitle}>{t('settings.sync.pending', { count: dirtyCount })}</Text>
              <Pressable onPress={syncNow} disabled={syncBusy} hitSlop={8}>
                {syncBusy ? (
                  <ActivityIndicator color={colors.throttle} size="small" />
                ) : syncDone ? (
                  <Ionicons name="checkmark-circle" size={22} color={colors.throttle} />
                ) : (
                  <Ionicons name="sync" size={20} color={colors.throttle} />
                )}
              </Pressable>
            </View>
          </View>
        </>
      ) : null}

      <SectionHeader icon="globe" color={colors.bestLap} label={t('settings.languageLabel')} />
      <View style={styles.group}>
        <Pressable
          onPress={() => setLanguagePickerOpen(true)}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        >
          <Text style={styles.rowTitle}>{t(`settings.language.${selected}`)}</Text>
          <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
        </Pressable>
      </View>

      <Modal visible={languagePickerOpen} transparent animationType="fade" onRequestClose={() => setLanguagePickerOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setLanguagePickerOpen(false)}>
          <Pressable style={styles.modalCard}>
            {OPTIONS.map((option, index) => (
              <Pressable
                key={option}
                onPress={() => {
                  choose(option);
                  setLanguagePickerOpen(false);
                }}
                style={({ pressed }) => [
                  styles.row,
                  index < OPTIONS.length - 1 && styles.divider,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.rowTitle}>{t(`settings.language.${option}`)}</Text>
                {selected === option ? <Ionicons name="checkmark" size={20} color={colors.throttle} /> : null}
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </Modal>

      <SectionHeader icon="wifi" color={colors.worsening} label={t('settings.relayLabel')} />
      <View style={styles.group}>
        <View style={styles.row}>
          <TextInput
            style={styles.fieldInput}
            value={relayHost}
            onChangeText={setRelayHostInput}
            editable={relayEditing}
            placeholder={t('settings.relay.placeholder')}
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="numbers-and-punctuation"
            returnKeyType="done"
            onSubmitEditing={relayDirty ? saveRelayHost : undefined}
            onBlur={() => {
              if (!relayDirty) setRelayEditing(false);
            }}
          />
          {relayDirty ? (
            <Pressable onPress={saveRelayHost} hitSlop={8}>
              <Ionicons name="checkmark-circle" size={22} color={colors.throttle} />
            </Pressable>
          ) : (
            <Pressable onPress={() => setRelayEditing(true)} hitSlop={8}>
              <Ionicons name="pencil" size={18} color={colors.textMuted} />
            </Pressable>
          )}
        </View>
      </View>
      <Text style={styles.hint}>{t('settings.relay.hint')}</Text>

      <SectionHeader icon="radio-button-on" color={colors.brake} label={t('settings.recordingLabel')} />
      <View style={styles.group}>
        <Pressable onPress={toggleRecording} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
          <Text style={recordingOn ? styles.destructiveText : styles.rowTitle}>
            {t(recordingOn ? 'settings.recording.stop' : 'settings.recording.start')}
          </Text>
          <Ionicons name={recordingOn ? 'stop-circle' : 'radio-button-on'} size={22} color={recordingOn ? colors.deltaLosing : colors.textMuted} />
        </Pressable>
      </View>
      {recordingOn ? (
        <Text style={styles.hint}>{t('settings.recording.inProgress', { count: packetCount })}</Text>
      ) : saveFailed ? (
        <Text style={styles.hint}>{t('settings.recording.saveFailed')}</Text>
      ) : savedInfo ? (
        <Text style={styles.hint}>{t('settings.recording.saved', { name: savedInfo.name, count: savedInfo.count })}</Text>
      ) : (
        <Text style={styles.hint}>{t('settings.recording.hint')}</Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  largeTitle: {
    fontFamily: fonts.heading,
    fontSize: 34,
    color: colors.text,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    marginTop: 28,
    marginBottom: 10,
  },
  sectionIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionLabel: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: colors.text,
  },
  group: {
    backgroundColor: colors.card,
    borderRadius: 18,
    overflow: 'hidden',
    marginHorizontal: 16,
    borderWidth: 1,
    borderColor: 'rgba(238, 241, 246, 0.06)',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  divider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  pressed: {
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  rowTitle: {
    fontFamily: fonts.bodyMedium,
    fontSize: 16,
    color: colors.text,
  },
  primaryText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 16,
    color: colors.throttle,
  },
  destructiveText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 16,
    color: colors.deltaLosing,
  },
  fieldInput: {
    flex: 1,
    fontFamily: fonts.bodyMedium,
    fontSize: 16,
    color: colors.text,
    paddingVertical: 0,
  },
  hint: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.textMuted,
    paddingHorizontal: 16,
    marginTop: 8,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  modalCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: colors.card,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(238, 241, 246, 0.06)',
  },
});
