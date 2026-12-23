import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import * as Speech from 'expo-speech';
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { getBestLap, getBestSectors, getLapById } from '../db/laps';
import { buildLapSummary } from '../telemetry/engineerSummary';
import type { CompletedLap } from '../telemetry/types';
import { supabase } from '../lib/supabase';
import { colors, fonts } from '../theme/colors';

const MAX_HISTORY_MESSAGES = 6;

// Speech recognition/synthesis want a BCP-47 tag; the app's own language
// setting is just "es"/"en". These are the most broadly supported locale per
// language on Android's speech services, not necessarily the user's country.
const SPEECH_LANG: Record<string, string> = { es: 'es-ES', en: 'en-US' };

type ChatMessage = { role: 'user' | 'assistant'; content: string };

export default function EngineerScreen() {
  const { lapId } = useLocalSearchParams<{ lapId?: string }>();
  const { t, i18n } = useTranslation();
  const [hasSession, setHasSession] = useState<boolean | null>(null);
  const [lap, setLap] = useState<CompletedLap | null>(null);
  const [bestLap, setBestLap] = useState<CompletedLap | null>(null);
  const [bestSectors, setBestSectors] = useState<[number, number, number] | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [listening, setListening] = useState(false);
  const [micError, setMicError] = useState<'not-allowed' | 'other' | null>(null);
  const listRef = useRef<FlatList>(null);
  const speechLang = SPEECH_LANG[i18n.language] ?? SPEECH_LANG.en;

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setHasSession(data.session !== null));
  }, []);

  useEffect(() => {
    if (!lapId) return;
    getLapById(lapId).then(setLap);
  }, [lapId]);

  useEffect(() => {
    if (!lap) return;
    getBestLap(lap.track).then(setBestLap);
    getBestSectors(lap.track).then(setBestSectors);
  }, [lap]);

  // Stop whatever is in flight (listening or speaking) once the screen is left,
  // so neither keeps running against a chat the user can no longer see.
  useEffect(() => {
    return () => {
      ExpoSpeechRecognitionModule.abort();
      Speech.stop();
    };
  }, []);

  const send = async (questionOverride?: string) => {
    const question = (questionOverride ?? input).trim();
    if (!question || !lap || busy) return;
    const history = messages.slice(-MAX_HISTORY_MESSAGES);
    const nextMessages: ChatMessage[] = [...messages, { role: 'user', content: question }];
    setMessages(nextMessages);
    setInput('');
    setBusy(true);
    setError(false);

    const lapSummary = buildLapSummary(t, lap, bestLap, bestSectors);
    const { data, error: invokeError } = await supabase.functions.invoke<{ reply: string }>('race-engineer', {
      body: { lapSummary, question, history },
    });
    setBusy(false);

    if (invokeError || !data?.reply) {
      setError(true);
      return;
    }
    setMessages([...nextMessages, { role: 'assistant', content: data.reply }]);
    requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
    Speech.speak(data.reply, { language: speechLang });
  };

  useSpeechRecognitionEvent('result', (event) => {
    const transcript = event.results[0]?.transcript ?? '';
    setInput(transcript);
    if (event.isFinal && transcript.trim()) {
      send(transcript);
    }
  });
  useSpeechRecognitionEvent('end', () => setListening(false));
  useSpeechRecognitionEvent('error', (event) => {
    setListening(false);
    setMicError(event.error === 'not-allowed' || event.error === 'service-not-allowed' ? 'not-allowed' : 'other');
  });

  const toggleListening = async () => {
    if (listening) {
      ExpoSpeechRecognitionModule.stop();
      return;
    }
    setMicError(null);
    Speech.stop(); // don't let the engineer's own voice bleed into the mic
    const { granted } = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!granted) {
      setMicError('not-allowed');
      return;
    }
    setListening(true);
    ExpoSpeechRecognitionModule.start({ lang: speechLang, interimResults: true });
  };

  if (hasSession === false) {
    return (
      <View style={styles.container}>
        <Text style={styles.empty}>{t('engineer.needsSession')}</Text>
      </View>
    );
  }

  if (!lap || hasSession === null) {
    return (
      <View style={styles.container}>
        <ActivityIndicator color={colors.throttle} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={80}
    >
      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(_, index) => String(index)}
        contentContainerStyle={styles.messages}
        ListEmptyComponent={<Text style={styles.empty}>{t('engineer.placeholder')}</Text>}
        renderItem={({ item }) => (
          <View style={[styles.bubble, item.role === 'user' ? styles.bubbleUser : styles.bubbleAssistant]}>
            <Text style={styles.bubbleText}>{item.content}</Text>
          </View>
        )}
      />
      {error ? <Text style={styles.errorText}>{t('engineer.error')}</Text> : null}
      {micError ? (
        <Text style={styles.errorText}>
          {micError === 'not-allowed' ? t('engineer.micPermissionDenied') : t('engineer.micError')}
        </Text>
      ) : null}
      {listening ? <Text style={styles.listeningText}>{t('engineer.listening')}</Text> : null}
      <View style={styles.inputRow}>
        <Pressable
          style={({ pressed }) => [styles.micButton, listening && styles.micButtonActive, pressed && styles.pressed]}
          onPress={toggleListening}
          disabled={busy}
        >
          <Ionicons name={listening ? 'mic' : 'mic-outline'} size={22} color={colors.text} />
        </Pressable>
        <TextInput
          style={styles.input}
          value={input}
          onChangeText={setInput}
          placeholder={t('engineer.inputPlaceholder')}
          placeholderTextColor={colors.textMuted}
          multiline
          editable={!busy}
          onSubmitEditing={() => send()}
        />
        <Pressable style={({ pressed }) => [styles.sendButton, pressed && styles.pressed]} onPress={() => send()} disabled={busy}>
          {busy ? <ActivityIndicator color={colors.text} /> : <Text style={styles.sendButtonText}>{t('engineer.send')}</Text>}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  empty: {
    flex: 1,
    textAlign: 'center',
    textAlignVertical: 'center',
    color: colors.textMuted,
    fontFamily: fonts.body,
    fontSize: 15,
    padding: 24,
  },
  messages: {
    padding: 16,
    gap: 8,
    flexGrow: 1,
  },
  bubble: {
    maxWidth: '85%',
    borderRadius: 12,
    padding: 12,
  },
  bubbleUser: {
    alignSelf: 'flex-end',
    backgroundColor: colors.throttle,
  },
  bubbleAssistant: {
    alignSelf: 'flex-start',
    backgroundColor: colors.card,
  },
  bubbleText: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.text,
  },
  errorText: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.deltaLosing,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  listeningText: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.brake,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    padding: 16,
    paddingTop: 0,
  },
  micButton: {
    backgroundColor: colors.card,
    borderRadius: 12,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micButtonActive: {
    backgroundColor: colors.brake,
  },
  input: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 12,
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.text,
    maxHeight: 120,
  },
  sendButton: {
    backgroundColor: colors.throttle,
    borderRadius: 12,
    paddingHorizontal: 16,
    justifyContent: 'center',
    minHeight: 44,
  },
  sendButtonText: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.text,
  },
  pressed: {
    opacity: 0.6,
  },
});
