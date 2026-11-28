import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const { word, meaning, apiKey: clientKey } = await req.json();
    const apiKey = clientKey || process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: '尚未設定 Gemini API Key，請於環境變數或設定視窗中輸入' },
        { status: 400 }
      );
    }
    if (!word) {
      return NextResponse.json({ error: '請提供法文單字' }, { status: 400 });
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
          generationConfig: {
            responseMimeType: 'application/json',
          },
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

    const parsed = JSON.parse(text);
    return NextResponse.json(parsed);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '伺服器錯誤' },
      { status: 500 }
    );
  }
}
