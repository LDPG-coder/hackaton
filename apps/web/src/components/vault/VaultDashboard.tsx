"use client";

import { Keypair, PublicKey, Transaction } from "@solana/web3.js";
import { LAMPORTS_PER_SOL } from "@venpay/shared";
import * as React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircleIcon,
  CopyIcon,
  ExternalLinkIcon,
  LockIcon,
  RefreshIcon,
  ShieldCheckIcon,
  ZapIcon,
} from "@/components/marketplace/ui/icons";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Separator,
} from "@/components/marketplace/ui/primitives";
import {
  SafePollarWalletButton,
  useSafePollar,
  useVenPayPollarConfig,
} from "@/components/pollar/VenPayPollarProvider";
import {
  AdapterError,
  DEFAULT_SOLANA_DEVNET_RPC_URL,
  DEFAULT_VENPAY_PROGRAM_ID,
  DevnetBurnerAdapter,
  PollarWalletAdapter,
  SandboxFundingError,
  SolanaVaultAdapter,
  buildSolanaExplorerAddressUrl,
  buildSolanaExplorerTxUrl,
  type SolanaTxSigner,
  type VaultStatusSnapshot,
} from "@/lib/adapters";

type OwnerWalletMode = "browser_wallet" | "pollar" | "devnet_burner";
type HarnessConfigTab = "antigravity" | "opencode" | "claude-cursor";
type OpenCodeSchemaMode = "v1_local" | "v2_servers" | "remote_mcp";

interface BrowserSolanaProvider {
  publicKey?: { toBase58(): string; toBytes(): Uint8Array };
  isConnected?: boolean;
  connect(): Promise<{ publicKey: { toBase58(): string } }>;
  disconnect?: () => Promise<void>;
  signTransaction(tx: Transaction): Promise<Transaction>;
}

interface GeneratedDelegateState {
  publicKey: string;
  secretKeyJson: string;
  filename: string;
}

const INPUT_CLASS =
  "min-h-[44px] w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400";

function getInjectedSolanaProvider(): BrowserSolanaProvider | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    phantom?: { solana?: BrowserSolanaProvider };
    solana?: BrowserSolanaProvider;
    solflare?: BrowserSolanaProvider;
  };
  return win.phantom?.solana ?? win.solana ?? win.solflare ?? null;
}

function truncateAddress(address: string): string {
  if (address.length <= 16) return address;
  return `${address.slice(0, 6)}...${address.slice(-6)}`;
}

function formatSol(lamports: number): string {
  return (lamports / LAMPORTS_PER_SOL).toFixed(4);
}

function parseSolToLamports(solText: string): number {
  const num = Number(solText.trim());
  if (!Number.isFinite(num) || num <= 0) {
    throw new AdapterError("INVALID_AMOUNT", "Enter a positive SOL amount.");
  }
  const lamports = Math.round(num * LAMPORTS_PER_SOL);
  if (!Number.isSafeInteger(lamports) || lamports <= 0) {
    throw new AdapterError("INVALID_AMOUNT", "SOL amount converts to invalid lamports.");
  }
  return lamports;
}

