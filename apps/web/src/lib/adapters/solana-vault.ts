import {
  Connection,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import type {
  PaymentRailAdapter,
  PaymentSettlementResult,
  X402Challenge,
} from "@venpay/shared";
import {
  AdapterError,
  type AgentVaultAccount,
  type ProtocolConfigAccount,
  type SolanaTxSigner,
  type ToolRegistryAccount,
  type VaultStatusSnapshot,
} from "./types";

export const DEFAULT_VENPAY_PROGRAM_ID = "HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9";
export const DEFAULT_SOLANA_DEVNET_RPC_URL = "https://api.devnet.solana.com";
export const MEMO_PROGRAM_ID = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");

const MAX_SLUG_LEN = 32;
const MAX_NONCE_LEN = 64;
const SLUG_REGEX = /^[a-z0-9_-]{1,32}$/;
const NONCE_REGEX = /^[A-Za-z0-9_-]{1,64}$/;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

// Anchor instruction discriminators = sha256("global:<snake_case>")[0..8]
export const ANCHOR_IX_DISCRIMINATORS = {
  create_vault: Uint8Array.from([29, 237, 247, 208, 193, 82, 54, 135]),
  update_vault: Uint8Array.from([67, 229, 185, 188, 226, 11, 210, 60]),
  deposit_vault: Uint8Array.from([126, 224, 21, 255, 228, 53, 117, 33]),
  withdraw_vault: Uint8Array.from([135, 7, 237, 120, 149, 94, 95, 7]),
  settle_call: Uint8Array.from([58, 230, 6, 58, 104, 245, 154, 227]),
} as const;

// Anchor account discriminators = sha256("account:<StructName>")[0..8]
export const ANCHOR_ACCOUNT_DISCRIMINATORS = {
  ProtocolConfig: Uint8Array.from([207, 91, 250, 28, 152, 179, 215, 209]),
  ToolRegistry: Uint8Array.from([1, 100, 239, 216, 70, 47, 204, 178]),
  AgentVault: Uint8Array.from([232, 220, 237, 164, 157, 9, 215, 194]),
} as const;

// ============================================================================
// Pure Browser-Safe Binary & Base64 Utilities (zero node:crypto / bare Buffer)
// ============================================================================

export function encodeUtf8(value: string): Uint8Array {
  return textEncoder.encode(value);
}

export function decodeUtf8(bytes: Uint8Array): string {
  return textDecoder.decode(bytes);
}

export function concatBytes(...chunks: ReadonlyArray<Uint8Array>): Uint8Array {
  const totalLength = chunks.reduce((acc, chunk) => acc + chunk.length, 0);
  const out = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

export function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i]!.toString(16).padStart(2, "0");
  }
  return out;
}

export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof globalThis.btoa === "function") {
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const slice = bytes.subarray(i, i + chunkSize);
      binary += String.fromCharCode(...slice);
    }
    return globalThis.btoa(binary);
  }
  // Fallback for older Node runtimes without global btoa
  const nodeBuffer = (globalThis as { Buffer?: { from(data: Uint8Array): { toString(enc: string): string } } }).Buffer;
  if (nodeBuffer) {
    return nodeBuffer.from(bytes).toString("base64");
  }
  throw new Error("Base64 encoding unavailable in current runtime.");
}

export function base64ToBytes(base64: string): Uint8Array {
  if (typeof globalThis.atob === "function") {
    const binary = globalThis.atob(base64);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  }
  const nodeBuffer = (globalThis as { Buffer?: { from(data: string, enc: string): Uint8Array } }).Buffer;
  if (nodeBuffer) {
    return Uint8Array.from(nodeBuffer.from(base64, "base64"));
  }
  throw new Error("Base64 decoding unavailable in current runtime.");
}

export function writeU32LE(value: number): Uint8Array {
  if (!Number.isInteger(value) || value < 0 || value > 0xffffffff) {
    throw new AdapterError("INVALID_AMOUNT", `Invalid u32 value: ${value}`);
  }
  const out = new Uint8Array(4);
  new DataView(out.buffer).setUint32(0, value, true);
  return out;
}

