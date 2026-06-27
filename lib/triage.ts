import { GoogleGenAI } from "@google/genai";
import { createLogger } from "@/lib/logger";

const logger = createLogger("triage-engine");

export interface TriageEvaluation {
  severity: "P1" | "P2" | "P3";
  color: string;
  rgb: [number, number, number];
  rule: string;
  reason: string;
}

export interface TriageRule {
  name: string;
  evaluate(message: string): Promise<TriageEvaluation | null> | TriageEvaluation | null;
}

// Global RGB constants
const AMBER: [number, number, number] = [255, 191, 0];
const DEEP_RED: [number, number, number] = [139, 0, 0];
const GREEN: [number, number, number] = [34, 197, 94];   // #22c55e (calm)
const ORANGE: [number, number, number] = [249, 115, 22]; // #f97316 (warning/medium)
const RED: [number, number, number] = [239, 68, 68];     // #ef4444 (urgent)

// Blends two RGB colors linearly
function blendRGB(low: [number, number, number], high: [number, number, number], fraction: number): [number, number, number] {
  const f = Math.max(0, Math.min(1, fraction));
  return [
    Math.round(low[0] + (high[0] - low[0]) * f),
    Math.round(low[1] + (high[1] - low[1]) * f),
    Math.round(low[2] + (high[2] - low[2]) * f)
  ];
}

// Helper to convert RGB to HEX
function rgbToHex(rgb: [number, number, number]): string {
  return "#" + rgb.map(x => {
    const hex = x.toString(16);
    return hex.length === 1 ? "0" + hex : hex;
  }).join("");
}

// Parses the error rate from string, looking for a number associated with percent or error rate labels
function parseErrorRate(text: string): number | null {
  const errorRateMatch = text.match(/error\s*rate\s*(?:is|of)?\s*(-?\d+(?:\.\d+)?)/i);
  if (errorRateMatch) return parseFloat(errorRateMatch[1]);
  
  const percentMatch = text.match(/(-?\d+(?:\.\d+)?)\s*(?:%|percent)/i);
  if (percentMatch) return parseFloat(percentMatch[1]);
  
  return null;
}

// Parses the latency from string, looking for a number associated with ms or latency labels
function parseLatency(text: string): number | null {
  const msMatch = text.match(/(-?\d+(?:\.\d+)?)\s*ms/i);
  if (msMatch) return parseFloat(msMatch[1]);
  
  const latencyMatch = text.match(/latency\s*(?:is|of)?\s*(-?\d+(?:\.\d+)?)/i);
  if (latencyMatch) return parseFloat(latencyMatch[1]);
  
  return null;
}

/**
 * SRP: Auto-Recovery Rule is solely responsible for checking auto-resolution indicators
 */
export class AutoRecoveryRule implements TriageRule {
  name = "Auto-Recovery Override";

  evaluate(message: string): TriageEvaluation | null {
    const isAutoRecovered = /\b(resolved|recovered|auto-recovered|fixed)\b/i.test(message);
    if (isAutoRecovered) {
      logger.info("Auto-Recovery Override triggered: Message contains resolution terms");
      return {
        severity: "P3",
        color: rgbToHex(GREEN),
        rgb: GREEN,
        rule: this.name,
        reason: "Auto-recovery terminology ('resolved' / 'recovered' / 'fixed') detected. Downgraded to P3 to protect engineer sleep."
      };
    }
    return null;
  }
}

/**
 * SRP: ErrorRateRule evaluates error rate metrics
 */
export class ErrorRateRule implements TriageRule {
  name = "Rule 1 (Error Rate Threshold)";

  evaluate(message: string): TriageEvaluation | null {
    const errorRate = parseErrorRate(message);
    if (errorRate !== null && errorRate > 5.0) {
      const threshold = 5.0;
      const ceiling = 100.0;
      const span = ceiling - threshold;
      const fraction = span > 0 ? (errorRate - threshold) / span : 1.0;
      const rgb = blendRGB(AMBER, DEEP_RED, fraction);
      
      logger.info(`Rule 1 matched: Error rate (${errorRate}%) is above threshold (5.0%). Triaged as P1.`);
      return {
        severity: "P1",
        color: rgbToHex(rgb),
        rgb,
        rule: this.name,
        reason: `Error rate of ${errorRate}% exceeds P1 threshold of 5.0%.`
      };
    }
    return null;
  }
}

/**
 * SRP: LatencyRule evaluates response time/latency metrics
 */
export class LatencyRule implements TriageRule {
  name = "Rule 1 (Latency Threshold)";

  evaluate(message: string): TriageEvaluation | null {
    const latency = parseLatency(message);
    if (latency !== null && latency > 1000.0) {
      const threshold = 1000.0;
      const ceiling = 5000.0;
      const span = ceiling - threshold;
      const fraction = span > 0 ? (latency - threshold) / span : 1.0;
      const rgb = blendRGB(AMBER, DEEP_RED, fraction);

      logger.info(`Rule 1 matched: Latency (${latency}ms) is above threshold (1000ms). Triaged as P1.`);
      return {
        severity: "P1",
        color: rgbToHex(rgb),
        rgb,
        rule: this.name,
        reason: `Latency of ${latency}ms exceeds P1 threshold of 1000ms.`
      };
    }
    return null;
  }
}

/**
 * SRP: KeywordRule scans for known outage terms
 */
export class KeywordRule implements TriageRule {
  name = "Rule 2 (Keyword Match)";

