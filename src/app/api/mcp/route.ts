import { NextRequest, NextResponse } from 'next/server';
import { INITIAL_DECKS } from '@/lib/seedData';
import { loadFromFirestore, saveToFirestore } from '@/lib/firestoreSync';
import { generateDynamicQuestion } from '@/lib/quizEngine';
import { Deck, QuizMode, VocabWord } from '@/types/vocu';

const SERVER_INFO = {
  name: 'vocu-francais-mcp',
  version: '1.1.0',
};

const DEFAULT_SYNC_ID = 'default-fr-user';

const TOOLS = [
  {
    name: 'list_french_decks',
    description: '列出所有法文單字集與單字數量',
    inputSchema: {
      type: 'object',
      properties: { syncId: { type: 'string', description: '選填：使用者同步 ID' } },
    },
  },
  {
    name: 'create_french_deck',
    description: '建立新的法文單字集',
    inputSchema: {
      type: 'object',
      required: ['name'],
      properties: {
        syncId: { type: 'string' },
        name: { type: 'string', description: '單字集名稱' },
        description: { type: 'string', description: '單字集簡介' },
      },
    },
  },
  {
    name: 'delete_french_deck',
    description: '刪除指定的法文單字集',
    inputSchema: {
      type: 'object',
      required: ['deckId'],
      properties: {
        syncId: { type: 'string' },
        deckId: { type: 'string', description: '要刪除的單字集 ID' },
      },
    },
  },
  {
    name: 'get_french_words',
    description: '查詢法文單字（可依 deckId 篩選）',
    inputSchema: {
      type: 'object',
      properties: {
        syncId: { type: 'string' },
        deckId: { type: 'string', description: '選填：單字集 ID' },
      },
    },
  },
  {
    name: 'add_french_word',
    description: '新增法文單字到指定單字集',
    inputSchema: {
      type: 'object',
      required: ['deckId', 'word', 'meaning'],
      properties: {
        syncId: { type: 'string' },
        deckId: { type: 'string', description: '目標單字集 ID' },
        word: { type: 'string', description: '法文單字' },
        meaning: { type: 'string', description: '中文解釋' },
        pos: { type: 'string', description: '詞性，例如 n.m. / n.f. / v.' },
        ipa: { type: 'string', description: 'IPA 音標' },
        example: { type: 'string', description: '法文例句' },
        exampleZh: { type: 'string', description: '例句中文翻譯' },
      },
    },
  },
  {
    name: 'update_french_word',
    description: '修改現有法文單字的內容',
    inputSchema: {
      type: 'object',
      required: ['wordId'],
      properties: {
        syncId: { type: 'string' },
        wordId: { type: 'string', description: '單字 ID' },
        word: { type: 'string' },
        meaning: { type: 'string' },
        pos: { type: 'string' },
        ipa: { type: 'string' },
        example: { type: 'string' },
        exampleZh: { type: 'string' },
      },
    },
  },
  {
    name: 'delete_french_word',
    description: '刪除指定的法文單字',
    inputSchema: {
      type: 'object',
      required: ['wordId'],
      properties: {
        syncId: { type: 'string' },
        wordId: { type: 'string', description: '要刪除的單字 ID' },
      },
    },
  },
  {
    name: 'generate_french_quiz',
    description: '依據單字庫動態產生法文測驗題目',
    inputSchema: {
      type: 'object',
      properties: {
        syncId: { type: 'string' },
        deckId: { type: 'string', description: '選填：限定單字集 ID' },
        mode: {
          type: 'string',
          enum: ['zh-to-fr', 'fr-to-zh', 'hint-fill', 'cloze'],
          description: '測驗模式',
        },
      },
    },
  },
  {
    name: 'submit_quiz_result',
    description: '寫入單字測驗作答結果（更新對/錯次數）',
    inputSchema: {
      type: 'object',
      required: ['wordId', 'isCorrect'],
      properties: {
        syncId: { type: 'string' },
        wordId: { type: 'string' },
        isCorrect: { type: 'boolean' },
      },
    },
  },
];

