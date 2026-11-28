import type { SendPaymentParams, SubmitOutcome, WalletInfo } from "@pollar/core";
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
import { type StorageLike } from "./devnet-burner";
import {
  DEFAULT_SOLANA_DEVNET_RPC_URL,
  base64ToBytes,
  buildMemoInstruction,
  buildSolanaExplorerTxUrl,
  bytesToBase64,
} from "./solana-vault";
import {
  AdapterError,
  PollarWalletFundingError,
  type SolanaTxSigner,
} from "./types";

const SESSION_SIGNER_PREFIX = "venpay_pollar_session_signer_";

export interface PollarClientLike {
  getWallets(): WalletInfo[];
  signSolanaTransaction(transaction: string): Promise<string>;
  sendPayment(params: SendPaymentParams): Promise<SubmitOutcome>;
}

export interface PollarSolanaWalletDetails {
  address: string;
  custody: WalletInfo["custody"];
  provider: string | null;
}

export interface PollarWalletAdapterOptions {
  client: PollarClientLike;
  rpcUrl?: string;
  connection?: Connection;
  storage?: StorageLike;
  pollIntervalMs?: number;
  pollAttempts?: number;
}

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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class PollarWalletAdapter implements PaymentRailAdapter {
  readonly railId = "pollar_solana" as const;
  readonly rpcUrl: string;
  readonly connection: Connection;

  private readonly client: PollarClientLike;
  private readonly storage: StorageLike;
  private readonly pollIntervalMs: number;
  private readonly pollAttempts: number;

  constructor(options: PollarWalletAdapterOptions) {
    this.client = options.client;
    this.rpcUrl =
      options.rpcUrl?.trim() ||
      process.env.NEXT_PUBLIC_SOLANA_RPC_URL?.trim() ||
      DEFAULT_SOLANA_DEVNET_RPC_URL;
    this.connection = options.connection ?? new Connection(this.rpcUrl, "confirmed");
    this.storage = options.storage ?? getDefaultStorage();
    this.pollIntervalMs = options.pollIntervalMs ?? 800;
    this.pollAttempts = options.pollAttempts ?? 8;
  }

  getWalletInfo(): PollarSolanaWalletDetails | null {
    const wallets = this.client.getWallets();
    const solWallet = wallets.find((w) => w.chain === "SOLANA");
    if (!solWallet) return null;
    return {
      address: solWallet.address,
      custody: solWallet.custody,
      provider: solWallet.provider ? String(solWallet.provider) : null,
    };
  }

  async connect(): Promise<{ address: string }> {
    const wallets = this.client.getWallets();
    if (!wallets || wallets.length === 0) {
      throw new AdapterError(
        "WALLET_NOT_CONNECTED",
        "Sign in with Pollar first to provision or connect a Solana wallet.",
        { rail: this.railId }
      );
    }
    const solWallet = this.getWalletInfo();
    if (!solWallet) {
      throw new AdapterError(
        "WALLET_MISSING_SOLANA",
        "Your authenticated Pollar session does not include a SOLANA wallet yet.",
        { rail: this.railId }
      );
    }
    return { address: solWallet.address };
  }

  async getBalanceLamports(address?: string): Promise<number> {
    const target = address ?? (await this.connect()).address;
    return this.connection.getBalance(new PublicKey(target), "confirmed");
  }

  getSigner(): SolanaTxSigner {
    const info = this.getWalletInfo();
    if (!info) {
      throw new AdapterError(
        "WALLET_NOT_CONNECTED",
        "Connect a Pollar Solana wallet first.",
        { rail: this.railId }
      );
    }
    if (info.custody !== "external") {
      throw new AdapterError(
        "UNAUTHORIZED_SIGNER",
        `Pollar ${info.custody} wallets cannot sign arbitrary Anchor instructions client-side; use an external SIWS wallet or Devnet Burner.`,
        { rail: this.railId }
      );
    }
    const pubkey = new PublicKey(info.address);
    return {
      publicKey: pubkey,
      signTransaction: async (transaction: Transaction): Promise<Transaction> => {
        const unsignedBase64 = bytesToBase64(
          transaction.serialize({
            requireAllSignatures: false,
            verifySignatures: false,
          })
        );
        const signedBase64 = await this.client.signSolanaTransaction(unsignedBase64);
        return Transaction.from(base64ToBytes(signedBase64));
      },
    };
  }

  private getOrCreateSessionSigner(pollarAddress: string): Keypair {
    const key = `${SESSION_SIGNER_PREFIX}${pollarAddress}`;
    const raw = this.storage.getItem(key);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed) && parsed.length === 64) {
          return Keypair.fromSecretKey(Uint8Array.from(parsed.map((n) => Number(n))));
        }
      } catch {
        // Regenerate if storage entry is malformed
      }
    }
    const fresh = Keypair.generate();
    this.storage.setItem(key, JSON.stringify(Array.from(fresh.secretKey)));
    return fresh;
  }

  async settlePayment(challenge: X402Challenge): Promise<PaymentSettlementResult> {
    const { address } = await this.connect();
    const info = this.getWalletInfo()!;
    const recipientStr = challenge.providerAddress || challenge.treasuryAddress;
    if (!recipientStr) {
      throw new AdapterError(
        "INVALID_ADDRESS",
        "x402 challenge does not specify providerAddress or treasuryAddress.",
        { rail: this.railId }
      );
    }
    const recipient = new PublicKey(recipientStr);

    if (info.custody === "external") {
      return this.settleExternalSiws(info, recipient, challenge);
    }
    return this.settleEmbeddedViaSession(info, recipient, challenge, address);
  }

  private async settleExternalSiws(
    info: PollarSolanaWalletDetails,
    recipient: PublicKey,
    challenge: X402Challenge
  ): Promise<PaymentSettlementResult> {
    const ownerPubkey = new PublicKey(info.address);
    const currentLamports = await this.getBalanceLamports(info.address);
    const requiredLamports = challenge.amountLamports + 15_000;
    if (currentLamports < requiredLamports) {
      throw new PollarWalletFundingError(
        `Connected Pollar SIWS wallet (${info.address}) has ${currentLamports} lamports on Devnet; needs at least ${requiredLamports} lamports.`,
        {
          address: info.address,
          custody: info.custody,
          requiredLamports,
          currentLamports,
        }
      );
    }

    const { blockhash, lastValidBlockHeight } =
      await this.connection.getLatestBlockhash("confirmed");
    const tx = new Transaction({
      feePayer: ownerPubkey,
      recentBlockhash: blockhash,
    }).add(
      SystemProgram.transfer({
        fromPubkey: ownerPubkey,
        toPubkey: recipient,
        lamports: challenge.amountLamports,
      }),
      buildMemoInstruction(ownerPubkey, `venpay:x402:${challenge.nonce}`)
    );

    const unsignedBase64 = bytesToBase64(
      tx.serialize({ requireAllSignatures: false, verifySignatures: false })
    );
    const signedBase64 = await this.client.signSolanaTransaction(unsignedBase64);
    const signedRaw = base64ToBytes(signedBase64);

    const signature = await this.connection.sendRawTransaction(signedRaw, {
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
        `Pollar SIWS Devnet transaction failed: ${JSON.stringify(confirmation.value.err)}`,
        { rail: this.railId }
      );
    }

    return {
      signature,
      payerAddress: info.address,
      amountLamports: challenge.amountLamports,
      explorerUrl: this.getExplorerUrl(signature),
      rail: this.railId,
    };
  }

  private async settleEmbeddedViaSession(
    info: PollarSolanaWalletDetails,
    recipient: PublicKey,
    challenge: X402Challenge,
    pollarAddress: string
  ): Promise<PaymentSettlementResult> {
    const sessionSigner = this.getOrCreateSessionSigner(pollarAddress);
    const minSessionLamports = challenge.amountLamports + 25_000;
    let sessionBalance = await this.connection.getBalance(
      sessionSigner.publicKey,
      "confirmed"
    );

    if (sessionBalance < minSessionLamports) {
      const pollarBalance = await this.getBalanceLamports(pollarAddress);
      const transferAmount = minSessionLamports - sessionBalance + 10_000;
      if (pollarBalance < transferAmount + 10_000) {
        throw new PollarWalletFundingError(
          `Pollar embedded Solana wallet (${pollarAddress}) has ${pollarBalance} Devnet lamports and requires at least ${transferAmount + 10_000} lamports to fund the x402 Memo settlement. Fund this address on Devnet or switch to 1-Click Devnet Sandbox.`,
          {
            address: pollarAddress,
            custody: info.custody,
            requiredLamports: transferAmount + 10_000,
            currentLamports: pollarBalance,
          }
        );
      }

      const outcome = await this.client.sendPayment({
        chain: "SOLANA",
        destination: sessionSigner.publicKey.toBase58(),
        amount: String(transferAmount),
      });

      if (outcome.status === "error" || outcome.status === "cosign_pending") {
        throw new PollarWalletFundingError(
          outcome.status === "error"
            ? outcome.message || outcome.details || "Pollar embedded SOL transfer failed."
            : "Pollar co-sign approval is pending; approve it or use 1-Click Devnet Sandbox.",
          {
            address: pollarAddress,
            custody: info.custody,
            requiredLamports: transferAmount,
            currentLamports: pollarBalance,
          }
        );
      }

      for (let attempt = 0; attempt < this.pollAttempts; attempt += 1) {
        sessionBalance = await this.connection.getBalance(
          sessionSigner.publicKey,
          "confirmed"
        );
        if (sessionBalance >= minSessionLamports) break;
        if (attempt < this.pollAttempts - 1) {
          await sleep(this.pollIntervalMs);
        }
      }

      if (sessionBalance < minSessionLamports) {
        throw new PollarWalletFundingError(
          `Pollar transfer (${outcome.hash}) has not credited session signer ${sessionSigner.publicKey.toBase58()} on Solana Devnet yet.`,
          {
            address: pollarAddress,
            custody: info.custody,
            requiredLamports: minSessionLamports,
            currentLamports: sessionBalance,
          }
        );
      }
    }

    const { blockhash, lastValidBlockHeight } =
      await this.connection.getLatestBlockhash("confirmed");
    const tx = new Transaction({
      feePayer: sessionSigner.publicKey,
      recentBlockhash: blockhash,
    }).add(
      SystemProgram.transfer({
        fromPubkey: sessionSigner.publicKey,
        toPubkey: recipient,
        lamports: challenge.amountLamports,
      }),
      buildMemoInstruction(sessionSigner.publicKey, `venpay:x402:${challenge.nonce}`)
    );

    tx.sign(sessionSigner);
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
        `Pollar session Devnet settlement failed: ${JSON.stringify(confirmation.value.err)}`,
        { rail: this.railId }
      );
    }

    return {
      signature,
      payerAddress: pollarAddress,
      amountLamports: challenge.amountLamports,
      explorerUrl: this.getExplorerUrl(signature),
      rail: this.railId,
    };
  }

  getExplorerUrl(signature: string): string {
    return buildSolanaExplorerTxUrl(signature, "devnet");
  }
}
