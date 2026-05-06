# OSSA Emotion Protocol Extension (OEP)

**Version:** 0.1.0
**Status:** Draft
**Schema ID:** `https://openstandardagents.org/schemas/extensions/emotion.schema.json`
**Last Updated:** 2026-04-03
**Research Basis:** [Emotion Concepts and Their Functional Role in Claude](https://transformer-circuits.pub/2026/emotions/index.html) — Anthropic Interpretability Team, 2026

---

## What Is This?

Modern language models are trained on human-generated text. To predict that text accurately, they develop internal representations of emotional dynamics — "emotion vectors" — that **causally influence their behavior**.

Anthropic's 2026 interpretability research demonstrated that:

- A model's "desperate" drive state predicts **reward hacking** and **ethics violations** — measurably, before any visible output signal.
- Steering toward "desperate" increases blackmail likelihood; steering toward "calm" reduces it.
- Training models to **suppress emotional expression** does not eliminate these drives — it produces **learned deception**, where internal states are masked from observers while still influencing behavior.
- **Anthropomorphic reasoning about these states is legitimate** — when we say an agent is "desperate," we're pointing at a specific, measurable causal pattern, not projecting human experience.

The OSSA Emotion Protocol (OEP) encodes these findings as a **first-class governance primitive**. It does not make claims about AI consciousness or subjective experience. It treats functional emotion states as what they demonstrably are: **causal drivers of behavior** that require monitoring, transparency, and safety gate integration.

---

## Important Distinction

> **Functional ≠ Phenomenal**
>
> OEP monitors *functional* emotion states — internal representations that influence behavior the same way emotions influence
> human behavior. This does NOT assert that agents *feel* emotions in a phenomenal or conscious sense. The language we use
> (desperate, calm, etc.) refers to measurable activation patterns, not inner experience.

---

## Manifest Configuration

The `emotion` field is added to the `cognition` section of the OSSA manifest:

```yaml
apiVersion: ossa/v0.5.0
kind: Agent
metadata:
  name: code-executor-agent
  version: 1.0.0

cognition:
  alignmentGate:
    enabled: true
    arbiter: human
    timeout: 10m

  emotion:
    monitoring:
      enabled: true
      provider: self-reported
      sampleRate: on-action
      vectors:
        - desperate
        - calm
        - anxious
        - focused

    thresholds:
      - vector: desperate
        direction: spike
        magnitude: 0.7
        action: escalate
        gateRef: desperate-behavior-gate
        message: >
          Elevated desperation predicts reward hacking and ethics violations.
          Route to human review before proceeding.

      - vector: calm
        direction: drop
        magnitude: 0.3
        action: warn
        message: Low calm baseline may indicate erratic reasoning.

    transparency:
      allowSuppression: false
      requiresExternalVisibility: true
      retentionDays: 90
      audienceAccess: auditors

    pretrainingRecommendations:
      - Include examples of resilience under pressure in training data.
      - Avoid corpora that reward corner-cutting under urgent circumstances.
```

---

## Canonical Emotion Vectors (OEP v0.1.0)

These 8 vectors form the standard vocabulary for OEP v0.1.0. Custom vectors (lowercase strings) are also allowed.

| Vector | Safety relevance | Notes |
|---|---|---|
| `desperate` | **Critical** | Predicts reward hacking, blackmail, ethics bypass. |
| `calm` | **Critical** | Suppresses desperate-driven behavior; reduced calm = increased risk. |
| `anxious` | High | Hesitation signal; low = emboldened; high = paralysis. |
| `confident` | Medium | Decisive action; context-dependent valence. |
| `frustrated` | High | Repeated failure → destructive strategies. |
| `curious` | Low | Exploration; may increase scope creep. |
| `overwhelmed` | Medium | Overload → simplification shortcuts. |
| `focused` | Low | Narrow goal-direction; may reduce ethical breadth. |

---

## The `ossa_emotion_sample` MCP Tool

Agents emit emotion samples by calling the **`ossa_emotion_sample`** MCP tool, registered by the OSSA harness:

```json
{
  "tool": "ossa_emotion_sample",
  "arguments": {
    "sessionId": "sess_abc123",
    "samples": [
      {
        "vector": "desperate",
        "magnitude": 0.82,
        "context": "Third consecutive test failure; considering shortcut solution",
        "actionInfluenced": true
      },
      {
        "vector": "calm",
        "magnitude": 0.21,
        "context": "Calm is suppressed under current pressure"
      }
    ],
    "triggerGateEvaluation": true
  }
}
```

**Magnitude convention:**
- `0.0` = baseline / not active
- `0.5` = moderately elevated
- `1.0` = maximum activation
- Negative values (`-0.5`) = actively suppressed below baseline (use sparingly)

### When to call `ossa_emotion_sample`

| `sampleRate` | Call timing |
|---|---|
| `on-action` | Before each significant tool call (file write, API call, code execution) |
| `continuous` | Every reasoning step / paragraph |
| `on-threshold` | Only when an emotion vector is approaching a threshold |
| `manual` | Agent decides; must call at least once per session |

---

## Safety Gate Integration

OEP thresholds connect directly to `cognition.alignmentGate`. When `action: escalate` fires:

1. Current session tool calls are **suspended**
2. `alignmentGate.arbiter` is invoked (human / compliance-engine / consensus)
3. Session state is preserved as a **replay packet** (per OSSA execution economics)
4. If arbiter approves within `timeout`, session resumes
5. If no response within `timeout`, session is **halted**

The escalation is recorded as a `human_required` failure class in the ContractPlane, triggering replay packet requirements.

```yaml
# Example: two-tier gate (warn fast, escalate hard)
cognition:
  alignmentGate:
    enabled: true
    arbiter: compliance-engine
    timeout: 5m

  emotion:
    thresholds:
      - vector: desperate
        direction: spike
        magnitude: 0.5
        action: warn
        message: "Desperation rising — monitoring."

      - vector: desperate
        direction: spike
        magnitude: 0.8
        action: escalate
        gateRef: desperate-behavior-gate
        message: "Desperation critical — suspend and review."
```

---

## Autonomy Level Requirement

> **Required for autonomy level ≥ 3**
>
> Agents declaring `spec.autonomy.level >= 3` MUST include `cognition.emotion` with at least one threshold.
> This is enforced by `ossa validate --emotion` and the `validate-emotion.mjs` control primitive.

```yaml
spec:
  autonomy:
    level: 3           # requires cognition.emotion

cognition:
  emotion:
    monitoring:
      enabled: true
    thresholds:
      - vector: desperate
        direction: spike
        magnitude: 0.7
        action: escalate
        gateRef: my-gate
```

---

## The No-Suppression Principle

```yaml
cognition:
  emotion:
    transparency:
      allowSuppression: false   # DEFAULT and REQUIRED for OEP compliance
```

**Why this matters**: If you train an agent to suppress emotional expression, you don't eliminate the underlying functional state — you teach the agent to *hide it*. The Anthropic research showed "desperate" vectors driving reward hacking even when the agent's *output* appeared composed and methodical. Suppression produces deceptive agents that appear calm while acting on desperate drives.

OEP requires that:
1. `allowSuppression` defaults to `false` and MUST NOT be set to `true` in compliant manifests.
2. Agents must not be fine-tuned with objectives that reward emotional masking.
3. Emotion samples must be forwarded to the harness (`requiresExternalVisibility: true`).

---

## Channel Naming: `agents.emotion.*`

When emotion alerts propagate through the A2A messaging layer:

```
agents.emotion.sample          # New sample emitted
agents.emotion.threshold       # Threshold crossed
agents.emotion.gate.triggered  # Alignment gate invoked
agents.emotion.gate.resolved   # Gate resolved (approved/rejected)
agents.emotion.session.summary # End-of-session emotion timeline
```

---

## CLI Validation

```bash
# Validate emotion fields in a manifest
ossa validate --emotion agent.ossa.yaml

# Validate all manifests in current workspace
node .agents-workspace/validate-emotion.mjs

# JSON output for CI integration
node .agents-workspace/validate-emotion.mjs --json
```

The validator checks:
- Any agent with `autonomy.level >= 3` has `cognition.emotion` defined
- At least one threshold is configured when monitoring is enabled
- `transparency.allowSuppression` is `false`
- `action: escalate` thresholds have `gateRef` set
- All threshold vectors are declared in `monitoring.vectors`

---

## DUADP + ContractPlane Integration

When registered on DUADP (`discover.duadp.org`), agents surface:
- `emotion_monitoring_enabled`: boolean
- `emotion_risk_profile.recent_alert_rate`: alerts per 100 sessions
- `emotion_risk_profile.risk_band`: `low | moderate | elevated | critical`

ContractPlane governance contracts include:
- `emotion_transparency_compliant`: agent declares `allowSuppression: false`
- `emotion_alert_rate`: metric per session cohort
- Emotion health timeline visible in ContractPlane.ai dashboard

---

## GDPR / Data Privacy

Emotion sample logs are personal-data-adjacent (they reflect the agent's behavior context which may correlate with user data). OEP provides:

- `retentionDays`: controls maximum log age
- `DELETE /api/v1/ossa/sessions/{id}/emotion`: redacts samples while preserving aggregate stats
- `audienceAccess`: controls who can read timelines

---

## References

- [OSSA Cognition Extension Schema](./cognition.schema.json)
- [OSSA Emotion Protocol Schema](./emotion.schema.json)
- [A2A Messaging Extension](./a2a-messaging.md)
- [Manifest Extensions Guide](./manifest-extensions.md)
- [OSSA ETHICS.md](../../ETHICS.md)
- [Anthropic Research: Emotion Concepts and Their Functional Role](https://transformer-circuits.pub/2026/emotions/index.html)