export function writeU64LE(value: number | bigint): Uint8Array {
  const big = typeof value === "bigint" ? value : BigInt(Math.trunc(value));
  if (big < 0n || big > 0xffffffffffffffffn) {
    throw new AdapterError("INVALID_AMOUNT", `Invalid u64 value: ${value.toString()}`);
  }
  if (typeof value === "number" && !Number.isInteger(value)) {
    throw new AdapterError("INVALID_AMOUNT", `u64 value must be an integer: ${value}`);
  }
  const out = new Uint8Array(8);
  new DataView(out.buffer).setBigUint64(0, big, true);
  return out;
}

export function readU16LE(bytes: Uint8Array, offset: number): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return view.getUint16(offset, true);
}

export function readU32LE(bytes: Uint8Array, offset: number): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return view.getUint32(offset, true);
}

export function readU64LE(bytes: Uint8Array, offset: number, fieldName = "u64"): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const big = view.getBigUint64(offset, true);
  if (big > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new AdapterError(
      "INVALID_ACCOUNT_DATA",
      `${fieldName} exceeds JavaScript safe integer range`
    );
  }
  return Number(big);
}

export function encodeBorshString(value: string): Uint8Array {
  const utf8 = encodeUtf8(value);
  return concatBytes(writeU32LE(utf8.length), utf8);
}

export function buildSolanaExplorerTxUrl(
  signature: string,
  cluster: "devnet" | "mainnet-beta" | "testnet" = "devnet"
): string {
  const suffix = cluster === "mainnet-beta" ? "" : `?cluster=${cluster}`;
  return `https://explorer.solana.com/tx/${signature}${suffix}`;
}

export function buildSolanaExplorerAddressUrl(
  address: string,
  cluster: "devnet" | "mainnet-beta" | "testnet" = "devnet"
): string {
  const suffix = cluster === "mainnet-beta" ? "" : `?cluster=${cluster}`;
  return `https://explorer.solana.com/address/${address}${suffix}`;
}

function toPublicKey(value: PublicKey | string): PublicKey {
  if (value instanceof PublicKey) return value;
  try {
    return new PublicKey(value);
  } catch (err) {
    throw new AdapterError("INVALID_ADDRESS", `Invalid Solana public key: ${value}`, {
      cause: err,
    });
  }
}

// ============================================================================
// Browser-Safe PDA Derivation
// ============================================================================

export function deriveConfigPda(programId: PublicKey | string): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [encodeUtf8("config")],
    toPublicKey(programId)
  );
}

export function deriveToolPda(
  programId: PublicKey | string,
  slug: string
): [PublicKey, number] {
  if (!SLUG_REGEX.test(slug)) {
    throw new AdapterError(
      "INVALID_ADDRESS",
      `Invalid tool slug "${slug}": must match ${SLUG_REGEX.source}`
    );
  }
  return PublicKey.findProgramAddressSync(
    [encodeUtf8("tool"), encodeUtf8(slug)],
    toPublicKey(programId)
  );
}

export function deriveVaultPda(
  programId: PublicKey | string,
  owner: PublicKey | string
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [encodeUtf8("vault"), toPublicKey(owner).toBytes()],
    toPublicKey(programId)
  );
}

// ============================================================================
// Anchor Account Decoders
// ============================================================================

function toUint8Array(data: Uint8Array | ArrayLike<number>): Uint8Array {
  return data instanceof Uint8Array ? data : Uint8Array.from(data);
}

export function decodeProtocolConfig(
  rawData: Uint8Array | ArrayLike<number>,
  address = ""
): ProtocolConfigAccount {
  const data = toUint8Array(rawData);
  if (data.length < 91) {
    throw new AdapterError(
      "INVALID_ACCOUNT_DATA",
      `ProtocolConfig buffer too short (${data.length} bytes, expected >= 91)`
    );
  }
  if (!bytesEqual(data.subarray(0, 8), ANCHOR_ACCOUNT_DISCRIMINATORS.ProtocolConfig)) {
    throw new AdapterError(
      "INVALID_ACCOUNT_DATA",
      "Invalid ProtocolConfig account discriminator"
    );
  }
  let offset = 8;
  const admin = new PublicKey(data.subarray(offset, offset + 32));
  offset += 32;
  const treasury = new PublicKey(data.subarray(offset, offset + 32));
  offset += 32;
  const feeBps = readU16LE(data, offset);
  offset += 2;
  const totalCalls = readU64LE(data, offset, "config.totalCalls");
  offset += 8;
  const totalVolumeLamports = readU64LE(data, offset, "config.totalVolumeLamports");
  offset += 8;
  const bump = data[offset]!;

  return {
    address,
    admin,
    treasury,
    feeBps,
    totalCalls,
    totalVolumeLamports,
    bump,
  };
}

