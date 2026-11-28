import { NextResponse } from "next/server";
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import { DEFAULT_SOLANA_DEVNET_RPC, buildSolanaExplorerTxUrl } from "@venpay/shared";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

const MAX_FAUCET_LAMPORTS = 25_000_000; // 0.025 SOL cap per request
const DEFAULT_FAUCET_LAMPORTS = 15_000_000; // 0.015 SOL
const ADDRESS_COOLDOWN_MS = 60_000;

const lastFundedByAddress = new Map<string, number>();

function parseSecretKey(raw: string): Uint8Array | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (Array.isArray(parsed) && parsed.length === 64) {
      return Uint8Array.from(parsed.map((n) => Number(n)));
    }
  } catch {
    // Ignore non-JSON formats
  }
  return null;
}

export async function POST(request: Request) {
  let body: { address?: unknown; lamports?: unknown };
  try {
    body = (await request.json()) as { address?: unknown; lamports?: unknown };
  } catch {
    return NextResponse.json(
      { error: "INVALID_JSON", message: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  const address = typeof body.address === "string" ? body.address.trim() : "";
  if (!address) {
    return NextResponse.json(
      { error: "INVALID_ADDRESS", message: "Target Solana Devnet address is required." },
      { status: 400 }
    );
  }

  let recipient: PublicKey;
  try {
    recipient = new PublicKey(address);
  } catch {
    return NextResponse.json(
      { error: "INVALID_ADDRESS", message: "Invalid Base58 Solana public key." },
      { status: 400 }
    );
  }

  const secretBytes = parseSecretKey(process.env.VENPAY_DEMO_FAUCET_SECRET_KEY ?? "");
  if (!secretBytes) {
    return NextResponse.json(
      {
        configured: false,
        funded: false,
        message:
          "Server demo faucet relayer is not configured; falling back to client-side Devnet RPC airdrop.",
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  const now = Date.now();
  const lastFundedAt = lastFundedByAddress.get(recipient.toBase58()) ?? 0;
  if (now - lastFundedAt < ADDRESS_COOLDOWN_MS) {
    const retryAfterSec = Math.ceil((ADDRESS_COOLDOWN_MS - (now - lastFundedAt)) / 1000);
    return NextResponse.json(
      {
        configured: true,
        funded: false,
        error: "COOLDOWN_ACTIVE",
        message: `Please wait ${retryAfterSec}s before requesting another faucet drip for this address.`,
      },
      { status: 429, headers: { "Cache-Control": "no-store" } }
    );
  }

  const requestedLamports =
    typeof body.lamports === "number" && Number.isFinite(body.lamports)
      ? Math.trunc(body.lamports)
      : DEFAULT_FAUCET_LAMPORTS;
  const lamports = Math.min(MAX_FAUCET_LAMPORTS, Math.max(1_000_000, requestedLamports));

  try {
    const relayer = Keypair.fromSecretKey(secretBytes);
    const rpcUrl =
      process.env.NEXT_PUBLIC_SOLANA_RPC_URL?.trim() || DEFAULT_SOLANA_DEVNET_RPC;
    const connection = new Connection(rpcUrl, "confirmed");
    const tx = new Transaction().add(
      SystemProgram.transfer({
        fromPubkey: relayer.publicKey,
        toPubkey: recipient,
        lamports,
      })
    );
    const signature = await sendAndConfirmTransaction(connection, tx, [relayer], {
      commitment: "confirmed",
    });

    lastFundedByAddress.set(recipient.toBase58(), now);

    return NextResponse.json(
      {
        configured: true,
        funded: true,
        lamports,
        signature,
        explorerUrl: buildSolanaExplorerTxUrl(signature, "devnet"),
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        configured: true,
        funded: false,
        error: "FAUCET_TRANSFER_FAILED",
        message:
          err instanceof Error
            ? `Demo faucet transfer failed: ${err.message}`
            : "Demo faucet transfer failed.",
      },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }
}
