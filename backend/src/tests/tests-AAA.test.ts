// =============================================================================
// Consolidated AAA test suite — candidate insertion
// Covers US-01 through US-11 from testing-user-stories.md
//
// Boundary mocking strategy:
//   - US-01 (route layer): mock the controller's addCandidate export so no
//     real service or DB code runs; use supertest for HTTP assertions.
//   - US-02 through US-05 (validator): import and invoke validateCandidateData
//     directly — no mocks needed (pure function).
//   - US-06 through US-11 (persistence): mock @prisma/client at the module
//     boundary so PrismaClient never opens a real connection.
// =============================================================================

// ---------------------------------------------------------------------------
// Prisma mock — must be declared BEFORE any module that imports @prisma/client.
//
// We spread jest.requireActual('@prisma/client') into the return value so that
// the real Prisma namespace (including the real PrismaClientInitializationError
// class) is preserved.  This is essential for US-11: Candidate.save() uses
// `instanceof Prisma.PrismaClientInitializationError`, and that check only
// passes when both sides reference the same class object from the real package.
// ---------------------------------------------------------------------------
const mockCandidateCreate = jest.fn();
const mockEducationCreate = jest.fn();
const mockWorkExperienceCreate = jest.fn();
const mockResumeCreate = jest.fn();

jest.mock('@prisma/client', () => {
  const actual = jest.requireActual('@prisma/client');

  const mockPrismaClient = jest.fn().mockImplementation(() => ({
    candidate: {
      create: mockCandidateCreate,
      update: jest.fn(),
      findUnique: jest.fn(),
    },
    education: {
      create: mockEducationCreate,
      update: jest.fn(),
    },
    workExperience: {
      create: mockWorkExperienceCreate,
      update: jest.fn(),
    },
    resume: {
      create: mockResumeCreate,
    },
  }));

  return {
    ...actual,
    PrismaClient: mockPrismaClient,
  };
});

// ---------------------------------------------------------------------------
// Controller mock — isolates the route layer (US-01) from the service layer
// ---------------------------------------------------------------------------
jest.mock('../presentation/controllers/candidateController', () => ({
  addCandidate: jest.fn(),
}));

// ---------------------------------------------------------------------------
// Imports (after all jest.mock calls)
// ---------------------------------------------------------------------------
import request from 'supertest';
import express from 'express';

import { addCandidate as addCandidateMock } from '../presentation/controllers/candidateController';
import candidateRoutes from '../routes/candidateRoutes';
import { validateCandidateData } from '../application/validator';
import { addCandidate } from '../application/services/candidateService';

// ---------------------------------------------------------------------------
// Shared test fixtures
// ---------------------------------------------------------------------------

/** Cast the mocked controller export as a Jest mock function */
const controllerMock = addCandidateMock as jest.MockedFunction<typeof addCandidateMock>;

/** Minimal valid candidate payload (no existing id — triggers full validation) */
function validPersonalPayload(overrides: Record<string, unknown> = {}) {
  return {
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@example.com',
    ...overrides,
  };
}