export function decodeToolRegistry(
  rawData: Uint8Array | ArrayLike<number>,
  address = ""
): ToolRegistryAccount {
  const data = toUint8Array(rawData);
  if (data.length < 95) {
    throw new AdapterError(
      "INVALID_ACCOUNT_DATA",
      `ToolRegistry buffer too short (${data.length} bytes, expected >= 95)`
    );
  }
  if (!bytesEqual(data.subarray(0, 8), ANCHOR_ACCOUNT_DISCRIMINATORS.ToolRegistry)) {
    throw new AdapterError(
      "INVALID_ACCOUNT_DATA",
      "Invalid ToolRegistry account discriminator"
    );
  }
  let offset = 8;
  const slugLen = readU32LE(data, offset);
  offset += 4;
  if (slugLen === 0 || slugLen > MAX_SLUG_LEN || data.length < offset + slugLen + 83) {
    throw new AdapterError(
      "INVALID_ACCOUNT_DATA",
      `Invalid ToolRegistry slug length (${slugLen})`
    );
  }
  const slug = decodeUtf8(data.subarray(offset, offset + slugLen));
  offset += slugLen;
  const provider = new PublicKey(data.subarray(offset, offset + 32));
  offset += 32;
  const priceLamports = readU64LE(data, offset, "tool.priceLamports");
  offset += 8;
  const schemaHashHex = bytesToHex(data.subarray(offset, offset + 32));
  offset += 32;
  const verified = data[offset]! !== 0;
  offset += 1;
  const active = data[offset]! !== 0;
  offset += 1;
  const totalCalls = readU64LE(data, offset, "tool.totalCalls");
  offset += 8;
  const bump = data[offset]!;

  return {
    address,
    slug,
    provider,
    priceLamports,
    schemaHashHex,
    verified,
    active,
    totalCalls,
    bump,
  };
}

export function decodeAgentVault(
  rawData: Uint8Array | ArrayLike<number>,
  address = ""
): AgentVaultAccount {
  const data = toUint8Array(rawData);
  if (data.length < 106) {
    throw new AdapterError(
      "INVALID_ACCOUNT_DATA",
      `AgentVault buffer too short (${data.length} bytes, expected >= 106)`
    );
  }
  if (!bytesEqual(data.subarray(0, 8), ANCHOR_ACCOUNT_DISCRIMINATORS.AgentVault)) {
    throw new AdapterError(
      "INVALID_ACCOUNT_DATA",
      "Invalid AgentVault account discriminator"
    );
  }
  let offset = 8;
  const owner = new PublicKey(data.subarray(offset, offset + 32));
  offset += 32;
  const delegate = new PublicKey(data.subarray(offset, offset + 32));
  offset += 32;
  const balanceLamports = readU64LE(data, offset, "vault.balanceLamports");
  offset += 8;
  const maxPerCall = readU64LE(data, offset, "vault.maxPerCall");
  offset += 8;
  const totalSpent = readU64LE(data, offset, "vault.totalSpent");
  offset += 8;
  const callCount = readU64LE(data, offset, "vault.callCount");
  offset += 8;
  const active = data[offset]! !== 0;
  offset += 1;
  const bump = data[offset]!;

  return {
    address,
    owner,
    delegate,
    balanceLamports,
    maxPerCall,
    totalSpent,
    callCount,
    active,
    bump,
  };
}

// ============================================================================
// Anchor Instruction Builders (Exact IDL Account Mutability & Ordering)
// ============================================================================

