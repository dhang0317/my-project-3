import { NextRequest, NextResponse } from 'next/server';
import { INITIAL_DECKS } from '@/lib/seedData';
import { loadFromFirestore, saveToFirestore } from '@/lib/firestoreSync';
import { generateDynamicQuestion, normalizePosCategory } from '@/lib/quizEngine';
import { getHintPattern, makeClozeWithMeta, stripFrenchArticle } from '@/lib/masking';
import { Deck, QuizMode, VocabWord } from '@/types/vocu';

const SERVER_INFO = {
  name: 'vocu-francais-mcp',
  version: '2.0.0',
};

const DEFAULT_SYNC_ID = 'default-fr-user';

function normalizeWordKey(word: string): string {
  return word.trim().toLowerCase().replace(/\s+/g, ' ');
}

const TOOLS = [
  {
    name: 'list_french_decks',
    description: '列出所有法文單字集、單字數量與重複詞條數統計',
    inputSchema: {
      type: 'object',
      properties: { syncId: { type: 'string', description: '選填：使用者同步 ID' } },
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
        dryRun: { type: 'boolean', description: '設為 true 時僅模擬驗證不實際寫入資料庫' },
      },
    },
  },
  {
    name: 'update_french_deck',
    description: '修改現有法文單字集的名稱或簡介（支援 dryRun 測試）',
    inputSchema: {
      type: 'object',
      required: ['deckId'],
      properties: {
        syncId: { type: 'string' },
        deckId: { type: 'string', description: '要修改的單字集 ID' },
        name: { type: 'string', description: '新單字集名稱' },
        description: { type: 'string', description: '新單字集簡介' },
        dryRun: { type: 'boolean', description: '設為 true 時僅模擬驗證不實際寫入資料庫' },
      },
    },
  },
  {
    name: 'delete_french_deck',
    description: '刪除指定的法文單字集（支援 dryRun 測試）',
    inputSchema: {
      type: 'object',
      required: ['deckId'],
      properties: {
        syncId: { type: 'string' },
        deckId: { type: 'string', description: '要刪除的單字集 ID' },
        dryRun: { type: 'boolean', description: '設為 true 時僅模擬驗證不實際寫入資料庫' },
      },
    },
  },
  {
    name: 'get_french_words',
    description: '查詢法文單字，支援分頁（offset/limit）、關鍵字搜尋、詞性篩選與弱點排序',
    inputSchema: {
      type: 'object',
      properties: {
        syncId: { type: 'string' },
        deckId: { type: 'string', description: '選填：單字集 ID' },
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
    description: '新增單筆或多筆法文單字，內建重複詞條檢查（支援 batch words 陣列與 dryRun）',
    inputSchema: {
      type: 'object',
      required: ['deckId'],
      properties: {
        syncId: { type: 'string' },
        deckId: { type: 'string', description: '目標單字集 ID' },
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
    description: '檢查並清除單字集內的重複法文詞條（合併對/錯統計並補齊缺漏欄位，支援 dryRun 預覽）',
    inputSchema: {
      type: 'object',
      properties: {
        syncId: { type: 'string' },
        deckId: { type: 'string', description: '選填：限定特定單字集 ID；省略則檢查全部單字集' },
        dryRun: { type: 'boolean', description: '設為 true 時僅列出重複詞條而不實際刪除' },
      },
    },
  },
  {
    name: 'generate_french_quiz',
    description:
      '動態產生法文測驗題目（支援一次出多題 count、依模式格式化挖空/遮罩提示、同詞性干擾選項篩選）',
    inputSchema: {
      type: 'object',
      properties: {
        syncId: { type: 'string' },
        deckId: { type: 'string', description: '選填：限定單字集 ID' },
        mode: {
          type: 'string',
          enum: ['zh-to-fr', 'fr-to-zh', 'hint-fill', 'cloze'],
          description: '測驗模式：zh-to-fr(看中選法)、fr-to-zh(看法選中)、hint-fill(首尾字母遮罩填空)、cloze(例句挖空克漏字)',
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
        mode: { type: 'string', enum: ['zh-to-fr', 'fr-to-zh', 'hint-fill', 'cloze'] },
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

      // 1. list_french_decks
      if (toolName === 'list_french_decks') {
        const summary = decks.map((d) => {
          const seen = new Set<string>();
          let duplicateCount = 0;
          for (const w of d.words) {
            const key = normalizeWordKey(w.word);
            if (seen.has(key)) duplicateCount++;
            else seen.add(key);
          }
          return {
            id: d.id,
            name: d.name,
            description: d.description,
            wordCount: d.words.length,
            duplicateCount,
          };
        });
        return jsonResponse({
          jsonrpc: '2.0',
          id: id ?? null,
          result: { content: [{ type: 'text', text: JSON.stringify(summary, null, 2) }] },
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
        const deckId = String(args.deckId || '');
        const existing = decks.find((d) => d.id === deckId);
        if (!existing) {
          return jsonResponse({
            jsonrpc: '2.0',
            id: id ?? null,
            error: { code: -32602, message: `找不到單字集 ID: ${deckId}` },
          });
        }
        const updatedDeck: Deck = {
          ...existing,
          name: args.name !== undefined ? String(args.name).trim() : existing.name,
          description:
            args.description !== undefined ? String(args.description).trim() : existing.description,
        };
        const nextDecks = decks.map((d) => (d.id === deckId ? updatedDeck : d));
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
        const deckId = String(args.deckId || '');
        const existing = decks.find((d) => d.id === deckId);
        if (!existing) {
          return jsonResponse({
            jsonrpc: '2.0',
            id: id ?? null,
            error: { code: -32602, message: `找不到單字集 ID: ${deckId}` },
          });
        }
        const nextDecks = decks.filter((d) => d.id !== deckId);
        await saveDecks(nextDecks);
        return jsonResponse({
          jsonrpc: '2.0',
          id: id ?? null,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  { dryRun, deletedDeckId: deckId, deletedName: existing.name },
                  null,
                  2
                ),
              },
            ],
          },
        });
      }

      // 5. get_french_words (pagination + search + POS + weakness filter + sort)
      if (toolName === 'get_french_words') {
        const deckId = typeof args.deckId === 'string' ? args.deckId.trim() : '';
        const query = typeof args.query === 'string' ? args.query.trim().toLowerCase() : '';
        const posFilter = typeof args.pos === 'string' ? args.pos.trim().toLowerCase() : '';
        const filter = typeof args.filter === 'string' ? args.filter : 'all';
        const sortBy = typeof args.sortBy === 'string' ? args.sortBy : 'default';
        const offset = Math.max(0, Number(args.offset ?? 0) || 0);
        const limit = Math.min(200, Math.max(1, Number(args.limit ?? 50) || 50));
        const compact = args.fields === 'compact';

        const targetDecks = deckId ? decks.filter((d) => d.id === deckId) : decks;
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

      // 6. add_french_word (single or batch + duplicate guard + dryRun)
      if (toolName === 'add_french_word') {
        const deckId = String(args.deckId || decks[0]?.id || '');
        const targetDeck = decks.find((d) => d.id === deckId);
        if (!targetDeck) {
          return jsonResponse({
            jsonrpc: '2.0',
            id: id ?? null,
            error: { code: -32602, message: `找不到目標單字集 ID: ${deckId}` },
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

        const existingKeys = new Set(targetDeck.words.map((w) => normalizeWordKey(w.word)));
        const added: VocabWord[] = [];
        const skippedDuplicates: string[] = [];

        rawBatch.forEach((item, idx) => {
          const wText = String(item.word || '').trim();
          const mText = String(item.meaning || '').trim();
          if (!wText || !mText) return;
          const key = normalizeWordKey(wText);
          if (!allowDuplicate && existingKeys.has(key)) {
            skippedDuplicates.push(wText);
            return;
          }
          existingKeys.add(key);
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
            d.id === deckId ? { ...d, words: [...added, ...d.words] } : d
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
                    deckId,
                    addedCount: added.length,
                    skippedDuplicateCount: skippedDuplicates.length,
                    skippedDuplicates,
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

      // 9. deduplicate_french_words
      if (toolName === 'deduplicate_french_words') {
        const targetDeckId = typeof args.deckId === 'string' ? args.deckId.trim() : '';
        const report: { deckId: string; deckName: string; removedWords: string[]; removedCount: number }[] = [];

        const nextDecks = decks.map((d) => {
          if (targetDeckId && d.id !== targetDeckId) return d;
          const byKey = new Map<string, VocabWord>();
          const removed: string[] = [];

          for (const w of d.words) {
            const key = normalizeWordKey(w.word);
            const existing = byKey.get(key);
            if (!existing) {
              byKey.set(key, { ...w });
            } else {
              removed.push(w.word);
              // Merge stats and fill missing fields
              existing.correct += w.correct;
              existing.wrong += w.wrong;
              existing.ipa = existing.ipa || w.ipa;
              existing.example = existing.example || w.example;
              existing.exampleZh = existing.exampleZh || w.exampleZh;
              existing.lastReviewed = Math.max(existing.lastReviewed ?? 0, w.lastReviewed ?? 0) || null;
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

          return { ...d, words: Array.from(byKey.values()) };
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
                  },
                  null,
                  2
                ),
              },
            ],
          },
        });
      }

      // 10. generate_french_quiz (mode-specific formatting + POS distractors + fallback warning)
      if (toolName === 'generate_french_quiz') {
        const deckId = typeof args.deckId === 'string' ? args.deckId.trim() : '';
        const mode = (typeof args.mode === 'string' ? args.mode : 'zh-to-fr') as QuizMode;
        const count = Math.min(20, Math.max(1, Number(args.count ?? 1) || 1));
        const excludeIds = Array.isArray(args.excludeWordIds)
          ? args.excludeWordIds.map(String)
          : [];

        const allPool = decks.flatMap((d) =>
          d.words.map((w) => ({ ...w, deckId: d.id, deckName: d.name }))
        );
        const deckPool = deckId
          ? decks
              .filter((d) => d.id === deckId)
              .flatMap((d) => d.words.map((w) => ({ ...w, deckId: d.id, deckName: d.name })))
          : allPool;

        if (deckPool.length === 0) {
          return jsonResponse({
            jsonrpc: '2.0',
            id: id ?? null,
            error: { code: -32602, message: '目標單字集沒有任何單字可供出題' },
          });
        }

        const warnings: string[] = [];
        if (mode !== 'hint-fill' && deckPool.length < 4) {
          warnings.push(
            `指定單字集僅有 ${deckPool.length} 個單字，不足 4 個選擇題選項；已自動從其他單字集補齊同詞性干擾選項。`
          );
        }

        const recentTracker = [...excludeIds];
        const questions = [];

        for (let i = 0; i < count; i++) {
          const rawQ = generateDynamicQuestion(deckPool, mode, recentTracker, allPool);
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
          } else if (mode === 'cloze') {
            const { clozeSentence, omitOptionArticle } = makeClozeWithMeta(
              target.example,
              target.word
            );
            const formatOpt = (w: string) => (omitOptionArticle ? stripFrenchArticle(w) : w);
            questions.push({
              mode,
              wordId: target.id,
              deckName: target.deckName,
              clozeSentence,
              sentenceTranslation: target.exampleZh || target.meaning,
              posHint: target.pos,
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

        const nextDecks = decks.map((d) => ({
          ...d,
          words: d.words.map((w) => {
            const matching = resultList.filter((r) => String(r.wordId) === w.id);
            if (matching.length === 0) return w;
            let addCorrect = 0;
            let addWrong = 0;
            for (const r of matching) {
              recordedCount++;
              if (r.isCorrect) addCorrect++;
              else addWrong++;
            }
            return {
              ...w,
              correct: w.correct + addCorrect,
              wrong: w.wrong + addWrong,
              lastReviewed: now,
            };
          }),
        }));

        if (recordedCount > 0) await saveDecks(nextDecks);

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