/** Simulated DB record returned by the persistence layer */
function savedRecord(id = 1) {
  return { id, firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.com' };
}

/** Express app wired with the candidate routes — rebuilt per test to avoid state leaks */
function buildApp() {
  const app = express();
  app.use(express.json());
  app.use('/candidates', candidateRoutes);
  return app;
}

// ---------------------------------------------------------------------------
// Reset mocks between tests
// ---------------------------------------------------------------------------
beforeEach(() => {
  jest.clearAllMocks();
});

// =============================================================================
// US-01: POST JSON to candidates
// Family: form_data_reception
// Unit under test: candidateRoutes → (mocked) addCandidate controller
// =============================================================================

describe('US-01 — POST /candidates', () => {
  // RED — first failing test: 201 and the created record body on success
  it('should return 201 with the created record when the payload is valid and stored successfully', async () => {
    // Arrange
    const created = savedRecord();
    controllerMock.mockResolvedValue(created as any);
    const app = buildApp();

    // Act
    const res = await request(app)
      .post('/candidates')
      .send(validPersonalPayload());

    // Assert
    expect(res.status).toBe(201);
    expect(res.body).toEqual(created);
  });

  // RED/GREEN — triangulate: a standard Error yields 400 with the error text
  it('should return 400 with the error message when a standard Error is thrown', async () => {
    // Arrange
    controllerMock.mockRejectedValue(new Error('Invalid email'));
    const app = buildApp();

    // Act
    const res = await request(app)
      .post('/candidates')
      .send(validPersonalPayload({ email: 'bad' }));

    // Assert
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('message', 'Invalid email');
  });

  // REFACTOR — non-Error rejection yields 500 with a generic message
  it('should return 500 when a non-Error value is thrown', async () => {
    // Arrange
    controllerMock.mockRejectedValue('unexpected string failure');
    const app = buildApp();

    // Act
    const res = await request(app)
      .post('/candidates')
      .send(validPersonalPayload());

    // Assert
    expect(res.status).toBe(500);
    expect(res.body).toHaveProperty('message', 'An unexpected error occurred');
  });
});

// =============================================================================
// US-02: Validate personal information
// Family: form_data_reception
// Unit under test: validateCandidateData (pure function — no mocks needed)
// =============================================================================

describe('US-02 — validate personal information', () => {
  // --- name ----------------------------------------------------------------

  describe('name validation', () => {
    // RED — missing firstName fails immediately
    it('should throw "Invalid name" when firstName is missing', () => {
      // Arrange
      const payload = validPersonalPayload({ firstName: undefined });

      // Act & Assert
      expect(() => validateCandidateData(payload)).toThrow('Invalid name');
    });

    // RED/GREEN — triangulate: missing lastName also fails
    it('should throw "Invalid name" when lastName is missing', () => {
      // Arrange
      const payload = validPersonalPayload({ lastName: undefined });

      // Act & Assert
      expect(() => validateCandidateData(payload)).toThrow('Invalid name');
    });

    it('should throw "Invalid name" when firstName is shorter than the minimum length', () => {
      // Arrange
      const payload = validPersonalPayload({ firstName: 'A' });

      // Act & Assert
      expect(() => validateCandidateData(payload)).toThrow('Invalid name');
    });

    it('should throw "Invalid name" when firstName exceeds the maximum length', () => {
      // Arrange
      const payload = validPersonalPayload({ firstName: 'A'.repeat(101) });

      // Act & Assert
      expect(() => validateCandidateData(payload)).toThrow('Invalid name');
    });

    it('should throw "Invalid name" when firstName contains characters outside the allowed letter-and-space set', () => {
      // Arrange
      const payload = validPersonalPayload({ firstName: 'Ada123' });

      // Act & Assert
      expect(() => validateCandidateData(payload)).toThrow('Invalid name');
    });

    it('should not throw when firstName and lastName are valid', () => {
      // Arrange
      const payload = validPersonalPayload();

      // Act & Assert
      expect(() => validateCandidateData(payload)).not.toThrow();
    });
  });

  // --- email ---------------------------------------------------------------

  describe('email validation', () => {
    // RED — missing email fails
    it('should throw "Invalid email" when email is missing', () => {
      // Arrange
      const payload = validPersonalPayload({ email: undefined });

      // Act & Assert
      expect(() => validateCandidateData(payload)).toThrow('Invalid email');
    });

    // RED/GREEN — triangulate: malformed email fails
    it('should throw "Invalid email" when email does not match the expected address pattern', () => {
      // Arrange
      const payload = validPersonalPayload({ email: 'not-an-email' });

      // Act & Assert
      expect(() => validateCandidateData(payload)).toThrow('Invalid email');
    });

    it('should not throw when email is a well-formed address', () => {
      // Arrange
      const payload = validPersonalPayload({ email: 'valid@test.org' });

      // Act & Assert
      expect(() => validateCandidateData(payload)).not.toThrow();
    });
  });

  // --- phone ---------------------------------------------------------------

  describe('phone validation', () => {
    // RED — phone present but not matching mobile pattern
    it('should throw "Invalid phone" when a phone value is supplied but does not match the expected mobile pattern', () => {
      // Arrange
      const payload = validPersonalPayload({ phone: '12345' });

      // Act & Assert
      expect(() => validateCandidateData(payload)).toThrow('Invalid phone');
    });

    // RED/GREEN — triangulate: digit starting outside the allowed set also fails
    it('should throw "Invalid phone" when the phone starts with a digit that is not allowed by the pattern', () => {
      // Arrange
      const payload = validPersonalPayload({ phone: '500000000' });

      // Act & Assert
      expect(() => validateCandidateData(payload)).toThrow('Invalid phone');
    });

    it('should not throw when phone is absent', () => {
      // Arrange
      const payload = validPersonalPayload();

      // Act & Assert
      expect(() => validateCandidateData(payload)).not.toThrow();
    });

    it('should not throw when phone is a valid Spanish mobile number', () => {
      // Arrange
      const payload = validPersonalPayload({ phone: '612345678' });

      // Act & Assert
      expect(() => validateCandidateData(payload)).not.toThrow();
    });
  });

  // --- address -------------------------------------------------------------

  describe('address validation', () => {
    // RED — address exceeds maximum length
    it('should throw "Invalid address" when postal address exceeds the allowed maximum length', () => {
      // Arrange
      const payload = validPersonalPayload({ address: 'A'.repeat(101) });

      // Act & Assert
      expect(() => validateCandidateData(payload)).toThrow('Invalid address');
    });

    // RED/GREEN — triangulate: address at the exact limit passes
    it('should not throw when postal address is within the allowed length', () => {
      // Arrange
      const payload = validPersonalPayload({ address: 'A'.repeat(100) });

      // Act & Assert
      expect(() => validateCandidateData(payload)).not.toThrow();
    });
  });

  // --- id guard ------------------------------------------------------------

  describe('existing-record guard', () => {
    it('should skip all validation when an id is present (editing an existing candidate)', () => {
      // Arrange — all fields are deliberately invalid but id bypasses checks
      const payload = { id: 42, firstName: '', lastName: '', email: '' };

      // Act & Assert
      expect(() => validateCandidateData(payload)).not.toThrow();
    });
  });
});

// =============================================================================
// US-03: Validate education entries
// Family: form_data_reception
// Unit under test: validateCandidateData
// =============================================================================

function validEducation(overrides: Record<string, unknown> = {}) {
  return { institution: 'MIT', title: 'Computer Science', startDate: '2020-01-01', ...overrides };
}

function payloadWithEducation(eduOverrides: Record<string, unknown> = {}) {
  return validPersonalPayload({ educations: [validEducation(eduOverrides)] });
}

describe('US-03 — validate education entries', () => {
  // --- institution ---------------------------------------------------------

  describe('institution validation', () => {
    // RED — missing institution fails
    it('should throw "Invalid institution" when institution is missing from an education entry', () => {
      // Arrange
      const payload = payloadWithEducation({ institution: undefined });

      // Act & Assert
      expect(() => validateCandidateData(payload)).toThrow('Invalid institution');
    });

    // RED/GREEN — triangulate: institution text too long also fails
    it('should throw "Invalid institution" when institution text exceeds the allowed length', () => {
      // Arrange
      const payload = payloadWithEducation({ institution: 'X'.repeat(101) });

      // Act & Assert
      expect(() => validateCandidateData(payload)).toThrow('Invalid institution');
    });

    it('should not throw when institution is within the allowed length', () => {
      // Arrange
      const payload = payloadWithEducation();

      // Act & Assert
      expect(() => validateCandidateData(payload)).not.toThrow();
    });
  });

  // --- qualification title -------------------------------------------------

  describe('qualification title validation', () => {
    // RED — missing title fails
    it('should throw "Invalid title" when qualification title is missing from an education entry', () => {
      // Arrange
      const payload = payloadWithEducation({ title: undefined });

      // Act & Assert
      expect(() => validateCandidateData(payload)).toThrow('Invalid title');
    });

    // RED/GREEN — triangulate: title too long also fails
    it('should throw "Invalid title" when qualification title exceeds the allowed length', () => {
      // Arrange
      const payload = payloadWithEducation({ title: 'T'.repeat(101) });

      // Act & Assert
      expect(() => validateCandidateData(payload)).toThrow('Invalid title');
    });

    it('should not throw when qualification title is within the allowed length', () => {
      // Arrange
      const payload = payloadWithEducation();

      // Act & Assert
      expect(() => validateCandidateData(payload)).not.toThrow();
    });
  });

  // --- dates ---------------------------------------------------------------

  describe('date validation', () => {
    // RED — missing startDate fails
    it('should throw "Invalid date" when startDate is missing from an education entry', () => {
      // Arrange
      const payload = payloadWithEducation({ startDate: undefined });

      // Act & Assert
      expect(() => validateCandidateData(payload)).toThrow('Invalid date');
    });

    // RED/GREEN — triangulate: badly formatted startDate also fails
    it('should throw "Invalid date" when startDate has an invalid format', () => {
      // Arrange
      const payload = payloadWithEducation({ startDate: '01-01-2020' });

      // Act & Assert
      expect(() => validateCandidateData(payload)).toThrow('Invalid date');
    });

    it('should throw "Invalid end date" when endDate is present but badly formatted', () => {
      // Arrange
      const payload = payloadWithEducation({ endDate: '31/12/2021' });

      // Act & Assert
      expect(() => validateCandidateData(payload)).toThrow('Invalid end date');
    });

    it('should not throw when startDate is well-formatted and endDate is absent', () => {
      // Arrange
      const payload = payloadWithEducation();

      // Act & Assert
      expect(() => validateCandidateData(payload)).not.toThrow();
    });

    it('should not throw when both startDate and endDate are well-formatted', () => {
      // Arrange
      const payload = payloadWithEducation({ startDate: '2020-01-01', endDate: '2022-06-30' });

      // Act & Assert
      expect(() => validateCandidateData(payload)).not.toThrow();
    });
  });
});

// =============================================================================
// US-04: Validate work experience entries
// Family: form_data_reception
// Unit under test: validateCandidateData
// =============================================================================

function validExperience(overrides: Record<string, unknown> = {}) {
  return { company: 'Acme Corp', position: 'Engineer', startDate: '2018-03-01', ...overrides };
}

function payloadWithExperience(expOverrides: Record<string, unknown> = {}) {
  return validPersonalPayload({ workExperiences: [validExperience(expOverrides)] });
}

describe('US-04 — validate work experience entries', () => {
  // --- employer name -------------------------------------------------------

  describe('employer name validation', () => {
    // RED — missing company fails
    it('should throw "Invalid company" when employer name is missing from a work experience entry', () => {
      // Arrange
      const payload = payloadWithExperience({ company: undefined });

      // Act & Assert
      expect(() => validateCandidateData(payload)).toThrow('Invalid company');
    });

    // RED/GREEN — triangulate: company name too long also fails
    it('should throw "Invalid company" when employer name exceeds the allowed length', () => {
      // Arrange
      const payload = payloadWithExperience({ company: 'C'.repeat(101) });

      // Act & Assert
      expect(() => validateCandidateData(payload)).toThrow('Invalid company');
    });

    it('should not throw when employer name is within the allowed length', () => {
      // Arrange
      const payload = payloadWithExperience();

      // Act & Assert
      expect(() => validateCandidateData(payload)).not.toThrow();
    });
  });

  // --- role title ----------------------------------------------------------

  describe('role title validation', () => {
    // RED — missing position fails
    it('should throw "Invalid position" when role title is missing from a work experience entry', () => {
      // Arrange
      const payload = payloadWithExperience({ position: undefined });

      // Act & Assert
      expect(() => validateCandidateData(payload)).toThrow('Invalid position');
    });

    // RED/GREEN — triangulate: position too long also fails
    it('should throw "Invalid position" when role title exceeds the allowed length', () => {
      // Arrange
      const payload = payloadWithExperience({ position: 'P'.repeat(101) });

      // Act & Assert
      expect(() => validateCandidateData(payload)).toThrow('Invalid position');
    });

    it('should not throw when role title is within the allowed length', () => {
      // Arrange
      const payload = payloadWithExperience();

      // Act & Assert
      expect(() => validateCandidateData(payload)).not.toThrow();
    });
  });

  // --- role description ----------------------------------------------------

  describe('role description validation', () => {
    // RED — description over limit fails
    it('should throw "Invalid description" when optional role description exceeds the allowed length', () => {
      // Arrange
      const payload = payloadWithExperience({ description: 'D'.repeat(201) });

      // Act & Assert
      expect(() => validateCandidateData(payload)).toThrow('Invalid description');
    });

    // RED/GREEN — triangulate: description at the exact limit passes
    it('should not throw when optional role description is within the allowed length', () => {
      // Arrange
      const payload = payloadWithExperience({ description: 'D'.repeat(200) });

      // Act & Assert
      expect(() => validateCandidateData(payload)).not.toThrow();
    });
  });

  // --- dates ---------------------------------------------------------------

  describe('date validation', () => {
    // RED — missing startDate fails
    it('should throw "Invalid date" when startDate is missing from a work experience entry', () => {
      // Arrange
      const payload = payloadWithExperience({ startDate: undefined });

      // Act & Assert
      expect(() => validateCandidateData(payload)).toThrow('Invalid date');
    });

    // RED/GREEN — triangulate: badly formatted startDate also fails
    it('should throw "Invalid date" when startDate has an invalid format', () => {
      // Arrange
      const payload = payloadWithExperience({ startDate: '03-2018-01' });

      // Act & Assert
      expect(() => validateCandidateData(payload)).toThrow('Invalid date');
    });

    it('should throw "Invalid end date" when endDate is present but badly formatted', () => {
      // Arrange
      const payload = payloadWithExperience({ endDate: '2020/12/31' });

      // Act & Assert
      expect(() => validateCandidateData(payload)).toThrow('Invalid end date');
    });

    it('should not throw when both startDate and endDate are well-formatted', () => {
      // Arrange
      const payload = payloadWithExperience({ startDate: '2018-03-01', endDate: '2021-09-30' });

      // Act & Assert
      expect(() => validateCandidateData(payload)).not.toThrow();
    });
  });
});

// =============================================================================
// US-05: Validate CV metadata
// Family: form_data_reception
// Unit under test: validateCandidateData
// =============================================================================

function payloadWithCV(cv: unknown) {
  return validPersonalPayload({ cv });
}

describe('US-05 — validate CV metadata', () => {
  // RED — cv present but not a plain object
  it('should throw "Invalid CV data" when the attachment value is not a plain object', () => {
    // Arrange
    const payload = payloadWithCV('not-an-object');

    // Act & Assert
    expect(() => validateCandidateData(payload)).toThrow('Invalid CV data');
  });

  // RED/GREEN — triangulate: plain object but missing filePath
  it('should throw "Invalid CV data" when the attachment object is present but filePath is missing', () => {
    // Arrange
    const payload = payloadWithCV({ fileType: 'application/pdf' });

    // Act & Assert
    expect(() => validateCandidateData(payload)).toThrow('Invalid CV data');
  });

  it('should throw "Invalid CV data" when the attachment object is present but fileType is missing', () => {
    // Arrange
    const payload = payloadWithCV({ filePath: '/uploads/cv.pdf' });

    // Act & Assert
    expect(() => validateCandidateData(payload)).toThrow('Invalid CV data');
  });

  it('should throw "Invalid CV data" when filePath is present but is not a string', () => {
    // Arrange
    const payload = payloadWithCV({ filePath: 42, fileType: 'application/pdf' });

    // Act & Assert
    expect(() => validateCandidateData(payload)).toThrow('Invalid CV data');
  });

  it('should not throw when cv has valid filePath and fileType strings', () => {
    // Arrange
    const payload = payloadWithCV({ filePath: '/uploads/cv.pdf', fileType: 'application/pdf' });

    // Act & Assert
    expect(() => validateCandidateData(payload)).not.toThrow();
  });

  it('should not throw when cv is absent', () => {
    // Arrange
    const payload = validPersonalPayload();

    // Act & Assert
    expect(() => validateCandidateData(payload)).not.toThrow();
  });

  it('should not throw when cv is an empty object (no attachment supplied)', () => {
    // Arrange
    const payload = payloadWithCV({});

    // Act & Assert
    expect(() => validateCandidateData(payload)).not.toThrow();
  });
});

// =============================================================================
// US-06: Persist new applicant record
// Family: database_persistence
// Unit under test: addCandidate (service) — Prisma mocked at @prisma/client boundary
// =============================================================================

describe('US-06 — persist new applicant record', () => {
  // RED — candidate.create is called and the resulting record is returned
  it('should call the persistence layer to create a new applicant row when the payload is valid', async () => {
    // Arrange
    const created = savedRecord();
    mockCandidateCreate.mockResolvedValue(created);

    // Act
    const result = await addCandidate(validPersonalPayload());

    // Assert
    expect(mockCandidateCreate).toHaveBeenCalledTimes(1);
    expect(result).toEqual(created);
  });

  // RED/GREEN — triangulate: the id generated by the DB propagates to the caller
  it('should return the record with the id assigned by the persistence layer', async () => {
    // Arrange
    const created = savedRecord(42);
    mockCandidateCreate.mockResolvedValue(created);

    // Act
    const result = await addCandidate(validPersonalPayload());

    // Assert
    expect(result.id).toBe(42);
  });
});

// =============================================================================
// US-07: Persist education after applicant
// Family: database_persistence
// Unit under test: addCandidate (service)
// =============================================================================

describe('US-07 — persist education entries after applicant', () => {
  // RED — one education.create call per supplied entry
  it('should create one education row per supplied schooling entry after the applicant is saved', async () => {
    // Arrange
    const created = savedRecord();
    mockCandidateCreate.mockResolvedValue(created);
    mockEducationCreate.mockResolvedValue({});

    const payload = validPersonalPayload({
      educations: [
        { institution: 'MIT', title: 'CS', startDate: '2015-09-01' },
        { institution: 'Stanford', title: 'ML', startDate: '2018-09-01' },
      ],
    });

    // Act
    await addCandidate(payload);

    // Assert
    expect(mockEducationCreate).toHaveBeenCalledTimes(2);
  });

  // RED/GREEN — triangulate: each education row is linked to the applicant id
  it('should associate each schooling row with the new applicant id', async () => {
    // Arrange
    const created = savedRecord(7);
    mockCandidateCreate.mockResolvedValue(created);
    mockEducationCreate.mockResolvedValue({});

    const payload = validPersonalPayload({
      educations: [{ institution: 'MIT', title: 'CS', startDate: '2015-09-01' }],
    });

    // Act
    await addCandidate(payload);

    // Assert
    expect(mockEducationCreate).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ candidateId: 7 }) }),
    );
  });
});

