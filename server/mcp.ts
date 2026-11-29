// modelroom — the MCP stdio transport
//
// `modelroom mcp` is a JSON-RPC 2.0 server over stdin/stdout — the framing MCP
// calls "stdio": one JSON message per line, no embedded newlines, nothing else on
// stdout. It carries no port and needs no `serve`; the layer is read straight off
// disk by `core/mcp.ts`.
//
// Streams are parameters so the transport can be driven from a test without a
// child process. Everything the process says that is not a protocol message goes
// to stderr, so a client's line reader never sees it.

import { createInterface } from 'node:readline';
import { t } from '../i18n/catalog.ts';
import type { Lang } from '../i18n/lang.ts';
import { createMcpServer, type JsonRpcResponse } from '../core/mcp.ts';

export interface McpStdioOptions {
  cwd: string;
  lang?: Lang;
  version?: string;
  /** Defaults to `process.stdin`. */
  input?: NodeJS.ReadableStream;
  /** Defaults to `process.stdout`; only JSON-RPC lines are ever written here. */
  output?: NodeJS.WritableStream;
}

const writeLine = (output: NodeJS.WritableStream, message: unknown): void => {
  try {
    output.write(`${JSON.stringify(message)}\n`);
  } catch {
    /* the client went away; nothing to do */
  }
};

/**
 * Run the server until stdin closes. Resolves when the input stream ends — the
 * caller owns the process, so nothing here calls `process.exit`.
 */
export async function serveMcp(opts: McpStdioOptions): Promise<void> {
  const input = opts.input ?? process.stdin;
  const output = opts.output ?? process.stdout;
  const server = await createMcpServer({
    cwd: opts.cwd,
    lang: opts.lang,
    version: opts.version,
  });
  const lang: Lang = server.cfg.lang;

  // `crlfDelay: Infinity` folds a `\r\n` into one line break, which is the only
  // framing detail MCP leaves to the transport.
  const lines = createInterface({ input, crlfDelay: Infinity });
  // Replies are async; a client that pipes input and closes (or a test) must not
  // see the process end before the answers are written, so we track them.
  const pending = new Set<Promise<void>>();

  lines.on('line', (line) => {
    const text = line.trim();
    if (!text) return;
    let message: unknown;
    try {
      message = JSON.parse(text);
    } catch {
      writeLine(output, {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: t(lang, 'mcp.error.parse') },
      } satisfies JsonRpcResponse);
      return;
    }
    const reply = (async () => {
      try {
        const response = await server.handle(message);
        if (response) writeLine(output, response);
      } catch (err) {
        // `handle` answers its own errors; this is the last line of defence, so a
        // bug in one message never takes the whole session down.
        const detail = err instanceof Error ? err.message : String(err);
        process.stderr.write(`modelroom: mcp: ${detail}\n`);
      }
    })();
    pending.add(reply);
    void reply.finally(() => pending.delete(reply));
  });

  await new Promise<void>((resolve) => lines.on('close', resolve));
  await Promise.all(pending);
}
