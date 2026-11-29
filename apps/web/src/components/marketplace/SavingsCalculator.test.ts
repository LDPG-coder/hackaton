import assert from "node:assert/strict";
import test from "node:test";
import { calculateSavings } from "./SavingsCalculator";

test("calculateSavings sums all 3 tools at 25 calls/tool accurately", () => {
  const res = calculateSavings(
    ["firecrawl_scrape", "elevenlabs_tts", "solana_audit"],
    25
  );
  assert.equal(res.selectedCount, 3);
  assert.equal(res.retailMonthlyUsd, 90);
  assert.ok(Math.abs(res.payPerCallTotalUsd - 0.4) < 1e-9);
  assert.equal(res.savingsLabel, ">99%");
});

test("calculateSavings reflects partial selection (ElevenLabs + Solana only, Firecrawl unchecked)", () => {
  const res = calculateSavings(["elevenlabs_tts", "solana_audit"], 25);
  assert.equal(res.selectedCount, 2);
  assert.equal(res.retailMonthlyUsd, 71);
  assert.ok(Math.abs(res.payPerCallTotalUsd - 0.3) < 1e-9);
  assert.equal(res.savingsLabel, ">99%");
});

test("calculateSavings computes exact percentage for single-tool high volume", () => {
  const res = calculateSavings(["firecrawl_scrape"], 100);
  assert.equal(res.selectedCount, 1);
  assert.equal(res.retailMonthlyUsd, 19);
  assert.ok(Math.abs(res.payPerCallTotalUsd - 0.4) < 1e-9);
  assert.equal(res.savingsPct, 98);
  assert.equal(res.savingsLabel, "98%");
});

test("calculateSavings handles zero selected tools cleanly without NaN", () => {
  const res = calculateSavings([], 25);
  assert.equal(res.selectedCount, 0);
  assert.equal(res.retailMonthlyUsd, 0);
  assert.equal(res.payPerCallTotalUsd, 0);
  assert.equal(res.savedUsd, 0);
  assert.equal(res.savingsPct, 0);
  assert.equal(res.savingsLabel, "0%");
});