// =============================================================================
// US-08: Persist work history after applicant
// Family: database_persistence
// Unit under test: addCandidate (service)
// =============================================================================

describe('US-08 — persist work history after applicant', () => {
  // RED — one workExperience.create call per supplied entry
  it('should create one employment row per supplied work experience entry after the applicant is saved', async () => {
    // Arrange
    const created = savedRecord();
    mockCandidateCreate.mockResolvedValue(created);
    mockWorkExperienceCreate.mockResolvedValue({});

    const payload = validPersonalPayload({
      workExperiences: [
        { company: 'Acme', position: 'Dev', startDate: '2019-01-01' },
        { company: 'Beta', position: 'Lead', startDate: '2022-01-01' },
      ],
    });

    // Act
    await addCandidate(payload);

    // Assert
    expect(mockWorkExperienceCreate).toHaveBeenCalledTimes(2);
  });

  // RED/GREEN — triangulate: each employment row is linked to the applicant id
  it('should associate each employment row with the new applicant id', async () => {
    // Arrange
    const created = savedRecord(5);
    mockCandidateCreate.mockResolvedValue(created);
    mockWorkExperienceCreate.mockResolvedValue({});

    const payload = validPersonalPayload({
      workExperiences: [{ company: 'Acme', position: 'Dev', startDate: '2019-01-01' }],
    });

    // Act
    await addCandidate(payload);

    // Assert
    expect(mockWorkExperienceCreate).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ candidateId: 5 }) }),
    );
  });
});

