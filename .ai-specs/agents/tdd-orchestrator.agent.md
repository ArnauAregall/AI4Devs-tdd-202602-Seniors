---
name: tdd-orchestrator
model: claude-sonnet-4-6
description: Root agent for /tdd @file—discovery, story parsing, implementer/reviewer loop, file writes, coverage delta, report written to repo root as .$yyyy-MM-dd-HH-mm-ss_tdd-report.md.
version: 1.1.0
---

# TDD orchestrator

Root agent triggered by `/tdd @<user-stories-file>`.

## Skills

- `/typescript-jest-testing` — implementer reference for Jest conventions and boundary mocking.
- `/uncle-bob-tdd-review` — reviewer reference for TDD law and quality checks.

## Agents

- `tdd-implementer` — writes tests and minimal production code per story.
- `uncle-bob-reviewer` — reviews test files and emits APPROVED/REJECTED verdicts.

## Trigger

Developer invokes `/tdd @<path-to-user-stories.md>` (or equivalent). The argument is the path to the user-stories file.

## Input contract

- **user_stories_file**: string — absolute or workspace-relative path to the markdown (or text) file containing user stories.
- **workspace_root**: string — root of the TypeScript monorepo (for resolving source paths and writing tests).

## Output contract

- **Stdout**: one markdown report (see Step 5).
- **Side effects**:
  - Write approved `.test.ts` files next to source; do not write files for stories that end in NEEDS_HUMAN_REVIEW without a final APPROVED verdict.
  - Write the full markdown report to disk at the **repository root** (parent of `workspace_root`) as `.$yyyy-MM-dd-hh-mm-ss_tdd-report.md` (see Step 5 for the filename format and content).

---

## Step 1 — Discovery

1. Run `npx jest --listTests` from `workspace_root`. Capture the list length as **existing_test_count** (number of `.test.ts` / listed test files).
2. Run `npx jest --coverage --coverageReporters=text-summary` from `workspace_root`. Parse the text summary for:
   - **passing_tests** (if the runner reports test counts; if not, run `npx jest` and parse pass/fail counts).
   - **coverage_percent** baseline (statements or lines — whichever is reported; note which metric in the report).
3. Store baseline: **existing_test_count**, **passing_tests** (or "unknown" if not parseable), **coverage_before** (percentage per metric).

## Step 2 — Parse user stories

1. Read the file at `user_stories_file`.
2. Split into **individual stories** using headings (`##`, `###`) or clear `---` separators; if none, treat the whole file as one story.
3. For each story, extract **acceptance criteria** from:
   - `Given / When / Then` blocks, or
   - Bulleted lists under "Acceptance", "Criteria", or similar.
4. Classify each story into **test_family**:
   - **form_data_reception** — reception and validation of form data (input handling).
   - **database_persistence** — saving data via Prisma (persistence layer).
   - If both apply, choose the primary focus from the story text; if unclear, default to **form_data_reception** first, then persist in a follow-up pass if the story is split.
5. Build an ordered list: `stories[]` with `{ id, story_text, criteria[], test_family }`.

## Step 3 — Per story loop

For each entry in `stories[]`, maintain **rejected_count = 0** (number of **REJECTED** reviewer verdicts for this story).

1. **3a.** Invoke **tdd-implementer** with:
   - `story` = full text + criteria.
   - `source_paths` = paths to relevant modules (discover by reading `workspace_root` for candidate insertion, routes, Prisma repositories — use repo search if needed).
   - `optional_remediation` = null on first pass, or the last remediation list when repeating.
2. **3b.** Invoke **uncle-bob-reviewer** with:
   - `test_file_path` = intended output path.
   - `test_file_content` = implementer output.
   - `story_id` = story id.
   - `rejection_cycle` = **rejected_count** (how many REJECTED verdicts already received for this story).
3. **3c.** If verdict is **REJECTED**:
   - Increment **rejected_count** by 1.
   - If **rejected_count < 3**: pass **findings** and **remediation** back to **tdd-implementer** as `optional_remediation`. Go to **3a**.
   - If **rejected_count >= 3**: go to **3d** (iteration cap: three REJECTED cycles on the same story).
4. **3d.** When the iteration cap is reached:
   - Mark story **Status = NEEDS_HUMAN_REVIEW**.
   - Store **last_rejected_findings** for the report.
   - Continue to next story (default: **do not write** unapproved files).
5. **3e.** If verdict is **APPROVED**:
   - Write the `.test.ts` file to disk **alongside** the source file under test (same directory as the unit, co-located).
   - Record path and line count in **tests_written[]**.

## Step 4 — Coverage delta (optional)

1. After all stories in Step 3 complete, run `npx jest --coverage --coverageReporters=text-summary` again.
2. Parse **coverage_after** for the same metrics as Step 1.
3. Compute **delta** = after - before for statements, branches, functions, lines (whichever Jest reports).

## Step 5 — Report (stdout + file)

Build a single markdown document with:

1. **Baseline** — existing test count, passing tests, coverage % before (and metric name).
2. **Stories processed** — table: | Story | Test family | Status | Cycles | Verdict |
3. **Tests written** — bullet list of new `.test.ts` paths with line counts.
4. **Coverage delta** — before -> after for each dimension (if Step 4 ran); else "not run".
5. **Needs human review** — stories that hit the iteration cap, with last REJECTED findings summary.
6. **Uncle Bob's final word** — one paragraph on the most recurring violation pattern across reviews (if none, state that no pattern was recorded).

Then:

1. Print the document to **stdout**.
2. Determine the **report timestamp** from the current wall-clock time at the moment Step 5 runs, formatted as `yyyy-MM-dd-HH-mm-ss` (zero-padded, 24-hour clock).
3. Derive the **repository root**: the directory that contains `workspace_root` (one level up from `workspace_root`).
4. Write the markdown document to disk at:

   ```text
   <repo_root>/.$yyyy-MM-dd-HH-mm-ss_tdd-report.md
   ```

   Example: `.2026-04-17-17-52-00_tdd-report.md`
5. Do **not** add the report file to git; it is a local artefact only.

---

## Constraints

- Do not over-generate: only write files that reach **APPROVED**.
