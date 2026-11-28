import { DEFAULT_SOLANA_DEVNET_RPC } from "@venpay/shared";
import { createDefaultToolProviderRegistry, type ToolProviderRegistry } from "../providers/registry";
import { getVenPayRepositories, type VenPayRepositories } from "../repositories";
import { X402GatewayPipeline } from "./pipeline";
import { SolanaDevnetTxVerifier } from "./solana-verifier";

export interface VenPayGatewayRuntime {
  programId: string;
  rpcUrl: string;
  providerAddress?: string;
  treasuryAddress?: string;
  registry: ToolProviderRegistry;
  repositories: VenPayRepositories;
  pipeline: X402GatewayPipeline;
}

const FALLBACK_DEVNET_PROGRAM_ID = "HV5EKi8RzBSQjHyoLq1FEVGoAN3xUK76xA9kF8gvXqH9";

let runtimeSingleton: VenPayGatewayRuntime | null = null;

export function getVenPayGatewayRuntime(): VenPayGatewayRuntime {
  if (runtimeSingleton) return runtimeSingleton;

  const rpcUrl =
    process.env.NEXT_PUBLIC_SOLANA_RPC_URL?.trim() || DEFAULT_SOLANA_DEVNET_RPC;
  const programId =
    process.env.NEXT_PUBLIC_VENPAY_PROGRAM_ID?.trim() || FALLBACK_DEVNET_PROGRAM_ID;
  const providerAddress =
    process.env.NEXT_PUBLIC_VENPAY_PROVIDER_PUBKEY?.trim() || undefined;
  const treasuryAddress =
    process.env.NEXT_PUBLIC_VENPAY_TREASURY_PUBKEY?.trim() || providerAddress;

  const registry = createDefaultToolProviderRegistry({
    firecrawl: {
      apiKey: process.env.FIRECRAWL_API_KEY?.trim(),
    },
    elevenlabs: {
      apiKey: process.env.ELEVENLABS_API_KEY?.trim(),
      defaultVoiceId: process.env.ELEVENLABS_VOICE_ID?.trim(),
    },
    solanaAudit: {
      devnetRpcUrl: rpcUrl,
    },
  });

  const repositories = getVenPayRepositories();
  const verifier = new SolanaDevnetTxVerifier(rpcUrl);
  const pipeline = new X402GatewayPipeline(
    {
      programId,
      providerAddress,
      treasuryAddress,
    },
    registry,
    repositories,
    verifier
  );

  runtimeSingleton = {
    programId,
    rpcUrl,
    providerAddress,
    treasuryAddress,
    registry,
    repositories,
    pipeline,
  };
  return runtimeSingleton;
}