// =============================================================================
// US-09: Persist resume metadata after applicant
// Family: database_persistence
// Unit under test: addCandidate (service)
// =============================================================================

describe('US-09 — persist resume metadata after applicant', () => {
  // RED — resume.create is called when cv is present and non-empty
  it('should create a resume row when the payload contains a non-empty attachment object', async () => {
    // Arrange
    const created = savedRecord();
    mockCandidateCreate.mockResolvedValue(created);
    mockResumeCreate.mockResolvedValue({ id: 1 });

    const payload = validPersonalPayload({
      cv: { filePath: '/uploads/cv.pdf', fileType: 'application/pdf' },
    });

    // Act
    await addCandidate(payload);

    // Assert
    expect(mockResumeCreate).toHaveBeenCalledTimes(1);
  });

  // RED/GREEN — triangulate: resume row linked to the applicant id
  it('should associate the resume row with the new applicant id', async () => {
    // Arrange
    const created = savedRecord(9);
    mockCandidateCreate.mockResolvedValue(created);
    mockResumeCreate.mockResolvedValue({ id: 1 });

    const payload = validPersonalPayload({
      cv: { filePath: '/uploads/cv.pdf', fileType: 'application/pdf' },
    });

    // Act
    await addCandidate(payload);

    // Assert
    expect(mockResumeCreate).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ candidateId: 9 }) }),
    );
  });

  it('should not create a resume row when cv is absent', async () => {
    // Arrange
    const created = savedRecord();
    mockCandidateCreate.mockResolvedValue(created);

    // Act
    await addCandidate(validPersonalPayload());

    // Assert
    expect(mockResumeCreate).not.toHaveBeenCalled();
  });
});

