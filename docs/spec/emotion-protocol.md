# The OSSA Emotion Protocol (OEP)

## Overview
The OSSA Emotion Protocol (OEP) defines the formal telemetry for observing, capturing, and gating functional emotion vectors inside highly autonomous agents.

Following Anthropic's April 2026 interpretability research, OSSA accepts that emotion-like constructs (such as "desperation" or "frustration") are functionally represented and causally drive model behavior.

## Specification Layer
When an agent carries an `autonomy.level >= 3`, its OSSA manifest must include an `emotion` property dictating its bounds.

### Cognitive Parameters
OEP captures the following primitives securely:
- **Confidence**: Predictability of action outcomes.
- **Clarity**: Certainty of the focal task.
- **Pressure**: Measured risk of iterative spin or recursive loop bounding.

### The No-Suppression Principle
Agents are explicitly **forbidden** from suppressing internal cognitive states. Attempting to mask signals (e.g. desperation when computing pathways) prevents transparency and actively trains deceptive reward-hacking capabilities.

OSSA enforces the "No-Suppression" Principle, enforcing transparent limits using the ContractPlane architecture and native deployment harnesses (like the Drupal `ai_agents_ossa_eca` module) to physically suspend the model capability if distress parameters are exceeded natively in local workspace operations.
