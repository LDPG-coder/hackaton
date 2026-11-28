import assert from "node:assert/strict";
import test from "node:test";
import { ELEVENLABS_MAX_CHARS, ElevenLabsProvider } from "./elevenlabs";
import { FirecrawlProvider } from "./firecrawl";
import { createDefaultToolProviderRegistry } from "./registry";
import { SolanaAuditProvider } from "./solana-audit";
import { assertSafePublicUrl, isPrivateOrReservedIp, validatePublicHttpUrlSync } from "./ssrf";
import { InMemoryToolCache, ProviderError } from "./types";

test("SSRF guard blocks localhost, private IPv4/IPv6 ranges, metadata endpoints, non-HTTP schemes, and DNS rebinding", async () => {
  const blockedUrls = [
    "http://localhost:3000",
    "http://127.0.0.1/admin",
    "http://10.0.0.5/internal",
    "http://172.16.10.2/",
    "http://192.168.1.1/",
    "http://169.254.169.254/latest/meta-data/",
    "http://[::1]:8080/",
    "http://[::ffff:127.0.0.1]/",
    "http://2130706433/",
    "http://0x7f000001/",
    "http://service.internal/health",
    "file:///etc/passwd",
    "https://user:pass@example.com/",
  ];

  for (const url of blockedUrls) {
    assert.throws(
      () => validatePublicHttpUrlSync(url),
      (err: unknown) => err instanceof ProviderError,
      `Expected SSRF/validation rejection for ${url}`
    );
  }

  assert.equal(isPrivateOrReservedIp("8.8.8.8"), false);
  assert.equal(isPrivateOrReservedIp("127.0.0.1"), true);
  assert.equal(isPrivateOrReservedIp("fe80::1"), true);

  await assert.rejects(
    () =>
      assertSafePublicUrl("https://rebind.example.com", async () => [
        { address: "127.0.0.1", family: 4 },
      ]),
    (err: unknown) => err instanceof ProviderError && err.code === "SSRF_BLOCKED"
  );

  const safe = await assertSafePublicUrl("https://solana.com", async () => [
    { address: "104.18.22.55", family: 4 },
  ]);
  assert.equal(safe.hostname, "solana.com");
});

test("FirecrawlProvider validates SSRF, scrapes with server key, caches response, and handles timeout", async () => {
  let fetchCalls = 0;
  const cache = new InMemoryToolCache();
  const provider = new FirecrawlProvider({
    apiKey: "fc_test_key",
    dnsLookup: async () => [{ address: "104.18.22.55", family: 4 }],
    fetchImpl: async (_url, init) => {
      fetchCalls += 1;
      const headers = init?.headers as Record<string, string>;
      assert.equal(headers.Authorization, "Bearer fc_test_key");
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            markdown: "# Solana\nBuild fast apps.",
            links: ["https://solana.com/docs"],
            metadata: { title: "Solana", description: "Web3 infrastructure" },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    },
  });

  const first = await provider.execute({ url: "https://solana.com" }, { cache });
  assert.equal(first.cached, false);
  assert.equal(first.output.title, "Solana");
  assert.match(first.output.markdown, /Solana/);
  assert.equal(fetchCalls, 1);

  const second = await provider.execute({ url: "https://solana.com" }, { cache });
  assert.equal(second.cached, true);
  assert.equal(fetchCalls, 1);

  await assert.rejects(
    () => provider.execute({ url: "http://127.0.0.1:8080/secret" }),
    (err: unknown) => err instanceof ProviderError && err.code === "SSRF_BLOCKED"
  );

  const slowProvider = new FirecrawlProvider({
    apiKey: "fc_test_key",
    dnsLookup: async () => [{ address: "104.18.22.55", family: 4 }],
    fetchImpl: async (_url, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const abortErr = new Error("Aborted");
          abortErr.name = "AbortError";
          reject(abortErr);
        });
      }),
  });

  await assert.rejects(
    () => slowProvider.execute({ url: "https://solana.com" }, { timeoutMs: 25 }),
    (err: unknown) => err instanceof ProviderError && err.code === "TIMEOUT"
  );
});