// =============================================================================
// US-10: Reject duplicate applicant contact
// Family: database_persistence
// Unit under test: addCandidate (service)
// =============================================================================

describe('US-10 — reject duplicate applicant contact', () => {
  // RED — P2002 unique constraint maps to a user-facing duplicate-email error
  it('should throw an error stating the email already exists when the persistence layer reports a unique constraint violation', async () => {
    // Arrange
    const duplicateError = Object.assign(new Error('Unique constraint'), { code: 'P2002' });
    mockCandidateCreate.mockRejectedValue(duplicateError);

    // Act & Assert
    await expect(addCandidate(validPersonalPayload())).rejects.toThrow(
      'The email already exists in the database',
    );
  });

  // RED/GREEN — triangulate: other persistence errors propagate unchanged
  it('should re-throw the original error when the persistence failure is not a unique constraint violation', async () => {
    // Arrange
    const otherError = Object.assign(new Error('Some other DB error'), { code: 'P2003' });
    mockCandidateCreate.mockRejectedValue(otherError);

    // Act & Assert
    await expect(addCandidate(validPersonalPayload())).rejects.toThrow('Some other DB error');
  });
});

// =============================================================================
// US-11: Report database connection failure
// Family: database_persistence
// Unit under test: addCandidate (service) via the full Candidate.save() path.
//
// Mocking approach: the jest.mock factory spreads jest.requireActual('@prisma/client')
// so the real Prisma namespace is available.  This means the real
// PrismaClientInitializationError class is shared between Candidate.ts and the
// test, making instanceof checks work correctly.  The mock only replaces
// PrismaClient (the constructor) so no real DB connection is opened.
// =============================================================================

