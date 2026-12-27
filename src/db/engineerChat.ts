import * as Crypto from 'expo-crypto';
import { getDatabase } from './schema';

export type ChatRole = 'user' | 'assistant';

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

/** The engineer chat's history for one session, oldest first. Local only — not synced to Supabase. */
export async function listMessages(sessionUid: string): Promise<ChatMessage[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ role: ChatRole; content: string }>(
    'SELECT role, content FROM engineer_messages WHERE session_uid = ? ORDER BY created_at ASC',
    sessionUid
  );
  return rows;
}

export async function appendMessage(sessionUid: string, role: ChatRole, content: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    'INSERT INTO engineer_messages (id, session_uid, role, content, created_at) VALUES (?, ?, ?, ?, ?)',
    Crypto.randomUUID(),
    sessionUid,
    role,
    content,
    new Date().toISOString()
  );
}