export function VaultDashboard() {
  const programId =
    process.env.NEXT_PUBLIC_VENPAY_PROGRAM_ID?.trim() || DEFAULT_VENPAY_PROGRAM_ID;
  const rpcUrl =
    process.env.NEXT_PUBLIC_SOLANA_RPC_URL?.trim() || DEFAULT_SOLANA_DEVNET_RPC_URL;

  const [walletMode, setWalletMode] = useState<OwnerWalletMode>("devnet_burner");
  const [browserAddress, setBrowserAddress] = useState<string>("");
  const [browserProviderDetected, setBrowserProviderDetected] = useState(false);

  const burnerAdapter = useMemo(() => new DevnetBurnerAdapter({ rpcUrl, programId }), [rpcUrl, programId]);
  const [burnerAddress, setBurnerAddress] = useState<string>("");

  const pollarConfig = useVenPayPollarConfig();
  const pollar = useSafePollar();

  const [vaultSnapshot, setVaultSnapshot] = useState<VaultStatusSnapshot | null>(null);
  const [loadingVault, setLoadingVault] = useState(false);
  const [txBusy, setTxBusy] = useState(false);
  const [txNotice, setTxNotice] = useState<{
    message: string;
    explorerUrl?: string;
  } | null>(null);
  const [errorBanner, setErrorBanner] = useState<{
    message: string;
    faucetAddress?: string;
    faucetUrl?: string;
  } | null>(null);

  // Vault forms
  const [delegateInput, setDelegateInput] = useState("");
  const [maxPerCallSol, setMaxPerCallSol] = useState("0.01");
  const [depositSol, setDepositSol] = useState("0.02");
  const [withdrawSol, setWithdrawSol] = useState("0.005");

  // Scoped delegate generator
  const [generatedDelegate, setGeneratedDelegate] = useState<GeneratedDelegateState | null>(null);
  const explicitDelegateContextRef = useRef<{
    walletMode: OwnerWalletMode;
    ownerAddress: string;
  } | null>(null);
  const [copiedMsg, setCopiedMsg] = useState("");

  // Harness config tabs
  const [activeHarnessTab, setActiveHarnessTab] = useState<HarnessConfigTab>("antigravity");
  const [openCodeMode, setOpenCodeMode] = useState<OpenCodeSchemaMode>("v1_local");
  const [claudeOrCursor, setClaudeOrCursor] = useState<"claude" | "cursor">("claude");
  const [gatewayOrigin, setGatewayOrigin] = useState<string>(
    process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://127.0.0.1:3000"
  );

  useEffect(() => {
    setBrowserProviderDetected(getInjectedSolanaProvider() !== null);
    if (typeof window !== "undefined" && !process.env.NEXT_PUBLIC_APP_URL?.trim()) {
      setGatewayOrigin(window.location.origin);
    }
  }, []);

  useEffect(() => {
    void burnerAdapter.connect().then(({ address }) => setBurnerAddress(address));
  }, [burnerAdapter]);

  const pollarSolanaInfo = useMemo(() => {
    if (!pollar || !pollar.isAuthenticated) return null;
    const adapter = new PollarWalletAdapter({ client: pollar.getClient(), rpcUrl });
    return adapter.getWalletInfo();
  }, [pollar, rpcUrl]);

  const activeOwnerAddress = useMemo(() => {
    if (walletMode === "browser_wallet") return browserAddress;
    if (walletMode === "pollar") return pollarSolanaInfo?.address ?? "";
    return burnerAddress;
  }, [walletMode, browserAddress, pollarSolanaInfo, burnerAddress]);

  const resolveActiveSigner = useCallback(async (): Promise<SolanaTxSigner> => {
    if (walletMode === "devnet_burner") {
      return burnerAdapter.getSigner();
    }
    if (walletMode === "browser_wallet") {
      const provider = getInjectedSolanaProvider();
      if (!provider) {
        throw new AdapterError(
          "WALLET_NOT_CONNECTED",
          "No browser Solana wallet extension (Phantom/Solflare) detected."
        );
      }
      if (!provider.publicKey) {
        const res = await provider.connect();
        setBrowserAddress(res.publicKey.toBase58());
      }
      const pkStr = provider.publicKey?.toBase58() || browserAddress;
      if (!pkStr) {
        throw new AdapterError("WALLET_NOT_CONNECTED", "Connect your browser Solana wallet first.");
      }
      const pk = new PublicKey(pkStr);
      return {
        publicKey: pk,
        signTransaction: (tx: Transaction) => provider.signTransaction(tx),
      };
    }

    if (!pollar || !pollar.isAuthenticated) {
      throw new AdapterError("WALLET_NOT_CONNECTED", "Sign in with Pollar first.");
    }
    const adapter = new PollarWalletAdapter({ client: pollar.getClient(), rpcUrl });
    return adapter.getSigner();
  }, [walletMode, burnerAdapter, browserAddress, pollar, rpcUrl]);

  const refreshVaultState = useCallback(async () => {
    if (!activeOwnerAddress) {
      setVaultSnapshot(null);
      return;
    }
    setLoadingVault(true);
    try {
      const adapter = new SolanaVaultAdapter({ rpcUrl, programId });
      const snap = await adapter.getVaultState(activeOwnerAddress);
      setVaultSnapshot(snap);
      if (snap.vault) {
        setDelegateInput((prev) => prev || snap.vault!.delegate.toBase58());
        setMaxPerCallSol((snap.vault.maxPerCall / LAMPORTS_PER_SOL).toString());
      }
    } catch (err) {
      setErrorBanner({
        message: err instanceof Error ? err.message : "Failed to read AgentVault PDA.",
      });
    } finally {
      setLoadingVault(false);
    }
  }, [activeOwnerAddress, rpcUrl, programId]);

  useEffect(() => {
    const explicit = explicitDelegateContextRef.current;
    if (
      explicit &&
      explicit.ownerAddress !== "" &&
      explicit.walletMode === walletMode &&
      explicit.ownerAddress === activeOwnerAddress
    ) {
      return;
    }
    explicitDelegateContextRef.current = null;
    setDelegateInput("");
  }, [walletMode, activeOwnerAddress]);

  useEffect(() => {
    void refreshVaultState();
  }, [refreshVaultState]);

  const copyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedMsg(`Copied ${label} to clipboard`);
      setTimeout(() => setCopiedMsg(""), 2500);
    } catch {
      // Clipboard unavailable outside secure contexts
    }
  };

  const handleConnectBrowserWallet = async () => {
    setErrorBanner(null);
    const provider = getInjectedSolanaProvider();
    if (!provider) {
      setErrorBanner({
        message:
          "No Phantom or Solflare extension detected in this browser. Switch to Devnet Burner for instant zero-extension testing.",
      });
      return;
    }
    try {
      const res = await provider.connect();
      setBrowserAddress(res.publicKey.toBase58());
    } catch (err) {
      setErrorBanner({
        message: err instanceof Error ? err.message : "Browser wallet connection rejected.",
      });
    }
  };

  const handleAirdropBurner = async () => {
    setErrorBanner(null);
    setTxNotice(null);
    setTxBusy(true);
    try {
      const res = await burnerAdapter.requestAirdrop();
      setTxNotice({
        message: `Funded burner wallet (${formatSol(res.balanceLamports)} SOL).`,
        explorerUrl: res.signature ? buildSolanaExplorerTxUrl(res.signature, "devnet") : undefined,
      });
      await refreshVaultState();
    } catch (err) {
      if (err instanceof SandboxFundingError) {
        setErrorBanner({
          message: err.message,
          faucetAddress: err.address,
          faucetUrl: err.faucetUrl,
        });
      } else {
        setErrorBanner({
          message: err instanceof Error ? err.message : "Burner airdrop failed.",
        });
      }
    } finally {
      setTxBusy(false);
    }
  };

  const runVaultMutation = async (
    label: string,
    action: (adapter: SolanaVaultAdapter) => Promise<{ signature: string; explorerUrl: string }>
  ) => {
    setErrorBanner(null);
    setTxNotice(null);
    setTxBusy(true);
    try {
      const signer = await resolveActiveSigner();
      const adapter = new SolanaVaultAdapter({
        rpcUrl,
        programId,
        signer,
        vaultOwner: signer.publicKey,
      });
      const res = await action(adapter);
      setTxNotice({
        message: `${label} confirmed on Solana Devnet.`,
        explorerUrl: res.explorerUrl,
      });
      await refreshVaultState();
    } catch (err) {
      setErrorBanner({
        message: err instanceof Error ? err.message : `${label} failed.`,
      });
    } finally {
      setTxBusy(false);
    }
  };

  const handleCreateVault = (e: React.FormEvent) => {
    e.preventDefault();
    void runVaultMutation("Create AgentVault", async (adapter) => {
      const maxLamports = parseSolToLamports(maxPerCallSol);
      const delegate = delegateInput.trim() || (await adapter.connect()).address;
      return adapter.createVault({
        delegate,
        maxPerCallLamports: maxLamports,
      });
    });
  };

  const handleDepositVault = (e: React.FormEvent) => {
    e.preventDefault();
    void runVaultMutation("Deposit SOL", async (adapter) => {
      const lamports = parseSolToLamports(depositSol);
      return adapter.depositVault({ amountLamports: lamports });
    });
  };

  const handleWithdrawVault = (e: React.FormEvent) => {
    e.preventDefault();
    void runVaultMutation("Withdraw SOL", async (adapter) => {
      const lamports = parseSolToLamports(withdrawSol);
      if (vaultSnapshot?.vault && lamports > vaultSnapshot.vault.balanceLamports) {
        throw new AdapterError(
          "INSUFFICIENT_BALANCE",
          `Withdraw amount (${lamports} lamports) exceeds tracked vault balance (${vaultSnapshot.vault.balanceLamports} lamports).`
        );
      }
      return adapter.withdrawVault({ amountLamports: lamports });
    });
  };

  const handleUpdatePolicy = (activeValue: boolean) => {
    void runVaultMutation(activeValue ? "Update / Resume AgentVault" : "Pause AgentVault", async (adapter) => {
      const maxLamports = parseSolToLamports(maxPerCallSol);
      const delegate =
        delegateInput.trim() ||
        vaultSnapshot?.vault?.delegate.toBase58() ||
        (await adapter.connect()).address;
      return adapter.updateVault({
        delegate,
        maxPerCallLamports: maxLamports,
        active: activeValue,
      });
    });
  };

  const handleGenerateDelegate = () => {
    const kp = Keypair.generate();
    const pub = kp.publicKey.toBase58();
    const secretKeyJson = JSON.stringify(Array.from(kp.secretKey));
    const filename = `venpay-delegate-${pub.slice(0, 6)}.json`;
    setGeneratedDelegate({ publicKey: pub, secretKeyJson, filename });
    explicitDelegateContextRef.current = activeOwnerAddress
      ? { walletMode, ownerAddress: activeOwnerAddress }
      : null;
    setDelegateInput(pub);
  };

  const handleDownloadDelegate = () => {
    if (!generatedDelegate) return;
    const blob = new Blob([generatedDelegate.secretKeyJson], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = generatedDelegate.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const ownerPlaceholder = activeOwnerAddress || "<SOLANA_VAULT_OWNER_PUBKEY>";
  const delegateFilePlaceholder = generatedDelegate
    ? `./${generatedDelegate.filename}`
    : "<PATH_TO_SCOPED_DELEGATE_KEYPAIR_JSON>";

  const antigravitySnippet = useMemo(
    () =>
      JSON.stringify(
        {
          mcpServers: {
            "venpay-wallet": {
              command: "node",
              args: ["packages/mcp-plugin/dist/cli.js"],
              env: {
                VENPAY_GATEWAY_URL: gatewayOrigin,
                VENPAY_SOLANA_RPC_URL: rpcUrl,
                VENPAY_PROGRAM_ID: programId,
                VENPAY_VAULT_OWNER: ownerPlaceholder,
                VENPAY_DELEGATE_KEYPAIR_PATH: delegateFilePlaceholder,
                VENPAY_MAX_PER_CALL_LAMPORTS: "10000000",
                VENPAY_HARNESS: "antigravity",
              },
            },
          },
        },
        null,
        2
      ),
    [gatewayOrigin, rpcUrl, programId, ownerPlaceholder, delegateFilePlaceholder]
  );

  const openCodeSnippet = useMemo(() => {
    if (openCodeMode === "remote_mcp") {
      return JSON.stringify(
        {
          $schema: "https://opencode.ai/config.json",
          mcp: {
            "venpay-wallet": {
              type: "remote",
              url: `${gatewayOrigin.replace(/\/+$/, "")}/api/mcp`,
              enabled: true,
            },
          },
        },
        null,
        2
      );
    }

    const serverEntry = {
      type: "local",
      command: ["node", "packages/mcp-plugin/dist/cli.js"],
      enabled: true,
      timeout: 30000,
      environment: {
        VENPAY_GATEWAY_URL: gatewayOrigin,
        VENPAY_SOLANA_RPC_URL: rpcUrl,
        VENPAY_PROGRAM_ID: programId,
        VENPAY_VAULT_OWNER: ownerPlaceholder,
        VENPAY_DELEGATE_KEYPAIR_PATH: delegateFilePlaceholder,
        VENPAY_MAX_PER_CALL_LAMPORTS: "10000000",
        VENPAY_HARNESS: "opencode",
      },
    };

    if (openCodeMode === "v2_servers") {
      return JSON.stringify(
        {
          $schema: "https://opencode.ai/config.json",
          mcp: {
            servers: {
              "venpay-wallet": serverEntry,
            },
          },
        },
        null,
        2
      );
    }

    return JSON.stringify(
      {
        $schema: "https://opencode.ai/config.json",
        mcp: {
          "venpay-wallet": serverEntry,
        },
      },
      null,
      2
    );
  }, [openCodeMode, gatewayOrigin, rpcUrl, programId, ownerPlaceholder, delegateFilePlaceholder]);

  const claudeCursorSnippet = useMemo(
    () =>
      JSON.stringify(
        {
          mcpServers: {
            "venpay-wallet": {
              command: "node",
              args: ["packages/mcp-plugin/dist/cli.js"],
              env: {
                VENPAY_GATEWAY_URL: gatewayOrigin,
                VENPAY_SOLANA_RPC_URL: rpcUrl,
                VENPAY_PROGRAM_ID: programId,
                VENPAY_VAULT_OWNER: ownerPlaceholder,
                VENPAY_DELEGATE_KEYPAIR_PATH: delegateFilePlaceholder,
                VENPAY_MAX_PER_CALL_LAMPORTS: "10000000",
                VENPAY_HARNESS: claudeOrCursor,
              },
            },
          },
        },
        null,
        2
      ),
    [gatewayOrigin, rpcUrl, programId, ownerPlaceholder, delegateFilePlaceholder, claudeOrCursor]
  );

  const activeConfigSnippet =
    activeHarnessTab === "antigravity"
      ? antigravitySnippet
      : activeHarnessTab === "opencode"
        ? openCodeSnippet
        : claudeCursorSnippet;

  const vault = vaultSnapshot?.vault ?? null;

  const handlePolicyFormSubmit = (e: React.FormEvent) => {
    if (vault) {
      e.preventDefault();
      if (!txBusy) {
        handleUpdatePolicy(vault.active);
      }
      return;
    }
    if (txBusy || !activeOwnerAddress) {
      e.preventDefault();
      return;
    }
    handleCreateVault(e);
  };

  return (
    <div className="flex flex-col gap-6">
      <div aria-live="polite" className="sr-only">
        {copiedMsg}
      </div>

      {/* Header */}
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="emerald">Non-Custodial PDA</Badge>
          <Badge variant="violet">Program {truncateAddress(programId)}</Badge>
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl [text-wrap:balance]">
          AgentVault Dashboard &amp; Scoped Delegate Setup
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-zinc-400 sm:text-base [text-wrap:pretty]">
          Create and fund your on-chain Solana Devnet <code className="text-zinc-200">AgentVault</code>{" "}
          PDA, enforce per-call spending caps, generate an isolated local{" "}
          <code className="text-zinc-200">delegate</code> keypair, and copy ready-to-run MCP
          configs for Antigravity, OpenCode, Claude Code, and Cursor.
        </p>
      </section>

      {/* Owner Wallet Connection */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>1. Connect Vault Owner Wallet</CardTitle>
              <CardDescription>
                Choose a browser extension wallet, Pollar SIWS wallet, or Devnet Burner for
                zero-extension setup.
              </CardDescription>
            </div>
            <div role="tablist" aria-label="Vault owner wallet type" className="flex flex-wrap gap-2">
              <button
                type="button"
                role="tab"
                aria-selected={walletMode === "devnet_burner"}
                onClick={() => setWalletMode("devnet_burner")}
                className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 ${
                  walletMode === "devnet_burner"
                    ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300"
                    : "border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700 hover:text-white"
                }`}
              >
                Devnet Burner (Quick Test)
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={walletMode === "browser_wallet"}
                onClick={() => setWalletMode("browser_wallet")}
                className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 ${
                  walletMode === "browser_wallet"
                    ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300"
                    : "border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700 hover:text-white"
                }`}
              >
                Phantom / Solflare
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={walletMode === "pollar"}
                onClick={() => setWalletMode("pollar")}
                className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 ${
                  walletMode === "pollar"
                    ? "border-violet-500/60 bg-violet-500/15 text-violet-300"
                    : "border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700 hover:text-white"
                }`}
              >
                Pollar Wallet
              </button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          {walletMode === "devnet_burner" && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-4">
              <div className="flex flex-col gap-1">
                <span className="text-xs text-zinc-400">Burner Owner Address</span>
                <div className="flex flex-wrap items-center gap-2">
                  <code className="font-mono text-xs text-emerald-300">
                    {burnerAddress || "Generating..."}
                  </code>
                  {burnerAddress && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void copyText(burnerAddress, "owner address")}
                    >
                      <CopyIcon className="h-3.5 w-3.5" />
                      Copy
                    </Button>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={txBusy}
                  onClick={() => void handleAirdropBurner()}
                >
                  <ZapIcon className="h-3.5 w-3.5 text-emerald-400" />
                  Airdrop 0.05 SOL
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={loadingVault}
                  onClick={() => void refreshVaultState()}
                >
                  <RefreshIcon className="h-3.5 w-3.5" />
                  Refresh PDA
                </Button>
              </div>
            </div>
          )}

          {walletMode === "browser_wallet" && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-4">
              <div>
                <p className="text-xs text-zinc-400">
                  {browserProviderDetected
                    ? "Browser Solana Wallet Provider Detected"
                    : "No Phantom/Solflare extension found in window.solana"}
                </p>
                <p className="mt-1 font-mono text-xs text-emerald-300">
                  {browserAddress || "Not connected"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  onClick={() => void handleConnectBrowserWallet()}
                >
                  {browserAddress ? "Reconnect Wallet" : "Connect Browser Wallet"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void refreshVaultState()}
                >
                  <RefreshIcon className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}

          {walletMode === "pollar" && (
            <div className="flex flex-col gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-4">
              {!pollarConfig.configured ? (
                <Alert>
                  <p className="text-xs text-zinc-300">
                    <code className="text-white">NEXT_PUBLIC_POLLAR_API_KEY</code> is not set. Use
                    Devnet Burner or Phantom/Solflare to manage your AgentVault.
                  </p>
                </Alert>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge variant="violet">Pollar ({pollarConfig.env})</Badge>
                      {pollarSolanaInfo && (
                        <Badge variant={pollarSolanaInfo.custody === "external" ? "emerald" : "amber"}>
                          {pollarSolanaInfo.custody === "external"
                            ? "SIWS External Signer"
                            : "Embedded (Read-Only PDA)"}
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 font-mono text-xs text-zinc-200">
                      {pollarSolanaInfo?.address ?? "Sign in with Pollar to view your Solana wallet"}
                    </p>
                    {pollarSolanaInfo && pollarSolanaInfo.custody !== "external" && (
                      <p className="mt-1 text-xs text-amber-300">
                        Anchor vault transactions require an external SIWS wallet or Devnet Burner;
                        embedded Pollar wallets inspect PDA state read-only here.
                      </p>
                    )}
                  </div>
                  <SafePollarWalletButton />
                </div>
              )}
            </div>
          )}

          {txNotice && (
            <Alert className="border-emerald-500/40 bg-emerald-500/10 text-emerald-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-medium">
                  <CheckCircleIcon className="h-4 w-4 text-emerald-400" />
                  {txNotice.message}
                </span>
                {txNotice.explorerUrl && (
                  <a
                    href={txNotice.explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300 underline"
                  >
                    Solana Explorer <ExternalLinkIcon className="h-3 w-3" />
                  </a>
                )}
              </div>
            </Alert>
          )}

          {errorBanner && (
            <Alert variant="destructive">
              <div className="flex flex-col gap-2">
                <p>{errorBanner.message}</p>
                {errorBanner.faucetAddress && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <code className="rounded bg-zinc-950 px-2 py-1">{errorBanner.faucetAddress}</code>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void copyText(errorBanner.faucetAddress!, "Devnet address")}
                    >
                      <CopyIcon className="h-3.5 w-3.5" />
                      Copy
                    </Button>
                    {errorBanner.faucetUrl && (
                      <a
                        href={errorBanner.faucetUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold underline"
                      >
                        Open Solana Faucet <ExternalLinkIcon className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                )}
              </div>
            </Alert>
          )}
        </CardContent>
      </Card>

      {/* Live PDA State + Vault Actions */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Live AgentVault PDA Status */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>2. On-Chain AgentVault PDA</CardTitle>
              {vault ? (
                <Badge variant={vault.active ? "emerald" : "amber"}>
                  {vault.active ? "Active" : "Paused"}
                </Badge>
              ) : (
                <Badge variant="neutral">Not Initialized</Badge>
              )}
            </div>
            <CardDescription>
              Derived deterministically from <code className="text-zinc-200">[&quot;vault&quot;, owner]</code>.
            </CardDescription>
          </CardHeader>

          <CardContent className="flex flex-col gap-4">
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 text-xs">
              <div className="flex flex-col gap-2.5">
                <div>
                  <span className="text-zinc-500">Vault PDA Address</span>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2">
                    <code className="break-all font-mono text-emerald-300">
                      {vaultSnapshot?.vaultPda ?? "Connect an owner wallet"}
                    </code>
                    {vaultSnapshot?.vaultPda && (
                      <a
                        href={buildSolanaExplorerAddressUrl(vaultSnapshot.vaultPda, "devnet")}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-zinc-400 hover:text-emerald-300"
                      >
                        <ExternalLinkIcon className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                </div>

                <Separator />

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="text-zinc-500">Owner Wallet Balance</span>
                    <p className="font-mono text-sm font-semibold text-white">
                      {vaultSnapshot
                        ? `${formatSol(vaultSnapshot.ownerSolBalanceLamports)} SOL`
                        : "—"}
                    </p>
                  </div>
                  <div>
                    <span className="text-zinc-500">Vault Balance</span>
                    <p className="font-mono text-sm font-semibold text-emerald-300">
                      {vault ? `${formatSol(vault.balanceLamports)} SOL` : "0.0000 SOL"}
                    </p>
                    {vault && (
                      <p className="font-mono text-[11px] text-zinc-500">
                        {vault.balanceLamports.toLocaleString("en-US")} lamports
                      </p>
                    )}
                  </div>
                  <div>
                    <span className="text-zinc-500">Max Per Call</span>
                    <p className="font-mono text-sm font-semibold text-white">
                      {vault ? `${formatSol(vault.maxPerCall)} SOL` : "—"}
                    </p>
                  </div>
                  <div>
                    <span className="text-zinc-500">Calls / Total Spent</span>
                    <p className="font-mono text-sm font-semibold text-white">
                      {vault ? `${vault.callCount} · ${formatSol(vault.totalSpent)} SOL` : "—"}
                    </p>
                  </div>
                </div>

                <div>
                  <span className="text-zinc-500">Authorized Scoped Delegate</span>
                  <p className="mt-0.5 break-all font-mono text-zinc-200">
                    {vault ? vault.delegate.toBase58() : "Not initialized"}
                  </p>
                </div>
              </div>
            </div>

            <p className="text-xs text-zinc-500">
              <ShieldCheckIcon className="mr-1 inline h-3.5 w-3.5 text-emerald-400" />
              On-chain <code>withdraw_vault</code> strictly preserves the 106-byte PDA rent-exempt
              reserve while letting the owner reclaim deposited SOL anytime.
            </p>
          </CardContent>
        </Card>

        {/* Right: Create / Deposit / Withdraw / Policy */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>3. Vault Operations &amp; Spending Guardrails</CardTitle>
            <CardDescription>
              Create your vault, fund it with Devnet SOL, withdraw, or update delegate &amp; cap.
            </CardDescription>
          </CardHeader>

          <CardContent className="flex flex-col gap-5">
            {/* Create or Update Policy */}
            <form onSubmit={handlePolicyFormSubmit} className="flex flex-col gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="vault-delegate" className="text-xs font-semibold text-zinc-300">
                    Scoped Delegate Public Key (leave blank to default to owner)
                  </label>
                  <input
                    id="vault-delegate"
                    type="text"
                    value={delegateInput}
                    onChange={(e) => setDelegateInput(e.target.value)}
                    placeholder="Base58 delegate public key..."
                    className={`${INPUT_CLASS} mt-1 font-mono text-xs`}
                  />
                </div>
                <div>
                  <label htmlFor="vault-max-per-call" className="text-xs font-semibold text-zinc-300">
                    Max Per Call (SOL)
                  </label>
                  <input
                    id="vault-max-per-call"
                    type="number"
                    step="0.0001"
                    min="0.0001"
                    required
                    value={maxPerCallSol}
                    onChange={(e) => setMaxPerCallSol(e.target.value)}
                    className={`${INPUT_CLASS} mt-1 font-mono`}
                  />
                </div>
                <div className="flex items-end gap-2">
                  {!vault ? (
                    <Button type="submit" disabled={txBusy || !activeOwnerAddress} className="w-full">
                      Create AgentVault
                    </Button>
                  ) : (
                    <>
                      <Button
                        type="submit"
                        disabled={txBusy}
                        className="flex-1"
                      >
                        Update Policy
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={txBusy}
                        onClick={() => handleUpdatePolicy(!vault.active)}
                      >
                        {vault.active ? "Pause Vault" : "Resume Vault"}
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </form>

            {/* Deposit & Withdraw */}
            <div className="grid gap-4 sm:grid-cols-2">
              <form
                onSubmit={handleDepositVault}
                className="flex flex-col gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-4"
              >
                <label htmlFor="deposit-sol" className="text-xs font-semibold text-zinc-300">
                  Deposit Devnet SOL into Vault
                </label>
                <input
                  id="deposit-sol"
                  type="number"
                  step="0.0001"
                  min="0.0001"
                  required
                  value={depositSol}
                  onChange={(e) => setDepositSol(e.target.value)}
                  className={`${INPUT_CLASS} font-mono`}
                />
                <Button
                  type="submit"
                  variant="secondary"
                  disabled={txBusy || !vault}
                >
                  Deposit SOL
                </Button>
              </form>

              <form
                onSubmit={handleWithdrawVault}
                className="flex flex-col gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-4"
              >
                <label htmlFor="withdraw-sol" className="text-xs font-semibold text-zinc-300">
                  Withdraw SOL from Vault
                </label>
                <input
                  id="withdraw-sol"
                  type="number"
                  step="0.0001"
                  min="0.0001"
                  required
                  value={withdrawSol}
                  onChange={(e) => setWithdrawSol(e.target.value)}
                  className={`${INPUT_CLASS} font-mono`}
                />
                <Button
                  type="submit"
                  variant="outline"
                  disabled={txBusy || !vault || vault.balanceLamports === 0}
                >
                  Withdraw SOL
                </Button>
              </form>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Client-Side Scoped Delegate Generator */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <Badge variant="amber">100% Client-Side Key Generation</Badge>
              <CardTitle className="mt-2">4. Generate Scoped Delegate Keypair</CardTitle>
              <CardDescription>
                Generate an isolated Ed25519 keypair in your browser for{" "}
                <code className="text-zinc-200">@venpay/mcp-plugin</code>. The delegate can only
                authorize tool calls up to <code className="text-zinc-200">max_per_call</code> and
                cannot withdraw vault funds.
              </CardDescription>
            </div>
            <Button type="button" onClick={handleGenerateDelegate}>
              <LockIcon className="h-4 w-4" />
              Generate Delegate Keypair
            </Button>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          <Alert>
            <p className="font-semibold text-amber-300">Security Notice</p>
            <p className="mt-1 text-xs text-zinc-300">
              Your delegate keypair is generated purely in browser memory and is never sent to any
              Ven&amp;Pay server. Save the downloaded JSON outside git, never commit it, and never
              paste your main wallet owner private key anywhere.
            </p>
          </Alert>

          {generatedDelegate && (
            <div className="flex flex-col gap-3 rounded-xl border border-emerald-500/40 bg-zinc-950 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs text-zinc-400">Generated Delegate Public Key</span>
                  <p className="font-mono text-xs text-emerald-300">
                    {generatedDelegate.publicKey}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      explicitDelegateContextRef.current = activeOwnerAddress
                        ? { walletMode, ownerAddress: activeOwnerAddress }
                        : null;
                      setDelegateInput(generatedDelegate.publicKey);
                    }}
                  >
                    Use as Vault Delegate
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      void copyText(generatedDelegate.publicKey, "delegate public key")
                    }
                  >
                    <CopyIcon className="h-3.5 w-3.5" />
                    Copy Pubkey
                  </Button>
                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    onClick={handleDownloadDelegate}
                  >
                    Download {generatedDelegate.filename}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      void copyText(generatedDelegate.secretKeyJson, "delegate secret JSON")
                    }
                  >
                    Copy Secret JSON
                  </Button>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 1-Click Harness Config Copy */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <Badge variant="violet">Pre-Populated Harness Configs</Badge>
              <CardTitle className="mt-2">5. 1-Click AI Harness MCP Configuration</CardTitle>
              <CardDescription>
                Copy the exact configuration for your coding harness, pre-filled with your connected
                Vault Owner, Program ID, and Gateway URL.
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          <div
            role="tablist"
            aria-label="AI coding harness configs"
            className="flex flex-wrap gap-1 border-b border-zinc-800"
          >
            {(
              [
                { id: "antigravity", label: "Antigravity (mcp_config.json)" },
                { id: "opencode", label: "OpenCode (opencode.json)" },
                { id: "claude-cursor", label: "Claude / Cursor (.mcp.json)" },
              ] as const
            ).map((tab) => {
              const active = activeHarnessTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveHarnessTab(tab.id)}
                  className={`min-h-[44px] border-b-2 px-4 py-2 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 ${
                    active
                      ? "border-b-emerald-400 text-emerald-300"
                      : "border-b-transparent text-zinc-400 hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {activeHarnessTab === "opencode" && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-zinc-300">OpenCode Config Variant:</span>
                {(
                  [
                    { id: "v1_local", label: "v1 Local (mcp.<name>)" },
                    { id: "v2_servers", label: "v2 Preview (mcp.servers.<name>)" },
                    { id: "remote_mcp", label: "Remote HTTP (/api/mcp)" },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setOpenCodeMode(mode.id)}
                    className={`min-h-[36px] rounded-lg border px-2.5 py-1 text-xs font-medium ${
                      openCodeMode === mode.id
                        ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300"
                        : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white"
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
              <span className="text-zinc-500">
                v2 preview builds may require <code>mcp.servers</code>; remote mode uses{" "}
                <code>/api/mcp</code>
              </span>
            </div>
          )}

          {activeHarnessTab === "claude-cursor" && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-zinc-300">Harness Tag:</span>
              {(["claude", "cursor"] as const).map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setClaudeOrCursor(h)}
                  className={`min-h-[36px] rounded-lg border px-3 py-1 font-mono text-xs ${
                    claudeOrCursor === h
                      ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300"
                      : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white"
                  }`}
                >
                  VENPAY_HARNESS={h}
                </button>
              ))}
            </div>
          )}

          <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
              <p className="font-mono text-xs text-emerald-300">
                {activeHarnessTab === "antigravity"
                  ? "plugins/antigravity/mcp_config.json"
                  : activeHarnessTab === "opencode"
                    ? "plugins/opencode/opencode.json"
                    : "plugins/claude-cursor/.mcp.json"}
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void copyText(activeConfigSnippet, `${activeHarnessTab} config`)}
              >
                <CopyIcon className="h-3.5 w-3.5" />
                Copy Config
              </Button>
            </div>

            <pre className="overflow-x-auto rounded-lg border border-zinc-800/80 bg-zinc-900/70 p-3 font-mono text-xs leading-relaxed text-zinc-200">
              <code>{activeConfigSnippet}</code>
            </pre>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
