import assert from "node:assert/strict";
import test from "node:test";
import { ELEVENLABS_MAX_CHARS, ElevenLabsProvider } from "./elevenlabs";
import { FirecrawlProvider } from "./firecrawl";
import { ToolProviderRegistry, createDefaultToolProviderRegistry } from "./registry";
import { SolanaAuditProvider } from "./solana-audit";
import { assertSafePublicUrl, isPrivateOrReservedIp, validatePublicHttpUrlSync } from "./ssrf";
import { InMemoryToolCache, ProviderError, type McpToolProvider } from "./types";

// ============================================================================
// Layer 1: SSRF & Input Security Guardrails
// ============================================================================

test("Layer 1: SSRF sync validator blocks loopback, private CIDRs, obfuscated IPs, IPv6 mapped, and non-HTTP schemes", () => {
  const blockedUrls = [
    "http://localhost:3000",
    "http://LoCaLhOsT:3000/api",
    "http://sub.localhost/test",
    "http://printer.local/status",
    "http://service.internal/health",
    "http://router.home.arpa/",
    "http://metadata.google.internal/computeMetadata/v1/",
    "http://127.0.0.1/admin",
    "http://0.0.0.0:8080/",
    "http://10.0.0.5/internal",
    "http://100.64.0.1/",
    "http://172.16.10.2/",
    "http://192.168.1.1/",
    "http://169.254.169.254/latest/meta-data/",
    "http://[::1]:8080/",
    "http://[fe80::1%eth0]/",
    "http://[fc00::1]/",
    "http://[::ffff:127.0.0.1]/",
    "http://[::ffff:7f00:1]/",
    "http://2130706433/",
    "http://0x7f000001/",
    "http://0177.0.0.1/",
    "file:///etc/passwd",
    "ftp://example.com/file",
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
  assert.equal(isPrivateOrReservedIp("2606:4700:4700::1111"), false);
  assert.equal(isPrivateOrReservedIp("127.0.0.1"), true);
  assert.equal(isPrivateOrReservedIp("fe80::1"), true);
  assert.equal(isPrivateOrReservedIp("not-an-ip"), true);
});

test("Layer 1: SSRF async DNS resolver blocks multi-record rebinding and DNS failures", async () => {
  await assert.rejects(
    () =>
      assertSafePublicUrl("https://rebind.example.com", async () => [
        { address: "104.18.22.55", family: 4 },
        { address: "10.0.0.12", family: 4 },
      ]),
    (err: unknown) => err instanceof ProviderError && err.code === "SSRF_BLOCKED"
  );

  await assert.rejects(
    () => assertSafePublicUrl("https://empty-dns.example.com", async () => []),
    (err: unknown) => err instanceof ProviderError && err.code === "UPSTREAM_ERROR"
  );

  await assert.rejects(
    () =>
      assertSafePublicUrl("https://nxdomain.example.com", async () => {
        throw new Error("ENOTFOUND");
      }),
    (err: unknown) => err instanceof ProviderError && err.code === "UPSTREAM_ERROR"
  );

  const safe = await assertSafePublicUrl("https://solana.com/docs", async () => [
    { address: "104.18.22.55", family: 4 },
  ]);
  assert.equal(safe.hostname, "solana.com");
});

// ============================================================================
// Layer 2: Shared Contract Metadata & Zod Validation
// ============================================================================

test("Layer 2: providers satisfy @venpay/shared McpToolProvider contract metadata & validation", async () => {
  const providers: McpToolProvider<unknown, unknown>[] = [
    new FirecrawlProvider({ apiKey: "fc_key" }) as McpToolProvider<unknown, unknown>,
    new ElevenLabsProvider({ apiKey: "el_key" }) as McpToolProvider<unknown, unknown>,
    new SolanaAuditProvider() as McpToolProvider<unknown, unknown>,
  ];

  assert.deepEqual(
    providers.map((p) => [p.slug, p.priceLamports, p.retailMonthlyUsd]),
    [
      ["firecrawl_scrape", 2_000_000, 19],
      ["elevenlabs_tts", 5_000_000, 22],
      ["solana_audit", 1_000_000, 49],
    ]
  );

  const elevenlabs = new ElevenLabsProvider({ apiKey: "el_key" });
  await assert.rejects(
    () => elevenlabs.execute({ text: "   " }),
    (err: unknown) => err instanceof ProviderError && err.code === "VALIDATION_ERROR"
  );
  await assert.rejects(
    () => elevenlabs.execute({ text: "x".repeat(ELEVENLABS_MAX_CHARS + 1) }),
    (err: unknown) => err instanceof ProviderError && err.code === "VALIDATION_ERROR"
  );
  await assert.rejects(
    () => elevenlabs.execute({ text: "Hola", voiceId: "../evil" }),
    (err: unknown) => err instanceof ProviderError && err.code === "VALIDATION_ERROR"
  );

  const solanaAudit = new SolanaAuditProvider();
  await assert.rejects(
    () => solanaAudit.execute({ address: "0xnotSolana" }),
    (err: unknown) => err instanceof ProviderError && err.code === "VALIDATION_ERROR"
  );
});

// ============================================================================
// Layer 3: Resilience, LRU+TTL Caching, Error Mapping & Timeouts
// ============================================================================

test("Layer 3: InMemoryToolCache enforces TTL expiration and LRU maxEntries eviction", async () => {
  let fakeNow = 1_000_000;
  const cache = new InMemoryToolCache(2, () => fakeNow);

  await cache.set("k1", { v: 1 }, 10);
  await cache.set("k2", { v: 2 }, 10);
  // Touch k1 so k2 becomes least-recently-used
  assert.deepEqual(await cache.get("k1"), { v: 1 });
  await cache.set("k3", { v: 3 }, 10);

  assert.equal(await cache.get("k2"), null);
  assert.deepEqual(await cache.get("k1"), { v: 1 });
  assert.deepEqual(await cache.get("k3"), { v: 3 });

  fakeNow += 11_000;
  assert.equal(await cache.get("k1"), null);
});

test("Layer 3: FirecrawlProvider Template Method handles caching, config errors, upstream HTTP errors, and timeouts", async () => {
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

  const first = await provider.execute({ url: "https://solana.com/docs" }, { cache });
  assert.equal(first.cached, false);
  assert.equal(first.inputSummary, "solana.com/docs");
  assert.equal(first.output.title, "Solana");
  assert.equal(fetchCalls, 1);

  const second = await provider.execute({ url: "https://solana.com/docs" }, { cache });
  assert.equal(second.cached, true);
  assert.equal(fetchCalls, 1);

  const originalFirecrawlEnv = process.env.FIRECRAWL_API_KEY;
  delete process.env.FIRECRAWL_API_KEY;
  try {
    const missingKeyProvider = new FirecrawlProvider({
      apiKey: "",
      dnsLookup: async () => [{ address: "104.18.22.55", family: 4 }],
    });
    await assert.rejects(
      () => missingKeyProvider.execute({ url: "https://solana.com" }),
      (err: unknown) => err instanceof ProviderError && err.code === "CONFIG_MISSING" && err.statusCode === 503
    );
  } finally {
    if (originalFirecrawlEnv !== undefined) {
      process.env.FIRECRAWL_API_KEY = originalFirecrawlEnv;
    }
  }

  const upstreamErrProvider = new FirecrawlProvider({
    apiKey: "fc_test_key",
    dnsLookup: async () => [{ address: "104.18.22.55", family: 4 }],
    fetchImpl: async () => new Response("Rate limit", { status: 429 }),
  });
  await assert.rejects(
    () => upstreamErrProvider.execute({ url: "https://solana.com" }),
    (err: unknown) => err instanceof ProviderError && err.code === "UPSTREAM_ERROR" && err.statusCode === 502
  );

  const timeoutProvider = new FirecrawlProvider({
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
    () => timeoutProvider.execute({ url: "https://solana.com" }, { timeoutMs: 25 }),
    (err: unknown) => err instanceof ProviderError && err.code === "TIMEOUT" && err.statusCode === 504
  );
});

test("Layer 3: ElevenLabsProvider handles audio output, empty response, missing key, and timeout", async () => {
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
  assert.match(ok.inputSummary, /^TTS \(43 chars\):/);

  const emptyAudioProvider = new ElevenLabsProvider({
    apiKey: "el_test_key",
    fetchImpl: async () => new Response(new Uint8Array(0), { status: 200 }),
  });
  await assert.rejects(
    () => emptyAudioProvider.execute({ text: "Empty check" }),
    (err: unknown) => err instanceof ProviderError && err.code === "UPSTREAM_ERROR"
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

test("Layer 3: SolanaAuditProvider handles Devnet, Mainnet, nonexistent account, and JSON-RPC error", async () => {
  const validAddr = "11111111111111111111111111111111";
  const provider = new SolanaAuditProvider({
    devnetRpcUrl: "https://mock-devnet.solana.invalid",
    mainnetRpcUrl: "https://mock-mainnet.solana.invalid",
    fetchImpl: async (url, init) => {
      const body = JSON.parse(String(init?.body)) as { method: string };
      if (String(url).includes("mainnet")) {
        if (body.method === "getBalance") {
          return new Response(JSON.stringify({ jsonrpc: "2.0", result: { value: 0 } }));
        }
        if (body.method === "getAccountInfo") {
          return new Response(JSON.stringify({ jsonrpc: "2.0", result: { value: null } }));
        }
        if (body.method === "getTokenAccountsByOwner") {
          return new Response(JSON.stringify({ jsonrpc: "2.0", result: { value: [] } }));
        }
        return new Response(JSON.stringify({ jsonrpc: "2.0", result: [] }));
      }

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

  const devnetAudit = await provider.execute({ address: validAddr, network: "devnet" });
  assert.equal(devnetAudit.output.balanceSol, 2.5);
  assert.equal(devnetAudit.output.existsOnChain, true);
  assert.equal(devnetAudit.output.tokenAccounts[0]?.uiAmountString, "12.50");
  assert.match(devnetAudit.output.explorerUrl, /\?cluster=devnet$/);

  const mainnetAudit = await provider.execute({ address: validAddr, network: "mainnet-beta" });
  assert.equal(mainnetAudit.output.existsOnChain, false);
  assert.equal(mainnetAudit.output.explorerUrl, `https://explorer.solana.com/address/${validAddr}`);

  const rpcErrProvider = new SolanaAuditProvider({
    devnetRpcUrl: "https://mock-devnet.solana.invalid",
    fetchImpl: async () =>
      new Response(JSON.stringify({ jsonrpc: "2.0", error: { code: -32602, message: "Invalid param" } })),
  });
  await assert.rejects(
    () => rpcErrProvider.execute({ address: validAddr }),
    (err: unknown) => err instanceof ProviderError && err.code === "UPSTREAM_ERROR"
  );
});

// ============================================================================
// Layer 4: Factory Registry Dispatch
// ============================================================================

test("Layer 4: ToolProviderRegistry factory dispatches registered providers and rejects unknown slugs", async () => {
  const registry = createDefaultToolProviderRegistry();
  assert.deepEqual(registry.listSlugs(), [
    "firecrawl_scrape",
    "elevenlabs_tts",
    "solana_audit",
  ]);
  assert.equal(registry.has("firecrawl_scrape"), true);
  assert.equal(registry.has("rogue_tool"), false);
  assert.equal(registry.get("elevenlabs_tts").priceLamports, 5_000_000);

  const customRegistry = new ToolProviderRegistry().register(
    new SolanaAuditProvider({
      devnetRpcUrl: "https://mock.local",
      fetchImpl: async (_url, init) => {
        const body = JSON.parse(String(init?.body)) as { method: string };
        if (body.method === "getBalance") {
          return new Response(JSON.stringify({ jsonrpc: "2.0", result: { value: 1_000_000 } }));
        }
        if (body.method === "getAccountInfo") {
          return new Response(JSON.stringify({ jsonrpc: "2.0", result: { value: null } }));
        }
        if (body.method === "getTokenAccountsByOwner") {
          return new Response(JSON.stringify({ jsonrpc: "2.0", result: { value: [] } }));
        }
        return new Response(JSON.stringify({ jsonrpc: "2.0", result: [] }));
      },
    })
  );
  const res = await customRegistry.execute("solana_audit", {
    address: "11111111111111111111111111111111",
  });
  assert.equal(res.slug, "solana_audit");

  await assert.rejects(
    () => registry.execute("rogue_tool", {}),
    (err: unknown) => err instanceof ProviderError && err.code === "UNKNOWN_TOOL" && err.statusCode === 404
  );
});