  evaluate(message: string): TriageEvaluation | null {
    const keywordMatch = message.match(/\b(timeout|503|oom|panic)\b/i);
    if (keywordMatch) {
      logger.info(`Rule 2 matched: Detected keyword '${keywordMatch[0]}'. Triaged as P2.`);
      return {
        severity: "P2",
        color: rgbToHex(AMBER),
        rgb: AMBER,
        rule: this.name,
        reason: `Known bad keyword '${keywordMatch[0]}' detected in alert.`
      };
    }
    return null;
  }
}

/**
 * SRP: LLMUrgencyRule rates urgency of general logs using Gemini
 * DIP: Decoupled from global environment variables by accepting apiKey in the constructor
 */
export class LLMUrgencyRule implements TriageRule {
  name = "Rule 3 (LLM Analysis)";
  private apiKey?: string;

  constructor(apiKey?: string) {
    this.apiKey = apiKey;
  }

  async evaluate(message: string): Promise<TriageEvaluation | null> {
    if (!this.apiKey) {
      logger.warn("Rule 3 execution bypassed: GEMINI_API_KEY is not defined. Falling back to P2.");
      return {
        severity: "P2",
        color: rgbToHex(ORANGE),
        rgb: ORANGE,
        rule: "Rule 3 Fallback (API Key Missing)",
        reason: "Gemini API key is not configured. Defaulting to P2 warning."
      };
    }

    try {
      const ai = new GoogleGenAI({ apiKey: this.apiKey });
      const prompt = `You are a system triage assistant. Analyze this raw log/alert message and rate how urgent the wording sounds on a scale from 1 (completely calm, routine info, resolved) to 10 (extremely urgent, critical system outage, immediate attention required).
      
Do not evaluate mathematical thresholds or check keywords like OOM, timeout, 503, or panic, as those have been handled by deterministic stages. Focus entirely on the semantics, context, and tone of the message.

Respond ONLY with a JSON object in the following format:
{
  "score": number, // integer from 1 to 10
  "reason": "a short single-sentence explanation of the urgency score"
}

Message: "${message}"`;

      logger.debug("Executing Content Generation call via Gemini...");
      const response = await ai.models.generateContent({
        model: "gemini-flash-latest",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          temperature: 0.1
        }
      });

      const text = response.text?.trim() || "{}";
      const result = JSON.parse(text);
      const score = Math.max(1, Math.min(10, typeof result.score === "number" ? result.score : 5));
      const reason = result.reason || `LLM rated urgency as ${score}/10.`;

      let severity: "P1" | "P2" | "P3" = "P3";
      let rgb: [number, number, number];

      if (score >= 8) {
        severity = "P1";
        const fraction = (score - 8) / 2;
        rgb = blendRGB(ORANGE, RED, fraction);
      } else if (score >= 4) {
        severity = "P2";
        const fraction = (score - 4) / 3;
        rgb = blendRGB(GREEN, ORANGE, fraction);
      } else {
        severity = "P3";
        const fraction = (score - 1) / 3;
        rgb = blendRGB(GREEN, ORANGE, fraction * 0.3);
      }

      logger.info(`Rule 3 classification succeeded: score = ${score}/10, severity = ${severity}`);

      return {
        severity,
        color: rgbToHex(rgb),
        rgb,
        rule: this.name,
        reason: `${reason} (Urgency: ${score}/10)`
      };

    } catch (llmError: unknown) {
      const err = llmError as Error;
      logger.error("Gemini API call failed during Rule 3 evaluation. Triggering fallback.", err);
      
      let errorDetail = err.message || "Unknown error";
      if (errorDetail.startsWith("{") || errorDetail.includes('"error"')) {
        try {
          const parsed = JSON.parse(errorDetail.substring(errorDetail.indexOf("{")));
          if (parsed.error && parsed.error.message) {
            errorDetail = parsed.error.message;
          }
        } catch {
          // Fallback to substring matching if JSON parsing fails
        }
      }

      if (errorDetail.includes("API key not valid") || errorDetail.includes("API_KEY_INVALID")) {
        errorDetail = "Invalid API Key configured.";
      } else if (errorDetail.includes("quota") || errorDetail.includes("429")) {
        errorDetail = "API Rate Limit or Quota Exceeded.";
      } else if (errorDetail.includes("demand") || errorDetail.includes("503")) {
        errorDetail = "Model is currently experiencing high demand.";
      }

      const fallbackRGB: [number, number, number] = [107, 114, 128]; // Neutral gray (#6b7280)
      return {
        severity: "P2",
        color: rgbToHex(fallbackRGB),
        rgb: fallbackRGB,
        rule: "Rule 3 Fallback (API Error)",
        reason: `LLM evaluation unavailable (API Error: ${errorDetail}). Defaulted to neutral P2.`
      };
    }
  }
}

/**
 * OCP: The TriageEngine is open for extension (we can inject new TriageRules) 
 * but closed for modification (the pipeline executor stays identical).
 */
export class TriageEngine {
  private rules: TriageRule[];

  constructor(rules: TriageRule[]) {
    this.rules = rules;
  }

  async evaluate(message: string): Promise<TriageEvaluation> {
    for (const rule of this.rules) {
      logger.debug(`Evaluating rule pipeline node: ${rule.name}`);
      const result = await rule.evaluate(message);
      if (result !== null) {
        logger.info(`Rule '${rule.name}' matched message. Evaluation complete.`);
        return result;
      }
    }

    const defaultRGB: [number, number, number] = [107, 114, 128];
    return {
      severity: "P3",
      color: rgbToHex(defaultRGB),
      rgb: defaultRGB,
      rule: "Default Catch-All",
      reason: "Payload did not match any mathematical thresholds, keywords, or LLM urgencies."
    };
  }
}
