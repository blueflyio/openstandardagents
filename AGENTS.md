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

<!-- To update, modify the OSSA manifest and regenerate -->

## Branch Policy

- Local default branch is `release/v*.x`, never `main`.
- Feature and bugfix branches are created from the active `release/v*.x` branch.
- `main` is protected and must stay read-only for local development.
- Only `release/v*.x` may be merged into `main`.

### If A Local `main` Branch Exists
- Stop and do not make any new commits on `main`.
- Inspect divergence between `main` and the active `release/v*.x` branch before changing anything.
- Preserve both sides first by creating local backup branches.
- Move unique work from `main` back onto `release/v*.x` with a merge or cherry-picks (no reset --hard, rebase, or force push).
- After verifying `release/v*.x` contains the needed work, delete the local `main` branch.
