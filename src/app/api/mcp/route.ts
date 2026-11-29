import { NextRequest, NextResponse } from 'next/server';
import { INITIAL_DECKS } from '@/lib/seedData';

const SERVER_INFO = {
  name: 'vocu-francais-mcp',
  version: '1.0.0',
};

const TOOLS = [
  {
    name: 'list_french_decks',
    description: '列出 Vocu Français 內建的法文單字集與單字數量',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'get_french_words',
    description: '取得法文單字庫中的單字（可依 deckId 篩選）',
    inputSchema: {
      type: 'object',
      properties: {
        deckId: {
          type: 'string',
          description: '選填：單字集 ID（例如 fr-daily、fr-cafe、fr-b1）',
        },
      },
    },
  },
];

export async function GET() {
  return NextResponse.json({
    status: 'ok',
    protocol: 'mcp-jsonrpc-2.0',
    server: SERVER_INFO,
    endpoint: 'https://my-project-3-liart.vercel.app/api/mcp',
    tools: TOOLS.map((t) => t.name),
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, method, params } = body;

    if (method === 'initialize') {
      return NextResponse.json({
        jsonrpc: '2.0',
        id: id ?? null,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
        },
      });
    }

    if (method === 'tools/list') {
      return NextResponse.json({
        jsonrpc: '2.0',
        id: id ?? null,
        result: { tools: TOOLS },
      });
    }

    if (method === 'tools/call') {
      const toolName = params?.name;
      const args = params?.arguments ?? {};

      if (toolName === 'list_french_decks') {
        const summary = INITIAL_DECKS.map((d) => ({
          id: d.id,
          name: d.name,
          description: d.description,
          wordCount: d.words.length,
        }));
        return NextResponse.json({
          jsonrpc: '2.0',
          id: id ?? null,
          result: {
            content: [{ type: 'text', text: JSON.stringify(summary, null, 2) }],
          },
        });
      }

      if (toolName === 'get_french_words') {
        const deckId = typeof args.deckId === 'string' ? args.deckId : '';
        const decks = deckId
          ? INITIAL_DECKS.filter((d) => d.id === deckId)
          : INITIAL_DECKS;
        const words = decks.flatMap((d) =>
          d.words.map((w) => ({
            deck: d.name,
            word: w.word,
            ipa: w.ipa,
            pos: w.pos,
            meaning: w.meaning,
            example: w.example,
            exampleZh: w.exampleZh,
          }))
        );
        return NextResponse.json({
          jsonrpc: '2.0',
          id: id ?? null,
          result: {
            content: [{ type: 'text', text: JSON.stringify(words, null, 2) }],
          },
        });
      }

      return NextResponse.json({
        jsonrpc: '2.0',
        id: id ?? null,
        error: { code: -32601, message: `Unknown tool: ${toolName}` },
      });
    }

    return NextResponse.json({
      jsonrpc: '2.0',
      id: id ?? null,
      result: {},
    });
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
