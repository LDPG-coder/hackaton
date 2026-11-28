import { createHash } from "node:crypto";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  Transaction,
  TransactionInstruction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";

export const MAX_SLUG_LEN = 32;
export const MAX_NONCE_LEN = 64;

const SETTLE_CALL_DISCRIMINATOR = createHash("sha256")
  .update("global:settle_call")
  .digest()
  .subarray(0, 8);

const SLUG_REGEX = /^[a-z0-9_-]{1,32}$/;
const NONCE_REGEX = /^[A-Za-z0-9_-]{1,64}$/;

export interface ProtocolConfigAccount {
  address: string;
  admin: PublicKey;
  treasury: PublicKey;
  feeBps: number;
  totalCalls: number;
  totalVolumeLamports: number;
  bump: number;
}

export interface ToolRegistryAccount {
  address: string;
  slug: string;
  provider: PublicKey;
  priceLamports: number;
  schemaHashHex: string;
  verified: boolean;
  active: boolean;
  totalCalls: number;
  bump: number;
}

export interface AgentVaultAccount {
  address: string;
  owner: PublicKey;
  delegate: PublicKey;
  balanceLamports: number;
  maxPerCall: number;
  totalSpent: number;
  callCount: number;
  active: boolean;
  bump: number;
}

export interface SettleCallParams {
  programId: string;
  toolSlug: string;
  nonce: string;
  vaultOwner: string;
  delegateKeypair: Keypair;
  expectedAmountLamports: number;
}

export interface SettleCallResult {
  signature: string;
  explorerUrl: string;
  vaultPda: string;
  toolPda: string;
  amountLamports: number;
}

export interface VaultStatusResult {
  configured: boolean;
  network: "solana-devnet";
  programId?: string;
  vaultOwner?: string;
  vaultPda?: string;
  delegatePublicKey?: string;
  delegateSolBalance?: number;
  vaultFoundOnChain: boolean;
  active?: boolean;
  balanceLamports?: number;
  balanceSol?: number;
  maxPerCallLamports?: number;
  maxPerCallSol?: number;
  totalSpentLamports?: number;
  callCount?: number;
  localMaxPerCallLamports: number;
  delegateMatchesVault?: boolean;
  note?: string;
}

export interface VaultSettler {
  getVaultStatus(
    programId: string | undefined,
    vaultOwner: string | undefined,
    delegatePubkey: string | undefined,
    localMaxPerCallLamports: number
  ): Promise<VaultStatusResult>;
  getToolOnChain(programId: string, slug: string): Promise<ToolRegistryAccount | null>;
  settleCall(params: SettleCallParams): Promise<SettleCallResult>;
}

export function deriveConfigPda(programId: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync([Buffer.from("config", "utf8")], programId);
}

export function deriveToolPda(programId: PublicKey, slug: string): [PublicKey, number] {
  if (!SLUG_REGEX.test(slug)) {
    throw new Error(`Invalid tool slug "${slug}": must be 1..32 lowercase ASCII, digits, '_' or '-'`);
  }
  return PublicKey.findProgramAddressSync(
    [Buffer.from("tool", "utf8"), Buffer.from(slug, "utf8")],
    programId
  );
}

export function deriveVaultPda(programId: PublicKey, owner: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync([Buffer.from("vault", "utf8"), owner.toBuffer()], programId);
}

export function encodeSettleCallData(nonce: string): Buffer {
  if (!NONCE_REGEX.test(nonce)) {
    throw new Error(`Invalid x402 nonce "${nonce}": must be 1..64 ASCII alphanumeric, '_' or '-'`);
  }
  const nonceBytes = Buffer.from(nonce, "utf8");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32LE(nonceBytes.length, 0);
  return Buffer.concat([SETTLE_CALL_DISCRIMINATOR, lenBuf, nonceBytes]);
}

function readU64AsSafeNumber(buf: Buffer, offset: number, fieldName: string): number {
  const big = buf.readBigUInt64LE(offset);
  if (big > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error(`${fieldName} exceeds JS safe integer range`);
  }
  return Number(big);
}

