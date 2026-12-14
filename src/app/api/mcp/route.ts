import { NextRequest, NextResponse } from 'next/server';
import { INITIAL_DECKS } from '@/lib/seedData';
import { loadFromFirestore, saveToFirestore } from '@/lib/firestoreSync';
import {
  generateDynamicQuestion,
  normalizePosCategory,
  selectSmartDistractors,
  WordWithDeck,
} from '@/lib/quizEngine';
import {
  getHintPattern,
  makeClozeWithMeta,
  normalizeFrenchAccentlessKey,
  normalizeFrenchDedupKey,
  stripFrenchArticle,
} from '@/lib/masking';
import {
  computeQuestionHash,
  loadAllQuizItems,
  pushQuizItemsToBuckets,
} from '@/lib/quizBuckets';
import { Deck, QuizBucketItem, QuizItemType, QuizMode, VocabWord } from '@/types/vocu';

const SERVER_INFO = {
  name: 'vocu-francais-mcp',
  version: '3.0.0',
};

const DEFAULT_SYNC_ID = 'default-fr-user';

function resolveDeck(decks: Deck[], deckIdOrName?: string): Deck | undefined {
  const key = (deckIdOrName || '').trim();
  if (!key) return undefined;
  const byId = decks.find((d) => d.id === key);
  if (byId) return byId;
  const lower = key.toLowerCase();
  return decks.find((d) => d.name.trim().toLowerCase() === lower);
}

function deckNotFoundMessage(decks: Deck[], input: string): string {
  const available = decks.map((d) => `${d.name} (${d.id})`).join(', ');
  return `找不到單字集 "${input}"（可用 ID 或名稱比對）。現有單字集：${available || '無'}`;
}

function hasLeadingArticle(word: string): boolean {
  return stripFrenchArticle(word) !== word.trim();
}