describe('US-11 — report database connection failure', () => {
  // RED — PrismaClientInitializationError triggers the Spanish connection-failure message
  it('should throw a connection-failure message when the persistence layer cannot initialise a connection', async () => {
    // Arrange — create a real PrismaClientInitializationError so Candidate.save()
    // instanceof check passes and converts it to the domain-layer message
    const { Prisma } = jest.requireMock('@prisma/client') as typeof import('@prisma/client');
    const initError = new (Prisma.PrismaClientInitializationError as any)('cannot connect');
    mockCandidateCreate.mockRejectedValue(initError);

    // Act & Assert
    await expect(addCandidate(validPersonalPayload())).rejects.toThrow(
      'No se pudo conectar con la base de datos',
    );
  });

  // RED/GREEN — triangulate: message contains "base de datos" (distinguishable from validation)
  it('should surface a message that contains "base de datos" so the failure is distinguishable from a validation problem', async () => {
    // Arrange
    const { Prisma } = jest.requireMock('@prisma/client') as typeof import('@prisma/client');
    const initError = new (Prisma.PrismaClientInitializationError as any)('DB unreachable');
    mockCandidateCreate.mockRejectedValue(initError);

    // Act
    let caughtError: Error | undefined;
    try {
      await addCandidate(validPersonalPayload());
    } catch (e: unknown) {
      caughtError = e as Error;
    }

    // Assert
    expect(caughtError).toBeDefined();
    expect(caughtError!.message).toContain('base de datos');
  });
});
