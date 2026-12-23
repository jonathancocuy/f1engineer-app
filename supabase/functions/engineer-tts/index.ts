import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { encodeBase64 } from 'jsr:@std/encoding/base64';
import { createClient } from 'npm:@supabase/supabase-js@2';

// Deepgram Aura-2, masculine voices: aquila (es-419, neutral Latin American
// accent — Deepgram has no Colombian-accented male voice) and orion (en-us).
const VOICE_MODEL_BY_LANGUAGE: Record<string, string> = {
  es: 'aura-2-aquila-es',
  en: 'aura-2-orion-en',
};

interface RequestBody {
  text: string;
  language: string;
}

Deno.serve(async (req: Request) => {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return new Response('Unauthorized', { status: 401 });

  const publishableKeys = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') ?? '{}');
  const supabaseClient = createClient(Deno.env.get('SUPABASE_URL') ?? '', publishableKeys.default ?? '', {
    global: { headers: { Authorization: authHeader } },
  });

  const {
    data: { user },
    error: authError,
  } = await supabaseClient.auth.getUser();
  if (authError || !user) return new Response('Unauthorized', { status: 401 });

  // Belt-and-suspenders on top of RLS: this app has exactly one legitimate user.
  const ownerUserId = Deno.env.get('OWNER_USER_ID');
  if (!ownerUserId || user.id !== ownerUserId) return new Response('Forbidden', { status: 403 });

  const body: RequestBody = await req.json();
  if (!body.text) return new Response('Missing text', { status: 400 });

  const model = VOICE_MODEL_BY_LANGUAGE[body.language] ?? VOICE_MODEL_BY_LANGUAGE.en;

  const deepgramResponse = await fetch(`https://api.deepgram.com/v1/speak?model=${model}&encoding=mp3`, {
    method: 'POST',
    headers: {
      Authorization: `Token ${Deno.env.get('DEEPGRAM_API_KEY') ?? ''}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ text: body.text }),
  });

  if (!deepgramResponse.ok) {
    const detail = await deepgramResponse.text();
    return new Response(`Deepgram API error: ${detail}`, { status: 502 });
  }

  // Returned as base64 JSON (not the raw audio bytes) so the React Native
  // client can rely on supabase-js's plain JSON response handling instead of
  // dealing with Blob/ArrayBuffer support, which is inconsistent on RN.
  const audioBuffer = await deepgramResponse.arrayBuffer();
  const audio = encodeBase64(new Uint8Array(audioBuffer));
  return new Response(JSON.stringify({ audio }), { headers: { 'Content-Type': 'application/json' } });
});