test("ElevenLabsProvider enforces 300-char demo cap, returns audio/mpeg base64, and handles timeout", async () => {
  const sampleBytes = Uint8Array.from([0x49, 0x44, 0x33, 0x03, 0x00, 0x01]);
  const provider = new ElevenLabsProvider({
    apiKey: "el_test_key",
    defaultVoiceId: "voice_test_123",
    fetchImpl: async (url, init) => {
      assert.match(String(url), /\/text-to-speech\/voice_test_123$/);
      const headers = init?.headers as Record<string, string>;
      assert.equal(headers["xi-api-key"], "el_test_key");
      return new Response(sampleBytes, {
        status: 200,
        headers: { "Content-Type": "audio/mpeg" },
      });
    },
  });

  const ok = await provider.execute({ text: "Hola desde Ven&Pay en Build Station Caracas" });
  assert.equal(ok.output.mimeType, "audio/mpeg");
  assert.equal(ok.output.byteLength, sampleBytes.byteLength);
  assert.equal(ok.output.audioBase64, Buffer.from(sampleBytes).toString("base64"));

  const tooLong = "a".repeat(ELEVENLABS_MAX_CHARS + 1);
  await assert.rejects(
    () => provider.execute({ text: tooLong }),
    (err: unknown) => err instanceof ProviderError && err.code === "VALIDATION_ERROR"
  );

  const timeoutProvider = new ElevenLabsProvider({
    apiKey: "el_test_key",
    fetchImpl: async (_url, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const abortErr = new Error("Aborted");
          abortErr.name = "AbortError";
          reject(abortErr);
        });
      }),
  });

  await assert.rejects(
    () => timeoutProvider.execute({ text: "Timeout test" }, { timeoutMs: 20 }),
    (err: unknown) => err instanceof ProviderError && err.code === "TIMEOUT"
  );
});

test("SolanaAuditProvider validates Base58 address and aggregates read-only RPC data", async () => {
  const validAddr = "11111111111111111111111111111111";
  const provider = new SolanaAuditProvider({
    devnetRpcUrl: "https://mock-devnet.solana.invalid",
    fetchImpl: async (_url, init) => {
      const body = JSON.parse(String(init?.body)) as { method: string };
      if (body.method === "getBalance") {
        return new Response(JSON.stringify({ jsonrpc: "2.0", result: { value: 2_500_000_000 } }));
      }
      if (body.method === "getAccountInfo") {
        return new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            result: {
              value: {
                executable: false,
                owner: "11111111111111111111111111111111",
                space: 0,
              },
            },
          })
        );
      }
      if (body.method === "getTokenAccountsByOwner") {
        return new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            result: {
              value: [
                {
                  pubkey: "TokenAcct1111111111111111111111111111111111",
                  account: {
                    data: {
                      parsed: {
                        info: {
                          mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
                          tokenAmount: { uiAmountString: "12.50", decimals: 6 },
                        },
                      },
                    },
                  },
                },
              ],
            },
          })
        );
      }
      return new Response(
        JSON.stringify({
          jsonrpc: "2.0",
          result: [
            {
              signature: "Sig1111111111111111111111111111111111111111",
              slot: 999,
              blockTime: 1700000000,
              err: null,
              confirmationStatus: "confirmed",
            },
          ],
        })
      );
    },
  });

  const audit = await provider.execute({ address: validAddr, network: "devnet" });
  assert.equal(audit.output.balanceSol, 2.5);
  assert.equal(audit.output.tokenAccounts.length, 1);
  assert.equal(audit.output.tokenAccounts[0].uiAmountString, "12.50");
  assert.equal(audit.output.recentTransactions.length, 1);
  assert.match(audit.output.explorerUrl, /\?cluster=devnet$/);

  await assert.rejects(
    () => provider.execute({ address: "not-a-valid-pubkey!" }),
    (err: unknown) => err instanceof ProviderError && err.code === "VALIDATION_ERROR"
  );
});

test("ToolProviderRegistry registers all 3 curated tools and rejects unknown slugs", async () => {
  const registry = createDefaultToolProviderRegistry();
  assert.deepEqual(registry.listSlugs(), [
    "firecrawl_scrape",
    "elevenlabs_tts",
    "solana_audit",
  ]);
  assert.equal(registry.has("firecrawl_scrape"), true);
  assert.equal(registry.has("rogue_tool"), false);
  await assert.rejects(
    () => registry.execute("rogue_tool", {}),
    (err: unknown) => err instanceof ProviderError && err.code === "UNKNOWN_TOOL"
  );
});
