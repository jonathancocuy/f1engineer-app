import Ionicons from '@expo/vector-icons/Ionicons';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import { useLocalSearchParams } from 'expo-router';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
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
import { appendMessage, listMessages, type ChatMessage } from '../db/engineerChat';
import { getBestLap, getBestSectors, listLapsBySession, listSessions, type LapSummary } from '../db/laps';
import { supabase } from '../lib/supabase';
import { getSnapshot } from '../state/telemetryStore';
import {
  buildSessionSummary,
  createLapSummaryCache,
  dedupeByLapNumber,
  parseMentionedLapNumbers,
} from '../telemetry/engineerSummary';
import type { CompletedLap } from '../telemetry/types';
import { colors, fonts } from '../theme/colors';

const MAX_HISTORY_MESSAGES = 6;

// A stable reference (not a fresh [] on every render) so it doesn't itself
// trigger effects that depend on `laps` by identity.
const EMPTY_LAPS: LapSummary[] = [];

// Speech recognition/synthesis want a BCP-47 tag; the app's own language
// setting is just "es"/"en". These are the most broadly supported locale per
// language on Android's speech services, not necessarily the user's country.
const SPEECH_LANG: Record<string, string> = { es: 'es-ES', en: 'en-US' };

function mostRecentLap(laps: LapSummary[]): LapSummary {
  return laps.reduce((latest, lap) => (new Date(lap.date) > new Date(latest.date) ? lap : latest));
}

function bestValidLap(laps: LapSummary[]): LapSummary | null {
  const validLaps = laps.filter((lap) => lap.valid);
  if (validLaps.length === 0) return null;
  return validLaps.reduce((best, lap) => (lap.timeMs < best.timeMs ? lap : best));
}

// The reply is meant to be read aloud (and shown as plain chat text), so any
// markdown the model slips in despite the system prompt gets stripped rather
// than shown/spoken literally (e.g. "**S2**" -> "asterisco asterisco ese dos").
function stripMarkdown(text: string): string {
  return text
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/^[-*]\s+/gm, '')
    .replace(/^\d+\.\s+/gm, '')
    .trim();
}

// Hermes has native atob/btoa (RN 0.74+); no polyfill needed.
function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

interface Playback {
  player: AudioPlayer;
  subscription: { remove: () => void };
  file: File;
}

