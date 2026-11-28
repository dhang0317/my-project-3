import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { word, meaning, messages, apiKey: clientKey } = body;
    const apiKey = clientKey || process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        { error: '尚未設定 Gemini API Key，請先在上方輸入你的 API Key' },
        { status: 400 }
      );
    }

    // Multi-turn chat mode
    if (Array.isArray(messages) && messages.length > 0) {
      const contents = messages.map((m: { role: string; text: string }) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.text }],
      }));

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: {
              parts: [
                {
                  text: '你是一位親切、專業的法文家教（使用繁體中文回答，法文例句與單字請附上清楚解釋或音標）。回答請簡潔明瞭、排版清楚。',
                },
              ],
            },
            contents,
          }),
        }
      );

      if (!res.ok) {
        const errText = await res.text();
        return NextResponse.json({ error: `Gemini API 錯誤: ${errText}` }, { status: res.status });
      }

      const data = await res.json();
      const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!reply) {
        return NextResponse.json({ error: 'Gemini 未回傳內容' }, { status: 500 });
      }
      return NextResponse.json({ reply });
    }

    // Single-word JSON enrichment mode
    if (!word) {
      return NextResponse.json({ error: '請提供法文單字或對話訊息' }, { status: 400 });
    }

    const prompt = `請針對法文單字「${word}」${
      meaning ? `（中文意思：${meaning}）` : ''
    }，以純 JSON 格式回傳以下欄位（不要加 markdown 標記）：
{
  "ipa": "法文 IPA 音標，例如 /bɔ̃.ʒuʁ/",
  "pos": "詞性縮寫，例如 n.m. / n.f. / v. / adj.",
  "meaning": "繁體中文簡明解釋",
  "example": "一句自然的法文例句",
  "exampleZh": "該例句的繁體中文翻譯"
}`;

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json({ error: `Gemini API 錯誤: ${errText}` }, { status: res.status });
    }

    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      return NextResponse.json({ error: 'Gemini 未回傳內容' }, { status: 500 });
    }

    return NextResponse.json(JSON.parse(text));
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '伺服器錯誤' },
      { status: 500 }
    );
  }
}
