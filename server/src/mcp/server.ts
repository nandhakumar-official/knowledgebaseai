import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import mongoose from 'mongoose';
import { z } from 'zod/v4';

// Ensure nothing ever writes non-protocol output to stdout (MCP uses stdout for JSON-RPC).
console.log = (...args: unknown[]) => {
  console.error(...args);
};

import { env } from '../config/env';
import { connectMongo, disconnectMongo } from '../db/mongo';
import { User } from '../models/User';
import { searchUserChunks } from '../services/vectorSearchService';

async function resolveUserId(userEmail?: string): Promise<string> {
  const candidateEmail = (userEmail?.trim() || env.MCP_USER_EMAIL.trim()).toLowerCase();
  if (candidateEmail) {
    const user = await User.findOne({ email: candidateEmail }).select('_id').lean();
    if (!user) {
      throw new Error(`No user found for email "${candidateEmail}"`);
    }
    return String(user._id);
  }

  if (env.MCP_USER_ID.trim()) {
    if (!mongoose.Types.ObjectId.isValid(env.MCP_USER_ID.trim())) {
      throw new Error('MCP_USER_ID is not a valid MongoDB ObjectId');
    }
    return env.MCP_USER_ID.trim();
  }

  const users = await User.find({}).select('_id email').limit(2).lean();
  if (users.length === 1 && users[0]) {
    return String(users[0]._id);
  }
  if (users.length === 0) {
    throw new Error('No users exist in the database yet. Sign up in the web app first.');
  }

  throw new Error(
    'Multiple users exist in the database. Set MCP_USER_EMAIL (or MCP_USER_ID) or pass userEmail to search_documents.',
  );
}

export function createMcpServer(): McpServer {
  const server = new McpServer({
    name: 'knowledgebase-mcp',
    version: '0.1.0',
  });

  server.registerTool(
    'search_documents',
    {
      title: 'Search Knowledge Base Documents & Notes',
      description:
        'Runs semantic vector search across the signed-in user knowledge base (notes and uploaded PDFs) and returns matching excerpts with source titles, page numbers, and similarity scores.',
      inputSchema: {
        query: z.string().trim().min(1).describe('Natural language search query'),
        limit: z
          .number()
          .int()
          .min(1)
          .max(20)
          .optional()
          .describe('Maximum number of matching chunks to return (default 5)'),
        minScore: z
          .number()
          .min(0)
          .max(1)
          .optional()
          .describe('Minimum similarity score between 0 and 1 (default 0)'),
        userEmail: z
          .string()
          .email()
          .optional()
          .describe('Optional user email to scope search (defaults to MCP_USER_EMAIL)'),
      },
    },
    async ({
      query,
      limit,
      minScore,
      userEmail,
    }: {
      query: string;
      limit?: number;
      minScore?: number;
      userEmail?: string;
    }) => {
      try {
        const userId = await resolveUserId(userEmail);
        const search = await searchUserChunks(userId, query, { limit, minScore });

        const payload = {
          query,
          mode: search.mode,
          count: search.results.length,
          results: search.results.map((r) => ({
            sourceType: r.sourceType,
            sourceId: r.sourceId,
            sourceTitle: r.sourceTitle,
            pageNumber: r.pageNumber,
            score: Number(r.score.toFixed(4)),
            text: r.text,
          })),
        };

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(payload, null, 2),
            },
          ],
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: `search_documents failed: ${message}`,
            },
          ],
        };
      }
    },
  );

  return server;
}

async function main(): Promise<void> {
  const connected = await connectMongo(env.MONGODB_URI, { quiet: true });
  if (!connected) {
    throw new Error('MONGODB_URI must be configured to run the MCP server');
  }

  const server = createMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('[mcp] knowledgebase-mcp running on stdio');

  const shutdown = async () => {
    await server.close();
    await disconnectMongo({ quiet: true });
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

if (require.main === module) {
  main().catch((err) => {
    console.error('[mcp] Fatal error:', err);
    process.exit(1);
  });
}
