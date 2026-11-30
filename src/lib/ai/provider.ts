/**
 * AI provider abstraction. The application never talks to a model directly:
 * it calls `extractIncident`, which routes to whichever provider is
 * configured. Providers:
 *
 *  1. OpenAI-compatible chat API   (OPENAI_API_KEY)
 *  2. Gemini (OpenAI-compatible)   (GEMINI_API_KEY)
 *  3. OpenRouter                   (OPENROUTER_API_KEY)
 *  4. Deterministic rule-based extractor (always available fallback)
 *
 * Set AI_PROVIDER=openai|gemini|openrouter|rules to override auto-detection
 * (useful when several keys are configured at once).
 *
 * All provider output is validated with the strict Zod schema before use;
 * invalid or failed LLM responses fall back to the rule-based extractor.
 */
import { extractedIncidentSchema, toExtractedIncident, type ExtractedIncidentRaw } from "@/lib/ai/schemas";
import { extractWithRules } from "@/lib/ai/rule-based-extractor";
import type { ExtractedIncident } from "@/types/domain";

export type ProviderName = "openai" | "gemini" | "openrouter" | "rules";

export interface IncidentExtractionProvider {
  readonly name: ProviderName;
  extract(text: string): Promise<ExtractedIncident>;
}

const SYSTEM_PROMPT = `You are an operations coordinator for a small manufacturing company.
A supervisor dictated an operational update. Extract structured information.
Rules:
- Use ONLY information present in the text. If something is not stated, use null or an empty array — never guess.
- category must be one of: MACHINE_BREAKDOWN, MATERIAL_SHORTAGE, PRODUCTION_DELAY, QUALITY_ISSUE, LABOUR_ISSUE, GENERAL.
- department must be one of: PRODUCTION, MAINTENANCE, INVENTORY, QUALITY, MANAGEMENT (or null).
- urgency.level must be one of: LOW, MEDIUM, HIGH, CRITICAL.
- machineRef: the machine as referenced in the text (e.g. "Machine 3", "injection press"), not a database code.
- affectedOrderRefs: order references as mentioned (product names, quantities, order numbers).
- suggestedActions: 2-4 concrete next steps implied by the update.
- missingInfo: important questions the update leaves open.
- ambiguities: anything unclear or conflicting in the update.
Respond with JSON only, matching this shape:
{"category":"...","title":"...","description":"...","machineRef":string|null,"cause":string|null,"affectedOrderRefs":string[],"affectedQty":number|null,"deadlineHint":string|null,"department":string|null,"urgency":{"level":"...","reason":string|null},"suggestedActions":[{"title":"...","description":"..."}],"missingInfo":string[],"ambiguities":string[]}`;

/** Strip markdown code fences some models wrap JSON in. */
function stripCodeFences(content: string): string {
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/.exec(content.trim());
  return fenced ? fenced[1] : content;
}

/**
 * Any OpenAI-compatible chat-completions endpoint: OpenAI, Gemini's
 * compatibility layer and OpenRouter all speak this protocol.
 */
class OpenAICompatibleProvider implements IncidentExtractionProvider {
  constructor(
    readonly name: Exclude<ProviderName, "rules">,
    private apiKey: string,
    private baseUrl: string,
    private model: string,
    private extraHeaders: Record<string, string> = {},
  ) {}

