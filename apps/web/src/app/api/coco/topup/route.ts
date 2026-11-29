import { NextResponse } from "next/server";
import { Connection, Keypair, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import {
  CocoTopUpRequestSchema,
  buildSolanaExplorerTxUrl,
} from "@venpay/shared";
import { sanitizeTopUpForPublicApi } from "@/lib/analytics-privacy";
import { getVenPayGatewayRuntime } from "@/lib/x402/gateway-runtime";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept",
  "Access-Control-Max-Age": "86400",
} as const;

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

// Devnet bridge credit rate for demo UX: 0.01 SOL per $1 USD topped up in Coco Wallet (capped at 0.1 SOL/top-up)
const LAMPORTS_PER_USD_DEVNET = 10_000_000;
const MAX_DEVNET_CREDIT_LAMPORTS = 100_000_000;
const RELAYER_COOLDOWN_MS = 60_000;

const lastCreditedByOwner = new Map<string, number>();

function parseSecretKey(raw: string): Uint8Array | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (Array.isArray(parsed) && parsed.length === 64) {
      return Uint8Array.from(parsed.map((n) => Number(n)));
    }
  } catch {
    // Ignore non-JSON key formats
  }
  return null;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawOwner = searchParams.get("solanaVaultOwner")?.trim() ?? "";
  let normalizedOwner: string;
  try {
    if (!rawOwner) throw new Error("Missing solanaVaultOwner");
    normalizedOwner = new PublicKey(rawOwner).toBase58();
  } catch {
    return NextResponse.json(
      {
        error: "INVALID_SOLANA_ADDRESS",
        message: "Query parameter solanaVaultOwner must be a valid Base58 Solana public key.",
      },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  const runtime = getVenPayGatewayRuntime();
  const topUps = await runtime.repositories.topUps.listRecent(30, normalizedOwner);
  return NextResponse.json(
    { topUps: topUps.map(sanitizeTopUpForPublicApi) },
    { status: 200, headers: { ...CORS_HEADERS, "Cache-Control": "no-store" } }
  );
}

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "INVALID_JSON", message: "Request body must be valid JSON." },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  const parsed = CocoTopUpRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "VALIDATION_ERROR",
        message: "Invalid Coco Wallet top-up payload.",
        issues: parsed.error.issues,
      },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  const payload = parsed.data;
  try {
    new PublicKey(payload.solanaVaultOwner);
  } catch {
    return NextResponse.json(
      {
        error: "INVALID_SOLANA_ADDRESS",
        message: "solanaVaultOwner must be a valid Base58 Solana public key.",
      },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  const runtime = getVenPayGatewayRuntime();

  // Idempotent return if this Coco transaction hash was already bridged
  const existing = await runtime.repositories.topUps.findByCocoTxHash(payload.cocoTxHash);
  if (existing) {
    return NextResponse.json(
      {
        id: existing.id,
        status: existing.status,
        cocoTxHash: existing.cocoTxHash,
        devnetCreditTx: existing.devnetCreditTx,
        creditedLamports: existing.devnetCreditLamports,
        solanaExplorerUrl: existing.solanaExplorerUrl ?? null,
      },
      { status: 200, headers: CORS_HEADERS }
    );
  }

  const creditLamports = Math.min(
    MAX_DEVNET_CREDIT_LAMPORTS,
    Math.max(1_000_000, Math.round(payload.amountUsd * LAMPORTS_PER_USD_DEVNET))
  );

  // Best-effort automated Devnet SOL bridge credit when relayer faucet keypair is configured
  let devnetCreditTx: string | null = null;
  let status: "credited" | "pending" = "credited";

  const relayerBytes = parseSecretKey(process.env.VENPAY_DEMO_FAUCET_SECRET_KEY ?? "");
  if (relayerBytes) {
    const now = Date.now();
    const lastCreditedAt = lastCreditedByOwner.get(payload.solanaVaultOwner) ?? 0;
    if (now - lastCreditedAt < RELAYER_COOLDOWN_MS) {
      status = "pending";
    } else {
      try {
        const relayer = Keypair.fromSecretKey(relayerBytes);
        const connection = new Connection(runtime.rpcUrl, "confirmed");
        const tx = new Transaction().add(
          SystemProgram.transfer({
            fromPubkey: relayer.publicKey,
            toPubkey: new PublicKey(payload.solanaVaultOwner),
            lamports: creditLamports,
          })
        );
        devnetCreditTx = await sendAndConfirmTransaction(connection, tx, [relayer], {
          commitment: "confirmed",
        });
        lastCreditedByOwner.set(payload.solanaVaultOwner, now);
      } catch {
        status = "pending";
      }
    }
  }

  const record = await runtime.repositories.topUps.insert({
    ...payload,
    devnetCreditLamports: creditLamports,
    devnetCreditTx,
    status,
  });

  return NextResponse.json(
    {
      id: record.id,
      status: record.status,
      cocoTxHash: record.cocoTxHash,
      devnetCreditTx: record.devnetCreditTx,
      creditedLamports: record.devnetCreditLamports,
      solanaExplorerUrl: record.devnetCreditTx
        ? buildSolanaExplorerTxUrl(record.devnetCreditTx, "devnet")
        : null,
    },
    { status: 201, headers: CORS_HEADERS }
  );
}