const TOOLS = [
  {
    name: 'list_french_decks',
    description:
      '列出法文單字集與健康度統計（單字數、重複數、弱點字數、未複習數、題庫題數、零題庫單字數）；預設隱藏 belowDivider 分界線下單字集',
    inputSchema: {
      type: 'object',
      properties: {
        syncId: { type: 'string', description: '選填：使用者同步 ID' },
        includeBelowDivider: {
          type: 'boolean',
          description: '選填：是否包含已收納至分界線下（belowDivider: true）的舊單字集，預設 false',
        },
      },
    },
  },
  {
    name: 'create_french_deck',
    description: '建立新的法文單字集（支援 dryRun 測試）',
    inputSchema: {
      type: 'object',
      required: ['name'],
      properties: {
        syncId: { type: 'string' },
        name: { type: 'string', description: '單字集名稱' },
        description: { type: 'string', description: '單字集簡介' },
        belowDivider: { type: 'boolean', description: '選填：是否收納至分界線下' },
        dryRun: { type: 'boolean', description: '設為 true 時僅模擬驗證不實際寫入資料庫' },
      },
    },
  },
  {
    name: 'update_french_deck',
    description: '修改現有法文單字集的名稱、簡介或分界線收納狀態（deckId 支援傳入 ID 或單字集名稱）',
    inputSchema: {
      type: 'object',
      required: ['deckId'],
      properties: {
        syncId: { type: 'string' },
        deckId: { type: 'string', description: '要修改的單字集 ID 或名稱（如 "B2"）' },
        name: { type: 'string', description: '新單字集名稱' },
        description: { type: 'string', description: '新單字集簡介' },
        belowDivider: { type: 'boolean', description: '選填：設為 true 可收納至分界線下' },
        dryRun: { type: 'boolean', description: '設為 true 時僅模擬驗證不實際寫入資料庫' },
      },
    },
  },
  {
    name: 'delete_french_deck',
    description: '刪除指定的法文單字集（deckId 支援傳入 ID 或單字集名稱，支援 dryRun 測試）',
    inputSchema: {
      type: 'object',
      required: ['deckId'],
      properties: {
        syncId: { type: 'string' },
        deckId: { type: 'string', description: '要刪除的單字集 ID 或名稱（如 "A2"）' },
        dryRun: { type: 'boolean', description: '設為 true 時僅模擬驗證不實際寫入資料庫' },
      },
    },
  },
  {
    name: 'get_french_words',
    description:
      '查詢法文單字，支援 deckId（ID 或名稱）、分頁（offset/limit）、關鍵字搜尋、詞性篩選與弱點排序',
    inputSchema: {
      type: 'object',
      properties: {
        syncId: { type: 'string' },
        deckId: { type: 'string', description: '選填：單字集 ID 或名稱（如 "B2"）' },
        includeBelowDivider: {
          type: 'boolean',
          description: '選填：未指定 deckId 時是否包含分界線下單字集，預設 false',
        },
        query: { type: 'string', description: '選填：搜尋法文單字、中文解釋或例句關鍵字' },
        pos: { type: 'string', description: '選填：詞性篩選（如 n.f.、n.m.、noun、verb、adj、adv）' },
        filter: {
          type: 'string',
          enum: ['all', 'weak', 'unreviewed', 'mastered'],
          description: '選填：weak(答錯較多/待加強)、unreviewed(尚未複習)、mastered(已精熟)',
        },
        sortBy: {
          type: 'string',
          enum: ['default', 'weakness', 'alphabetical', 'recent'],
          description: '選填：排序方式（weakness 依弱點優先排序）',
        },
        offset: { type: 'number', description: '分頁起始位置（預設 0）' },
        limit: { type: 'number', description: '單頁回傳上限（預設 50，最大 200）' },
        fields: {
          type: 'string',
          enum: ['full', 'compact'],
          description: '選填：compact 只回傳 id/word/pos/meaning/correct/wrong，節省 token',
        },
      },
    },
  },
  {
    name: 'add_french_word',
    description:
      '新增單筆或多筆法文單字，內建法文去重檢查（自動忽略前導冠詞 le/la/l\'/les/un/une/des，並對去重音疑似重複回傳 warning）',
    inputSchema: {
      type: 'object',
      required: ['deckId'],
      properties: {
        syncId: { type: 'string' },
        deckId: { type: 'string', description: '目標單字集 ID 或名稱（如 "B2"）' },
        word: { type: 'string', description: '單筆新增：法文單字' },
        meaning: { type: 'string', description: '單筆新增：中文解釋' },
        pos: { type: 'string', description: '單筆新增：詞性' },
        ipa: { type: 'string', description: '單筆新增：IPA 音標' },
        example: { type: 'string', description: '單筆新增：法文例句' },
        exampleZh: { type: 'string', description: '單筆新增：例句中文翻譯' },
        words: {
          type: 'array',
          description: '批次新增：一次傳入多筆單字物件',
          items: {
            type: 'object',
            required: ['word', 'meaning'],
            properties: {
              word: { type: 'string' },
              meaning: { type: 'string' },
              pos: { type: 'string' },
              ipa: { type: 'string' },
              example: { type: 'string' },
              exampleZh: { type: 'string' },
            },
          },
        },
        allowDuplicate: {
          type: 'boolean',
          description: '預設 false（自動跳過已存在的重複單字並回報）；設為 true 才強制重複新增',
        },
        dryRun: { type: 'boolean', description: '設為 true 時僅模擬檢查不實際寫入' },
      },
    },
  },
  {
    name: 'update_french_word',
    description: '修改單筆或批次修改多筆法文單字（支援 updates 陣列與 dryRun）',
    inputSchema: {
      type: 'object',
      properties: {
        syncId: { type: 'string' },
        wordId: { type: 'string', description: '單筆修改：單字 ID' },
        word: { type: 'string' },
        meaning: { type: 'string' },
        pos: { type: 'string' },
        ipa: { type: 'string' },
        example: { type: 'string' },
        exampleZh: { type: 'string' },
        updates: {
          type: 'array',
          description: '批次修改：傳入多筆 { wordId, ...欄位 }',
          items: {
            type: 'object',
            required: ['wordId'],
            properties: {
              wordId: { type: 'string' },
              word: { type: 'string' },
              meaning: { type: 'string' },
              pos: { type: 'string' },
              ipa: { type: 'string' },
              example: { type: 'string' },
              exampleZh: { type: 'string' },
            },
          },
        },
        dryRun: { type: 'boolean', description: '設為 true 時僅模擬檢查不實際寫入' },
      },
    },
  },
  {
    name: 'delete_french_word',
    description: '刪除單筆或批次刪除多筆法文單字（支援 wordIds 陣列與 dryRun）',
    inputSchema: {
      type: 'object',
      properties: {
        syncId: { type: 'string' },
        wordId: { type: 'string', description: '單筆刪除：單字 ID' },
        wordIds: {
          type: 'array',
          items: { type: 'string' },
          description: '批次刪除：多個單字 ID 陣列',
        },
        dryRun: { type: 'boolean', description: '設為 true 時僅模擬檢查不實際寫入' },
      },
    },
  },
  {
    name: 'deduplicate_french_words',
    description:
      '檢查並清除單字集內的重複法文詞條（自動剝離前導冠詞比對，合併對/錯統計並補齊缺漏欄位，同時回報去重音疑似重複提示）',
    inputSchema: {
      type: 'object',
      properties: {
        syncId: { type: 'string' },
        deckId: {
          type: 'string',
          description: '選填：限定特定單字集 ID 或名稱；省略則檢查全部單字集',
        },
        dryRun: { type: 'boolean', description: '設為 true 時僅列出重複詞條而不實際刪除' },
      },
    },
  },
  {
    name: 'generate_french_quiz',
    description:
      '動態產生法文測驗題目（支援 deckId 名稱解析、弱點優先出題、weak/unreviewed 篩選、缺例句與片語防呆、陰陽性強化模式 gender-agreement）',
    inputSchema: {
      type: 'object',
      properties: {
        syncId: { type: 'string' },
        deckId: { type: 'string', description: '選填：限定單字集 ID 或名稱（如 "B2"）' },
        mode: {
          type: 'string',
          enum: ['zh-to-fr', 'fr-to-zh', 'hint-fill', 'cloze', 'gender-agreement'],
          description:
            '測驗模式：zh-to-fr(看中選法)、fr-to-zh(看法選中)、hint-fill(首尾字母遮罩填空)、cloze(例句挖空克漏字)、gender-agreement(名詞陰陽性配合強化模式)',
        },
        filter: {
          type: 'string',
          enum: ['all', 'weak', 'unreviewed', 'mastered'],
          description: '選填：只從 weak(弱點字)、unreviewed(未複習)、mastered(已精熟) 抽題',
        },
        prioritizeWeakness: {
          type: 'boolean',
          description: '選填：是否依弱點加權抽題（預設 true；設為 false 則均勻隨機）',
        },
        mixGenderDistractors: {
          type: 'boolean',
          description: '選填：在 cloze 模式下是否刻意混入相反陰陽性名詞干擾項（預設 false）',
        },
        count: { type: 'number', description: '一次產生的題數（預設 1，最大 20）' },
        excludeWordIds: {
          type: 'array',
          items: { type: 'string' },
          description: '選填：要避開不重複出題的單字 ID 清單',
        },
      },
    },
  },
  {
    name: 'submit_quiz_result',
    description: '寫入單筆或批次測驗作答結果（支援 results 陣列與 dryRun）',
    inputSchema: {
      type: 'object',
      properties: {
        syncId: { type: 'string' },
        wordId: { type: 'string', description: '單筆作答：單字 ID' },
        isCorrect: { type: 'boolean', description: '單筆作答：是否答對' },
        mode: {
          type: 'string',
          enum: ['zh-to-fr', 'fr-to-zh', 'hint-fill', 'cloze', 'gender-agreement'],
        },
        results: {
          type: 'array',
          description: '批次作答紀錄：[{ wordId, isCorrect, mode }]',
          items: {
            type: 'object',
            required: ['wordId', 'isCorrect'],
            properties: {
              wordId: { type: 'string' },
              isCorrect: { type: 'boolean' },
              mode: { type: 'string' },
            },
          },
        },
        dryRun: { type: 'boolean', description: '設為 true 時僅模擬計算不寫入資料庫' },
      },
    },
  },
  {
    name: 'push_french_quiz_items',
    description:
      '將外部題庫（如 NotebookLM / Le Monde 社論克漏字）寫入 quiz_buckets（每 200 題分桶儲存，內建 questionHash 去重，省略 options 時自動依同單字集同詞性動態抽 3 個干擾項）',
    inputSchema: {
      type: 'object',
      required: ['deckId', 'items'],
      properties: {
        syncId: { type: 'string' },
        deckId: { type: 'string', description: '歸屬單字集 ID 或名稱（如 "B2"）' },
        dryRun: { type: 'boolean', description: '設為 true 時僅模擬驗證與去重，不寫入資料庫' },
        items: {
          type: 'array',
          description: '要匯入的題目陣列',
          items: {
            type: 'object',
            required: ['type', 'question', 'answer'],
            properties: {
              type: {
                type: 'string',
                enum: ['multiple_choice_cloze', 'letter_hint_cloze', 'word_bank_cloze'],
                description:
                  '題型：multiple_choice_cloze(選擇題克漏字)、letter_hint_cloze(首尾字母提示填空)、word_bank_cloze(10 格短文選填)',
              },
              targetWord: { type: 'string', description: '目標單字（用於關聯單字卡與自動抽干擾項）' },
              targetWords: {
                type: 'array',
                items: { type: 'string' },
                description: 'word_bank_cloze 專用：多個目標單字清單',
              },
              wordId: { type: 'string', description: '選填：對應單字 ID（省略時自動依 targetWord 比對）' },
              question: {
                type: 'string',
                description: '題幹文字（請使用 {{BLANK}} 或 {{BLANK_1}} 標記挖空位置）',
              },
              options: {
                type: 'array',
                items: { type: 'string' },
                description:
                  '選填：multiple_choice_cloze 若省略，後端自動依同單字集同詞性動態抽選 3 個干擾項並隨機排序',
              },
              answer: { type: 'string', description: '正確答案（word_bank_cloze 可放摘要或第一格答案）' },
              answers: {
                type: 'array',
                items: { type: 'string' },
                description: 'word_bank_cloze 專用：依序對應各格的正確答案陣列',
              },
              explanation: { type: 'string', description: '選填：解析（請勿寫死 A/B/C/D 選項代號）' },
              translation: { type: 'string', description: '選填：中文翻譯' },
              source: { type: 'string', description: '選填：出處（如 "Le Monde 2026-04"）' },
            },
          },
        },
      },
    },
  },
  {
    name: 'get_french_quiz_items',
    description: '從 quiz_buckets 查詢已匯入的獨立題庫，支援依單字集、題型、目標單字、出處與隨機抽題',
    inputSchema: {
      type: 'object',
      properties: {
        syncId: { type: 'string' },
        deckId: { type: 'string', description: '選填：單字集 ID 或名稱（如 "B2"）' },
        type: {
          type: 'string',
          enum: ['multiple_choice_cloze', 'letter_hint_cloze', 'word_bank_cloze'],
        },
        wordId: { type: 'string', description: '選填：依單字 ID 篩選' },
        targetWord: { type: 'string', description: '選填：依目標單字篩選' },
        source: { type: 'string', description: '選填：依出處關鍵字篩選' },
        random: { type: 'boolean', description: '選填：設為 true 時隨機洗牌後回傳' },
        offset: { type: 'number', description: '分頁起始位置（預設 0）' },
        limit: { type: 'number', description: '單頁上限（預設 20，最大 100）' },
      },
    },
  },
  {
    name: 'diff_french_decks',
    description: '比對兩個法文單字集的差異（自動忽略前導冠詞），找出子集有但總表缺的單字',
    inputSchema: {
      type: 'object',
      required: ['sourceDeckId', 'targetDeckId'],
      properties: {
        syncId: { type: 'string' },
        sourceDeckId: { type: 'string', description: '來源單字集 ID 或名稱' },
        targetDeckId: { type: 'string', description: '目標（總表）單字集 ID 或名稱' },
      },
    },
  },
  {
    name: 'merge_french_decks',
    description:
      '將來源單字集合併至目標單字集（單次寫入、自動依前導冠詞正規化去重並合併複習統計，支援 dryRun 與 deleteSource）',
    inputSchema: {
      type: 'object',
      required: ['sourceDeckId', 'targetDeckId'],
      properties: {
        syncId: { type: 'string' },
        sourceDeckId: { type: 'string', description: '來源單字集 ID 或名稱' },
        targetDeckId: { type: 'string', description: '目標單字集 ID 或名稱' },
        deleteSource: {
          type: 'boolean',
          description: '選填：合併後是否刪除來源單字集（預設 false）',
        },
        dryRun: { type: 'boolean', description: '設為 true 時僅模擬合併結果不寫入資料庫' },
      },
    },
  },
  {
    name: 'audit_french_quiz_quality',
    description:
      '稽核 quiz_buckets 題庫品質：檢查缺 {{BLANK}}、選擇題殘留首尾字母提示、解析寫死選項代號（A/B/C/D）、答案不在選項中、或歸屬單字集不存在',
    inputSchema: {
      type: 'object',
      properties: {
        syncId: { type: 'string' },
        deckId: { type: 'string', description: '選填：限定稽核特定單字集 ID 或名稱' },
        limit: { type: 'number', description: '選填：最多回傳幾筆問題題目（預設 50，最大 200）' },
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
  'Access-Control-Allow-Headers':
    'Content-Type, Accept, Authorization, Mcp-Session-Id, MCP-Protocol-Version',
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
      return jsonResponse({ jsonrpc: '2.0', id: id ?? null, result: {} });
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
      const dryRun = Boolean(args.dryRun);
      const { id: resolvedId, cloud, decks } = await getCloudState(syncId);

      const saveDecks = async (nextDecks: Deck[]) => {
        if (dryRun) return;
        await saveToFirestore(resolvedId, {
          decks: nextDecks,
          history: cloud?.history ?? [],
          profile: cloud?.profile ?? { name: '法文學習者', dailyGoal: 20 },
          updatedAt: Date.now(),
        });
      };

      // 1. list_french_decks (with health stats + quizCount + belowDivider)
      if (toolName === 'list_french_decks') {
        const includeBelowDivider = Boolean(args.includeBelowDivider);
        const allQuizItems = await loadAllQuizItems(resolvedId);

        const quizByDeck = new Map<string, QuizBucketItem[]>();
        for (const item of allQuizItems) {
          const list = quizByDeck.get(item.deckId) ?? [];
          list.push(item);
          quizByDeck.set(item.deckId, list);
        }

        const hiddenBelowDividerCount = decks.filter((d) => Boolean(d.belowDivider)).length;
        const visibleDecks = includeBelowDivider
          ? decks
          : decks.filter((d) => !d.belowDivider);

        const summary = visibleDecks.map((d) => {
          const seen = new Set<string>();
          let duplicateCount = 0;
          let weakWordCount = 0;
          let unreviewedWordCount = 0;

          const deckQuizItems = quizByDeck.get(d.id) ?? [];
          const coveredWordIds = new Set<string>();
          const coveredWordKeys = new Set<string>();
          for (const qi of deckQuizItems) {
            if (qi.wordId) coveredWordIds.add(qi.wordId);
            if (qi.targetWord) coveredWordKeys.add(normalizeFrenchDedupKey(qi.targetWord));
            if (Array.isArray(qi.targetWords)) {
              for (const tw of qi.targetWords) {
                coveredWordKeys.add(normalizeFrenchDedupKey(tw));
              }
            }
          }

          let zeroQuizWordCount = 0;
          for (const w of d.words) {
            const key = normalizeFrenchDedupKey(w.word);
            if (seen.has(key)) duplicateCount++;
            else seen.add(key);

            if (w.wrong > 0 && w.wrong >= w.correct) weakWordCount++;
            if (w.correct === 0 && w.wrong === 0) unreviewedWordCount++;
            if (!coveredWordIds.has(w.id) && !coveredWordKeys.has(key)) {
              zeroQuizWordCount++;
            }
          }

          return {
            id: d.id,
            name: d.name,
            description: d.description,
            wordCount: d.words.length,
            duplicateCount,
            weakWordCount,
            unreviewedWordCount,
            quizCount: deckQuizItems.length,
            zeroQuizWordCount,
            belowDivider: Boolean(d.belowDivider),
          };
        });

        return jsonResponse({
          jsonrpc: '2.0',
          id: id ?? null,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  {
                    decks: summary,
                    hiddenBelowDividerCount: includeBelowDivider ? 0 : hiddenBelowDividerCount,
                  },
                  null,
                  2
                ),
              },
            ],
          },
        });
      }

      // 2. create_french_deck
      if (toolName === 'create_french_deck') {
        const name = String(args.name || '').trim();
        if (!name) {
          return jsonResponse({
            jsonrpc: '2.0',
            id: id ?? null,
            error: { code: -32602, message: '單字集名稱 (name) 不能為空' },
          });
        }
        const newDeck: Deck = {
          id: `deck-${Date.now()}`,
          name,
          description: String(args.description || 'MCP 建立的法文單字集'),
          words: [],
          ...(args.belowDivider !== undefined ? { belowDivider: Boolean(args.belowDivider) } : {}),
        };
        await saveDecks([...decks, newDeck]);
        return jsonResponse({
          jsonrpc: '2.0',
          id: id ?? null,
          result: {
            content: [
              { type: 'text', text: JSON.stringify({ dryRun, deck: newDeck }, null, 2) },
            ],
          },
        });
      }

      // 3. update_french_deck
      if (toolName === 'update_french_deck') {
        const deckIdInput = String(args.deckId || '');
        const existing = resolveDeck(decks, deckIdInput);
        if (!existing) {
          return jsonResponse({
            jsonrpc: '2.0',
            id: id ?? null,
            error: { code: -32602, message: deckNotFoundMessage(decks, deckIdInput) },
          });
        }
        const updatedDeck: Deck = {
          ...existing,
          name: args.name !== undefined ? String(args.name).trim() : existing.name,
          description:
            args.description !== undefined ? String(args.description).trim() : existing.description,
          belowDivider:
            args.belowDivider !== undefined ? Boolean(args.belowDivider) : existing.belowDivider,
        };
        const nextDecks = decks.map((d) => (d.id === existing.id ? updatedDeck : d));
        await saveDecks(nextDecks);
        return jsonResponse({
          jsonrpc: '2.0',
          id: id ?? null,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  {
                    dryRun,
                    deck: {
                      id: updatedDeck.id,
                      name: updatedDeck.name,
                      description: updatedDeck.description,
                      wordCount: updatedDeck.words.length,
                      belowDivider: Boolean(updatedDeck.belowDivider),
                    },
                  },
                  null,
                  2
                ),
              },
            ],
          },
        });
      }

      // 4. delete_french_deck
      if (toolName === 'delete_french_deck') {
        const deckIdInput = String(args.deckId || '');
        const existing = resolveDeck(decks, deckIdInput);
        if (!existing) {
          return jsonResponse({
            jsonrpc: '2.0',
            id: id ?? null,
            error: { code: -32602, message: deckNotFoundMessage(decks, deckIdInput) },
          });
        }
        const nextDecks = decks.filter((d) => d.id !== existing.id);
        await saveDecks(nextDecks);
        return jsonResponse({
          jsonrpc: '2.0',
          id: id ?? null,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  { dryRun, deletedDeckId: existing.id, deletedName: existing.name },
                  null,
                  2
                ),
              },
            ],
          },
        });
      }

      // 5. get_french_words (resolveDeck + pagination + search + POS + weakness filter + sort)
      if (toolName === 'get_french_words') {
        const deckIdInput = typeof args.deckId === 'string' ? args.deckId.trim() : '';
        const includeBelowDivider = Boolean(args.includeBelowDivider);
        const query = typeof args.query === 'string' ? args.query.trim().toLowerCase() : '';
        const posFilter = typeof args.pos === 'string' ? args.pos.trim().toLowerCase() : '';
        const filter = typeof args.filter === 'string' ? args.filter : 'all';
        const sortBy = typeof args.sortBy === 'string' ? args.sortBy : 'default';
        const offset = Math.max(0, Number(args.offset ?? 0) || 0);
        const limit = Math.min(200, Math.max(1, Number(args.limit ?? 50) || 50));
        const compact = args.fields === 'compact';

        let targetDecks: Deck[];
        if (deckIdInput) {
          const resolved = resolveDeck(decks, deckIdInput);
          if (!resolved) {
            return jsonResponse({
              jsonrpc: '2.0',
              id: id ?? null,
              error: { code: -32602, message: deckNotFoundMessage(decks, deckIdInput) },
            });
          }
          targetDecks = [resolved];
        } else {
          targetDecks = includeBelowDivider ? decks : decks.filter((d) => !d.belowDivider);
        }

        let words = targetDecks.flatMap((d) =>
          d.words.map((w) => ({ deckId: d.id, deckName: d.name, ...w }))
        );

        if (query) {
          words = words.filter(
            (w) =>
              w.word.toLowerCase().includes(query) ||
              w.meaning.toLowerCase().includes(query) ||
              (w.example && w.example.toLowerCase().includes(query))
          );
        }

        if (posFilter) {
          const wantedCat = normalizePosCategory(posFilter);
          words = words.filter(
            (w) =>
              (w.pos || '').toLowerCase().includes(posFilter) ||
              normalizePosCategory(w.pos) === wantedCat
          );
        }

        if (filter === 'weak') {
          words = words.filter((w) => w.wrong > 0 && w.wrong >= w.correct);
        } else if (filter === 'unreviewed') {
          words = words.filter((w) => w.correct === 0 && w.wrong === 0);
        } else if (filter === 'mastered') {
          words = words.filter(
            (w) => w.correct >= 2 && w.correct / (w.correct + w.wrong) >= 0.7
          );
        }

        if (sortBy === 'weakness') {
          words.sort((a, b) => b.wrong * 2 - b.correct - (a.wrong * 2 - a.correct));
        } else if (sortBy === 'alphabetical') {
          words.sort((a, b) => a.word.localeCompare(b.word, 'fr'));
        } else if (sortBy === 'recent') {
          words.sort((a, b) => (b.lastReviewed ?? 0) - (a.lastReviewed ?? 0));
        }

        const totalMatching = words.length;
        const sliced = words.slice(offset, offset + limit).map((w) =>
          compact
            ? {
                id: w.id,
                deckId: w.deckId,
                word: w.word,
                pos: w.pos,
                meaning: w.meaning,
                correct: w.correct,
                wrong: w.wrong,
              }
            : w
        );

        return jsonResponse({
          jsonrpc: '2.0',
          id: id ?? null,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  {
                    total: totalMatching,
                    offset,
                    limit,
                    hasMore: offset + limit < totalMatching,
                    items: sliced,
                  },
                  null,
                  2
                ),
              },
            ],
          },
        });
      }

      // 6. add_french_word (resolveDeck + article-stripped dedup + accent warnings)
      if (toolName === 'add_french_word') {
        const deckIdInput = String(args.deckId || decks[0]?.id || '');
        const targetDeck = resolveDeck(decks, deckIdInput);
        if (!targetDeck) {
          return jsonResponse({
            jsonrpc: '2.0',
            id: id ?? null,
            error: { code: -32602, message: deckNotFoundMessage(decks, deckIdInput) },
          });
        }

        const allowDuplicate = Boolean(args.allowDuplicate);
        const rawBatch = Array.isArray(args.words)
          ? (args.words as Record<string, unknown>[])
          : args.word && args.meaning
          ? [args]
          : [];

        if (rawBatch.length === 0) {
          return jsonResponse({
            jsonrpc: '2.0',
            id: id ?? null,
            error: { code: -32602, message: '請提供 word/meaning 或 words 陣列' },
          });
        }

        const existingKeys = new Set(targetDeck.words.map((w) => normalizeFrenchDedupKey(w.word)));
        const accentlessMap = new Map<string, string>();
        for (const w of targetDeck.words) {
          const ak = normalizeFrenchAccentlessKey(w.word);
          if (!accentlessMap.has(ak)) accentlessMap.set(ak, w.word);
        }

        const added: VocabWord[] = [];
        const skippedDuplicates: string[] = [];
        const accentWarnings: { incoming: string; existing: string; message: string }[] = [];

        rawBatch.forEach((item, idx) => {
          const wText = String(item.word || '').trim();
          const mText = String(item.meaning || '').trim();
          if (!wText || !mText) return;
          const key = normalizeFrenchDedupKey(wText);
          if (!allowDuplicate && existingKeys.has(key)) {
            skippedDuplicates.push(wText);
            return;
          }

          const accentlessKey = normalizeFrenchAccentlessKey(wText);
          const accentCollision = accentlessMap.get(accentlessKey);
          if (accentCollision && normalizeFrenchDedupKey(accentCollision) !== key) {
            accentWarnings.push({
              incoming: wText,
              existing: accentCollision,
              message: `忽略重音符號後與現有詞條 "${accentCollision}" 相同，請確認是否為拼寫差異或重複詞條`,
            });
          }

          existingKeys.add(key);
          if (!accentlessMap.has(accentlessKey)) accentlessMap.set(accentlessKey, wText);

          added.push({
            id: `w-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
            word: wText,
            meaning: mText,
            pos: String(item.pos || 'n.').trim(),
            ipa: String(item.ipa || '').trim(),
            example: String(item.example || '').trim(),
            exampleZh: String(item.exampleZh || '').trim(),
            correct: 0,
            wrong: 0,
            lastReviewed: null,
          });
        });

        if (added.length > 0) {
          const nextDecks = decks.map((d) =>
            d.id === targetDeck.id ? { ...d, words: [...added, ...d.words] } : d
          );
          await saveDecks(nextDecks);
        }

        return jsonResponse({
          jsonrpc: '2.0',
          id: id ?? null,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  {
                    dryRun,
                    deckId: targetDeck.id,
                    deckName: targetDeck.name,
                    addedCount: added.length,
                    skippedDuplicateCount: skippedDuplicates.length,
                    skippedDuplicates,
                    accentWarnings: accentWarnings.length > 0 ? accentWarnings : undefined,
                    added,
                  },
                  null,
                  2
                ),
              },
            ],
          },
        });
      }

      // 7. update_french_word (single or batch + dryRun)
      if (toolName === 'update_french_word') {
        const updateList = Array.isArray(args.updates)
          ? (args.updates as Record<string, unknown>[])
          : args.wordId
          ? [args]
          : [];

        if (updateList.length === 0) {
          return jsonResponse({
            jsonrpc: '2.0',
            id: id ?? null,
            error: { code: -32602, message: '請提供 wordId 或 updates 陣列' },
          });
        }

        const updateMap = new Map<string, Record<string, unknown>>();
        for (const u of updateList) {
          if (u.wordId) updateMap.set(String(u.wordId), u);
        }

        let updatedCount = 0;
        const nextDecks = decks.map((d) => ({
          ...d,
          words: d.words.map((w) => {
            const patch = updateMap.get(w.id);
            if (!patch) return w;
            updatedCount++;
            return {
              ...w,
              word: patch.word !== undefined ? String(patch.word).trim() : w.word,
              meaning: patch.meaning !== undefined ? String(patch.meaning).trim() : w.meaning,
              pos: patch.pos !== undefined ? String(patch.pos).trim() : w.pos,
              ipa: patch.ipa !== undefined ? String(patch.ipa).trim() : w.ipa,
              example: patch.example !== undefined ? String(patch.example).trim() : w.example,
              exampleZh:
                patch.exampleZh !== undefined ? String(patch.exampleZh).trim() : w.exampleZh,
            };
          }),
        }));

        if (updatedCount > 0) await saveDecks(nextDecks);

        return jsonResponse({
          jsonrpc: '2.0',
          id: id ?? null,
          result: {
            content: [
              { type: 'text', text: JSON.stringify({ dryRun, updatedCount }, null, 2) },
            ],
          },
        });
      }

      // 8. delete_french_word (single or batch + dryRun)
      if (toolName === 'delete_french_word') {
        const idsToDelete = new Set<string>(
          Array.isArray(args.wordIds)
            ? args.wordIds.map(String)
            : args.wordId
            ? [String(args.wordId)]
            : []
        );

        if (idsToDelete.size === 0) {
          return jsonResponse({
            jsonrpc: '2.0',
            id: id ?? null,
            error: { code: -32602, message: '請提供 wordId 或 wordIds 陣列' },
          });
        }

        let deletedCount = 0;
        const nextDecks = decks.map((d) => {
          const filtered = d.words.filter((w) => {
            if (idsToDelete.has(w.id)) {
              deletedCount++;
              return false;
            }
            return true;
          });
          return { ...d, words: filtered };
        });

        if (deletedCount > 0) await saveDecks(nextDecks);

        return jsonResponse({
          jsonrpc: '2.0',
          id: id ?? null,
          result: {
            content: [
              { type: 'text', text: JSON.stringify({ dryRun, deletedCount }, null, 2) },
            ],
          },
        });
      }

      // 9. deduplicate_french_words (resolveDeck + article-stripped dedup + accent suspects)
      if (toolName === 'deduplicate_french_words') {
        const deckIdInput = typeof args.deckId === 'string' ? args.deckId.trim() : '';
        let targetDeckId = '';
        if (deckIdInput) {
          const resolved = resolveDeck(decks, deckIdInput);
          if (!resolved) {
            return jsonResponse({
              jsonrpc: '2.0',
              id: id ?? null,
              error: { code: -32602, message: deckNotFoundMessage(decks, deckIdInput) },
            });
          }
          targetDeckId = resolved.id;
        }

        const report: {
          deckId: string;
          deckName: string;
          removedWords: string[];
          removedCount: number;
        }[] = [];
        const accentSuspects: { deckId: string; deckName: string; words: string[] }[] = [];

        const nextDecks = decks.map((d) => {
          if (targetDeckId && d.id !== targetDeckId) return d;
          const byKey = new Map<string, VocabWord>();
          const removed: string[] = [];

          for (const w of d.words) {
            const key = normalizeFrenchDedupKey(w.word);
            const existing = byKey.get(key);
            if (!existing) {
              byKey.set(key, { ...w });
            } else {
              removed.push(w.word);
              // Prefer keeping the version with leading article (e.g. "la cause" over "cause")
              if (!hasLeadingArticle(existing.word) && hasLeadingArticle(w.word)) {
                existing.word = w.word;
              }
              existing.correct += w.correct;
              existing.wrong += w.wrong;
              existing.ipa = existing.ipa || w.ipa;
              existing.example = existing.example || w.example;
              existing.exampleZh = existing.exampleZh || w.exampleZh;
              existing.lastReviewed =
                Math.max(existing.lastReviewed ?? 0, w.lastReviewed ?? 0) || null;
            }
          }

          // Detect accent-only suspects among deduplicated words
          const dedupedWords = Array.from(byKey.values());
          const byAccentless = new Map<string, string[]>();
          for (const w of dedupedWords) {
            const ak = normalizeFrenchAccentlessKey(w.word);
            const arr = byAccentless.get(ak) ?? [];
            arr.push(w.word);
            byAccentless.set(ak, arr);
          }
          for (const group of byAccentless.values()) {
            if (group.length > 1) {
              accentSuspects.push({ deckId: d.id, deckName: d.name, words: group });
            }
          }

          if (removed.length > 0) {
            report.push({
              deckId: d.id,
              deckName: d.name,
              removedWords: removed,
              removedCount: removed.length,
            });
          }

          return { ...d, words: dedupedWords };
        });

        if (report.length > 0) await saveDecks(nextDecks);

        return jsonResponse({
          jsonrpc: '2.0',
          id: id ?? null,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  {
                    dryRun,
                    totalRemoved: report.reduce((s, r) => s + r.removedCount, 0),
                    details: report,
                    accentSuspects: accentSuspects.length > 0 ? accentSuspects : undefined,
                  },
                  null,
                  2
                ),
              },
            ],
          },
        });
      }

      // 10. generate_french_quiz (resolveDeck + weakness + filter + foolproof + gender-agreement)
      if (toolName === 'generate_french_quiz') {
        const deckIdInput = typeof args.deckId === 'string' ? args.deckId.trim() : '';
        const mode = (typeof args.mode === 'string' ? args.mode : 'zh-to-fr') as QuizMode;
        const filter = typeof args.filter === 'string' ? args.filter : 'all';
        const prioritizeWeakness =
          args.prioritizeWeakness !== undefined ? Boolean(args.prioritizeWeakness) : true;
        const mixGenderDistractors = Boolean(args.mixGenderDistractors);
        const count = Math.min(20, Math.max(1, Number(args.count ?? 1) || 1));
        const excludeIds = Array.isArray(args.excludeWordIds)
          ? args.excludeWordIds.map(String)
          : [];

        const allPool: WordWithDeck[] = decks.flatMap((d) =>
          d.words.map((w) => ({ ...w, deckId: d.id, deckName: d.name }))
        );

        let deckPool: WordWithDeck[];
        if (deckIdInput) {
          const resolved = resolveDeck(decks, deckIdInput);
          if (!resolved) {
            return jsonResponse({
              jsonrpc: '2.0',
              id: id ?? null,
              error: { code: -32602, message: deckNotFoundMessage(decks, deckIdInput) },
            });
          }
          deckPool = resolved.words.map((w) => ({
            ...w,
            deckId: resolved.id,
            deckName: resolved.name,
          }));
        } else {
          deckPool = decks
            .filter((d) => !d.belowDivider)
            .flatMap((d) => d.words.map((w) => ({ ...w, deckId: d.id, deckName: d.name })));
          if (deckPool.length === 0) deckPool = allPool;
        }

        const warnings: string[] = [];

        // Apply weakness/unreviewed/mastered filter
        let filteredPool = deckPool;
        if (filter === 'weak') {
          filteredPool = deckPool.filter((w) => w.wrong > 0 && w.wrong >= w.correct);
          if (filteredPool.length === 0) {
            warnings.push('目前沒有符合 weak 條件的單字，已自動退回使用整個單字集出題。');
            filteredPool = deckPool;
          }
        } else if (filter === 'unreviewed') {
          filteredPool = deckPool.filter((w) => w.correct === 0 && w.wrong === 0);
          if (filteredPool.length === 0) {
            warnings.push('目前沒有尚未複習（unreviewed）的單字，已自動退回使用整個單字集出題。');
            filteredPool = deckPool;
          }
        } else if (filter === 'mastered') {
          filteredPool = deckPool.filter(
            (w) => w.correct >= 2 && w.correct / (w.correct + w.wrong) >= 0.7
          );
          if (filteredPool.length === 0) {
            warnings.push('目前沒有符合 mastered 條件的單字，已自動退回使用整個單字集出題。');
            filteredPool = deckPool;
          }
        }

        if (filteredPool.length === 0) {
          return jsonResponse({
            jsonrpc: '2.0',
            id: id ?? null,
            error: { code: -32602, message: '目標單字集沒有任何單字可供出題' },
          });
        }

        if (mode !== 'hint-fill' && deckPool.length < 4) {
          warnings.push(
            `指定單字集僅有 ${deckPool.length} 個單字，不足 4 個選擇題選項；已自動從其他單字集補齊干擾選項。`
          );
        }

        const recentTracker = [...excludeIds];
        const questions = [];

        for (let i = 0; i < count; i++) {
          const rawQ = generateDynamicQuestion(filteredPool, mode, recentTracker, allPool, {
            prioritizeWeakness,
            mixGenderDistractors,
          });
          if (!rawQ) break;
          recentTracker.push(rawQ.target.id);

          const { target, options } = rawQ;
          if (mode === 'zh-to-fr') {
            questions.push({
              mode,
              wordId: target.id,
              deckName: target.deckName,
              prompt: target.meaning,
              posHint: target.pos,
              options: options.map((o) => ({
                wordId: o.id,
                text: o.word,
                pos: o.pos,
                ipa: o.ipa,
              })),
              answer: { wordId: target.id, word: target.word, ipa: target.ipa },
            });
          } else if (mode === 'fr-to-zh') {
            questions.push({
              mode,
              wordId: target.id,
              deckName: target.deckName,
              prompt: target.word,
              ipa: target.ipa,
              pos: target.pos,
              options: options.map((o) => ({
                wordId: o.id,
                text: o.meaning,
                pos: o.pos,
              })),
              answer: { wordId: target.id, meaning: target.meaning },
            });
          } else if (mode === 'hint-fill') {
            questions.push({
              mode,
              wordId: target.id,
              deckName: target.deckName,
              prompt: target.meaning,
              posHint: target.pos,
              maskedWord: getHintPattern(target.word),
              letterCount: target.word.length,
              answer: {
                wordId: target.id,
                word: target.word,
                ipa: target.ipa,
                example: target.example,
              },
            });
          } else if (mode === 'cloze' || mode === 'gender-agreement') {
            const { clozeSentence, omitOptionArticle } = makeClozeWithMeta(
              target.example,
              target.word
            );
            const formatOpt = (w: string) => (omitOptionArticle ? stripFrenchArticle(w) : w);
            const targetCat = normalizePosCategory(target.pos);
            questions.push({
              mode,
              wordId: target.id,
              deckName: target.deckName,
              clozeSentence,
              sentenceTranslation: target.exampleZh || target.meaning,
              posHint: target.pos,
              ...(mode === 'gender-agreement'
                ? {
                    grammarFocus: 'gender-agreement',
                    targetGender:
                      targetCat === 'noun_f' ? 'f' : targetCat === 'noun_m' ? 'm' : undefined,
                  }
                : {}),
              options: options.map((o) => ({
                wordId: o.id,
                text: formatOpt(o.word),
                pos: o.pos,
              })),
              answer: {
                wordId: target.id,
                word: formatOpt(target.word),
                originalWord: target.word,
                fullSentence: target.example,
              },
            });
          }
        }

        return jsonResponse({
          jsonrpc: '2.0',
          id: id ?? null,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  {
                    mode,
                    filter,
                    prioritizeWeakness,
                    count: questions.length,
                    warnings: warnings.length > 0 ? warnings : undefined,
                    questions,
                  },
                  null,
                  2
                ),
              },
            ],
          },
        });
      }

      // 11. submit_quiz_result (single or batch + dryRun)
      if (toolName === 'submit_quiz_result') {
        const resultList = Array.isArray(args.results)
          ? (args.results as Record<string, unknown>[])
          : args.wordId !== undefined
          ? [args]
          : [];

        if (resultList.length === 0) {
          return jsonResponse({
            jsonrpc: '2.0',
            id: id ?? null,
            error: { code: -32602, message: '請提供 wordId/isCorrect 或 results 陣列' },
          });
        }

        const now = Date.now();
        let recordedCount = 0;
        const newHistoryEntries: {
          id: string;
          wordId: string;
          word: string;
          meaning: string;
          mode: QuizMode;
          isCorrect: boolean;
          timestamp: number;
        }[] = [];

        const nextDecks = decks.map((d) => ({
          ...d,
          words: d.words.map((w) => {
            const matching = resultList.filter((r) => String(r.wordId) === w.id);
            if (matching.length === 0) return w;
            let addCorrect = 0;
            let addWrong = 0;
            for (const r of matching) {
              recordedCount++;
              const ok = Boolean(r.isCorrect);
              if (ok) addCorrect++;
              else addWrong++;
              newHistoryEntries.push({
                id: `h-${now}-${recordedCount}-${Math.random().toString(36).slice(2, 6)}`,
                wordId: w.id,
                word: w.word,
                meaning: w.meaning,
                mode: (typeof r.mode === 'string' ? r.mode : 'zh-to-fr') as QuizMode,
                isCorrect: ok,
                timestamp: now,
              });
            }
            return {
              ...w,
              correct: w.correct + addCorrect,
              wrong: w.wrong + addWrong,
              lastReviewed: now,
            };
          }),
        }));

        if (recordedCount > 0 && !dryRun) {
          await saveToFirestore(resolvedId, {
            decks: nextDecks,
            history: [...newHistoryEntries, ...(cloud?.history ?? [])].slice(0, 200),
            profile: cloud?.profile ?? { name: '法文學習者', dailyGoal: 20 },
            updatedAt: now,
          });
        }

        return jsonResponse({
          jsonrpc: '2.0',
          id: id ?? null,
          result: {
            content: [
              { type: 'text', text: JSON.stringify({ dryRun, recordedCount }, null, 2) },
            ],
          },
        });
      }

      // 12. push_french_quiz_items (quiz_buckets + questionHash dedup + auto-distractors)
      if (toolName === 'push_french_quiz_items') {
        const deckIdInput = String(args.deckId || '');
        const targetDeck = resolveDeck(decks, deckIdInput);
        if (!targetDeck) {
          return jsonResponse({
            jsonrpc: '2.0',
            id: id ?? null,
            error: { code: -32602, message: deckNotFoundMessage(decks, deckIdInput) },
          });
        }

        const rawItems = Array.isArray(args.items)
          ? (args.items as Record<string, unknown>[])
          : [];
        if (rawItems.length === 0) {
          return jsonResponse({
            jsonrpc: '2.0',
            id: id ?? null,
            error: { code: -32602, message: 'items 陣列不能為空' },
          });
        }

        const deckWordsWithMeta: WordWithDeck[] = targetDeck.words.map((w) => ({
          ...w,
          deckId: targetDeck.id,
          deckName: targetDeck.name,
        }));
        const allWordsWithMeta: WordWithDeck[] = decks.flatMap((d) =>
          d.words.map((w) => ({ ...w, deckId: d.id, deckName: d.name }))
        );
        const wordByDedupKey = new Map<string, WordWithDeck>();
        for (const w of deckWordsWithMeta) {
          wordByDedupKey.set(normalizeFrenchDedupKey(w.word), w);
        }

        const now = Date.now();
        const prepared: QuizBucketItem[] = [];
        let autoDistractorCount = 0;

        rawItems.forEach((raw, idx) => {
          const type = String(raw.type || 'multiple_choice_cloze') as QuizItemType;
          const question = String(raw.question || '').trim();
          const answer = String(raw.answer || '').trim();
          if (!question || !answer) return;

          const targetWordRaw = String(raw.targetWord || answer).trim();
          const matchedWord =
            (raw.wordId
              ? deckWordsWithMeta.find((w) => w.id === String(raw.wordId))
              : undefined) || wordByDedupKey.get(normalizeFrenchDedupKey(targetWordRaw));

          let options: string[] | undefined = Array.isArray(raw.options)
            ? raw.options.map((o) => String(o).trim()).filter(Boolean)
            : undefined;

          // Token-saving auto-distractors for multiple_choice_cloze
          if (type === 'multiple_choice_cloze' && (!options || options.length < 2)) {
            const answerHasArticle = hasLeadingArticle(answer);
            const syntheticTarget: WordWithDeck = matchedWord || {
              id: `synthetic-${idx}`,
              word: targetWordRaw,
              pos: 'n.',
              meaning: '',
              correct: 0,
              wrong: 0,
              lastReviewed: null,
              deckId: targetDeck.id,
              deckName: targetDeck.name,
            };
            const distractors = selectSmartDistractors(
              syntheticTarget,
              deckWordsWithMeta,
              allWordsWithMeta,
              6
            );
            const seenOpt = new Set<string>([answer.toLowerCase()]);
            const uniqueDistractors: string[] = [];
            for (const d of distractors) {
              const formatted = (answerHasArticle ? d.word : stripFrenchArticle(d.word)).trim();
              const lower = formatted.toLowerCase();
              if (formatted && !seenOpt.has(lower)) {
                seenOpt.add(lower);
                uniqueDistractors.push(formatted);
                if (uniqueDistractors.length === 3) break;
              }
            }
            options = [answer, ...uniqueDistractors].sort(() => Math.random() - 0.5);
            autoDistractorCount++;
          }

          const questionHash = computeQuestionHash({
            deckId: targetDeck.id,
            type,
            question,
            answer,
          });

          prepared.push({
            id: `qi-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
            deckId: targetDeck.id,
            ...(matchedWord ? { wordId: matchedWord.id } : raw.wordId ? { wordId: String(raw.wordId) } : {}),
            targetWord: targetWordRaw,
            ...(Array.isArray(raw.targetWords)
              ? { targetWords: raw.targetWords.map((t) => String(t).trim()).filter(Boolean) }
              : {}),
            type,
            question,
            ...(options ? { options } : {}),
            answer,
            ...(Array.isArray(raw.answers)
              ? { answers: raw.answers.map((a) => String(a).trim()).filter(Boolean) }
              : {}),
            ...(raw.explanation ? { explanation: String(raw.explanation).trim() } : {}),
            ...(raw.translation ? { translation: String(raw.translation).trim() } : {}),
            ...(raw.source ? { source: String(raw.source).trim() } : {}),
            questionHash,
            createdAt: now,
          });
        });

        const result = await pushQuizItemsToBuckets(resolvedId, prepared, dryRun);

        return jsonResponse({
          jsonrpc: '2.0',
          id: id ?? null,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  {
                    dryRun,
                    deckId: targetDeck.id,
                    deckName: targetDeck.name,
                    addedCount: result.addedCount,
                    skippedDuplicateCount: result.skippedDuplicateCount,
                    autoDistractorCount,
                    bucketsWritten: result.bucketsWritten,
                    totalQuizItemsInStore: result.totalCount,
                  },
                  null,
                  2
                ),
              },
            ],
          },
        });
      }

      // 13. get_french_quiz_items
      if (toolName === 'get_french_quiz_items') {
        const deckIdInput = typeof args.deckId === 'string' ? args.deckId.trim() : '';
        let resolvedDeckId = '';
        if (deckIdInput) {
          const resolved = resolveDeck(decks, deckIdInput);
          if (!resolved) {
            return jsonResponse({
              jsonrpc: '2.0',
              id: id ?? null,
              error: { code: -32602, message: deckNotFoundMessage(decks, deckIdInput) },
            });
          }
          resolvedDeckId = resolved.id;
        }

        const typeFilter = typeof args.type === 'string' ? args.type.trim() : '';
        const wordIdFilter = typeof args.wordId === 'string' ? args.wordId.trim() : '';
        const targetWordFilter =
          typeof args.targetWord === 'string'
            ? normalizeFrenchDedupKey(args.targetWord)
            : '';
        const sourceFilter =
          typeof args.source === 'string' ? args.source.trim().toLowerCase() : '';
        const random = Boolean(args.random);
        const offset = Math.max(0, Number(args.offset ?? 0) || 0);
        const limit = Math.min(100, Math.max(1, Number(args.limit ?? 20) || 20));

        let items = await loadAllQuizItems(resolvedId);

        if (resolvedDeckId) items = items.filter((i) => i.deckId === resolvedDeckId);
        if (typeFilter) items = items.filter((i) => i.type === typeFilter);
        if (wordIdFilter) items = items.filter((i) => i.wordId === wordIdFilter);
        if (targetWordFilter) {
          items = items.filter(
            (i) =>
              normalizeFrenchDedupKey(i.targetWord) === targetWordFilter ||
              (Array.isArray(i.targetWords) &&
                i.targetWords.some((tw) => normalizeFrenchDedupKey(tw) === targetWordFilter))
          );
        }
        if (sourceFilter) {
          items = items.filter((i) => (i.source || '').toLowerCase().includes(sourceFilter));
        }

        if (random) {
          items = [...items].sort(() => Math.random() - 0.5);
        }

        const total = items.length;
        const sliced = items.slice(offset, offset + limit);

        return jsonResponse({
          jsonrpc: '2.0',
          id: id ?? null,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  {
                    total,
                    offset,
                    limit,
                    hasMore: offset + limit < total,
                    items: sliced,
                  },
                  null,
                  2
                ),
              },
            ],
          },
        });
      }

      // 14. diff_french_decks
      if (toolName === 'diff_french_decks') {
        const sourceInput = String(args.sourceDeckId || '');
        const targetInput = String(args.targetDeckId || '');
        const sourceDeck = resolveDeck(decks, sourceInput);
        const targetDeck = resolveDeck(decks, targetInput);

        if (!sourceDeck) {
          return jsonResponse({
            jsonrpc: '2.0',
            id: id ?? null,
            error: { code: -32602, message: deckNotFoundMessage(decks, sourceInput) },
          });
        }
        if (!targetDeck) {
          return jsonResponse({
            jsonrpc: '2.0',
            id: id ?? null,
            error: { code: -32602, message: deckNotFoundMessage(decks, targetInput) },
          });
        }

        const sourceKeys = new Map<string, VocabWord>();
        for (const w of sourceDeck.words) {
          sourceKeys.set(normalizeFrenchDedupKey(w.word), w);
        }
        const targetKeys = new Map<string, VocabWord>();
        for (const w of targetDeck.words) {
          targetKeys.set(normalizeFrenchDedupKey(w.word), w);
        }

        const onlyInSource: { id: string; word: string; pos: string; meaning: string }[] = [];
        const onlyInTarget: { id: string; word: string; pos: string; meaning: string }[] = [];
        let inBothCount = 0;

        for (const [k, w] of sourceKeys.entries()) {
          if (targetKeys.has(k)) inBothCount++;
          else onlyInSource.push({ id: w.id, word: w.word, pos: w.pos, meaning: w.meaning });
        }
        for (const [k, w] of targetKeys.entries()) {
          if (!sourceKeys.has(k)) {
            onlyInTarget.push({ id: w.id, word: w.word, pos: w.pos, meaning: w.meaning });
          }
        }

        return jsonResponse({
          jsonrpc: '2.0',
          id: id ?? null,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  {
                    sourceDeck: { id: sourceDeck.id, name: sourceDeck.name, wordCount: sourceDeck.words.length },
                    targetDeck: { id: targetDeck.id, name: targetDeck.name, wordCount: targetDeck.words.length },
                    inBothCount,
                    onlyInSourceCount: onlyInSource.length,
                    onlyInTargetCount: onlyInTarget.length,
                    onlyInSource,
                    onlyInTarget,
                  },
                  null,
                  2
                ),
              },
            ],
          },
        });
      }

      // 15. merge_french_decks
      if (toolName === 'merge_french_decks') {
        const sourceInput = String(args.sourceDeckId || '');
        const targetInput = String(args.targetDeckId || '');
        const deleteSource = Boolean(args.deleteSource);
        const sourceDeck = resolveDeck(decks, sourceInput);
        const targetDeck = resolveDeck(decks, targetInput);

        if (!sourceDeck) {
          return jsonResponse({
            jsonrpc: '2.0',
            id: id ?? null,
            error: { code: -32602, message: deckNotFoundMessage(decks, sourceInput) },
          });
        }
        if (!targetDeck) {
          return jsonResponse({
            jsonrpc: '2.0',
            id: id ?? null,
            error: { code: -32602, message: deckNotFoundMessage(decks, targetInput) },
          });
        }
        if (sourceDeck.id === targetDeck.id) {
          return jsonResponse({
            jsonrpc: '2.0',
            id: id ?? null,
            error: { code: -32602, message: '來源單字集與目標單字集不能相同' },
          });
        }

        const mergedByKey = new Map<string, VocabWord>();
        for (const w of targetDeck.words) {
          mergedByKey.set(normalizeFrenchDedupKey(w.word), { ...w });
        }

        let addedCount = 0;
        let mergedDuplicateCount = 0;
        const addedWords: string[] = [];

        for (const w of sourceDeck.words) {
          const key = normalizeFrenchDedupKey(w.word);
          const existing = mergedByKey.get(key);
          if (existing) {
            mergedDuplicateCount++;
            if (!hasLeadingArticle(existing.word) && hasLeadingArticle(w.word)) {
              existing.word = w.word;
            }
            existing.correct += w.correct;
            existing.wrong += w.wrong;
            existing.ipa = existing.ipa || w.ipa;
            existing.example = existing.example || w.example;
            existing.exampleZh = existing.exampleZh || w.exampleZh;
            existing.lastReviewed =
              Math.max(existing.lastReviewed ?? 0, w.lastReviewed ?? 0) || null;
          } else {
            mergedByKey.set(key, { ...w });
            addedCount++;
            addedWords.push(w.word);
          }
        }

        const mergedWords = Array.from(mergedByKey.values());
        let nextDecks = decks.map((d) =>
          d.id === targetDeck.id ? { ...d, words: mergedWords } : d
        );
        if (deleteSource) {
          nextDecks = nextDecks.filter((d) => d.id !== sourceDeck.id);
        }

        await saveDecks(nextDecks);

        return jsonResponse({
          jsonrpc: '2.0',
          id: id ?? null,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  {
                    dryRun,
                    sourceDeck: { id: sourceDeck.id, name: sourceDeck.name },
                    targetDeck: { id: targetDeck.id, name: targetDeck.name },
                    addedCount,
                    mergedDuplicateCount,
                    resultingTargetWordCount: mergedWords.length,
                    deletedSource: deleteSource,
                    addedWords,
                  },
                  null,
                  2
                ),
              },
            ],
          },
        });
      }

      // 16. audit_french_quiz_quality
      if (toolName === 'audit_french_quiz_quality') {
        const deckIdInput = typeof args.deckId === 'string' ? args.deckId.trim() : '';
        const limit = Math.min(200, Math.max(1, Number(args.limit ?? 50) || 50));

        let resolvedDeckId = '';
        if (deckIdInput) {
          const resolved = resolveDeck(decks, deckIdInput);
          if (!resolved) {
            return jsonResponse({
              jsonrpc: '2.0',
              id: id ?? null,
              error: { code: -32602, message: deckNotFoundMessage(decks, deckIdInput) },
            });
          }
          resolvedDeckId = resolved.id;
        }

        const deckIdSet = new Set(decks.map((d) => d.id));
        let items = await loadAllQuizItems(resolvedId);
        if (resolvedDeckId) items = items.filter((i) => i.deckId === resolvedDeckId);

        const issueBreakdown: Record<string, number> = {
          missing_blank: 0,
          leaked_hint_letters: 0,
          hardcoded_option_label: 0,
          missing_answer_in_options: 0,
          orphan_deck: 0,
        };
        const issues: {
          id: string;
          deckId: string;
          type: QuizItemType;
          targetWord: string;
          problems: string[];
        }[] = [];

        const hardcodedLabelRegex =
          /(?:選|答案[是為：:]|正確答案[是為：:]|選項|option|answer\s+is)\s*[\(\[（]?[A-D][\)\]）]?(?![a-zA-Z])/i;
        const leakedHintRegex = /[a-zA-ZÀ-ÿ]\{\{BLANK(?:_\d+)?\}\}|\{\{BLANK(?:_\d+)?\}\}[a-zA-ZÀ-ÿ]/;

        for (const item of items) {
          const problems: string[] = [];

          if (!/\{\{BLANK(?:_\d+)?\}\}|_{3,}/.test(item.question)) {
            problems.push('missing_blank');
            issueBreakdown.missing_blank++;
          }

          if (item.type === 'multiple_choice_cloze' && leakedHintRegex.test(item.question)) {
            problems.push('leaked_hint_letters');
            issueBreakdown.leaked_hint_letters++;
          }

          if (item.explanation && hardcodedLabelRegex.test(item.explanation)) {
            problems.push('hardcoded_option_label');
            issueBreakdown.hardcoded_option_label++;
          }

          if (
            item.type === 'multiple_choice_cloze' &&
            Array.isArray(item.options) &&
            item.options.length > 0 &&
            !item.options.some((o) => o.trim().toLowerCase() === item.answer.trim().toLowerCase())
          ) {
            problems.push('missing_answer_in_options');
            issueBreakdown.missing_answer_in_options++;
          }

          if (!deckIdSet.has(item.deckId)) {
            problems.push('orphan_deck');
            issueBreakdown.orphan_deck++;
          }

          if (problems.length > 0) {
            issues.push({
              id: item.id,
              deckId: item.deckId,
              type: item.type,
              targetWord: item.targetWord,
              problems,
            });
          }
        }

        return jsonResponse({
          jsonrpc: '2.0',
          id: id ?? null,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  {
                    totalAudited: items.length,
                    issueCount: issues.length,
                    issueBreakdown,
                    issues: issues.slice(0, limit),
                  },
                  null,
                  2
                ),
              },
            ],
          },
        });
      }

      return jsonResponse({
        jsonrpc: '2.0',
        id: id ?? null,
        error: { code: -32601, message: `Unknown tool: ${toolName}` },
      });
    }

    return jsonResponse({ jsonrpc: '2.0', id: id ?? null, result: {} });
  } catch (err) {
    return jsonResponse(
      {
        jsonrpc: '2.0',
        id: null,
        error: {
          code: -32700,
          message: err instanceof Error ? err.message : 'Invalid JSON-RPC request',
        },
      },
      400
    );
  }
}
