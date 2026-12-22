import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getLanguageOverride, setLanguageOverride, SUPPORTED_LANGUAGES, type SupportedLanguage } from '../../i18n';
import { isRecording, recordedPacketCount, startRecording, stopRecording } from '../../telemetry/recorder';
import { getRelayHost, setRelayHost } from '../../telemetry/transport';
import { colors, fonts } from '../../theme/colors';

type LanguageOption = SupportedLanguage | 'auto';
const OPTIONS: LanguageOption[] = ['auto', ...SUPPORTED_LANGUAGES];

export default function SettingsScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [selected, setSelected] = useState<LanguageOption>('auto');
  const [recordingOn, setRecordingOn] = useState(isRecording);
  const [packetCount, setPacketCount] = useState(0);
  const [savedInfo, setSavedInfo] = useState<{ name: string; count: number } | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [relayHost, setRelayHostInput] = useState('');
  const [relaySaved, setRelaySaved] = useState(false);

  useEffect(() => {
    getLanguageOverride().then((override) => setSelected(override ?? 'auto'));
  }, []);

  useEffect(() => {
    getRelayHost().then((host) => setRelayHostInput(host ?? ''));
  }, []);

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
    setRelaySaved(true);
    setTimeout(() => setRelaySaved(false), 2000);
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <Text style={styles.largeTitle}>{t('nav.settings')}</Text>

      <Text style={styles.sectionLabel}>{t('settings.languageLabel')}</Text>
      <View style={styles.group}>
        {OPTIONS.map((option, index) => (
          <Pressable
            key={option}
            onPress={() => choose(option)}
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
      </View>

      <Text style={styles.sectionLabel}>{t('settings.relayLabel')}</Text>
      <View style={styles.group}>
        <View style={[styles.row, styles.divider]}>
          <TextInput
            style={styles.relayInput}
            value={relayHost}
            onChangeText={setRelayHostInput}
            placeholder={t('settings.relay.placeholder')}
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="numbers-and-punctuation"
            returnKeyType="done"
            onSubmitEditing={saveRelayHost}
          />
        </View>
        <Pressable onPress={saveRelayHost} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
          <Text style={styles.rowTitle}>{t('settings.relay.save')}</Text>
          {relaySaved ? <Ionicons name="checkmark" size={20} color={colors.throttle} /> : null}
        </Pressable>
      </View>
      <Text style={styles.hint}>{t('settings.relay.hint')}</Text>

      <Text style={styles.sectionLabel}>{t('settings.recordingLabel')}</Text>
      <View style={styles.group}>
        <Pressable onPress={toggleRecording} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
          <Text style={styles.rowTitle}>{t(recordingOn ? 'settings.recording.stop' : 'settings.recording.start')}</Text>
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
    </View>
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
  sectionLabel: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.textMuted,
    paddingHorizontal: 16,
    marginTop: 24,
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  group: {
    backgroundColor: colors.card,
    borderRadius: 14,
    overflow: 'hidden',
    marginHorizontal: 16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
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
  relayInput: {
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
});