export function decodeProtocolConfig(data: Buffer, address = ""): ProtocolConfigAccount {
  if (data.length < 91) {
    throw new Error(`ProtocolConfig buffer too short (${data.length} bytes)`);
  }
  let offset = 8; // Skip Anchor account discriminator
  const admin = new PublicKey(data.subarray(offset, offset + 32));
  offset += 32;
  const treasury = new PublicKey(data.subarray(offset, offset + 32));
  offset += 32;
  const feeBps = data.readUInt16LE(offset);
  offset += 2;
  const totalCalls = readU64AsSafeNumber(data, offset, "config.total_calls");
  offset += 8;
  const totalVolumeLamports = readU64AsSafeNumber(data, offset, "config.total_volume_lamports");
  offset += 8;
  const bump = data.readUInt8(offset);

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

export function decodeToolRegistry(data: Buffer, address = ""): ToolRegistryAccount {
  if (data.length < 95) {
    throw new Error(`ToolRegistry buffer too short (${data.length} bytes)`);
  }
  let offset = 8;
  const slugLen = data.readUInt32LE(offset);
  offset += 4;
  if (slugLen === 0 || slugLen > MAX_SLUG_LEN || data.length < offset + slugLen + 83) {
    throw new Error(`Invalid ToolRegistry slug length (${slugLen})`);
  }
  const slug = data.subarray(offset, offset + slugLen).toString("utf8");
  offset += slugLen;
  const provider = new PublicKey(data.subarray(offset, offset + 32));
  offset += 32;
  const priceLamports = readU64AsSafeNumber(data, offset, "tool.price_lamports");
  offset += 8;
  const schemaHashHex = data.subarray(offset, offset + 32).toString("hex");
  offset += 32;
  const verified = data.readUInt8(offset) !== 0;
  offset += 1;
  const active = data.readUInt8(offset) !== 0;
  offset += 1;
  const totalCalls = readU64AsSafeNumber(data, offset, "tool.total_calls");
  offset += 8;
  const bump = data.readUInt8(offset);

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

export function decodeAgentVault(data: Buffer, address = ""): AgentVaultAccount {
  if (data.length < 106) {
    throw new Error(`AgentVault buffer too short (${data.length} bytes)`);
  }
  let offset = 8;
  const owner = new PublicKey(data.subarray(offset, offset + 32));
  offset += 32;
  const delegate = new PublicKey(data.subarray(offset, offset + 32));
  offset += 32;
  const balanceLamports = readU64AsSafeNumber(data, offset, "vault.balance_lamports");
  offset += 8;
  const maxPerCall = readU64AsSafeNumber(data, offset, "vault.max_per_call");
  offset += 8;
  const totalSpent = readU64AsSafeNumber(data, offset, "vault.total_spent");
  offset += 8;
  const callCount = readU64AsSafeNumber(data, offset, "vault.call_count");
  offset += 8;
  const active = data.readUInt8(offset) !== 0;
  offset += 1;
  const bump = data.readUInt8(offset);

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

export function buildSettleCallInstruction(input: {
  programId: PublicKey;
  authority: PublicKey;
  configPda: PublicKey;
  toolPda: PublicKey;
  vaultPda: PublicKey;
  provider: PublicKey;
  treasury: PublicKey;
  nonce: string;
}): TransactionInstruction {
  return new TransactionInstruction({
    programId: input.programId,
    keys: [
      { pubkey: input.authority, isSigner: true, isWritable: false },
      { pubkey: input.configPda, isSigner: false, isWritable: true },
      { pubkey: input.toolPda, isSigner: false, isWritable: true },
      { pubkey: input.vaultPda, isSigner: false, isWritable: true },
      { pubkey: input.provider, isSigner: false, isWritable: true },
      { pubkey: input.treasury, isSigner: false, isWritable: true },
    ],
    data: encodeSettleCallData(input.nonce),
  });
}

export function formatSolanaTxExplorerUrl(signature: string): string {
  return `https://explorer.solana.com/tx/${signature}?cluster=devnet`;
}

export class SolanaVaultClient implements VaultSettler {
  private readonly connection: Connection;

  constructor(rpcUrlOrConnection: string | Connection) {
    this.connection =
      typeof rpcUrlOrConnection === "string"
        ? new Connection(rpcUrlOrConnection, "confirmed")
        : rpcUrlOrConnection;
  }

  async getToolOnChain(programIdStr: string, slug: string): Promise<ToolRegistryAccount | null> {
    const programId = new PublicKey(programIdStr);
    const [toolPda] = deriveToolPda(programId, slug);
    const info = await this.connection.getAccountInfo(toolPda, "confirmed");
    if (!info) return null;
    return decodeToolRegistry(Buffer.from(info.data), toolPda.toBase58());
  }

  async getVaultStatus(
    programIdStr: string | undefined,
    vaultOwnerStr: string | undefined,
    delegatePubkey: string | undefined,
    localMaxPerCallLamports: number
  ): Promise<VaultStatusResult> {
    if (!programIdStr || !vaultOwnerStr) {
      return {
        configured: false,
        network: "solana-devnet",
        programId: programIdStr,
        vaultOwner: vaultOwnerStr,
        delegatePublicKey: delegatePubkey,
        vaultFoundOnChain: false,
        localMaxPerCallLamports,
        note: "Set VENPAY_PROGRAM_ID and VENPAY_VAULT_OWNER to inspect on-chain AgentVault state.",
      };
    }

    const programId = new PublicKey(programIdStr);
    const ownerPubkey = new PublicKey(vaultOwnerStr);
    const [vaultPda] = deriveVaultPda(programId, ownerPubkey);

    const [vaultInfo, delegateLamports] = await Promise.all([
      this.connection.getAccountInfo(vaultPda, "confirmed"),
      delegatePubkey
        ? this.connection.getBalance(new PublicKey(delegatePubkey), "confirmed")
        : Promise.resolve(undefined),
    ]);

    if (!vaultInfo) {
      return {
        configured: true,
        network: "solana-devnet",
        programId: programIdStr,
        vaultOwner: vaultOwnerStr,
        vaultPda: vaultPda.toBase58(),
        delegatePublicKey: delegatePubkey,
        delegateSolBalance:
          delegateLamports !== undefined ? delegateLamports / LAMPORTS_PER_SOL : undefined,
        vaultFoundOnChain: false,
        localMaxPerCallLamports,
        note: "AgentVault PDA is not initialized on Solana Devnet yet. Create and fund it in /vault.",
      };
    }

    const vault = decodeAgentVault(Buffer.from(vaultInfo.data), vaultPda.toBase58());
    return {
      configured: true,
      network: "solana-devnet",
      programId: programIdStr,
      vaultOwner: vaultOwnerStr,
      vaultPda: vaultPda.toBase58(),
      delegatePublicKey: delegatePubkey,
      delegateSolBalance:
        delegateLamports !== undefined ? delegateLamports / LAMPORTS_PER_SOL : undefined,
      vaultFoundOnChain: true,
      active: vault.active,
      balanceLamports: vault.balanceLamports,
      balanceSol: vault.balanceLamports / LAMPORTS_PER_SOL,
      maxPerCallLamports: vault.maxPerCall,
      maxPerCallSol: vault.maxPerCall / LAMPORTS_PER_SOL,
      totalSpentLamports: vault.totalSpent,
      callCount: vault.callCount,
      localMaxPerCallLamports,
      delegateMatchesVault: delegatePubkey
        ? vault.delegate.toBase58() === delegatePubkey || vault.owner.toBase58() === delegatePubkey
        : undefined,
    };
  }

  async settleCall(params: SettleCallParams): Promise<SettleCallResult> {
    const programId = new PublicKey(params.programId);
    const vaultOwner = new PublicKey(params.vaultOwner);
    const authority = params.delegateKeypair.publicKey;

    const [configPda] = deriveConfigPda(programId);
    const [toolPda] = deriveToolPda(programId, params.toolSlug);
    const [vaultPda] = deriveVaultPda(programId, vaultOwner);

    const [configInfo, toolInfo, vaultInfo] = await this.connection.getMultipleAccountsInfo(
      [configPda, toolPda, vaultPda],
      "confirmed"
    );

    if (!configInfo) {
      throw new Error(`ProtocolConfig PDA (${configPda.toBase58()}) not found on Solana Devnet`);
    }
    if (!toolInfo) {
      throw new Error(`ToolRegistry PDA for "${params.toolSlug}" (${toolPda.toBase58()}) not found`);
    }
    if (!vaultInfo) {
      throw new Error(`AgentVault PDA for owner ${params.vaultOwner} (${vaultPda.toBase58()}) not found`);
    }

    const config = decodeProtocolConfig(Buffer.from(configInfo.data), configPda.toBase58());
    const tool = decodeToolRegistry(Buffer.from(toolInfo.data), toolPda.toBase58());
    const vault = decodeAgentVault(Buffer.from(vaultInfo.data), vaultPda.toBase58());

    if (!vault.active) {
      throw new Error("AgentVault is paused on-chain (active = false). Resume it in /vault.");
    }
    if (!tool.active || !tool.verified) {
      throw new Error(`Tool "${params.toolSlug}" is not active and verified on-chain.`);
    }
    if (
      !authority.equals(vault.delegate) &&
      !authority.equals(vault.owner)
    ) {
      throw new Error(
        `Configured delegate keypair (${authority.toBase58()}) does not match AgentVault delegate (${vault.delegate.toBase58()}).`
      );
    }
    if (tool.priceLamports !== params.expectedAmountLamports) {
      throw new Error(
        `Gateway x402 challenge amount (${params.expectedAmountLamports}) mismatches on-chain ToolRegistry price (${tool.priceLamports}).`
      );
    }
    if (tool.priceLamports > vault.maxPerCall) {
      throw new Error(
        `Tool price (${tool.priceLamports} lamports) exceeds AgentVault max_per_call (${vault.maxPerCall} lamports).`
      );
    }
    if (vault.balanceLamports < tool.priceLamports) {
      throw new Error(
        `AgentVault balance (${vault.balanceLamports} lamports) is insufficient for ${tool.priceLamports} lamports.`
      );
    }

    const instruction = buildSettleCallInstruction({
      programId,
      authority,
      configPda,
      toolPda,
      vaultPda,
      provider: tool.provider,
      treasury: config.treasury,
      nonce: params.nonce,
    });

    const tx = new Transaction().add(instruction);
    const signature = await sendAndConfirmTransaction(
      this.connection,
      tx,
      [params.delegateKeypair],
      { commitment: "confirmed", maxRetries: 3 }
    );

    return {
      signature,
      explorerUrl: formatSolanaTxExplorerUrl(signature),
      vaultPda: vaultPda.toBase58(),
      toolPda: toolPda.toBase58(),
      amountLamports: tool.priceLamports,
    };
  }
}
