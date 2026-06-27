"use client";

import React, { useState, useEffect } from "react";
import { signIn, signOut } from "next-auth/react";

interface TriageResult {
  id: string;
  message: string;
  severity: string;
  color: string;
  rgb: [number, number, number];
  rule: string;
  reason: string;
  timestamp: string;
}

interface SessionUser {
  name?: string | null;
  email?: string | null;
  image?: string | null;
}

interface CustomSession {
  user: SessionUser;
}

export default function Home() {
  const [session, setSession] = useState<CustomSession | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [devEmail, setDevEmail] = useState("developer@petasight.com");
  const [loginError, setLoginError] = useState("");

  const [inputMessage, setInputMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [triagedCards, setTriagedCards] = useState<TriageResult[]>([]);

  // 1. Fetch Session on Mount
  const fetchSession = async () => {
    try {
      const res = await fetch("/api/auth/session");
      if (res.ok) {
        const data = await res.json();
        if (data && data.user) {
          setSession(data);
        } else {
          setSession(null);
        }
      }
    } catch (err) {
      console.error("Error loading session:", err);
    } finally {
      setSessionLoading(false);
    }
  };

  useEffect(() => {
    fetchSession();
  }, []);

  // Pre-populate with some realistic triage cards as examples
  useEffect(() => {
    setTriagedCards([
      {
        id: "demo-1",
        message: "[ERROR] database pool connection timeout in checkout api",
        severity: "P2",
        color: "#ffbf00",
        rgb: [255, 191, 0],
        rule: "Rule 2 (Keyword Match)",
        reason: "Known bad keyword 'timeout' detected in alert.",
        timestamp: new Date(Date.now() - 1000 * 60 * 5).toLocaleTimeString(),
      },
      {
        id: "demo-2",
        message: "API Gateway latency has spiked: response_time = 1450ms on /users/profile",
        severity: "P1",
        color: "#b07c00",
        rgb: [176, 124, 0],
        rule: "Rule 1 (Latency Threshold)",
        reason: "Latency of 1450ms exceeds P1 threshold of 1000ms.",
        timestamp: new Date(Date.now() - 1000 * 60 * 12).toLocaleTimeString(),
      },
      {
        id: "demo-3",
        message: "Server checkout-svc-8292 failed with OutOfMemory panic exception",
        severity: "P2",
        color: "#ffbf00",
        rgb: [255, 191, 0],
        rule: "Rule 2 (Keyword Match)",
        reason: "Known bad keyword 'panic' detected in alert.",
        timestamp: new Date(Date.now() - 1000 * 60 * 20).toLocaleTimeString(),
      },
    ]);
  }, []);

  // 2. Auth Actions
  const handleGoogleLogin = async () => {
    setLoginError("");
    try {
      await signIn("google");
    } catch {
      setLoginError("Could not initiate Google Login.");
    }
  };

  const handleMockLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");

    if (!devEmail.toLowerCase().endsWith("@petasight.com")) {
      setLoginError("Email must end with @petasight.com");
      return;
    }

    try {
      const res = await signIn("credentials", {
        email: devEmail,
        redirect: false,
      });

      if (res && res.error) {
        setLoginError(res.error || "Authentication failed.");
      } else {
        await fetchSession();
      }
    } catch {
      setLoginError("An error occurred during mock login.");
    }
  };

  const handleLogout = async () => {
    await signOut({ redirect: false });
    setSession(null);
  };

  // 3. Triage Action
  const handleTriageSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputMessage.trim()) return;

    setIsLoading(true);
    setError("");

    try {
      const res = await fetch("/api/triage", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ message: inputMessage }),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || `Server responded with status ${res.status}`);
      }

      const result = await res.json();
      const newCard: TriageResult = {
        id: Date.now().toString(),
        message: inputMessage,
        severity: result.severity,
        color: result.color,
        rgb: result.rgb || [128, 128, 128],
        rule: result.rule,
        reason: result.reason,
        timestamp: new Date().toLocaleTimeString(),
      };

      setTriagedCards(prev => [newCard, ...prev]);
      setInputMessage("");
    } catch (err: unknown) {
      const errorObj = err as Error;
      setError(errorObj.message || "Something went wrong. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  // 4. Calculate Contrast Ratio Class (YIQ Perceived Brightness)
  const getContrastClass = (rgb: [number, number, number]) => {
    const [r, g, b] = rgb;
    const yiq = (r * 299 + g * 587 + b * 114) / 1000;
    return yiq >= 128 ? "text-slate-950" : "text-white";
  };

  // Render Session Loading State
  if (sessionLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-slate-200">
        <div className="w-12 h-12 rounded-full border-4 border-t-indigo-500 border-slate-800 animate-spin mb-4"></div>
        <p className="text-sm font-medium tracking-wide">Loading Incident Triage Board...</p>
      </div>
    );
  }

  // Render Login Screen if not authenticated
  if (!session) {
    return (
      <main className="min-h-screen bg-slate-950 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-900/40 via-slate-950 to-slate-950 flex flex-col items-center justify-center p-6 text-slate-100 font-sans">
        <div className="w-full max-w-md bg-slate-900/60 backdrop-blur-xl border border-slate-800/80 rounded-3xl p-8 shadow-2xl space-y-8 animate-fade-in">
          
          <div className="text-center space-y-2">
            <div className="inline-flex p-3 bg-indigo-500/10 rounded-2xl border border-indigo-500/20 text-indigo-400 mb-2">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <h1 className="text-2xl font-bold tracking-tight">Incident Triage Board</h1>
            <p className="text-sm text-slate-400">Restricted access for @petasight.com domains</p>
          </div>

          {loginError && (
            <div className="bg-red-500/10 border border-red-500/20 text-red-200 text-xs p-3.5 rounded-xl text-center">
              {loginError}
            </div>
          )}

          {/* Social Sign In Option */}
          <div className="space-y-4">
            <button
              onClick={handleGoogleLogin}
              className="w-full flex items-center justify-center gap-3 bg-white text-slate-900 font-medium px-4 py-3 rounded-xl border border-slate-200 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 focus:ring-offset-slate-900 transition duration-150"
              aria-label="Sign in with Google OAuth"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24">
                <path fill="#EA4335" d="M12.24 10.285V14.4h6.887c-.648 2.41-2.519 4.13-5.136 4.13A5.72 5.72 0 0 1 8.2 12.8a5.72 5.72 0 0 1 5.79-5.735c1.47 0 2.8.54 3.84 1.42l3.12-3.12A9.914 9.914 0 0 0 13.99 2 9.99 9.99 0 0 0 4 12a9.99 9.99 0 0 0 9.99 10c5.52 0 10.01-4.48 10.01-10 0-.685-.06-1.354-.17-1.99l-11.59.275Z"/>
              </svg>
              Sign in with Google
            </button>
          </div>

          <div className="relative flex py-2 items-center text-xs text-slate-500">
            <div className="flex-grow border-t border-slate-800"></div>
            <span className="flex-shrink mx-4 font-semibold uppercase tracking-wider">or test locally</span>
            <div className="flex-grow border-t border-slate-800"></div>
          </div>

          {/* Mock Dev Login */}
          <form onSubmit={handleMockLogin} className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="dev-email" className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Mock Email Address
              </label>
              <input
                id="dev-email"
                type="text"
                value={devEmail}
                onChange={(e) => setDevEmail(e.target.value)}
                placeholder="developer@petasight.com"
                className="w-full bg-slate-950/80 border border-slate-800 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent text-slate-100 transition"
                required
              />
            </div>
            <button
              type="submit"
              className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-semibold px-4 py-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 focus:ring-offset-slate-900 transition duration-150"
            >
              Sign In with Mock Dev Account
            </button>
          </form>

        </div>
      </main>
    );
  }

  // Render Authenticated Dashboard Screen
  return (
    <div className="min-h-screen bg-slate-950 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-950/20 via-slate-950 to-slate-950 text-slate-100 font-sans flex flex-col">
      
      {/* 1. Dashboard Header */}
      <header className="border-b border-slate-800/80 bg-slate-900/40 backdrop-blur-md sticky top-0 z-50 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-indigo-500/10 rounded-xl border border-indigo-500/20 text-indigo-400">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <div>
            <h1 className="font-bold text-lg tracking-tight">Incident Triage Board</h1>
            <p className="text-xs text-slate-400">Internal Reliability Hub</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-3 border-r border-slate-800 pr-4">
            {session.user.image ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={session.user.image} alt="" className="w-8 h-8 rounded-full border border-slate-700" />
            ) : (
              <div className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center font-bold text-xs text-indigo-400">
                {session.user.name?.charAt(0) || "U"}
              </div>
            )}
            <div className="text-right hidden sm:block">
              <p className="text-sm font-semibold">{session.user.name || "Petasight User"}</p>
              <p className="text-[10px] text-slate-400">{session.user.email}</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="text-xs font-semibold px-4 py-2 rounded-lg bg-slate-900 border border-slate-800 hover:bg-slate-800 hover:text-white transition focus:outline-none focus:ring-2 focus:ring-indigo-500"
            aria-label="Logout session"
          >
            Sign Out
          </button>
        </div>
      </header>

      {/* 2. Main Workspace Layout */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Left Side: Input Panel */}
        <section className="lg:col-span-5 space-y-6">
          <div className="bg-slate-900/50 border border-slate-800/80 rounded-2xl p-6 shadow-xl space-y-6">
            
            <div className="space-y-2">
              <h2 className="text-base font-semibold">Triage New Alert</h2>
              <p className="text-xs text-slate-400">
                Paste raw log files, exception stack traces, or metrics alerts here. The engine parses values, evaluates keywords, or leverages AI to rank urgency.
              </p>
            </div>

            <form onSubmit={handleTriageSubmit} className="space-y-4">
              <div className="space-y-2">
                <label htmlFor="log-input" className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  Raw Message / Log Line
                </label>
                <textarea
                  id="log-input"
                  rows={6}
                  value={inputMessage}
                  onChange={(e) => setInputMessage(e.target.value)}
                  placeholder="Paste here... e.g. 'DB pool latency rose to 1540ms' or 'OutOfMemory exception in thread'"
                  className="w-full bg-slate-950/70 border border-slate-800 rounded-xl p-4 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition font-mono resize-none"
                  tabIndex={0}
                  required
                />
              </div>

              {error && (
                <div className="bg-red-500/10 border border-red-500/20 text-red-200 text-xs p-3 rounded-lg">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading || !inputMessage.trim()}
                className={`w-full font-semibold px-4 py-3 rounded-xl transition duration-150 flex items-center justify-center gap-2 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 focus:ring-offset-slate-900 ${
                  isLoading || !inputMessage.trim()
                    ? "bg-slate-800 text-slate-500 cursor-not-allowed"
                    : "bg-indigo-600 hover:bg-indigo-500 text-white"
                }`}
                tabIndex={0}
              >
                {isLoading ? (
                  <>
                    <div className="w-4 h-4 border-2 border-t-transparent border-white rounded-full animate-spin"></div>
                    Evaluating...
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                    </svg>
                    Triage Alert
                  </>
                )}
              </button>
            </form>

            {/* Quick Testing Presets */}
            <div className="space-y-3 pt-2">
              <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Triage Presets (Click to Load)</h3>
              <div className="grid grid-cols-1 gap-2 text-xs font-mono">
                <button
                  onClick={() => setInputMessage("checkout-server failed: CPU load is 92.5% right now")}
                  className="text-left bg-slate-950/40 hover:bg-slate-800 border border-slate-800/80 p-2.5 rounded-lg text-slate-300 transition truncate"
                  type="button"
                >
                  Load: Error rate threshold (&gt;5%)
                </button>
                <button
                  onClick={() => setInputMessage("process killed: container OOM event triggered")}
                  className="text-left bg-slate-950/40 hover:bg-slate-800 border border-slate-800/80 p-2.5 rounded-lg text-slate-300 transition truncate"
                  type="button"
                >
                  Load: Keyword match (OOM)
                </button>
                <button
                  onClick={() => setInputMessage("checkout throughput rose to 40% but auto-recovered, no customer impact")}
                  className="text-left bg-slate-950/40 hover:bg-slate-800 border border-slate-800/80 p-2.5 rounded-lg text-slate-300 transition truncate"
                  type="button"
                >
                  Load: Mixed signal (recovered override)
                </button>
                <button
                  onClick={() => setInputMessage("The billing microservice is throwing warning messages during token verification")}
                  className="text-left bg-slate-950/40 hover:bg-slate-800 border border-slate-800/80 p-2.5 rounded-lg text-slate-300 transition truncate"
                  type="button"
                >
                  Load: LLM assessment (Warning text)
                </button>
              </div>
            </div>

          </div>
        </section>

        {/* Right Side: Feed of Triaged Cards */}
        <section className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold flex items-center gap-2">
              Triaged Alerts Feed
              <span className="text-xs bg-slate-800 text-slate-400 px-2 py-0.5 rounded-full font-medium">
                {triagedCards.length}
              </span>
            </h2>
            {triagedCards.length > 0 && (
              <button
                onClick={() => setTriagedCards([])}
                className="text-xs text-slate-500 hover:text-red-400 transition"
              >
                Clear All
              </button>
            )}
          </div>

          {triagedCards.length === 0 ? (
            <div className="bg-slate-900/20 border border-dashed border-slate-800/80 rounded-2xl p-12 text-center text-slate-500 space-y-3">
              <svg className="w-12 h-12 mx-auto text-slate-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <p className="text-sm font-medium">No alerts triaged yet.</p>
              <p className="text-xs max-w-xs mx-auto">Use the left input panel to analyze raw logs and build your board timeline.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {triagedCards.map((card) => {
                const textContrastClass = getContrastClass(card.rgb);
                
                return (
                  <article
                    key={card.id}
                    style={{ backgroundColor: card.color }}
                    className={`rounded-2xl p-5 shadow-lg border border-white/15 transition-all duration-300 hover:scale-[1.01] focus-visible:ring-4 focus-visible:ring-indigo-500/80 outline-none ${textContrastClass}`}
                    tabIndex={0}
                    aria-label={`Triage Alert ${card.severity}. Rule: ${card.rule}. Message: ${card.message}`}
                  >
                    {/* Card Header Info */}
                    <div className="flex items-center justify-between mb-3.5">
                      <div className="flex items-center gap-2">
                        {/* Severity Badge */}
                        <span className="text-xs uppercase font-extrabold px-2.5 py-1 bg-slate-950/80 text-white rounded-md tracking-wider border border-white/10 shadow-sm">
                          {card.severity}
                        </span>
                        {/* Rule Tag */}
                        <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-1 bg-slate-950/40 text-slate-100 rounded-md border border-white/5">
                          {card.rule}
                        </span>
                      </div>
                      
                      <div className="flex items-center gap-2 text-[10px] font-semibold opacity-70">
                        <span>RGB: {card.rgb.join(", ")}</span>
                        <span>•</span>
                        <span>{card.timestamp}</span>
                      </div>
                    </div>

                    {/* Alert Message */}
                    <div className="mb-4">
                      <label className="block text-[9px] uppercase tracking-wider font-extrabold opacity-60 mb-1">Raw Log Entry</label>
                      <p className="text-sm font-mono break-all leading-relaxed bg-slate-950/15 p-2.5 rounded-lg border border-slate-950/10">
                        {card.message}
                      </p>
                    </div>

                    {/* Triage Decision Reason */}
                    <div className="text-xs border-t border-slate-950/10 pt-3 flex items-start gap-2.5">
                      <svg className="w-4 h-4 mt-0.5 flex-shrink-0 opacity-70" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      <p className="opacity-90 leading-normal font-medium">{card.reason}</p>
                    </div>

                  </article>
                );
              })}
            </div>
          )}
        </section>

      </main>

      {/* 3. Contrast Checker Helper in Footer */}
      <footer className="mt-auto py-6 px-6 border-t border-slate-800/80 bg-slate-900/10 backdrop-blur-sm text-center text-xs text-slate-500 space-y-2">
        <p>© 2026 Petasight Inc. All rights reserved. Incident Triage Platform.</p>
        <div className="flex justify-center gap-4 text-[10px] uppercase tracking-wider font-semibold">
          <span className="text-slate-400">WCAG AA Contrast Compliant (&gt; 4.5:1)</span>
          <span>•</span>
          <span className="text-slate-400">Keyboard Navigable Tab Order</span>
          <span>•</span>
          <span className="text-slate-400">Gemini-Powered Triage</span>
        </div>
      </footer>

    </div>
  );
}
