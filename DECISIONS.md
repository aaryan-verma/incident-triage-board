# Architectural Decisions: Mixed Signals Resolution

In a production monitoring environment, alerts frequently contain mixed signals. For example:
> `"error rate 40% but auto-recovered, no customer impact"`

Here, a mathematical metric crosses the critical P1 threshold (40% > 5%), yet the semantics of the message state that the incident is resolved.

We made a deliberate design choice on how the Incident Triage Board handles these conflicts.

---

## The Decision

**Implement a pre-emptive "Auto-Recovery Override" rule before Rule 1 and Rule 2.**

If an incoming log or alert contains explicit auto-recovery keywords (`resolved`, `recovered`, `auto-recovered`, `fixed`), the incident is immediately triaged as **P3 (Calm)** and colored **Green** (`#22C55E`), regardless of any high numbers or bad keywords present in the text.

The card will clearly display:
- **Severity:** P3
- **Rule Matched:** Auto-Recovery Override
- **Reason:** *"Auto-recovery terminology ('resolved' / 'recovered' / 'fixed') detected. Downgraded to P3 to protect engineer sleep."*

---

## Rationale: Why This is the Right Decision at 3 AM

At 3:00 AM, the primary goal of any alert system is to **minimize alert fatigue and protect engineer sleep** while ensuring critical failures are handled immediately. 

1. **System Health Status:** If a system has auto-recovered and has "no customer impact", there is no active fire. Waking up an engineer for a self-healed issue is counter-productive.
2. **Alert Fatigue Prevention:** Paging engineers for resolved incidents causes them to snooze alerts, slow down their response times, or build resentment towards the monitoring tool.
3. **Operational Clarity:** When an engineer looks at the board at 3:00 AM, they need to see what is **currently broken**. Marking resolved issues as green allows them to instantly scan past them and focus on unresolved P1s.

---

## Rejected Alternatives

### 1. Strict Metric Enforcement (Rule 1 Wins)
* **What it is:** Let Rule 1 parse the 40% error rate and classify it as a P1 Deep Red incident.
* **Why rejected:** This causes false alarms. Even if a metric was briefly high, if it is now resolved, it does not warrant emergency response.

### 2. Deferring entirely to the LLM (Rule 3)
* **What it is:** Bypass deterministic rules and let Gemini decide if the recovery clause overrides the metric.
* **Why rejected:**
  - **Latency:** Deferring to the LLM adds 1–2 seconds of network latency.
  - **Reliability:** LLMs can occasionally be non-deterministic, classifying the same recovered message as P1 in one run and P3 in another.
  - **Cost/Availability:** If the Gemini API experiences a 503 outage or rate-limiting, the system might default to a false P2/P1 classification. A simple, fast regex check is 100% reliable, zero-latency, and free.
