/** Minimal OpenAI client (server-only) for agent-config assistance.
 *  Key: API_KEY_GPT. Model: GPT_MODEL or "gpt-4o". */

const BASE = "https://api.openai.com/v1";

function apiKey(): string {
  const k = process.env.API_KEY_GPT;
  if (!k) throw new Error("API_KEY_GPT is not set in the environment.");
  return k;
}
function model(): string {
  return process.env.GPT_MODEL || "gpt-4o";
}

interface ChatMessage {
  role: "system" | "user";
  content: string;
}

async function chat(messages: ChatMessage[], json: boolean): Promise<string> {
  const res = await fetch(`${BASE}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: model(),
      messages,
      temperature: 0.7,
      ...(json ? { response_format: { type: "json_object" } } : {}),
    }),
    cache: "no-store",
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`OpenAI ${res.status}: ${text.slice(0, 400)}`);
  }
  const data = JSON.parse(text);
  return data.choices?.[0]?.message?.content ?? "";
}

export interface GeneratedAgentConfig {
  businessName?: string;
  prompt: string;
  questions: string[];
  customFields: {
    name: string;
    type: "string" | "number" | "boolean" | "enum";
    description?: string;
    choices?: string[];
  }[];
  knowledgeBaseSuggestion?: string;
}

const GEN_SYSTEM = `You are an expert at configuring AI phone agents that qualify B2B leads.
Given a short description of a business (and optionally an industry), produce a JSON object with EXACTLY these keys:
- "businessName": string (the business name if inferable, else "").
- "prompt": a complete, professional voice-agent instruction script in English. Include clearly labeled sections: IDENTITY, OPENING, OBJECTIVE, QUALIFYING QUESTIONS, OBJECTION HANDLING, CLOSING, and RULES. The agent's goal is to QUALIFY the lead (not hard-sell) and capture data. Use the dynamic variables {{lead_name}} and {{business_name}} where appropriate. Keep calls short and ask one question at a time.
- "questions": array of 3-6 concise qualifying questions (strings).
- "customFields": array of objects { "name": snake_case string, "type": one of "string"|"number"|"boolean"|"enum", "description": short string, "choices": array of strings ONLY when type is "enum" }. Include the key data points to extract from the call (do NOT include qualification_score, interest_level, or qualified — those are always captured automatically).
- "knowledgeBaseSuggestion": a short paragraph suggesting what reference info (products, pricing, FAQs) the user should paste as the agent's knowledge base.
Return ONLY valid JSON. No markdown, no commentary.`;

export async function generateAgentConfig(
  brief: string,
  industry?: string
): Promise<GeneratedAgentConfig> {
  const user =
    `Business description:\n${brief}` +
    (industry ? `\n\nIndustry: ${industry}` : "");
  const content = await chat(
    [
      { role: "system", content: GEN_SYSTEM },
      { role: "user", content: user },
    ],
    true
  );
  const parsed = JSON.parse(content);
  return {
    businessName: typeof parsed.businessName === "string" ? parsed.businessName : "",
    prompt: typeof parsed.prompt === "string" ? parsed.prompt : "",
    questions: Array.isArray(parsed.questions)
      ? parsed.questions.filter((q: unknown) => typeof q === "string")
      : [],
    customFields: Array.isArray(parsed.customFields)
      ? parsed.customFields
          .filter((c: { name?: unknown }) => c && typeof c.name === "string")
          .map((c: { name: string; type?: string; description?: string; choices?: unknown }) => ({
            name: c.name,
            type: ["string", "number", "boolean", "enum"].includes(c.type as string)
              ? (c.type as GeneratedAgentConfig["customFields"][number]["type"])
              : "string",
            description: typeof c.description === "string" ? c.description : undefined,
            choices: Array.isArray(c.choices)
              ? (c.choices as unknown[]).filter((x) => typeof x === "string") as string[]
              : undefined,
          }))
      : [],
    knowledgeBaseSuggestion:
      typeof parsed.knowledgeBaseSuggestion === "string"
        ? parsed.knowledgeBaseSuggestion
        : undefined,
  };
}

/** Short free-text suggestion for a single field. */
export async function suggestField(field: string, context: string): Promise<string> {
  const content = await chat(
    [
      {
        role: "system",
        content:
          "You help write configuration for an AI phone agent that qualifies B2B leads. Reply with concise, ready-to-paste plain text for the requested field only. No preamble.",
      },
      { role: "user", content: `Field: ${field}\nContext: ${context}` },
    ],
    false
  );
  return content.trim();
}