async function getCloudState(syncId?: string) {
  const id = (syncId || DEFAULT_SYNC_ID).trim();
  const cloud = await loadFromFirestore(id);
  const decks: Deck[] = cloud && Array.isArray(cloud.decks) ? cloud.decks : INITIAL_DECKS;
  return { id, cloud, decks };
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Authorization, Mcp-Session-Id, MCP-Protocol-Version',
  'Access-Control-Expose-Headers': 'Mcp-Session-Id',
};

function jsonResponse(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: CORS_HEADERS });
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function DELETE() {
  return new NextResponse(null, { status: 200, headers: CORS_HEADERS });
}

export async function GET() {
  return jsonResponse({
    status: 'ok',
    protocol: 'mcp-streamable-http',
    server: SERVER_INFO,
    endpoint: 'https://my-project-3-liart.vercel.app/api/mcp',
    tools: TOOLS.map((t) => t.name),
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, method, params } = body;

    // JSON-RPC Notification (no id, e.g. notifications/initialized) -> 202 Accepted
    if (id === undefined && typeof method === 'string' && method.startsWith('notifications/')) {
      return new NextResponse(null, { status: 202, headers: CORS_HEADERS });
    }

    if (method === 'initialize') {
      return jsonResponse({
        jsonrpc: '2.0',
        id: id ?? null,
        result: {
          protocolVersion: params?.protocolVersion || '2025-03-26',
          capabilities: { tools: { listChanged: false } },
          serverInfo: SERVER_INFO,
        },
      });
    }

    if (method === 'ping') {
      return jsonResponse({
        jsonrpc: '2.0',
        id: id ?? null,
        result: {},
      });
    }

    if (method === 'tools/list') {
      return jsonResponse({
        jsonrpc: '2.0',
        id: id ?? null,
        result: { tools: TOOLS },
      });
    }

    if (method === 'tools/call') {
      const toolName = params?.name;
      const args = (params?.arguments ?? {}) as Record<string, unknown>;
      const syncId = typeof args.syncId === 'string' ? args.syncId : DEFAULT_SYNC_ID;
      const { id: resolvedId, cloud, decks } = await getCloudState(syncId);

      const saveDecks = async (nextDecks: Deck[]) => {
        await saveToFirestore(resolvedId, {
          decks: nextDecks,
          history: cloud?.history ?? [],
          profile: cloud?.profile ?? { name: '法文學習者', dailyGoal: 20 },
          updatedAt: Date.now(),
        });
      };

      if (toolName === 'list_french_decks') {
        const summary = decks.map((d) => ({
          id: d.id,
          name: d.name,
          description: d.description,
          wordCount: d.words.length,
        }));
        return jsonResponse({
          jsonrpc: '2.0',
          id: id ?? null,
          result: { content: [{ type: 'text', text: JSON.stringify(summary, null, 2) }] },
        });
      }

      if (toolName === 'create_french_deck') {
        const name = String(args.name || '').trim();
        const newDeck: Deck = {
          id: `deck-${Date.now()}`,
          name,
          description: String(args.description || 'MCP 建立的法文單字集'),
          words: [],
        };
        await saveDecks([...decks, newDeck]);
        return jsonResponse({
          jsonrpc: '2.0',
          id: id ?? null,
          result: { content: [{ type: 'text', text: JSON.stringify(newDeck, null, 2) }] },
        });
      }

      if (toolName === 'delete_french_deck') {
        const deckId = String(args.deckId || '');
        const nextDecks = decks.filter((d) => d.id !== deckId);
        await saveDecks(nextDecks);
        return jsonResponse({
          jsonrpc: '2.0',
          id: id ?? null,
          result: { content: [{ type: 'text', text: `已刪除單字集 ${deckId}` }] },
        });
      }

      if (toolName === 'get_french_words') {
        const deckId = typeof args.deckId === 'string' ? args.deckId : '';
        const targetDecks = deckId ? decks.filter((d) => d.id === deckId) : decks;
        const words = targetDecks.flatMap((d) =>
          d.words.map((w) => ({ deckId: d.id, deckName: d.name, ...w }))
        );
        return jsonResponse({
          jsonrpc: '2.0',
          id: id ?? null,
          result: { content: [{ type: 'text', text: JSON.stringify(words, null, 2) }] },
        });
      }

      if (toolName === 'add_french_word') {
        const deckId = String(args.deckId || decks[0]?.id || 'fr-daily');
        const newWord: VocabWord = {
          id: `w-${Date.now()}`,
          word: String(args.word || '').trim(),
          meaning: String(args.meaning || '').trim(),
          pos: String(args.pos || 'n.'),
          ipa: String(args.ipa || ''),
          example: String(args.example || ''),
          exampleZh: String(args.exampleZh || ''),
          correct: 0,
          wrong: 0,
          lastReviewed: null,
        };
        const nextDecks = decks.map((d) =>
          d.id === deckId ? { ...d, words: [newWord, ...d.words] } : d
        );
        await saveDecks(nextDecks);
        return jsonResponse({
          jsonrpc: '2.0',
          id: id ?? null,
          result: { content: [{ type: 'text', text: JSON.stringify(newWord, null, 2) }] },
        });
      }

      if (toolName === 'update_french_word') {
        const wordId = String(args.wordId || '');
        const nextDecks = decks.map((d) => ({
          ...d,
          words: d.words.map((w) =>
            w.id === wordId
              ? {
                  ...w,
                  word: args.word !== undefined ? String(args.word) : w.word,
                  meaning: args.meaning !== undefined ? String(args.meaning) : w.meaning,
                  pos: args.pos !== undefined ? String(args.pos) : w.pos,
                  ipa: args.ipa !== undefined ? String(args.ipa) : w.ipa,
                  example: args.example !== undefined ? String(args.example) : w.example,
                  exampleZh: args.exampleZh !== undefined ? String(args.exampleZh) : w.exampleZh,
                }
              : w
          ),
        }));
        await saveDecks(nextDecks);
        return jsonResponse({
          jsonrpc: '2.0',
          id: id ?? null,
          result: { content: [{ type: 'text', text: `已更新單字 ${wordId}` }] },
        });
      }

      if (toolName === 'delete_french_word') {
        const wordId = String(args.wordId || '');
        const nextDecks = decks.map((d) => ({
          ...d,
          words: d.words.filter((w) => w.id !== wordId),
        }));
        await saveDecks(nextDecks);
        return jsonResponse({
          jsonrpc: '2.0',
          id: id ?? null,
          result: { content: [{ type: 'text', text: `已刪除單字 ${wordId}` }] },
        });
      }

      if (toolName === 'generate_french_quiz') {
        const deckId = typeof args.deckId === 'string' ? args.deckId : '';
        const mode = (typeof args.mode === 'string' ? args.mode : 'zh-to-fr') as QuizMode;
        const pool = (deckId ? decks.filter((d) => d.id === deckId) : decks).flatMap((d) =>
          d.words.map((w) => ({ ...w, deckId: d.id, deckName: d.name }))
        );
        const question = generateDynamicQuestion(pool, mode, []);
        return jsonResponse({
          jsonrpc: '2.0',
          id: id ?? null,
          result: { content: [{ type: 'text', text: JSON.stringify(question, null, 2) }] },
        });
      }

      if (toolName === 'submit_quiz_result') {
        const wordId = String(args.wordId || '');
        const isCorrect = Boolean(args.isCorrect);
        const nextDecks = decks.map((d) => ({
          ...d,
          words: d.words.map((w) =>
            w.id === wordId
              ? {
                  ...w,
                  correct: isCorrect ? w.correct + 1 : w.correct,
                  wrong: isCorrect ? w.wrong : w.wrong + 1,
                  lastReviewed: Date.now(),
                }
              : w
          ),
        }));
        await saveDecks(nextDecks);
        return NextResponse.json({
          jsonrpc: '2.0',
          id: id ?? null,
          result: { content: [{ type: 'text', text: `已記錄作答結果 (${wordId}: ${isCorrect})` }] },
        });
      }

      return NextResponse.json({
        jsonrpc: '2.0',
        id: id ?? null,
        error: { code: -32601, message: `Unknown tool: ${toolName}` },
      });
    }

    return NextResponse.json({ jsonrpc: '2.0', id: id ?? null, result: {} });
  } catch (err) {
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id: null,
        error: {
          code: -32700,
          message: err instanceof Error ? err.message : 'Invalid JSON-RPC request',
        },
      },
      { status: 400 }
    );
  }
}
