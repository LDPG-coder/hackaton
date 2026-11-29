import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from "@modelcontextprotocol/ext-apps/app-with-deps";

interface VaultStatusView {
  configured: boolean;
  network: string;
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

interface ToolCapacityView {
  slug: string;
  mcpToolName: string;
  name: string;
  provider: string;
  priceLamports: number;
  priceSol: number;
  estimatedUsd: number;
  retailMonthlyUsd: number;
  active: boolean;
  remainingCalls: number;
  withinPerCallCap: boolean;
}

interface ReceiptView {
  id: string;
  createdAt: string;
  toolSlug: string;
  harness: string;
  amountLamports: number;
  amountSol: number;
  estimatedUsd: number;
  status: string;
  txSignature: string;
  explorerUrl: string;
}

interface DailyPointView {
  createdAt: string;
  amountLamports: number;
  estimatedUsd: number;
}

interface AnalyticsView {
  status: "live" | "offline" | "unconfigured";
  backend: string | null;
  error?: string;
  totalCalls: number;
  totalSpentUsd: number | null;
  estimatedSavingsUsd: number | null;
  last24hCalls: number;
  last24hSpentSol: number;
  recentReceipts: ReceiptView[];
  dailyBasis: DailyPointView[];
}

interface WalletDashboardSnapshot {
  gatewayUrl: string;
  fetchedAt: string;
  vaultExplorerUrl: string | null;
  vault: VaultStatusView;
  tools: ToolCapacityView[];
  analytics: AnalyticsView;
}

const LAMPORTS_PER_SOL = 1_000_000_000;

const root = document.getElementById("app") as HTMLElement;
const app = new App({ name: "Ven&Pay Wallet", version: "0.1.0" }, {});

let snapshot: WalletDashboardSnapshot | null = null;
let loading = true;
let refreshing = false;
let errorMsg: string | null = null;
let canOpenLinks = false;
let canCallServerTools = false;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function fmtSol(sol: number | undefined | null, digits = 4): string {
  if (typeof sol !== "number" || !Number.isFinite(sol)) return "-- SOL";
  return `${sol.toFixed(digits)} SOL`;
}

function shortAddr(addr: string | undefined | null): string {
  if (!addr) return "Not configured";
  if (addr.length <= 12) return addr;
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

function computeLocalToday(points: DailyPointView[]): {
  label: string;
  calls: number;
  sol: number;
} {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  let calls = 0;
  let lamports = 0;

  for (const pt of points) {
    const dt = new Date(pt.createdAt);
    if (
      Number.isFinite(dt.getTime()) &&
      dt.getFullYear() === y &&
      dt.getMonth() === m &&
      dt.getDate() === d
    ) {
      calls += 1;
      lamports += pt.amountLamports;
    }
  }

  const label = new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
  }).format(now);
  return { label, calls, sol: lamports / LAMPORTS_PER_SOL };
}

function formatReceiptTime(iso: string): string {
  const dt = new Date(iso);
  if (!Number.isFinite(dt.getTime())) return "unknown time";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(dt);
}

function openExternal(url: string): void {
  if (!url) return;
  if (canOpenLinks) {
    void app.openLink({ url });
  }
}

function linkButton(label: string, url: string, className = "vp-link-btn"): HTMLButtonElement {
  const btn = el("button", className, label);
  btn.type = "button";
  btn.disabled = !canOpenLinks;
  btn.title = canOpenLinks ? url : "Host does not permit opening links";
  btn.addEventListener("click", () => openExternal(url));
  return btn;
}

function extractSnapshot(result: {
  isError?: boolean;
  structuredContent?: unknown;
  content?: Array<{ type?: string; text?: string }>;
}): WalletDashboardSnapshot | null {
  if (result.isError) {
    const rawErr = result.content?.find((c) => c.type === "text")?.text;
    errorMsg = rawErr || "Failed to load wallet status.";
    return snapshot;
  }
  if (result.structuredContent && typeof result.structuredContent === "object") {
    return result.structuredContent as WalletDashboardSnapshot;
  }
  const text = result.content?.find((c) => c.type === "text")?.text;
  if (!text) return null;
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>;
    if (parsed.vault && typeof parsed.vault === "object") {
      return parsed as unknown as WalletDashboardSnapshot;
    }
    return null;
  } catch {
    return null;
  }
}