export function buildCreateVaultInstruction(input: {
  programId: PublicKey | string;
  owner: PublicKey | string;
  delegate: PublicKey | string;
  maxPerCallLamports: number;
}): TransactionInstruction {
  if (!Number.isSafeInteger(input.maxPerCallLamports) || input.maxPerCallLamports <= 0) {
    throw new AdapterError("INVALID_AMOUNT", "maxPerCallLamports must be a positive integer.");
  }
  const programId = toPublicKey(input.programId);
  const owner = toPublicKey(input.owner);
  const delegate = toPublicKey(input.delegate);
  const [vaultPda] = deriveVaultPda(programId, owner);

  const data = concatBytes(
    ANCHOR_IX_DISCRIMINATORS.create_vault,
    delegate.toBytes(),
    writeU64LE(input.maxPerCallLamports)
  );

  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: owner, isSigner: true, isWritable: true },
      { pubkey: vaultPda, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    // @solana/web3.js accepts Uint8Array at runtime; Buffer type cast satisfies older TS types safely
    data: data as Buffer,
  });
}

export function buildUpdateVaultInstruction(input: {
  programId: PublicKey | string;
  owner: PublicKey | string;
  delegate: PublicKey | string;
  maxPerCallLamports: number;
  active: boolean;
}): TransactionInstruction {
  if (!Number.isSafeInteger(input.maxPerCallLamports) || input.maxPerCallLamports <= 0) {
    throw new AdapterError("INVALID_AMOUNT", "maxPerCallLamports must be a positive integer.");
  }
  const programId = toPublicKey(input.programId);
  const owner = toPublicKey(input.owner);
  const delegate = toPublicKey(input.delegate);
  const [vaultPda] = deriveVaultPda(programId, owner);

  const data = concatBytes(
    ANCHOR_IX_DISCRIMINATORS.update_vault,
    delegate.toBytes(),
    writeU64LE(input.maxPerCallLamports),
    Uint8Array.of(input.active ? 1 : 0)
  );

  // CRITICAL: programs/venpay/src/lib.rs UpdateVault marks `owner` as Signer WITHOUT #[account(mut)].
  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: owner, isSigner: true, isWritable: false },
      { pubkey: vaultPda, isSigner: false, isWritable: true },
    ],
    data: data as Buffer,
  });
}

export function buildDepositVaultInstruction(input: {
  programId: PublicKey | string;
  depositor: PublicKey | string;
  vaultOwner: PublicKey | string;
  amountLamports: number;
}): TransactionInstruction {
  if (!Number.isSafeInteger(input.amountLamports) || input.amountLamports <= 0) {
    throw new AdapterError("INVALID_AMOUNT", "Deposit amountLamports must be a positive integer.");
  }
  const programId = toPublicKey(input.programId);
  const depositor = toPublicKey(input.depositor);
  const vaultOwner = toPublicKey(input.vaultOwner);
  const [vaultPda] = deriveVaultPda(programId, vaultOwner);

  const data = concatBytes(
    ANCHOR_IX_DISCRIMINATORS.deposit_vault,
    writeU64LE(input.amountLamports)
  );

  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: depositor, isSigner: true, isWritable: true },
      { pubkey: vaultPda, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: data as Buffer,
  });
}

export function buildWithdrawVaultInstruction(input: {
  programId: PublicKey | string;
  owner: PublicKey | string;
  amountLamports: number;
}): TransactionInstruction {
  if (!Number.isSafeInteger(input.amountLamports) || input.amountLamports <= 0) {
    throw new AdapterError("INVALID_AMOUNT", "Withdraw amountLamports must be a positive integer.");
  }
  const programId = toPublicKey(input.programId);
  const owner = toPublicKey(input.owner);
  const [vaultPda] = deriveVaultPda(programId, owner);

  const data = concatBytes(
    ANCHOR_IX_DISCRIMINATORS.withdraw_vault,
    writeU64LE(input.amountLamports)
  );

  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: owner, isSigner: true, isWritable: true },
      { pubkey: vaultPda, isSigner: false, isWritable: true },
    ],
    data: data as Buffer,
  });
}

