/**
 * AI provider abstraction. The application never talks to a model directly:
 * it calls `extractIncident`, which routes to whichever provider is
 * configured. Providers:
 *
 *  1. OpenAI-compatible chat API (when OPENAI_API_KEY is set)
 *  2. Deterministic rule-based extractor (always available fallback)
 *
 * All provider output is validated with the strict Zod schema before use;
 * invalid or failed LLM responses fall back to the rule-based extractor.
 */
import { extractedIncidentSchema, toExtractedIncident, type ExtractedIncidentRaw } from "@/lib/ai/schemas";
import { extractWithRules } from "@/lib/ai/rule-based-extractor";
import type { ExtractedIncident } from "@/types/domain";

export interface IncidentExtractionProvider {
  readonly name: "openai" | "rules";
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

class OpenAIProvider implements IncidentExtractionProvider {
  readonly name = "openai" as const;

  constructor(
    private apiKey: string,
    private baseUrl: string,
    private model: string,
  ) {}

  async extract(text: string): Promise<ExtractedIncident> {
    const res = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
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
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) {
      throw new Error(`AI provider responded with HTTP ${res.status}`);
    }
    const body = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = body.choices?.[0]?.message?.content;
    if (!content) throw new Error("AI provider returned an empty response");

    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      throw new Error("AI provider returned invalid JSON");
    }
    const validated = extractedIncidentSchema.safeParse(parsed);
    if (!validated.success) {
      throw new Error(`AI output failed validation: ${validated.error.issues[0]?.message ?? "unknown"}`);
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
  return new OpenAIProvider(apiKey, baseUrl, model);
}

const ruleProvider = new RuleBasedProvider();

/** Returns the configured provider, or the deterministic fallback. */
export function getExtractionProvider(): IncidentExtractionProvider {
  return createOpenAIProvider() ?? ruleProvider;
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
