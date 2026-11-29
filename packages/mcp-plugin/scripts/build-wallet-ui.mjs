import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, "..");
const entryPoint = path.join(pkgRoot, "ui", "wallet-app.ts");
const outFile = path.join(pkgRoot, "dist", "wallet-app.html");

const result = await build({
  entryPoints: [entryPoint],
  bundle: true,
  write: false,
  format: "iife",
  platform: "browser",
  target: "es2022",
  minify: true,
});

const jsCode = result.outputFiles?.[0]?.text ?? "";
if (!jsCode) {
  throw new Error("esbuild produced empty output for ui/wallet-app.ts");
}

const css = `
:root {
  color-scheme: light dark;
  --vp-bg: var(--color-background-primary, #09090b);
  --vp-card: var(--color-background-secondary, #111114);
  --vp-subtle: var(--color-background-tertiary, #18181c);
  --vp-fg: var(--color-text-primary, #f4f4f5);
  --vp-muted: var(--color-text-secondary, #a1a1aa);
  --vp-border: var(--color-border-primary, rgba(255,255,255,0.12));
  --vp-accent: #00AF71;
  --vp-ok-bg: var(--color-background-success, rgba(0,175,113,0.14));
  --vp-ok-fg: var(--color-text-success, #34d399);
  --vp-warn-bg: var(--color-background-warning, rgba(245,158,11,0.14));
  --vp-warn-fg: var(--color-text-warning, #fbbf24);
  --vp-bad-bg: var(--color-background-danger, rgba(239,68,68,0.14));
  --vp-bad-fg: var(--color-text-danger, #f87171);
  --vp-font: var(--font-sans, ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif);
}
* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  background: var(--vp-bg);
  color: var(--vp-fg);
  font-family: var(--vp-font);
  font-size: 13px;
  line-height: 1.45;
  -webkit-font-smoothing: antialiased;
}
.vp-shell {
  max-width: 720px;
  margin: 0 auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.vp-card {
  background: var(--vp-card);
  border: 1px solid var(--vp-border);
  border-radius: 12px;
  padding: 12px;
}
.vp-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.vp-col { display: flex; flex-direction: column; gap: 4px; }
.vp-title-bar { display: flex; align-items: center; gap: 8px; }
.vp-brand { font-size: 12px; font-weight: 700; letter-spacing: 0.02em; color: var(--vp-fg); }
.vp-net {
  font-size: 11px;
  padding: 2px 7px;
  border-radius: 999px;
  border: 1px solid var(--vp-border);
  color: var(--vp-muted);
}
.vp-pill {
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.vp-ok { background: var(--vp-ok-bg); color: var(--vp-ok-fg); }
.vp-warn { background: var(--vp-warn-bg); color: var(--vp-warn-fg); }
.vp-bad { background: var(--vp-bad-bg); color: var(--vp-bad-fg); }
.vp-hero-val {
  font-size: 26px;
  font-weight: 700;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
  margin-top: 4px;
}
.vp-sub { font-size: 11.5px; color: var(--vp-muted); font-variant-numeric: tabular-nums; }
.vp-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, monospace; font-size: 11px; }
.vp-btn {
  appearance: none;
  border: 1px solid var(--vp-border);
  background: var(--vp-subtle);
  color: var(--vp-fg);
  border-radius: 8px;
  padding: 6px 10px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: opacity 0.15s ease, border-color 0.15s ease;
}
.vp-btn:hover:not(:disabled) { border-color: var(--vp-accent); }
.vp-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.vp-btn-primary {
  background: var(--vp-accent);
  border-color: var(--vp-accent);
  color: #04130d;
}
.vp-link-btn {
  background: none;
  border: none;
  padding: 0;
  color: var(--vp-ok-fg);
  font: inherit;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 2px;
}
.vp-link-btn:disabled { opacity: 0.5; cursor: default; text-decoration: none; }
.vp-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.vp-grid-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
@media (max-width: 440px) {
  .vp-grid-3 { grid-template-columns: 1fr; }
  .vp-grid-2 { grid-template-columns: 1fr; }
}
.vp-metric {
  background: var(--vp-subtle);
  border: 1px solid var(--vp-border);
  border-radius: 9px;
  padding: 8px 10px;
}
.vp-label { font-size: 11px; color: var(--vp-muted); text-transform: uppercase; letter-spacing: 0.04em; }
.vp-val { font-size: 14px; font-weight: 700; font-variant-numeric: tabular-nums; margin-top: 2px; }
.vp-section-title { font-size: 11.5px; font-weight: 700; color: var(--vp-muted); text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 8px; }
.vp-list { display: flex; flex-direction: column; gap: 6px; }
.vp-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  background: var(--vp-subtle);
  border: 1px solid var(--vp-border);
  border-radius: 9px;
}
.vp-item-title { font-size: 12.5px; font-weight: 600; }
.vp-right { text-align: right; display: flex; flex-direction: column; align-items: flex-end; gap: 2px; }
.vp-footer { display: flex; gap: 8px; flex-wrap: wrap; }
.vp-footer .vp-btn { flex: 1 1 130px; text-align: center; }
.vp-empty { padding: 10px; border-radius: 9px; background: var(--vp-subtle); color: var(--vp-muted); font-size: 12px; }
`;

const safeJs = jsCode.replace(/<\/script>/gi, "<\\/script>");
const safeHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Ven&amp;Pay Wallet</title>
<style>${css}</style>
</head>
<body>
<main id="app" class="vp-shell" aria-live="polite">
  <section class="vp-card">
    <div class="vp-row">
      <div class="vp-title-bar">
        <span class="vp-brand">Ven&amp;Pay Wallet</span>
        <span class="vp-net">Solana Devnet</span>
      </div>
      <span class="vp-pill vp-warn">Connecting...</span>
    </div>
    <div class="vp-hero-val">-- SOL</div>
    <p class="vp-sub">Loading on-chain AgentVault state...</p>
  </section>
</main>
<script>${safeJs}</script>
</body>
</html>
`;

const byteLen = Buffer.byteLength(safeHtml, "utf8");
if (byteLen >= 1024 * 1024) {
  throw new Error(`Built wallet-app.html exceeds 1 MiB safety budget (${byteLen} bytes)`);
}

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, safeHtml, "utf8");
console.error(`[venpay-ui] Built dist/wallet-app.html (${(byteLen / 1024).toFixed(1)} KiB)`);
