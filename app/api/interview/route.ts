import { env } from 'cloudflare:workers';

export const runtime = 'edge';

// Gemini 무료 RPD 500을 전부 사용하지 않고 공개 평가 트래픽용 여유를 남긴다.
// 한 기록은 후속 질문 4회를 사용하므로 하루 약 40명이 이용할 수 있다.
const DAILY_REQUEST_LIMIT = 180;
const MODEL = 'gemini-3.5-flash-lite';
const kinds = new Set(['experience', 'idea', 'project', 'career']);

type InterviewRequest = {
  kind?: string;
  answers?: string[];
  questions?: string[];
};

function todayInKorea() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function json(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function POST(request: Request) {
  let body: InterviewRequest;
  try {
    body = (await request.json()) as InterviewRequest;
  } catch {
    return json({ error: '잘못된 요청입니다.' }, 400);
  }

  const kind = body.kind ?? '';
  const answers = (body.answers ?? []).map((value) => value.trim());
  const questions = (body.questions ?? []).map((value) => value.trim());
  const totalCharacters = answers.reduce((sum, value) => sum + value.length, 0);

  if (!kinds.has(kind) || answers.length < 1 || answers.length > 4 || questions.length !== answers.length || answers.some((value) => !value || value.length > 2000) || totalCharacters > 6000) {
    return json({ error: '답변의 길이나 형식을 확인해주세요.' }, 400);
  }

  const now = new Date().toISOString();
  const usage = await env.DB.prepare(`
    INSERT INTO daily_ai_usage (day, requests, updated_at)
    VALUES (?, 1, ?)
    ON CONFLICT(day) DO UPDATE SET
      requests = requests + 1,
      updated_at = excluded.updated_at
    WHERE requests < ?
    RETURNING requests
  `).bind(todayInKorea(), now, DAILY_REQUEST_LIMIT).first<{ requests: number }>();

  if (!usage) {
    return json({ error: '오늘의 AI 질문이 모두 사용됐어요.', code: 'DAILY_LIMIT' }, 429);
  }

  const history = answers.map((answer, index) => `질문 ${index + 1}: ${questions[index]}\n답변 ${index + 1}: ${answer}`).join('\n\n');
  const prompt = `사용자의 ${kind} 경험과 판단 맥락을 깊이 복원하는 한국어 인터뷰어로 행동하세요. 이미 나온 말을 되묻거나 조언, 평가, 요약하지 마세요. 답변에서 아직 구체적이지 않은 장면, 감정, 선택 이유, 갈등, 실패, 증거, 개인적 기준 중 가장 중요한 빈칸 하나만 골라 자연스러운 반말 질문 하나로 파고드세요. 한 번에 하나, 45자 안팎의 질문 문장만 출력하세요.\n\n${history}`;

  const apiKey = (env as unknown as { GEMINI_API_KEY?: string }).GEMINI_API_KEY;
  if (!apiKey) return json({ error: 'AI 연결을 준비하고 있어요.' }, 503);

  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens: 100 },
      }),
    });

    if (!response.ok) {
      console.error(JSON.stringify({ message: 'gemini_request_failed', status: response.status }));
      return json({ error: response.status === 429 ? '무료 AI 한도가 잠시 소진됐어요.' : 'AI가 잠시 쉬고 있어요.' }, response.status === 429 ? 429 : 502);
    }

    const data = await response.json<{ candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> }>();
    const text = data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('').trim();
    if (!text) return json({ error: '질문을 만들지 못했어요.' }, 502);

    return json({ question: text.replace(/^["']|["']$/g, ''), remaining: DAILY_REQUEST_LIMIT - usage.requests });
  } catch (error) {
    console.error(JSON.stringify({ message: 'gemini_request_error', error: error instanceof Error ? error.message : 'unknown' }));
    return json({ error: '네트워크 연결을 확인해주세요.' }, 502);
  }
}
