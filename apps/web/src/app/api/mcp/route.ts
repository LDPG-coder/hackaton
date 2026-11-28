import { NextResponse } from "next/server";
import { CURATED_TOOLS, type CuratedToolSlug } from "@venpay/shared";
import { getVenPayGatewayRuntime } from "@/lib/x402/gateway-runtime";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

const MCP_TOOL_MAP: Record<string, CuratedToolSlug> = {
  venpay_firecrawl_scrape: "firecrawl_scrape",
  firecrawl_scrape: "firecrawl_scrape",
  venpay_elevenlabs_tts: "elevenlabs_tts",
  elevenlabs_tts: "elevenlabs_tts",
  venpay_solana_audit: "solana_audit",
  solana_audit: "solana_audit",
};

const MCP_TOOLS_DESCRIPTOR = [
  {
    name: "venpay_discover_tools",
    description: "List curated verified Ven&Pay MCP tools with Solana Devnet x402 prices.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "venpay_firecrawl_scrape",
    description: "Paid x402 MCP tool (0.002 SOL): Scrape a public URL into Markdown/JSON via Firecrawl.",
    inputSchema: {
      type: "object",
      properties: { url: { type: "string", format: "uri" } },
      required: ["url"],
    },
  },
  {
    name: "venpay_elevenlabs_tts",
    description: "Paid x402 MCP tool (0.005 SOL): Synthesize speech audio (MP3 base64, max 300 chars) via ElevenLabs.",
    inputSchema: {
      type: "object",
      properties: {
        text: { type: "string", maxLength: 300 },
        voiceId: { type: "string" },
      },
      required: ["text"],
    },
  },
  {
    name: "venpay_solana_audit",
    description: "Paid x402 MCP tool (0.001 SOL): Audit a Solana Devnet or Mainnet account & SPL tokens.",
    inputSchema: {
      type: "object",
      properties: {
        address: { type: "string" },
        network: { type: "string", enum: ["devnet", "mainnet-beta"] },
      },
      required: ["address"],
    },
  },
];

export async function GET() {
  const runtime = getVenPayGatewayRuntime();
  return NextResponse.json({
    name: "venpay-x402-mcp-gateway",
    version: "0.1.0",
    transport: "streamable-http",
    protocol: "x402-solana-venpay-v1",
    programId: runtime.programId,
    tools: MCP_TOOLS_DESCRIPTOR.map((t) => t.name),
  });
}

/**
 * Streamable HTTP JSON-RPC MCP endpoint supporting remote web harnesses.
 * Paid tool calls delegate directly to the x402 pipeline (returns HTTP 402 if X-PAYMENT is omitted).
 */
export async function POST(request: Request) {
  let rpc: JsonRpcRequest;
  try {
    rpc = (await request.json()) as JsonRpcRequest;
  } catch {
    return NextResponse.json(
      { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } },
      { status: 400 }
    );
  }

  const id = rpc.id ?? null;
  const method = rpc.method ?? "";

  if (method === "initialize") {
    return NextResponse.json({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "venpay-x402-mcp", version: "0.1.0" },
      },
    });
  }

  if (method === "tools/list") {
    return NextResponse.json({
      jsonrpc: "2.0",
      id,
      result: { tools: MCP_TOOLS_DESCRIPTOR },
    });
  }

  if (method === "tools/call") {
    const toolName = String(rpc.params?.name ?? "");
    const args = (rpc.params?.arguments ?? {}) as Record<string, unknown>;

    if (toolName === "venpay_discover_tools") {
      return NextResponse.json({
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify(CURATED_TOOLS, null, 2) }],
        },
      });
    }

    const slug = MCP_TOOL_MAP[toolName];
    if (!slug) {
      return NextResponse.json({
        jsonrpc: "2.0",
        id,
        error: { code: -32602, message: `Unknown MCP tool: ${toolName}` },
      });
    }

    const runtime = getVenPayGatewayRuntime();
    const res = await runtime.pipeline.handle({
      slug,
      body: args,
      paymentHeaderRaw: request.headers.get("x-payment"),
      harnessRaw: request.headers.get("x-venpay-harness") ?? "other",
    });

    if (res.status === 402) {
      return NextResponse.json(res.body, { status: 402, headers: res.headers });
    }

    if (res.status >= 400) {
      return NextResponse.json(
        {
          jsonrpc: "2.0",
          id,
          error: {
            code: -32000,
            message: String(res.body.message ?? "Tool call rejected"),
            data: res.body,
          },
        },
        { status: res.status }
      );
    }

    return NextResponse.json({
      jsonrpc: "2.0",
      id,
      result: {
        content: [{ type: "text", text: JSON.stringify(res.body, null, 2) }],
      },
    });
  }

  return NextResponse.json(
    { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } },
    { status: 404 }
  );
}
