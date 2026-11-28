import assert from "node:assert/strict";
import test from "node:test";
import {
  createNoStoreSupabaseFetch,
  getSupabaseAdminClient,
  resetSupabaseAdminClient,
} from "./supabase-client";

test("createNoStoreSupabaseFetch enforces cache: no-store while preserving init options", async () => {
  const captured: Array<{ input: RequestInfo | URL; init?: RequestInit }> = [];
  const wrapped = createNoStoreSupabaseFetch(async (input, init) => {
    captured.push({ input, init });
    return new Response("{}", { status: 200 });
  });

  await wrapped("https://example.supabase.co/rest/v1/call_receipts");
  await wrapped("https://example.supabase.co/rest/v1/call_receipts", {
    method: "GET",
    cache: "force-cache",
    headers: { apikey: "test-key" },
  });

  assert.equal(captured.length, 2);
  assert.equal(captured[0]?.init?.cache, "no-store");
  assert.equal(captured[1]?.init?.cache, "no-store");
  assert.equal(captured[1]?.init?.method, "GET");
  assert.deepEqual(captured[1]?.init?.headers, { apikey: "test-key" });
});

test("getSupabaseAdminClient routes PostgREST queries through fetch with cache: no-store", async () => {
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const capturedInits: Array<RequestInit | undefined> = [];

  try {
    resetSupabaseAdminClient();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://mock.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "mock-service-role-key";
    globalThis.fetch = async (_input, init) => {
      capturedInits.push(init);
      return new Response("[]", {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };

    const client = getSupabaseAdminClient();
    assert.ok(client, "Expected Supabase client to be created when env vars are set");

    const { error } = await client.from("call_receipts").select("*").limit(1);
    assert.equal(error, null);
    assert.equal(capturedInits.length, 1);
    assert.equal(capturedInits[0]?.cache, "no-store");
  } finally {
    globalThis.fetch = originalFetch;
    if (originalUrl === undefined) {
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    } else {
      process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
    }
    if (originalKey === undefined) {
      delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    } else {
      process.env.SUPABASE_SERVICE_ROLE_KEY = originalKey;
    }
    resetSupabaseAdminClient();
  }
});
