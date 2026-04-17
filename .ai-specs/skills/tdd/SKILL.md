---
name: tdd-orchestrator
description: >
  Run the full TDD cycle for a set of user stories — discovery, story parsing, red-green-refactor
  per story, uncle-bob review loop, coverage delta, and final report. Use this skill whenever
  the user wants to implement tests for user stories or features using TDD, including phrases
  like "TDD @file.md", "implement tests for these user stories", "follow TDD for this feature",
  "write TDD tests for this", "run TDD on these stories", "I want to implement tests for this",
  or "use TDD to cover these acceptance criteria". Also trigger when the user types
  "TDD <path>" or references a user stories file alongside a TDD intent.
---

# TDD Orchestrator Skill

Invoke the `tdd-orchestrator` agent with the user-stories file the user referenced.

## Steps

1. Identify the **user_stories_file** from the user's message:
   - Look for a `@<path>` reference (e.g. `@testing-user-stories.md`).
   - If no explicit path is given, ask the user which file contains the stories before proceeding.

2. Resolve the **workspace_root**:
   - Default to `<repo_root>/backend` (where `package.json` with Jest lives).
   - If the user specifies a different sub-package, use that path instead.

3. Spawn the **tdd-orchestrator** agent via the `Agent` tool with:

   ```yaml
   subagent_type: tdd-orchestrator
   prompt: (self-contained brief — see template below)
   ```

### Agent prompt template

```text
Run the TDD orchestrator.

- user_stories_file: <resolved absolute or workspace-relative path>
- workspace_root:    <resolved absolute path to backend or relevant sub-package>

Follow every step in the orchestrator spec: discovery → parse stories → per-story
implementer/reviewer loop → coverage delta → report written to repo root.
```

## Constraints

- Do not start implementing tests yourself; always delegate to the agent.
- If the stories file does not exist, stop and tell the user before spawning the agent.
- Pass the full absolute path to the agent, not a relative one.