  /**
   * POST with bounded retry on transient failures (429 / 5xx) — e.g. Gemini's
   * "high demand" 503s or OpenRouter's shared free-pool 429s.
   */
  private async postWithRetry(text: string, attempts = 3): Promise<Response> {
    let last: Response | null = null;
    for (let i = 0; i < attempts; i++) {
      if (i > 0) await new Promise((r) => setTimeout(r, 1000 * 2 ** (i - 1)));
      const res = await fetch(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`,
          ...this.extraHeaders,
        },
        body: JSON.stringify({
          model: this.model,
          temperature: 0,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "user", content: text },
          ],
        }),
        signal: AbortSignal.timeout(60_000),
      });
      if (res.status !== 429 && res.status < 500) return res;
      last = res;
    }
    return last!;
  }

  async extract(text: string): Promise<ExtractedIncident> {
    const res = await this.postWithRetry(text);
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`${this.name} provider responded with HTTP ${res.status}: ${detail.slice(0, 300)}`);
    }
    const body = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = body.choices?.[0]?.message?.content;
    if (!content) throw new Error(`${this.name} provider returned an empty response`);

    let parsed: unknown;
    try {
      parsed = JSON.parse(stripCodeFences(content));
    } catch {
      throw new Error(`${this.name} provider returned invalid JSON`);
    }
    const validated = extractedIncidentSchema.safeParse(parsed);
    if (!validated.success) {
      throw new Error(`${this.name} output failed validation: ${validated.error.issues[0]?.message ?? "unknown"}`);
    }
    return toExtractedIncident(validated.data, "llm");
  }
}

class RuleBasedProvider implements IncidentExtractionProvider {
  readonly name = "rules" as const;

  async extract(text: string): Promise<ExtractedIncident> {
    // Synchronous logic wrapped to satisfy the provider contract.
    return extractWithRules(text);
  }
}

function createOpenAIProvider(): IncidentExtractionProvider | null {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;
  const baseUrl = process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1";
  const model = process.env.OPENAI_MODEL ?? "gpt-4o-mini";
  return new OpenAICompatibleProvider("openai", apiKey, baseUrl, model);
}

function createGeminiProvider(): IncidentExtractionProvider | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  // Google's OpenAI-compatible endpoint
  const baseUrl = process.env.GEMINI_BASE_URL ?? "https://generativelanguage.googleapis.com/v1beta/openai";
  const model = process.env.GEMINI_MODEL ?? "gemini-2.0-flash";
  return new OpenAICompatibleProvider("gemini", apiKey, baseUrl, model);
}

function createOpenRouterProvider(): IncidentExtractionProvider | null {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return null;
  const baseUrl = process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1";
  const model = process.env.OPENROUTER_MODEL ?? "openai/gpt-4o-mini";
  return new OpenAICompatibleProvider("openrouter", apiKey, baseUrl, model, {
    "HTTP-Referer": "http://localhost:3000",
    "X-Title": "Floorpulse",
  });
}

const ruleProvider = new RuleBasedProvider();

const PROVIDER_FACTORIES: Record<Exclude<ProviderName, "rules">, () => IncidentExtractionProvider | null> = {
  openai: createOpenAIProvider,
  gemini: createGeminiProvider,
  openrouter: createOpenRouterProvider,
};

/** Returns the configured provider (AI_PROVIDER override, else auto-detect). */
export function getExtractionProvider(): IncidentExtractionProvider {
  const forced = process.env.AI_PROVIDER as ProviderName | undefined;
  if (forced === "rules") return ruleProvider;
  if (forced && forced in PROVIDER_FACTORIES) {
    const provider = PROVIDER_FACTORIES[forced]();
    if (provider) return provider;
    console.warn(`[ai] AI_PROVIDER=${forced} is set but its key is missing; falling back to auto-detection.`);
  }
  return createOpenAIProvider() ?? createGeminiProvider() ?? createOpenRouterProvider() ?? ruleProvider;
}

/**
 * Extract with graceful degradation: if the configured (LLM) provider fails,
 * fall back to the rule-based extractor and note the degradation.
 */
export async function extractIncident(text: string): Promise<{ incident: ExtractedIncident; degraded: boolean; error?: string }> {
  const provider = getExtractionProvider();
  if (provider.name === "rules") {
    return { incident: await provider.extract(text), degraded: false };
  }
  try {
    return { incident: await provider.extract(text), degraded: false };
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown error";
    console.error("[ai] extraction failed, falling back to rules:", message);
    return { incident: await ruleProvider.extract(text), degraded: true, error: message };
  }
}

/** Validate arbitrary JSON against the strict schema (used by tests). */
export function validateExtractionJson(json: unknown): ExtractedIncidentRaw | null {
  const result = extractedIncidentSchema.safeParse(json);
  return result.success ? result.data : null;
}