async function handleRefresh(): Promise<void> {
  if (!canCallServerTools || refreshing) return;
  refreshing = true;
  errorMsg = null;
  render();
  try {
    const res = await app.callServerTool({
      name: "venpay_vault_status",
      arguments: {},
    });
    const next = extractSnapshot(res);
    if (next) snapshot = next;
  } catch (err) {
    errorMsg = err instanceof Error ? err.message : "Refresh failed.";
  } finally {
    refreshing = false;
    loading = false;
    render();
  }
}

function render(): void {
  root.replaceChildren();

  if (loading && !snapshot) {
    const card = el("section", "vp-card");
    const row = el("div", "vp-row");
    const brandBar = el("div", "vp-title-bar");
    brandBar.append(el("span", "vp-brand", "Ven&Pay Wallet"), el("span", "vp-net", "Solana Devnet"));
    row.append(brandBar, el("span", "vp-pill vp-warn", "Loading..."));
    card.append(row, el("div", "vp-hero-val", "-- SOL"), el("p", "vp-sub", "Querying Solana Devnet & live gateway receipts..."));
    root.append(card);
    return;
  }

  if (!snapshot) {
    const card = el("section", "vp-card");
    card.append(
      el("div", "vp-brand", "Ven&Pay Wallet"),
      el("p", "vp-sub", errorMsg ?? "Run venpay_vault_status to view your Solana Devnet AgentVault.")
    );
    if (canCallServerTools) {
      const btn = el("button", "vp-btn", "Load Vault");
      btn.type = "button";
      btn.style.marginTop = "8px";
      btn.addEventListener("click", () => void handleRefresh());
      card.append(btn);
    }
    root.append(card);
    return;
  }

  const { vault, tools, analytics, gatewayUrl, vaultExplorerUrl } = snapshot;

  // Block 1: Available Balance & Status (Hero)
  const hero = el("section", "vp-card");
  const topRow = el("div", "vp-row");
  const titleBar = el("div", "vp-title-bar");
  titleBar.append(el("span", "vp-brand", "Ven&Pay Wallet"), el("span", "vp-net", "Solana Devnet"));

  let statusClass = "vp-pill vp-ok";
  let statusText = "Active";
  if (!vault.configured || !vault.vaultFoundOnChain) {
    statusClass = "vp-pill vp-bad";
    statusText = vault.configured ? "Vault Missing" : "Unconfigured";
  } else if (!vault.active) {
    statusClass = "vp-pill vp-warn";
    statusText = "Paused";
  }

  const actionsTop = el("div", "vp-title-bar");
  actionsTop.append(el("span", statusClass, statusText));
  if (canCallServerTools) {
    const refBtn = el("button", "vp-btn", refreshing ? "Refreshing..." : "Refresh");
    refBtn.type = "button";
    refBtn.disabled = refreshing;
    refBtn.addEventListener("click", () => void handleRefresh());
    actionsTop.append(refBtn);
  }
  topRow.append(titleBar, actionsTop);

  const heroVal = el("div", "vp-hero-val", fmtSol(vault.balanceSol));
  const subRow = el("div", "vp-row");
  const lamportsText =
    typeof vault.balanceLamports === "number"
      ? `${vault.balanceLamports.toLocaleString()} lamports · PDA ${shortAddr(vault.vaultPda)}`
      : vault.note ?? "Set VENPAY_PROGRAM_ID and VENPAY_VAULT_OWNER.";
  subRow.append(el("span", "vp-sub", lamportsText));
  if (vaultExplorerUrl) {
    subRow.append(linkButton("Explorer ↗", vaultExplorerUrl));
  }
  hero.append(topRow, heroVal, subRow);
  if (errorMsg) {
    const errPill = el("p", "vp-sub", errorMsg);
    errPill.style.color = "var(--vp-bad-fg)";
    errPill.style.marginTop = "6px";
    hero.append(errPill);
  }
  root.append(hero);

  // Block 2: Spend Guardrails
  const guardCard = el("section", "vp-card");
  guardCard.append(el("div", "vp-section-title", "Spend Guardrails"));
  const gGrid = el("div", "vp-grid-3");

  const maxCapMetric = el("div", "vp-metric");
  const onChainMax =
    typeof vault.maxPerCallSol === "number"
      ? vault.maxPerCallSol
      : vault.localMaxPerCallLamports / LAMPORTS_PER_SOL;
  maxCapMetric.append(
    el("div", "vp-label", "Max / Call"),
    el("div", "vp-val", fmtSol(onChainMax)),
    el("div", "vp-sub", `Local cap ${fmtSol(vault.localMaxPerCallLamports / LAMPORTS_PER_SOL)}`)
  );

  const delMatchMetric = el("div", "vp-metric");
  const matched = vault.delegateMatchesVault === true;
  const matchPill = el(
    "div",
    matched ? "vp-pill vp-ok" : "vp-pill vp-warn",
    matched ? "Matched" : vault.delegatePublicKey ? "Mismatch" : "No Delegate"
  );
  matchPill.style.marginTop = "4px";
  delMatchMetric.append(
    el("div", "vp-label", "Scoped Delegate"),
    matchPill,
    el("div", "vp-sub vp-mono", shortAddr(vault.delegatePublicKey))
  );

  const gasMetric = el("div", "vp-metric");
  const gasSol = vault.delegateSolBalance;
  const lowGas = typeof gasSol === "number" && gasSol < 0.002;
  const gasVal = el("div", "vp-val", fmtSol(gasSol, 5));
  if (lowGas) gasVal.style.color = "var(--vp-warn-fg)";
  gasMetric.append(
    el("div", "vp-label", "Delegate Gas"),
    gasVal,
    el("div", "vp-sub", lowGas ? "Low gas (<0.002 SOL)" : "Ready to sign")
  );

  gGrid.append(maxCapMetric, delMatchMetric, gasMetric);
  guardCard.append(gGrid);
  root.append(guardCard);

  // Block 3: Tool Capacity
  const capCard = el("section", "vp-card");
  capCard.append(el("div", "vp-section-title", "Tool Capacity (At Current Balance)"));
  const toolList = el("div", "vp-list");
  for (const t of tools) {
    const row = el("div", "vp-item");
    const left = el("div", "vp-col");
    left.append(
      el("span", "vp-item-title", t.name),
      el("span", "vp-sub", `${t.slug} · ${fmtSol(t.priceSol, 3)} / call`)
    );
    const right = el("div", "vp-right");
    const countBadge = el(
      "span",
      t.remainingCalls > 0 && t.withinPerCallCap ? "vp-pill vp-ok" : "vp-pill vp-warn",
      t.withinPerCallCap ? `~${t.remainingCalls.toLocaleString()} calls` : "Over Max/Call"
    );
    right.append(countBadge);
    row.append(left, right);
    toolList.append(row);
  }
  capCard.append(toolList);
  root.append(capCard);

  // Block 4: Live Activity & Quick Actions
  const actCard = el("section", "vp-card");
  const actHeader = el("div", "vp-row");
  actHeader.style.marginBottom = "8px";
  actHeader.append(
    el("span", "vp-section-title", "Live Activity"),
    el(
      "span",
      analytics.status === "live" ? "vp-pill vp-ok" : "vp-pill vp-warn",
      analytics.status === "live"
        ? `Live (${analytics.backend ?? "gateway"})`
        : analytics.status === "unconfigured"
          ? "No Vault Owner"
          : "Gateway Offline"
    )
  );
  actHeader.firstElementChild!.setAttribute("style", "margin-bottom:0");
  actCard.append(actHeader);

  const statsGrid = el("div", "vp-grid-2");
  statsGrid.style.marginBottom = "10px";

  const todayMetric = el("div", "vp-metric");
  if (analytics.status === "live") {
    const today = computeLocalToday(analytics.dailyBasis);
    todayMetric.append(
      el("div", "vp-label", `Today (${today.label})`),
      el("div", "vp-val", `${today.calls} calls`),
      el("div", "vp-sub", `${fmtSol(today.sol)} spent locally today`)
    );
  } else {
    todayMetric.append(
      el("div", "vp-label", "Today (Local)"),
      el("div", "vp-val", "--"),
      el("div", "vp-sub", analytics.error ?? "Start apps/web to read daily receipts")
    );
  }

  const allTimeMetric = el("div", "vp-metric");
  const chainCalls = typeof vault.callCount === "number" ? vault.callCount : 0;
  const chainSol =
    typeof vault.totalSpentLamports === "number"
      ? vault.totalSpentLamports / LAMPORTS_PER_SOL
      : undefined;
  const savingsSuffix =
    analytics.status === "live" && typeof analytics.estimatedSavingsUsd === "number"
      ? ` · $${analytics.estimatedSavingsUsd.toFixed(2)} saved`
      : "";
  allTimeMetric.append(
    el("div", "vp-label", "All-Time On-Chain"),
    el("div", "vp-val", `${chainCalls} calls`),
    el("div", "vp-sub", `${fmtSol(chainSol)}${savingsSuffix}`)
  );

  statsGrid.append(todayMetric, allTimeMetric);
  actCard.append(statsGrid);

  if (analytics.status === "live" && analytics.recentReceipts.length > 0) {
    const rList = el("div", "vp-list");
    rList.style.marginBottom = "10px";
    for (const r of analytics.recentReceipts.slice(0, 5)) {
      const item = el("div", "vp-item");
      const left = el("div", "vp-col");
      left.append(
        el("span", "vp-item-title", `${r.toolSlug} (${r.harness})`),
        el("span", "vp-sub", formatReceiptTime(r.createdAt))
      );
      const right = el("div", "vp-right");
      right.append(
        el("span", "vp-sub vp-mono", fmtSol(r.amountSol)),
        linkButton("TX ↗", r.explorerUrl)
      );
      item.append(left, right);
      rList.append(item);
    }
    actCard.append(rList);
  } else if (analytics.status === "live") {
    const empty = el("div", "vp-empty", "No settled receipts recorded yet for this wallet.");
    empty.style.marginBottom = "10px";
    actCard.append(empty);
  }

  const footer = el("div", "vp-footer");
  footer.append(
    linkButton("Top Up / Withdraw (/vault)", `${gatewayUrl}/vault`, "vp-btn vp-btn-primary"),
    linkButton("Open Analytics (/analytics)", `${gatewayUrl}/analytics`, "vp-btn")
  );
  actCard.append(footer);
  root.append(actCard);
}

// Register handlers BEFORE connect() so initial tool input/result notifications are never missed.
app.ontoolinput = () => {
  loading = true;
  render();
};

app.ontoolresult = (result) => {
  loading = false;
  errorMsg = null;
  const next = extractSnapshot(result);
  if (next) snapshot = next;
  render();
};

app.ontoolcancelled = () => {
  loading = false;
  refreshing = false;
  render();
};

app.onhostcontextchanged = (ctx) => {
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

render();

async function boot(): Promise<void> {
  try {
    await app.connect();
    const ctx = app.getHostContext();
    if (ctx?.theme) applyDocumentTheme(ctx.theme);
    if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
    const caps = app.getHostCapabilities();
    canOpenLinks = Boolean(caps?.openLinks);
    canCallServerTools = Boolean(caps?.serverTools);
    render();
  } catch (err) {
    loading = false;
    errorMsg = err instanceof Error ? err.message : "Failed to connect to host.";
    render();
  }
}

void boot();
