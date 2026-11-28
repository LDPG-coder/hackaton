import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
} from "@solana/web3.js";
import type {
  PaymentRailAdapter,
  PaymentSettlementResult,
  X402Challenge,
} from "@venpay/shared";
import {
  DEFAULT_SOLANA_DEVNET_RPC_URL,
  DEFAULT_VENPAY_PROGRAM_ID,
  SolanaVaultAdapter,
  buildMemoInstruction,
  buildSolanaExplorerTxUrl,
} from "./solana-vault";
import {
  AdapterError,
  SandboxFundingError,
  type SolanaTxSigner,
} from "./types";

export const DEVNET_BURNER_STORAGE_KEY = "venpay_devnet_burner_secret_v1";
export const DEFAULT_AIRDROP_LAMPORTS = 50_000_000; // 0.05 SOL
export const SOLANA_FAUCET_URL = "https://faucet.solana.com";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type FetchLike = (
  input: string | URL | Request,
  init?: RequestInit
) => Promise<Response>;

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

function getDefaultStorage(): StorageLike {
  if (
    typeof globalThis !== "undefined" &&
    typeof (globalThis as { window?: unknown }).window !== "undefined" &&
    globalThis.localStorage &&
    typeof globalThis.localStorage.getItem === "function"
  ) {
    return globalThis.localStorage;
  }
  return createMemoryStorage();
}

function parseStoredSecretKey(raw: string | null): Keypair | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed) && parsed.length === 64) {
      return Keypair.fromSecretKey(Uint8Array.from(parsed.map((n) => Number(n))));
    }
  } catch {
    // Ignore corrupted storage entries and regenerate cleanly
  }
  return null;
}

function isRateLimitError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes("429") ||
    /rate\s*limit/i.test(msg) ||
    /too\s*many\s*requests/i.test(msg) ||
    /airdrop\s*limit/i.test(msg)
  );
}

export interface DevnetBurnerAdapterOptions {
  rpcUrl?: string;
  programId?: string;
  connection?: Connection;
  storage?: StorageLike;
  fetchImpl?: FetchLike;
  faucetEndpoint?: string;
}

export class DevnetBurnerAdapter implements PaymentRailAdapter {
  readonly railId = "devnet_burner" as const;
  readonly rpcUrl: string;
  readonly programId: string;
  readonly connection: Connection;

  private readonly storage: StorageLike;
  private readonly fetchImpl?: FetchLike;
  private readonly faucetEndpoint: string;
  private cachedKeypair: Keypair | null = null;

  constructor(options: DevnetBurnerAdapterOptions = {}) {
    this.rpcUrl =
      options.rpcUrl?.trim() ||
      process.env.NEXT_PUBLIC_SOLANA_RPC_URL?.trim() ||
      DEFAULT_SOLANA_DEVNET_RPC_URL;
    this.programId =
      options.programId?.trim() ||
      process.env.NEXT_PUBLIC_VENPAY_PROGRAM_ID?.trim() ||
      DEFAULT_VENPAY_PROGRAM_ID;
    this.connection = options.connection ?? new Connection(this.rpcUrl, "confirmed");
    this.storage = options.storage ?? getDefaultStorage();
    this.fetchImpl =
      options.fetchImpl ?? (typeof fetch === "function" ? fetch.bind(globalThis) : undefined);
    this.faucetEndpoint = options.faucetEndpoint ?? "/api/sandbox/faucet";
  }

  getKeypair(): Keypair {
    if (this.cachedKeypair) return this.cachedKeypair;
    const loaded = parseStoredSecretKey(this.storage.getItem(DEVNET_BURNER_STORAGE_KEY));
    if (loaded) {
      this.cachedKeypair = loaded;
      return loaded;
    }
    const fresh = Keypair.generate();
    this.storage.setItem(
      DEVNET_BURNER_STORAGE_KEY,
      JSON.stringify(Array.from(fresh.secretKey))
    );
    this.cachedKeypair = fresh;
    return fresh;
  }

  async connect(): Promise<{ address: string }> {
    const kp = this.getKeypair();
    return { address: kp.publicKey.toBase58() };
  }

  getSigner(): SolanaTxSigner {
    const kp = this.getKeypair();
    return {
      publicKey: kp.publicKey,
      async signTransaction(transaction: Transaction): Promise<Transaction> {
        transaction.partialSign(kp);
        return transaction;
      },
    };
  }

  resetBurner(): { address: string } {
    this.storage.removeItem(DEVNET_BURNER_STORAGE_KEY);
    const fresh = Keypair.generate();
    this.storage.setItem(
      DEVNET_BURNER_STORAGE_KEY,
      JSON.stringify(Array.from(fresh.secretKey))
    );
    this.cachedKeypair = fresh;
    return { address: fresh.publicKey.toBase58() };
  }

  exportSecretKeyArray(): number[] {
    return Array.from(this.getKeypair().secretKey);
  }

  async getBalanceLamports(address?: string): Promise<number> {
    const pubkey = address ? new PublicKey(address) : this.getKeypair().publicKey;
    return this.connection.getBalance(pubkey, "confirmed");
  }

