## Model routing & lessons (workspace-level)

- **Routing policy:** `~/Sites/blueflyio/.agents/context/model-routing-policy.yaml`
  (provider-agnostic: Anthropic / OpenAI / Google / local-via-LiteLLM; tiers cheap/standard/premium)
- **Lessons learned:** `~/Sites/blueflyio/.agents/rules/AGENT-LESSONS-LEARNED.md`
  (failure patterns + surgical fix recipes — read BEFORE mutating composer, services.yml, libraries.yml, or core.extension)
- **OSSA role manifests:** `~/Sites/blueflyio/.agents/manifests/<role>/manifest.ossa.yaml`
- **Operating rule:** Do NOT default to premium-tier (Opus / GPT-5 / Gemini 2.5 Pro) for audit, summary, or routine code review. Use cheap or standard. Premium requires declared reason + budget.

<!-- Generated from OSSA manifest - DO NOT EDIT MANUALLY -->

<!-- To update, modify the OSSA manifest and regenerate -->



# Dev environment tips

- Review the OSSA manifest for tool configurations
- Ensure all required dependencies are installed
- Configure environment variables as needed

# Testing instructions

- Run all tests before committing: `npm test`
- Ensure code coverage meets project standards
- Validate against OSSA schema: `ossa validate manifest.yaml`

# PR instructions

- Follow conventional commit format
- Include tests for new features
- Update documentation as needed
- Ensure CI passes before requesting review
