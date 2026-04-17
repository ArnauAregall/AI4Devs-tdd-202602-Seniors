---
name: typescript-jest-testing
description: Best practices for Jest tests in TypeScript—structure, naming, TDD laws, mocking boundaries, and Prisma client mocking.
version: 1.0.0
---

# TypeScript + Jest testing

## File naming and placement

- Name test files `*.test.ts` and co-locate them next to the source they exercise (same directory or a sibling `__tests__` folder if the project already uses that convention).
- Keep one primary module under test per file unless the story explicitly groups behaviours.

## Imports and tooling

- Use `jest` globals from `@types/jest`: `describe`, `it`, `expect`, `beforeEach`, `jest`, etc. Do **not** import `describe`/`it` from a package when the project types Jest globally.
- Ensure `tsconfig` includes test files and that `@types/jest` is a dev dependency.

## Structure: Arrange / Act / Assert

- One test should express **one assertion concept** (one logical outcome). Multiple `expect` calls are acceptable when they describe the same behaviour (e.g. status code and body shape for one HTTP response).
- Separate Arrange (setup), Act (invoke the unit), and Assert (observable outcomes) with blank lines or comments so readers can scan quickly.

## Naming tests

- Use: `it('should <behaviour> when <condition>')` — behaviour-first, observable, never implementation-first.
- Avoid vague names like `test('does something', () => {})` or names that only mention internal method names (`calls saveUser`).

## The Three Laws of TDD (Robert C. Martin)

1. **Write no production code** unless it is to make a failing test pass.
2. **Write only enough of a test** to demonstrate a failure.
3. **Write only enough production code** to make the failing test pass.

## “Fake it till you make it”

- Return a hardcoded value in production code to make the first test pass, then add a **second test** that forces a real implementation (triangulation).
- Do not generalise before the second test proves the need.

## Mocking strategy

- Mock at **boundaries**: external I/O, HTTP clients, databases, third-party SDKs.
- **Do not** mock what you own (your domain logic) unless the test is explicitly about an adapter; prefer testing the real unit and mocking only the boundary it uses.

## Prisma in unit tests

- When a test exercises code that touches the database, **mock the Prisma client** using the official pattern from Prisma’s testing series: [Mock Prisma Client](https://www.prisma.io/blog/testing-series-1-8eRB5p0Y8o#mock-prisma-client).
- **Never** open a real database connection or run migrations against a live DB in unit tests.

## Forbidden patterns

- Vague `test('does something', () => {})` naming.
- Multiple unrelated behaviours or acceptance criteria in a single `it` block.
- Testing implementation details (e.g. spying on private methods unless the contract is explicitly that).
- **Snapshots** as a substitute for explicit assertions about behaviour and contracts.

## Example: Express route handler (supertest)

```typescript
import request from 'supertest';
import { app } from './app';

describe('GET /health', () => {
  it('should return 200 when the service is up', async () => {
    // Arrange
    // Act
    const res = await request(app).get('/health');
    // Assert
    expect(res.status).toBe(200);
  });
});
```

## Example: React component (@testing-library/react)

```typescript
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Greeting } from './Greeting';

describe('Greeting', () => {
  it('should show the name when the user submits the form', async () => {
    const user = userEvent.setup();
    render(<Greeting />);
    await user.type(screen.getByLabelText(/name/i), 'Ada');
    await user.click(screen.getByRole('button', { name: /submit/i }));
    expect(screen.getByText(/hello, ada/i)).toBeInTheDocument();
  });
});
```

## Example: Repository with mocked Prisma client

Follow the pattern from [Prisma: mock the client](https://www.prisma.io/blog/testing-series-1-8eRB5p0Y8o#mock-prisma-client): create a deep mock of `PrismaClient`, assign `prisma.<model>.<method>` to `jest.fn()`, and assert calls and return values.

```typescript
import { PrismaClient } from '@prisma/client';
import { mockDeep, mockReset, DeepMockProxy } from 'jest-mock-extended';
import { CandidateRepository } from './CandidateRepository';

jest.mock('@prisma/client', () => ({
  ...jest.requireActual('@prisma/client'),
  PrismaClient: jest.fn(),
}));

const prismaMock = mockDeep<PrismaClient>() as DeepMockProxy<PrismaClient>;

describe('CandidateRepository', () => {
  beforeEach(() => {
    mockReset(prismaMock);
  });

  it('should persist a candidate when create is called', async () => {
    prismaMock.candidate.create.mockResolvedValue({ id: '1', name: 'Ada' } as any);
    const repo = new CandidateRepository(prismaMock);
    const result = await repo.create({ name: 'Ada' });
    expect(prismaMock.candidate.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ name: 'Ada' }) }),
    );
    expect(result.name).toBe('Ada');
  });
});
```

Adjust imports and model names to match the project’s Prisma schema and wrapper types.