export default function EngineerScreen() {
  const { sessionUid: sessionUidParam, lapId } = useLocalSearchParams<{ sessionUid?: string; lapId?: string }>();
  const { t, i18n } = useTranslation();
  const [hasSession, setHasSession] = useState<boolean | null>(null);
  // Which session this chat is about, resolved once at mount: the route param,
  // else the session currently live (even with zero laps saved yet), else (set
  // below, asynchronously) the most recently saved one. null while that lookup
  // is still pending; '' once resolved to "no session at all".
  const [sessionUid, setSessionUid] = useState<string | null>(
    () => sessionUidParam || getSnapshot().currentSessionUid || null
  );
  const [loadedLaps, setLoadedLaps] = useState<LapSummary[] | null>(null);
  const laps = sessionUid === '' ? EMPTY_LAPS : loadedLaps; // '' never has laps to load
  const [bestTrackLap, setBestTrackLap] = useState<CompletedLap | null>(null);
  const [bestTrackSectors, setBestTrackSectors] = useState<[number, number, number] | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [listening, setListening] = useState(false);
  const [micError, setMicError] = useState<'not-allowed' | 'other' | null>(null);
  const listRef = useRef<FlatList>(null);
  const summaryCacheRef = useRef(createLapSummaryCache());
  const playbackRef = useRef<Playback | null>(null);
  const speechLang = SPEECH_LANG[i18n.language] ?? SPEECH_LANG.en;

  // Interrupts whatever reply is currently being read out loud and frees its
  // player and temp audio file. Safe to call when nothing is playing.
  const stopSpeaking = () => {
    const current = playbackRef.current;
    if (!current) return;
    playbackRef.current = null;
    current.subscription.remove();
    current.player.remove();
    current.file.delete();
  };

  const speakReply = async (text: string) => {
    stopSpeaking();
    const { data, error: ttsError } = await supabase.functions.invoke<{ audio: string }>('engineer-tts', {
      body: { text, language: i18n.language },
    });
    if (ttsError || !data?.audio) return; // the text reply is already on screen either way
    const file = new File(Paths.cache, `engineer-reply-${Date.now()}.mp3`);
    file.write(base64ToBytes(data.audio));
    const player = createAudioPlayer({ uri: file.uri });
    const subscription = player.addListener('playbackStatusUpdate', (status) => {
      if (status.didJustFinish) stopSpeaking();
    });
    playbackRef.current = { player, subscription, file };
    player.play();
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setHasSession(data.session !== null));
  }, []);

  // Only reached when neither the param nor a live session resolved one synchronously above.
  useEffect(() => {
    if (sessionUid !== null) return;
    listSessions().then((sessions) => setSessionUid(sessions[0]?.sessionUid ?? ''));
  }, [sessionUid]);

  useEffect(() => {
    if (!sessionUid) return; // null (still resolving) or '' (no session at all): nothing to load
    listLapsBySession(sessionUid).then(setLoadedLaps);
    listMessages(sessionUid).then(setMessages);
  }, [sessionUid]);

  useEffect(() => {
    if (!laps || laps.length === 0) return;
    const track = laps[0].track;
    getBestLap(track).then(setBestTrackLap);
    getBestSectors(track).then(setBestTrackSectors);
  }, [laps]);

  // Stop whatever is in flight (listening or speaking) once the screen is left,
  // so neither keeps running against a chat the user can no longer see.
  useEffect(() => {
    return () => {
      ExpoSpeechRecognitionModule.abort();
      stopSpeaking();
    };
  }, []);

  const send = async (questionOverride?: string) => {
    const question = (questionOverride ?? input).trim();
    if (!question || !sessionUid || !laps || laps.length === 0 || busy) return;
    const history = messages.slice(-MAX_HISTORY_MESSAGES);
    const nextMessages: ChatMessage[] = [...messages, { role: 'user', content: question }];
    setMessages(nextMessages);
    setInput('');
    setBusy(true);
    setError(false);
    appendMessage(sessionUid, 'user', question).catch(() => {});

    const deduped = dedupeByLapNumber(laps);
    const detailedLapNumbers = parseMentionedLapNumbers(question);
    detailedLapNumbers.add(mostRecentLap(laps).lapNumber);
    const best = bestValidLap(deduped);
    if (best) detailedLapNumbers.add(best.lapNumber);
    const preselectedLap = lapId ? laps.find((lap) => lap.id === lapId) : undefined;
    if (preselectedLap) detailedLapNumbers.add(preselectedLap.lapNumber);

    const sessionSummary = await buildSessionSummary(
      t,
      laps[0].track,
      laps[0].sessionType,
      laps,
      bestTrackLap,
      bestTrackSectors,
      detailedLapNumbers,
      summaryCacheRef.current
    );
    const { data, error: invokeError } = await supabase.functions.invoke<{ reply: string }>('race-engineer', {
      body: { sessionSummary, question, history },
    });
    setBusy(false);

    if (invokeError || !data?.reply) {
      setError(true);
      return;
    }
    // Belt-and-suspenders on top of the system prompt's own "no markdown"
    // instruction: the reply is read aloud, and a stray "**"/"- " would
    // otherwise get spoken as "asterisco"/read as a dash.
    const reply = stripMarkdown(data.reply);
    setMessages([...nextMessages, { role: 'assistant', content: reply }]);
    appendMessage(sessionUid, 'assistant', reply).catch(() => {});
    requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
    speakReply(reply);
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
    stopSpeaking(); // don't let the engineer's own voice bleed into the mic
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

  if (hasSession === null || laps === null) {
    return (
      <View style={styles.container}>
        <ActivityIndicator color={colors.throttle} />
      </View>
    );
  }

  if (laps.length === 0) {
    return (
      <View style={styles.container}>
        <Text style={styles.empty}>{t('engineer.noLaps')}</Text>
      </View>
    );
  }

  const preselectedLap = lapId ? laps.find((lap) => lap.id === lapId) : undefined;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={80}
    >
      {preselectedLap ? (
        <View style={styles.preselectedChip}>
          <Text style={styles.preselectedChipText}>{t('history.lap', { number: preselectedLap.lapNumber })}</Text>
        </View>
      ) : null}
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
  preselectedChip: {
    alignSelf: 'flex-start',
    backgroundColor: colors.card,
    borderRadius: 12,
    marginHorizontal: 16,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  preselectedChipText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.textMuted,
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
