# Protecting the main branch

The repository currently has no active repository ruleset. The GitHub integration used for this project can read rulesets but does not have administration permission to create or edit branch protection. This document is a configuration checklist, not proof that protection is enabled.

In GitHub, open **Settings → Rules → Rulesets** (or **Settings → Branches** for classic protection) and create a ruleset targeting the `main` branch with:

- Require a pull request before merging.
- Require the `Validate Leo application / validate` status check.
- Require `Dependency Audit` and `CodeQL` checks if they are reported for the pull request.
- Require the branch to be up to date before merging.
- Block force pushes and branch deletion.
- Do not allow bypass actors for ordinary updates.

After saving, verify the ruleset is active and that a test pull request cannot merge while a required check is failing. GitHub may display the check name with a workflow prefix; select the exact status check reported by a successful run.
