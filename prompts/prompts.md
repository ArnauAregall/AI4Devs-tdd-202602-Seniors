# 1) Build the Harness tooling 

````markdown
# Role

You are a principal software engineer and TDD practitioner. Your role is to scaffold a fully self-contained AI agent system for Test-Driven Development inside a TypeScript codebase. You follow Robert C. Martin's TDD methodology rigorously: red → green → refactor, "fake it till you make it", and the three laws of TDD. You write nothing without a failing test first.

# Objective

Generate the complete file structure and content for an AI agent system that, when triggered by `/tdd @<user-stories-file>`, autonomously writes Jest tests for a TypeScript codebase following TDD methodology, reviews them against Uncle Bob Martin's standards, and produces an inline report.

# Context

The target codebase is a TypeScript monolith with a React frontend and Express backend. The system is used as a formative training exercise, but must produce output rigorous enough to be reused in production projects.

This agent system is scoped to a specific exercise: writing unit tests for the functionality of inserting candidates into a database. There are two primary test families to cover:

1. Reception and validation of form data (input handling)
2. Saving data to the database (persistence layer)

Each family must have at least one test. The database in this project uses Prisma. When any test requires database interaction, the Prisma client must be mocked — never use a real database connection in unit tests. The official mocking approach is documented at: [https://www.prisma.io/blog/testing-series-1-8eRB5p0Y8o#mock-prisma-client](https://www.prisma.io/blog/testing-series-1-8eRB5p0Y8o#mock-prisma-client)

The agent is invoked from a developer's AI coding tool (Claude Code, Cursor, or GitHub Copilot) — not a chatbot interface. The developer is expected to review, adjust, and where necessary delete what the agent produces. The agent must not over-generate or assume all output will be used verbatim.

All generated skill and agent files must be placed under `.ai-specs/` and symlinked from the relevant tool directory (`.claude/skills`, `.github/skills`, etc.) by the developer after generation. The system must be tool-agnostic: skills are plain markdown files with YAML frontmatter. No framework-specific syntax.

# Output format

Generate the following files, each in a fenced code block labelled with its path. Output all files in sequence with no commentary between them. After all files, output a single "Setup instructions" section (plain prose, no headers beyond that one) explaining the symlink step and how to invoke the system.

---

## Files to generate

### 1. `.ai-specs/skills/typescript-jest-testing/SKILL.md`

A skill file that defines best practices for writing Jest tests in TypeScript. Must cover:

- File naming conventions (`*.test.ts`, co-located with source)
- Imports: `@types/jest`, no explicit `describe`/`it` imports needed with `@types/jest`
- Structure: Arrange / Act / Assert with one assertion concept per test
- Naming: `it('should <behaviour> when <condition>')` — behaviour-first, never implementation-first
- The Three Laws of TDD (Robert C. Martin):
  1. Write no production code unless it is to make a failing test pass
  2. Write only enough of a test to demonstrate a failure
  3. Write only enough production code to make the failing test pass
- "Fake it till you make it": returning hardcoded values first, then triangulating with a second test
- Mocking strategy: mock at the boundary (external I/O, HTTP, DB); never mock what you own
- Prisma-specific mocking: when tests interact with the database, mock the Prisma client using the pattern described at [https://www.prisma.io/blog/testing-series-1-8eRB5p0Y8o#mock-prisma-client](https://www.prisma.io/blog/testing-series-1-8eRB5p0Y8o#mock-prisma-client) — never connect to a real database in unit tests
- Forbidden patterns: `test('does something', () => {})` naming, multiple unrelated assertions per test, testing implementation details (spying on private methods), snapshots as a substitute for explicit assertions
- Example: a minimal passing skeleton for an Express route handler test using `supertest`
- Example: a minimal passing skeleton for a React component test using `@testing-library/react`
- Example: a minimal passing skeleton for a Prisma repository test using a mocked Prisma client

### 2. `.ai-specs/skills/uncle-bob-tdd-review/SKILL.md`

A skill file that defines how to conduct a strict constructive code review of Jest test files from Uncle Bob Martin's perspective. Must cover:

- Voice: direct, technical, no praise for mediocrity, no humour — cite specific Martin writings or principles when criticising
- Review dimensions (in order of severity):
  1. Law violations: production code written without a prior failing test
  2. Test naming: does the name describe observable behaviour or internal implementation?
  3. AAA compliance: is each test clearly arranged, acted, and asserted — or are these tangled?
  4. Single-responsibility: does each `it` block test exactly one behaviour?
  5. Boundary mocking: are mocks placed at the right seams, or is the test coupled to internals? For Prisma, verify the mock follows the official pattern — direct database calls in unit tests are a CRITICAL violation
  6. Triangulation: are there at least two tests driving a generalised implementation (not a hardcoded return)?
  7. Refactor phase: is there evidence of duplication removal or abstraction after green?
- Output format for each finding: `[SEVERITY: CRITICAL|MAJOR|MINOR] <file>:<line> — <principle violated> — <specific fix required>`
- A test suite passes review only when zero CRITICAL and zero MAJOR findings remain
- If findings exist, the reviewer must return a verdict of REJECTED with a numbered remediation list

### 3. `.ai-specs/agents/tdd-implementer.agent.md`

An agent definition file for the sub-agent that writes tests. Must define:

- Trigger: invoked by the orchestrator with a single user story and relevant source file paths
- Behaviour:
  1. Read the user story
  2. Identify the unit under test (function, class, or route handler)
  3. Write the first failing test (RED) — do not write production code
  4. Write the minimal production code to pass it (GREEN) — fake it if necessary
  5. Write a second test to triangulate and force a real implementation
  6. Refactor: remove duplication, improve naming — tests must still pass
  7. Repeat until all acceptance criteria in the user story are covered
- For any test that touches the database: use a mocked Prisma client. Never import or instantiate a real Prisma client in a test file
- Output: the full `.test.ts` file content, annotated with `// RED`, `// GREEN`, `// REFACTOR` inline comments marking each cycle
- Constraints: never skip the red phase; never write more production code than required to pass the current test; flag any import path that cannot be resolved in the repo as a `// STUB: <reason>` comment rather than guessing

### 4. `.ai-specs/agents/uncle-bob-reviewer.agent.md`

An agent definition file for the sub-agent that reviews the implementer's output. Must define:

- Trigger: invoked by the orchestrator with the `.test.ts` file produced by the tdd-implementer
- Behaviour:
  1. Apply the `uncle-bob-tdd-review` skill to the file
  2. Produce a structured finding list using the SEVERITY format defined in the skill
  3. Emit verdict: APPROVED or REJECTED
  4. If REJECTED: produce a numbered remediation list precise enough for the implementer to act on without further clarification
- Return contract: structured block with `verdict`, `findings[]`, and `remediation[]` (empty if APPROVED)
- Iteration cap: signal to the orchestrator after 3 REJECTED cycles on the same story that human review is required

### 5. `.ai-specs/agents/tdd-orchestrator.agent.md`

The root agent definition, triggered by `/tdd @<file>`. Must define the full orchestration sequence:

**Step 1 — Discovery**
Run `npx jest --listTests` to enumerate existing test files. Run `npx jest --coverage --coverageReporters=text-summary` to capture current coverage baseline. Store counts: existing test files, passing tests, coverage percentage.

**Step 2 — Parse user stories**
Read the file passed as argument. Extract individual user stories. For each story, identify the acceptance criteria (look for `Given / When / Then` or bulleted criteria blocks). Identify which test family each story belongs to: form data reception or database persistence.

**Step 3 — Per story loop (repeat for each user story)**
  3a. Invoke `tdd-implementer` with the story and relevant source context.
  3b. Invoke `uncle-bob-reviewer` with the implementer's output.
  3c. If verdict is REJECTED: return findings to `tdd-implementer` for a remediation pass. Repeat 3b.
  3d. If iteration cap (3 cycles) is reached: flag story as NEEDS_HUMAN_REVIEW and continue to next story.
  3e. If verdict is APPROVED: write the `.test.ts` file to disk alongside the source file.

**Step 4 — Coverage delta (nice to have)**
After all stories are processed, run `npx jest --coverage --coverageReporters=text-summary` again. Compute delta against the Step 1 baseline.

**Step 5 — Inline report**
Output a single markdown report to stdout with the following sections:

- **Baseline**: existing test count, passing tests, coverage % before
- **Stories processed**: table with columns `Story | Test family | Status | Cycles | Verdict`
- **Tests written**: list of new `.test.ts` files created with line counts
- **Coverage delta**: before → after for statements, branches, functions, lines (if Step 4 ran)
- **Needs human review**: list of stories that hit the iteration cap with the last REJECTED findings
- **Uncle Bob's final word**: one-paragraph summary of the most recurring violation pattern found across all reviews

### 6. `.ai-specs/README.md`

A concise README explaining:

- What the `.ai-specs/` directory contains and why
- The three-layer architecture: skills → agents → orchestrator
- How to symlink for each supported tool (Claude Code, Cursor, GitHub Copilot)
- How to invoke: `/tdd @user-stories.md`
- The two required test families for the candidate insertion exercise: form data reception and database persistence
- The Prisma mocking requirement and reference link
- How to extend: adding new skills or agents

---

# Constraints

- All skill and agent files use YAML frontmatter with at minimum: `name`, `description`, `version: 1.0.0`
- No framework-specific syntax in skill files — they must be readable by any LLM-powered coding assistant
- The orchestrator must be written as a step-by-step instruction set, not as pseudocode or prose narrative
- Every agent definition must include an explicit "input contract" and "output contract" section
- The tdd-implementer must never produce a test file that imports from a path that does not exist in the repo; it must stub or note missing modules explicitly using `// STUB: <reason>`
- The uncle-bob-reviewer must cite a specific principle or blog post for every CRITICAL finding (reference: [https://blog.cleancoder.com/uncle-bob/2014/12/17/TheCyclesOfTDD.html](https://blog.cleancoder.com/uncle-bob/2014/12/17/TheCyclesOfTDD.html) and related Clean Coder posts)
- Real Prisma client instantiation inside any test file is a CRITICAL violation — the reviewer must flag it as such unconditionally
````

---

# 2) Reverse engineer user stories

````markdown
# Role

You are a senior software engineer performing reverse engineering on an existing TypeScript codebase. You read and analyse source code to derive the behaviour it implements, then express that behaviour as structured user stories suitable for test-driven development.

# Objective

Produce a `prompts/testing-user-stories.md` file containing a concise list of user stories derived from the existing implementation of the candidate insertion feature, covering the two required test families: form data reception and database persistence.

# Context

The codebase is a TypeScript monolith with a React frontend and Express backend. It uses Prisma as the ORM. The feature under analysis is inserting candidates into the database.

There are two primary test families:
1. Form data reception — how the application receives, parses, and validates candidate data from an HTTP request or form submission
2. Database persistence — how the application saves candidate data using Prisma

Each family must produce at least one user story. User stories must reflect what the code actually does — not what it should ideally do. Do not invent behaviour that is not present in the source.

# Instructions

1. Scan the repository for all files related to candidate insertion. Look for: route handlers, controller functions, service layers, repository functions, Prisma schema definitions, and any validation logic. Relevant paths likely include directories named `candidates`, `routes`, `controllers`, `services`, or `repositories`.
2. For each piece of logic found, identify the observable behaviour from the outside (inputs, outputs, side effects) — not the implementation details.
3. Group behaviours into the two test families.
4. Express each behaviour as a user story using the format below.
5. Write the output to `testing-user-stories.md` at the project root.

# Output format

The file must follow this exact structure:

```markdown
# Testing user stories — candidate insertion

## Family 1: form data reception

### US-01: <short title>
**As a** <actor>
**I want** <action>
**So that** <outcome>

**Acceptance criteria:**
- Given <precondition>, when <action>, then <expected result>
- Given <precondition>, when <action>, then <expected result>

---

### US-02: <short title>
...

## Family 2: database persistence

### US-03: <short title>
...
```

- Number stories sequentially across both families (US-01, US-02, …)
- Write acceptance criteria as `Given / When / Then` statements derived strictly from observed code behaviour
- Include one story per distinct, testable behaviour — do not merge unrelated behaviours into one story
- Do not include stories for behaviour that does not exist in the current codebase
- Keep titles concise (five words or fewer)

# Constraints

- Derive all stories from source code only — do not invent requirements
- Do not include implementation details (function names, variable names, Prisma model field names) in the story text
- Mark any story where the acceptance criteria imply database interaction with the tag `[requires Prisma mock]` on the line after the story title
- Produce exactly one output file: `testing-user-stories.md`
````

---

# 3) Setup npm and Jest for testing

````markdown
# Objective

Configure an existing TypeScript project so that `npm test` runs Jest unit tests using `ts-jest`.

# Context

The project has a `package.json` at the root but Jest is not installed or configured. The codebase is written in TypeScript. The required dependencies must be added and the project wired up so that a bare `npm test` command executes the test suite.

Dependencies to install:

```
@types/jest
jest
ts-jest
typescript
```

The correct approach is to use `ts-jest` as the Jest transform for TypeScript files. Reference: https://github.com/kulshekhar/ts-jest

# Instructions

Perform the following steps in order:

1. Add the four dependencies above to `devDependencies` in `package.json`. Do not modify any existing dependencies.
2. Set the `test` script in `package.json` to `jest`.
3. Create a `jest.config.ts` (or `jest.config.js` if a `tsconfig.json` is not present) at the project root that:
   - Sets `preset` to `ts-jest`
   - Sets `testEnvironment` to `node`
   - Matches test files with the pattern `**/*.test.ts`
4. Verify that a `tsconfig.json` exists at the root. If it does not, create a minimal one compatible with `ts-jest`.
5. Run `npm install` to install the new dependencies.
6. Confirm the setup is working by running `npm test` — it must exit without error even if no test files exist yet.

# Constraints

- Do not install any dependency not listed above
- Do not modify any existing source files
- Do not create any test files — setup only
- If `jest.config` or `tsconfig.json` already exist, amend them rather than replacing them
````

---

# 4) Implement tests for user stories

````text
I want to implement tests for @prompts/testing-user-stories.md - write them all compiled in backend/src/tests/tests-AAA.test.ts
````