export function buildSettleCallInstruction(input: {
  programId: PublicKey | string;
  authority: PublicKey | string;
  configPda: PublicKey | string;
  toolPda: PublicKey | string;
  vaultPda: PublicKey | string;
  provider: PublicKey | string;
  treasury: PublicKey | string;
  nonce: string;
}): TransactionInstruction {
  if (!NONCE_REGEX.test(input.nonce) || input.nonce.length > MAX_NONCE_LEN) {
    throw new AdapterError(
      "INVALID_ADDRESS",
      `Invalid x402 nonce "${input.nonce}": must be 1..64 ASCII alphanumeric, '_' or '-'`
    );
  }
  const programId = toPublicKey(input.programId);
  const data = concatBytes(
    ANCHOR_IX_DISCRIMINATORS.settle_call,
    encodeBorshString(input.nonce)
  );

  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: toPublicKey(input.authority), isSigner: true, isWritable: false },
      { pubkey: toPublicKey(input.configPda), isSigner: false, isWritable: true },
      { pubkey: toPublicKey(input.toolPda), isSigner: false, isWritable: true },
      { pubkey: toPublicKey(input.vaultPda), isSigner: false, isWritable: true },
      { pubkey: toPublicKey(input.provider), isSigner: false, isWritable: true },
      { pubkey: toPublicKey(input.treasury), isSigner: false, isWritable: true },
    ],
    data: data as Buffer,
  });
}

export function buildMemoInstruction(
  signer: PublicKey,
  memoText: string
): TransactionInstruction {
  return new TransactionInstruction({
    programId: MEMO_PROGRAM_ID,
    keys: [{ pubkey: signer, isSigner: true, isWritable: false }],
    data: encodeUtf8(memoText) as Buffer,
  });
}

// ============================================================================
// SolanaVaultAdapter
// ============================================================================

export interface SolanaVaultAdapterOptions {
  rpcUrl?: string;
  programId?: string;
  signer?: SolanaTxSigner;
  vaultOwner?: PublicKey | string;
  connection?: Connection;
}

export class SolanaVaultAdapter implements PaymentRailAdapter {
  readonly railId = "solana_vault" as const;
  readonly rpcUrl: string;
  readonly programId: PublicKey;
  readonly connection: Connection;

  private signer?: SolanaTxSigner;
  private vaultOwner?: PublicKey;

  constructor(options: SolanaVaultAdapterOptions = {}) {
    this.rpcUrl =
      options.rpcUrl?.trim() ||
      process.env.NEXT_PUBLIC_SOLANA_RPC_URL?.trim() ||
      DEFAULT_SOLANA_DEVNET_RPC_URL;
    const programIdStr =
      options.programId?.trim() ||
      process.env.NEXT_PUBLIC_VENPAY_PROGRAM_ID?.trim() ||
      DEFAULT_VENPAY_PROGRAM_ID;
    this.programId = toPublicKey(programIdStr);
    this.connection = options.connection ?? new Connection(this.rpcUrl, "confirmed");
    this.signer = options.signer;
    if (options.vaultOwner) {
      this.vaultOwner = toPublicKey(options.vaultOwner);
    } else if (options.signer) {
      this.vaultOwner = options.signer.publicKey;
    }
  }

  setSigner(signer: SolanaTxSigner | undefined, vaultOwner?: PublicKey | string): void {
    this.signer = signer;
    if (vaultOwner) {
      this.vaultOwner = toPublicKey(vaultOwner);
    } else if (signer && !this.vaultOwner) {
      this.vaultOwner = signer.publicKey;
    }
  }

  async connect(): Promise<{ address: string }> {
    if (!this.signer && !this.vaultOwner) {
      throw new AdapterError(
        "WALLET_NOT_CONNECTED",
        "Connect a Solana wallet or Devnet burner signer to interact with AgentVault.",
        { rail: this.railId }
      );
    }
    const addr = (this.vaultOwner ?? this.signer!.publicKey).toBase58();
    return { address: addr };
  }

  async getBalanceLamports(address: string): Promise<number> {
    const pubkey = toPublicKey(address);
    return this.connection.getBalance(pubkey, "confirmed");
  }

  async getProtocolConfig(): Promise<ProtocolConfigAccount | null> {
    const [configPda] = deriveConfigPda(this.programId);
    const info = await this.connection.getAccountInfo(configPda, "confirmed");
    if (!info) return null;
    return decodeProtocolConfig(info.data, configPda.toBase58());
  }

