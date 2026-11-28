import { z } from "zod";
import {
  DEFAULT_PROVIDER_TIMEOUT_MS,
  ProviderError,
  fetchWithTimeout,
  resolveTimeoutMs,
  type FetchLike,
  type McpToolProvider,
  type ToolExecutionContext,
  type ToolExecutionResult,
} from "./types";

export const ELEVENLABS_MAX_CHARS = 300;
const DEFAULT_VOICE_ID = "21m00Tcm4TlvDq8ikWAM";
const DEFAULT_MODEL_ID = "eleven_multilingual_v2";
const DEFAULT_ELEVENLABS_BASE_URL = "https://api.elevenlabs.io/v1";

export const ElevenLabsInputSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Text to synthesize is required")
    .max(
      ELEVENLABS_MAX_CHARS,
      `Demo mode limits ElevenLabs TTS to ${ELEVENLABS_MAX_CHARS} characters per call`
    ),
  voiceId: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{8,64}$/, "Invalid ElevenLabs voice ID format")
    .optional(),
  modelId: z.string().trim().min(1).max(64).optional(),
});

export type ElevenLabsInput = z.infer<typeof ElevenLabsInputSchema>;

export interface ElevenLabsOutput {
  audioBase64: string;
  mimeType: "audio/mpeg";
  byteLength: number;
  charCount: number;
  voiceId: string;
  modelId: string;
}

export interface ElevenLabsProviderOptions {
  apiKey?: string;
  defaultVoiceId?: string;
  defaultModelId?: string;
  apiBaseUrl?: string;
  fetchImpl?: FetchLike;
}

export class ElevenLabsProvider implements McpToolProvider<ElevenLabsInput, ElevenLabsOutput> {
  readonly slug = "elevenlabs_tts" as const;
  readonly name = "ElevenLabs Voice TTS";
  readonly inputSchema = ElevenLabsInputSchema;

  private readonly apiKey?: string;
  private readonly defaultVoiceId?: string;
  private readonly defaultModelId: string;
  private readonly apiBaseUrl: string;
  private readonly fetchImpl: FetchLike;

  constructor(options: ElevenLabsProviderOptions = {}) {
    this.apiKey = options.apiKey ?? process.env.ELEVENLABS_API_KEY;
    this.defaultVoiceId = options.defaultVoiceId ?? process.env.ELEVENLABS_VOICE_ID;
    this.defaultModelId = options.defaultModelId ?? DEFAULT_MODEL_ID;
    this.apiBaseUrl = (options.apiBaseUrl ?? DEFAULT_ELEVENLABS_BASE_URL).replace(/\/+$/, "");
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async execute(
    rawInput: unknown,
    context: ToolExecutionContext = {}
  ): Promise<ToolExecutionResult<ElevenLabsOutput>> {
    const startMs = Date.now();
    const parsed = this.inputSchema.safeParse(rawInput);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? "Invalid ElevenLabs TTS input";
      throw new ProviderError("VALIDATION_ERROR", msg, 400);
    }

    const apiKey = (this.apiKey ?? process.env.ELEVENLABS_API_KEY)?.trim();
    if (!apiKey) {
      throw new ProviderError(
        "CONFIG_MISSING",
        "ELEVENLABS_API_KEY is not configured on the gateway server",
        503
      );
    }

    const input = parsed.data;
    const voiceId =
      input.voiceId ||
      this.defaultVoiceId?.trim() ||
      process.env.ELEVENLABS_VOICE_ID?.trim() ||
      DEFAULT_VOICE_ID;
    const modelId = input.modelId || this.defaultModelId;
    const timeoutMs = resolveTimeoutMs(context.timeoutMs, DEFAULT_PROVIDER_TIMEOUT_MS);

    const response = await fetchWithTimeout(
      this.fetchImpl,
      `${this.apiBaseUrl}/text-to-speech/${encodeURIComponent(voiceId)}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
          "xi-api-key": apiKey,
        },
        body: JSON.stringify({
          text: input.text,
          model_id: modelId,
        }),
      },
      timeoutMs,
      "ElevenLabs"
    );

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new ProviderError(
        "UPSTREAM_ERROR",
        `ElevenLabs returned HTTP ${response.status}: ${detail.slice(0, 240)}`,
        502
      );
    }

    const audioBuffer = Buffer.from(await response.arrayBuffer());
    if (audioBuffer.byteLength === 0) {
      throw new ProviderError("UPSTREAM_ERROR", "ElevenLabs returned empty audio output", 502);
    }

    return {
      slug: this.slug,
      output: {
        audioBase64: audioBuffer.toString("base64"),
        mimeType: "audio/mpeg",
        byteLength: audioBuffer.byteLength,
        charCount: input.text.length,
        voiceId,
        modelId,
      },
      cached: false,
      latencyMs: Date.now() - startMs,
    };
  }
}