  private async tryServerFaucet(
    address: string,
    lamports: number
  ): Promise<{ funded: boolean; signature?: string }> {
    if (!this.fetchImpl) return { funded: false };
    try {
      const res = await this.fetchImpl(this.faucetEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address, lamports }),
      });
      if (!res.ok) return { funded: false };
      const json = (await res.json()) as {
        configured?: boolean;
        funded?: boolean;
        signature?: string;
      };
      if (json.configured && json.funded) {
        return { funded: true, signature: json.signature };
      }
    } catch {
      // Optional server relayer unavailable; fall back to Devnet RPC airdrop
    }
    return { funded: false };
  }

  async requestAirdrop(lamports: number = DEFAULT_AIRDROP_LAMPORTS): Promise<{
    source: "server_faucet" | "rpc_airdrop";
    signature?: string;
    balanceLamports: number;
  }> {
    const kp = this.getKeypair();
    const address = kp.publicKey.toBase58();

    const faucetRes = await this.tryServerFaucet(address, Math.min(lamports, 25_000_000));
    if (faucetRes.funded) {
      const balanceLamports = await this.getBalanceLamports(address);
      return {
        source: "server_faucet",
        signature: faucetRes.signature,
        balanceLamports,
      };
    }

    try {
      const sig = await this.connection.requestAirdrop(kp.publicKey, lamports);
      const latest = await this.connection.getLatestBlockhash("confirmed");
      await this.connection.confirmTransaction(
        {
          signature: sig,
          blockhash: latest.blockhash,
          lastValidBlockHeight: latest.lastValidBlockHeight,
        },
        "confirmed"
      );
      const balanceLamports = await this.getBalanceLamports(address);
      return {
        source: "rpc_airdrop",
        signature: sig,
        balanceLamports,
      };
    } catch (err) {
      if (isRateLimitError(err)) {
        throw new SandboxFundingError(
          "AIRDROP_RATE_LIMITED",
          `Solana Devnet public airdrop is rate-limited (HTTP 429). Fund ${address} manually at ${SOLANA_FAUCET_URL} and retry.`,
          address,
          SOLANA_FAUCET_URL,
          err
        );
      }
      throw new SandboxFundingError(
        "RPC_ERROR",
        `Devnet airdrop failed for ${address}: ${err instanceof Error ? err.message : String(err)}`,
        address,
        SOLANA_FAUCET_URL,
        err
      );
    }
  }

  async fundIfNeeded(minLamports: number): Promise<{
    funded: boolean;
    signature?: string;
    balanceLamports: number;
  }> {
    const address = this.getKeypair().publicKey.toBase58();
    const current = await this.getBalanceLamports(address);
    if (current >= minLamports) {
      return { funded: false, balanceLamports: current };
    }

    const res = await this.requestAirdrop(
      Math.max(DEFAULT_AIRDROP_LAMPORTS, minLamports - current + 5_000_000)
    );
    if (res.balanceLamports < minLamports) {
      throw new SandboxFundingError(
        "INSUFFICIENT_BALANCE",
        `Burner balance (${res.balanceLamports} lamports) is still below required ${minLamports} lamports.`,
        address,
        SOLANA_FAUCET_URL
      );
    }
    return {
      funded: true,
      signature: res.signature,
      balanceLamports: res.balanceLamports,
    };
  }

  async settlePayment(
    challenge: X402Challenge,
    options?: { useVaultIfInitialized?: boolean }
  ): Promise<PaymentSettlementResult> {
    const kp = this.getKeypair();

    if (options?.useVaultIfInitialized) {
      const vaultAdapter = new SolanaVaultAdapter({
        rpcUrl: this.rpcUrl,
        programId: challenge.programId || this.programId,
        signer: this.getSigner(),
        vaultOwner: kp.publicKey,
        connection: this.connection,
      });
      const snapshot = await vaultAdapter.getVaultState();
      if (
        snapshot.initialized &&
        snapshot.vault?.active &&
        snapshot.vault.balanceLamports >= challenge.amountLamports &&
        snapshot.vault.maxPerCall >= challenge.amountLamports
      ) {
        await this.fundIfNeeded(25_000);
        const settled = await vaultAdapter.settlePayment(challenge);
        return {
          ...settled,
          rail: this.railId,
        };
      }
    }

    const recipientStr = challenge.providerAddress || challenge.treasuryAddress;
    if (!recipientStr) {
      throw new AdapterError(
        "INVALID_ADDRESS",
        "x402 challenge does not provide providerAddress or treasuryAddress for direct Devnet settlement.",
        { rail: this.railId }
      );
    }
    const recipient = new PublicKey(recipientStr);

    await this.fundIfNeeded(challenge.amountLamports + 50_000);

    const { blockhash, lastValidBlockHeight } =
      await this.connection.getLatestBlockhash("confirmed");

    const tx = new Transaction({
      feePayer: kp.publicKey,
      recentBlockhash: blockhash,
    }).add(
      SystemProgram.transfer({
        fromPubkey: kp.publicKey,
        toPubkey: recipient,
        lamports: challenge.amountLamports,
      }),
      buildMemoInstruction(kp.publicKey, `venpay:x402:${challenge.nonce}`)
    );

    tx.sign(kp);
    const signature = await this.connection.sendRawTransaction(tx.serialize(), {
      skipPreflight: false,
      preflightCommitment: "confirmed",
    });

    const confirmation = await this.connection.confirmTransaction(
      { signature, blockhash, lastValidBlockHeight },
      "confirmed"
    );
    if (confirmation.value.err) {
      throw new AdapterError(
        "TX_FAILED",
        `Devnet burner transaction failed: ${JSON.stringify(confirmation.value.err)}`,
        { rail: this.railId }
      );
    }

    return {
      signature,
      payerAddress: kp.publicKey.toBase58(),
      amountLamports: challenge.amountLamports,
      explorerUrl: this.getExplorerUrl(signature),
      rail: this.railId,
    };
  }

  getExplorerUrl(signature: string): string {
    return buildSolanaExplorerTxUrl(signature, "devnet");
  }
}