  async getToolRegistry(slug: string): Promise<ToolRegistryAccount | null> {
    const [toolPda] = deriveToolPda(this.programId, slug);
    const info = await this.connection.getAccountInfo(toolPda, "confirmed");
    if (!info) return null;
    return decodeToolRegistry(info.data, toolPda.toBase58());
  }

  async getVaultState(ownerAddress?: string): Promise<VaultStatusSnapshot> {
    const owner = ownerAddress
      ? toPublicKey(ownerAddress)
      : this.vaultOwner ?? this.signer?.publicKey;
    if (!owner) {
      throw new AdapterError(
        "WALLET_NOT_CONNECTED",
        "Vault owner public key is required to read AgentVault state.",
        { rail: this.railId }
      );
    }

    const [vaultPda] = deriveVaultPda(this.programId, owner);
    const [ownerLamports, vaultInfo] = await Promise.all([
      this.connection.getBalance(owner, "confirmed"),
      this.connection.getAccountInfo(vaultPda, "confirmed"),
    ]);

    return {
      programId: this.programId.toBase58(),
      vaultOwner: owner.toBase58(),
      vaultPda: vaultPda.toBase58(),
      initialized: vaultInfo !== null,
      ownerSolBalanceLamports: ownerLamports,
      vault: vaultInfo ? decodeAgentVault(vaultInfo.data, vaultPda.toBase58()) : null,
    };
  }

  private requireSigner(): SolanaTxSigner {
    if (!this.signer) {
      throw new AdapterError(
        "WALLET_NOT_CONNECTED",
        "No Solana signer connected for AgentVault transaction.",
        { rail: this.railId }
      );
    }
    return this.signer;
  }

  private async signAndConfirm(
    instructions: TransactionInstruction[],
    feePayer: PublicKey
  ): Promise<string> {
    const signer = this.requireSigner();
    const { blockhash, lastValidBlockHeight } =
      await this.connection.getLatestBlockhash("confirmed");
    const tx = new Transaction({
      feePayer,
      recentBlockhash: blockhash,
    }).add(...instructions);

    const signed = await signer.signTransaction(tx);
    const raw = signed.serialize();
    const signature = await this.connection.sendRawTransaction(raw, {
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
        `Solana transaction ${signature} failed: ${JSON.stringify(confirmation.value.err)}`,
        { rail: this.railId }
      );
    }
    return signature;
  }

  async createVault(input: {
    delegate: PublicKey | string;
    maxPerCallLamports: number;
  }): Promise<{ signature: string; vaultPda: string; explorerUrl: string }> {
    const signer = this.requireSigner();
    const ix = buildCreateVaultInstruction({
      programId: this.programId,
      owner: signer.publicKey,
      delegate: input.delegate,
      maxPerCallLamports: input.maxPerCallLamports,
    });
    const signature = await this.signAndConfirm([ix], signer.publicKey);
    const [vaultPda] = deriveVaultPda(this.programId, signer.publicKey);
    return {
      signature,
      vaultPda: vaultPda.toBase58(),
      explorerUrl: this.getExplorerUrl(signature),
    };
  }

  async updateVault(input: {
    delegate: PublicKey | string;
    maxPerCallLamports: number;
    active: boolean;
  }): Promise<{ signature: string; explorerUrl: string }> {
    const signer = this.requireSigner();
    const ix = buildUpdateVaultInstruction({
      programId: this.programId,
      owner: signer.publicKey,
      delegate: input.delegate,
      maxPerCallLamports: input.maxPerCallLamports,
      active: input.active,
    });
    const signature = await this.signAndConfirm([ix], signer.publicKey);
    return {
      signature,
      explorerUrl: this.getExplorerUrl(signature),
    };
  }

  async depositVault(input: {
    amountLamports: number;
    vaultOwner?: PublicKey | string;
  }): Promise<{ signature: string; explorerUrl: string }> {
    const signer = this.requireSigner();
    const owner = input.vaultOwner
      ? toPublicKey(input.vaultOwner)
      : this.vaultOwner ?? signer.publicKey;
    const ix = buildDepositVaultInstruction({
      programId: this.programId,
      depositor: signer.publicKey,
      vaultOwner: owner,
      amountLamports: input.amountLamports,
    });
    const signature = await this.signAndConfirm([ix], signer.publicKey);
    return {
      signature,
      explorerUrl: this.getExplorerUrl(signature),
    };
  }

