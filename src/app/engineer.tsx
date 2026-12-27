import { useLocalSearchParams } from 'expo-router';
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

type ChatMessage = { role: 'user' | 'assistant'; content: string };

export default function EngineerScreen() {
  const { lapId } = useLocalSearchParams<{ lapId?: string }>();
  const { t } = useTranslation();
  const [hasSession, setHasSession] = useState<boolean | null>(null);
  const [lap, setLap] = useState<CompletedLap | null>(null);
  const [bestLap, setBestLap] = useState<CompletedLap | null>(null);
  const [bestSectors, setBestSectors] = useState<[number, number, number] | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const listRef = useRef<FlatList>(null);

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

  const send = async () => {
    const question = input.trim();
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
      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          value={input}
          onChangeText={setInput}
          placeholder={t('engineer.inputPlaceholder')}
          placeholderTextColor={colors.textMuted}
          multiline
          editable={!busy}
          onSubmitEditing={send}
        />
        <Pressable style={({ pressed }) => [styles.sendButton, pressed && styles.pressed]} onPress={send} disabled={busy}>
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
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    padding: 16,
    paddingTop: 0,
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
