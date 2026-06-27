import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { createLogger } from "@/lib/logger";
import {
  TriageEngine,
  AutoRecoveryRule,
  ErrorRateRule,
  LatencyRule,
  KeywordRule,
  LLMUrgencyRule
} from "@/lib/triage";

const logger = createLogger("triage-api");

// Instantiate the triage engine polymorphic pipeline
// DIP: Rules and dependency parameters are injected at startup
const triageEngine = new TriageEngine([
  new AutoRecoveryRule(),
  new ErrorRateRule(),
  new LatencyRule(),
  new KeywordRule(),
  new LLMUrgencyRule(process.env.GEMINI_API_KEY)
]);

export async function POST(req: NextRequest) {
  try {
    logger.info("POST /api/triage - Processing triage request");

    // 1. Session & Domain Check
    const session = await auth();
    const isDevBypass = process.env.NODE_ENV === "development" && req.headers.get("x-dev-bypass") === "true";
    
    logger.debug("Authentication parameters:", {
      userEmail: session?.user?.email,
      isDevBypass,
      nodeEnv: process.env.NODE_ENV
    });

    if (!isDevBypass && (!session || !session.user?.email || !session.user.email.toLowerCase().endsWith("@petasight.com"))) {
      logger.warn(`Unauthorized triage access attempt: ${session?.user?.email || "No session metadata"}`);
      return NextResponse.json({ error: "Unauthorized. Access restricted to @petasight.com domains." }, { status: 401 });
    }

    // 2. Body validation
    const body = await req.json();
    const { message } = body;
    if (!message || typeof message !== "string") {
      logger.error("Request validation failed: message parameter is missing or not a string");
      return NextResponse.json({ error: "Message is required and must be a string." }, { status: 400 });
    }

    const trimmedMsg = message.trim();
    logger.info(`Delegating message (length: ${trimmedMsg.length} chars) to decoupled TriageEngine`);

    // 3. Delegate to the SOLID pipeline engine
    const evaluation = await triageEngine.evaluate(trimmedMsg);

    logger.info(`Triage evaluation complete. Severity: ${evaluation.severity}, Rule: ${evaluation.rule}`);
    return NextResponse.json(evaluation);

  } catch (error: unknown) {
    const err = error as Error;
    logger.error("Unhandled server exception in triage route POST handler:", err);
    return NextResponse.json({ error: err.message || "Internal server error" }, { status: 500 });
  }
}
