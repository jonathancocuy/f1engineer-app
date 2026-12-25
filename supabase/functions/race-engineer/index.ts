import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const MODEL = 'claude-haiku-5-5';
// Kept low on purpose: the reply is read aloud over Deepgram TTS, and a long
// reply there (markdown-formatted ones especially) can take 20s+ to synthesize.
const MAX_TOKENS = 150;
const MAX_HISTORY_MESSAGES = 6;

type ChatMessage = { role: 'user' | 'assistant'; content: string };

interface RequestBody {
  sessionSummary: string;
  question: string;
  history?: ChatMessage[];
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
  if (!body.sessionSummary || !body.question) {
    return new Response('Missing sessionSummary or question', { status: 400 });
  }

  // Never trust the client to have trimmed this: re-enforce the cap server-side too.
  const history = (body.history ?? []).slice(-MAX_HISTORY_MESSAGES);

  const anthropicResponse = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': Deno.env.get('ANTHROPIC_API_KEY') ?? '',
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      // Thinking is on by default on this model and counts toward max_tokens,
      // which can silently leave zero tokens for the visible reply. Not needed
      // for a short radio-style answer over an already-computed lap summary.
      thinking: { type: 'disabled' },
      system: `Eres un ingeniero de carreras de F1, hablando por radio con el piloto durante una sesión de simulador, analizando la sesión completa que ya corrió, con el detalle de cada vuelta. Responde en el mismo idioma en el que te pregunten. Muy importante: tu respuesta se lee en voz alta, así que escribe solo texto corrido, sin ningún formato — nada de markdown, sin asteriscos, sin listas con guiones ni numeradas, sin títulos. Como máximo 2 o 3 frases cortas, directas, como una comunicación real de radio en una carrera, nunca una lista estructurada. Usa "tú", nunca "vos". Esta es la sesión:\n\n${body.sessionSummary}`,
      messages: [...history, { role: 'user', content: body.question }],
    }),
  });

  if (!anthropicResponse.ok) {
    const detail = await anthropicResponse.text();
    return new Response(`Anthropic API error: ${detail}`, { status: 502 });
  }

  const data = await anthropicResponse.json();
  const reply = data.content?.[0]?.text ?? '';
  return new Response(JSON.stringify({ reply }), { headers: { 'Content-Type': 'application/json' } });
});