  async withdrawVault(input: {
    amountLamports: number;
  }): Promise<{ signature: string; explorerUrl: string }> {
    const signer = this.requireSigner();
    const ix = buildWithdrawVaultInstruction({
      programId: this.programId,
      owner: signer.publicKey,
      amountLamports: input.amountLamports,
    });
    const signature = await this.signAndConfirm([ix], signer.publicKey);
    return {
      signature,
      explorerUrl: this.getExplorerUrl(signature),
    };
  }

  async settlePayment(challenge: X402Challenge): Promise<PaymentSettlementResult> {
    const signer = this.requireSigner();
    const programId = toPublicKey(challenge.programId || this.programId);
    const owner = this.vaultOwner ?? signer.publicKey;
    const [configPda] = deriveConfigPda(programId);
    const [toolPda] = deriveToolPda(programId, challenge.toolSlug);
    const [vaultPda] = deriveVaultPda(programId, owner);

    const [configInfo, toolInfo, vaultInfo] = await this.connection.getMultipleAccountsInfo(
      [configPda, toolPda, vaultPda],
      "confirmed"
    );

    if (!configInfo) {
      throw new AdapterError(
        "CONFIG_NOT_FOUND",
        `ProtocolConfig PDA (${configPda.toBase58()}) not found on Devnet.`,
        { rail: this.railId }
      );
    }
    if (!toolInfo) {
      throw new AdapterError(
        "TOOL_NOT_FOUND",
        `ToolRegistry PDA for "${challenge.toolSlug}" not found on Devnet.`,
        { rail: this.railId }
      );
    }
    if (!vaultInfo) {
      throw new AdapterError(
        "VAULT_NOT_FOUND",
        `AgentVault PDA for ${owner.toBase58()} is not initialized yet. Create and fund it in /vault.`,
        { rail: this.railId }
      );
    }

    const config = decodeProtocolConfig(configInfo.data, configPda.toBase58());
    const tool = decodeToolRegistry(toolInfo.data, toolPda.toBase58());
    const vault = decodeAgentVault(vaultInfo.data, vaultPda.toBase58());

    if (!vault.active) {
      throw new AdapterError("VAULT_INACTIVE", "AgentVault is currently paused.", {
        rail: this.railId,
      });
    }
    if (
      !signer.publicKey.equals(vault.owner) &&
      !signer.publicKey.equals(vault.delegate)
    ) {
      throw new AdapterError(
        "UNAUTHORIZED_SIGNER",
        "Connected signer is neither the AgentVault owner nor its active delegate.",
        { rail: this.railId }
      );
    }
    if (tool.priceLamports > vault.maxPerCall) {
      throw new AdapterError(
        "EXCEEDS_MAX_PER_CALL",
        `Tool price (${tool.priceLamports} lamports) exceeds AgentVault max_per_call (${vault.maxPerCall} lamports).`,
        { rail: this.railId }
      );
    }
    if (vault.balanceLamports < tool.priceLamports) {
      throw new AdapterError(
        "INSUFFICIENT_BALANCE",
        `AgentVault balance (${vault.balanceLamports} lamports) is insufficient for ${tool.priceLamports} lamports.`,
        { rail: this.railId }
      );
    }

    const ix = buildSettleCallInstruction({
      programId,
      authority: signer.publicKey,
      configPda,
      toolPda,
      vaultPda,
      provider: tool.provider,
      treasury: config.treasury,
      nonce: challenge.nonce,
    });

    const signature = await this.signAndConfirm([ix], signer.publicKey);
    return {
      signature,
      payerAddress: owner.toBase58(),
      amountLamports: tool.priceLamports,
      explorerUrl: this.getExplorerUrl(signature),
      rail: this.railId,
    };
  }

  getExplorerUrl(signature: string): string {
    return buildSolanaExplorerTxUrl(signature, "devnet");
  }
}
