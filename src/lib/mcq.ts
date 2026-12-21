export interface ParsedMCQ {
  correct: string;
  options: Record<"A" | "B" | "C" | "D", string>;
}

export function extractMCQ(answer?: string | null): ParsedMCQ | null {
  if (!answer) return null;
  const trimmed = answer.trim();
  if (!trimmed.startsWith("{") || !trimmed.endsWith("}")) return null;
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && parsed.options) {
      return {
        correct: String(parsed.correct || ""),
        options: {
          A: String(parsed.options.A || ""),
          B: String(parsed.options.B || ""),
          C: String(parsed.options.C || ""),
          D: String(parsed.options.D || ""),
        },
      };
    }
  } catch {
    return null;
  }
  return null;
}
