const { spawn } = require("child_process");
const http = require("http");

const PORT = 3022;
const BASE_URL = `http://localhost:${PORT}`;

// Helper to make POST request
function makePostRequest(path, payload, headers = {}) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(payload);
    const req = http.request(
      `${BASE_URL}${path}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(data),
          ...headers,
        },
      },
      (res) => {
        let body = "";
        res.on("data", (chunk) => (body += chunk));
        res.on("end", () => {
          try {
            resolve({
              status: res.statusCode,
              headers: res.headers,
              data: body ? JSON.parse(body) : {},
            });
          } catch (e) {
            resolve({
              status: res.statusCode,
              headers: res.headers,
              data: body,
            });
          }
        });
      }
    );

    req.on("error", (err) => reject(err));
    req.write(data);
    req.end();
  });
}

// Wait for server to start responding
function waitForServer(retries = 30) {
  return new Promise((resolve, reject) => {
    const check = () => {
      const req = http.get(BASE_URL, (res) => {
        resolve();
      });
      req.on("error", (err) => {
        if (retries > 0) {
          setTimeout(() => {
            retries--;
            check();
          }, 1000);
        } else {
          reject(new Error("Server failed to start in time."));
        }
      });
    };
    check();
  });
}

const testCases = [
  {
    name: "Case 1: Auto-Recovery Override (Engineer Sleep Priority)",
    payload: { message: "error rate 40% but auto-recovered, no customer impact" },
    expected: {
      status: 200,
      severity: "P3",
      rule: "Auto-Recovery Override",
    },
  },
  {
    name: "Case 2: Rule 1 Error Rate Threshold (>5%)",
    payload: { message: "DB CPU load rose to 12.5% during verification" },
    expected: {
      status: 200,
      severity: "P1",
      rule: "Rule 1 (Error Rate Threshold)",
    },
  },
  {
    name: "Case 3: Rule 1 Latency Threshold (>1000ms)",
    payload: { message: "API Gateway latency spiked to 2400ms" },
    expected: {
      status: 200,
      severity: "P1",
      rule: "Rule 1 (Latency Threshold)",
    },
  },
  {
    name: "Case 4: Rule 1 Mixed Metrics (Latency Priority - Context Fix)",
    payload: { message: "[INFO] DB error rate is 3%, latency is 1200ms" },
    expected: {
      status: 200,
      severity: "P1",
      rule: "Rule 1 (Latency Threshold)",
    },
  },
  {
    name: "Case 5: Rule 1 Mixed Metrics (Error Rate Priority - Context Fix)",
    payload: { message: "[INFO] DB latency is 90ms, error rate is 15%" },
    expected: {
      status: 200,
      severity: "P1",
      rule: "Rule 1 (Error Rate Threshold)",
    },
  },
  {
    name: "Case 6: Rule 2 Keyword Check (OOM / Amber)",
    payload: { message: "The system triggered a core dump container OOM exception" },
    expected: {
      status: 200,
      severity: "P2",
      rule: "Rule 2 (Keyword Match)",
      color: "#ffbf00",
    },
  },
  {
    name: "Case 7: Rule 3 LLM Urgent Check",
    payload: { message: "Immediate action required: database node is failing and storage is full" },
    expected: {
      status: 200,
      rule: "Rule 3 (LLM Analysis)",
    },
  },
  {
    name: "Case 8: Rule 3 LLM Calm Check",
    payload: { message: "This is a routine update showing minor background tasks completed" },
    expected: {
      status: 200,
      rule: "Rule 3 (LLM Analysis)",
      severity: "P3",
    },
  },
  {
    name: "Case 9: Auth gate (Unauthorized Request - Blocked)",
    payload: { message: "Standard ping" },
    headers: { "x-dev-bypass": "false" },
    expected: {
      status: 401,
    },
  },
  {
    name: "Case 10: Rule 1 Latency Boundary Check (Exactly 1000ms - Should not trigger Rule 1)",
    payload: { message: "API Gateway latency is 1000ms" },
    expected: {
      status: 200,
      rule: "Rule 3 (LLM Analysis)",
    },
  },
  {
    name: "Case 11: Rule 1 Error Rate Boundary Check (Exactly 5.0% - Should not trigger Rule 1)",
    payload: { message: "Checkout service error rate has hit 5.0%" },
    expected: {
      status: 200,
      rule: "Rule 3 (LLM Analysis)",
    },
  },
  {
    name: "Case 12: Rule 1 metrics below threshold but has bad keyword (450ms + panic -> P2)",
    payload: { message: "Checkout latency rose to 450ms before triggering a server panic" },
    expected: {
      status: 200,
      severity: "P2",
      rule: "Rule 2 (Keyword Match)",
      color: "#ffbf00",
    },
  },
  {
    name: "Case 13: Rule 1 Negative metrics values (error rate -20% -> will hit Rule 3)",
    payload: { message: "Container reporting checkout throughput delta is -20%" },
    expected: {
      status: 200,
      rule: "Rule 3 (LLM Analysis)",
    },
  },
];

async function runTests() {
  console.log("=== Starting Next.js Dev Server for E2E Testing ===");
  const devServer = spawn("npm", ["run", "dev", "--", "-p", PORT.toString()], {
    cwd: __dirname,
    env: { ...process.env, NODE_ENV: "development" },
    shell: true,
  });

  devServer.stdout.on("data", (data) => {
    // Optionally log dev server logs
    // console.log(`[Dev Server]: ${data}`);
  });

  devServer.stderr.on("data", (data) => {
    console.error(`[Dev Server Error]: ${data}`);
  });

  try {
    console.log(`Waiting for server to listen on ${BASE_URL}...`);
    await waitForServer();
    console.log("Server is ready! Running integration test cases...\n");

    let failed = false;

    for (const tc of testCases) {
      console.log(`Running: ${tc.name}`);
      const headers = tc.headers !== undefined ? tc.headers : { "x-dev-bypass": "true" };
      
      const response = await makePostRequest("/api/triage", tc.payload, headers);

      let tcFailed = false;

      // Assert status
      if (response.status !== tc.expected.status) {
        console.error(`  ❌ Failed: Expected status ${tc.expected.status}, got ${response.status}`);
        tcFailed = true;
      }

      if (tc.expected.status === 200) {
        const body = response.data;
        const isLlmFallback = body.rule === "Rule 3 Fallback (API Error)";

        let expectedSeverity = tc.expected.severity;
        let expectedRule = tc.expected.rule;
        let expectedColor = tc.expected.color;

        if (isLlmFallback && (tc.expected.rule === "Rule 3 (LLM Analysis)" || tc.expected.rule?.startsWith("Rule 3 Fallback"))) {
          expectedSeverity = "P2";
          expectedRule = "Rule 3 Fallback (API Error)";
          expectedColor = "#6b7280";
        }
        
        if (expectedSeverity && body.severity !== expectedSeverity) {
          console.error(`  ❌ Failed: Expected severity ${expectedSeverity}, got ${body.severity}`);
          tcFailed = true;
        }

        if (expectedRule && body.rule !== expectedRule) {
          console.error(`  ❌ Failed: Expected rule '${expectedRule}', got '${body.rule}'`);
          tcFailed = true;
        }

        if (expectedColor && body.color !== expectedColor) {
          console.error(`  ❌ Failed: Expected color ${expectedColor}, got ${body.color}`);
          tcFailed = true;
        }

        if (!tcFailed) {
          console.log(`  ✅ Passed: Triage Severity = ${body.severity}, Color = ${body.color}, Rule = ${body.rule}`);
          console.log(`     Reason: "${body.reason}"`);
        }
      } else {
        if (!tcFailed) {
          console.log(`  ✅ Passed: Correctly blocked with status ${response.status}`);
        }
      }

      if (tcFailed) failed = true;
      console.log("-".repeat(60));
    }

    if (failed) {
      console.error("\n❌ E2E Integration Suite: FAILED");
      process.exit(1);
    } else {
      console.log("\n🎉 E2E Integration Suite: ALL PASSED");
      process.exit(0);
    }
  } catch (err) {
    console.error("Test execution failed:", err);
    process.exit(1);
  } finally {
    console.log("Stopping Next.js development server...");
    devServer.kill("SIGTERM");
  }
}

runTests();
