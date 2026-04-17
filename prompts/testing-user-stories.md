# Testing user stories — candidate insertion

## Family 1: form data reception

### US-01: POST JSON to candidates

**As a** client application  
**I want** the server to accept my submission as JSON on the candidate collection endpoint  
**So that** my candidate data is processed and I receive a clear HTTP outcome

**Acceptance criteria:**

- Given a valid payload that passes validation and is stored successfully, when the client sends an HTTP POST with a JSON body to the candidate collection path, then the response status is 201 and the response body is the created record returned by the add flow.
- Given a failure that is represented as a standard Error, when the client sends that POST, then the response status is 400 and the body includes a message with the error text.
- Given a failure that is not a standard Error, when the client sends that POST, then the response status is 500 and the body indicates an unexpected error.

---

### US-02: Validate personal information

**As a** system  
**I want** submitted personal fields checked before any storage runs  
**So that** only structurally valid data reaches persistence for a new application

**Acceptance criteria:**

- Given a new application payload without an existing record identifier, when either given name or family name is missing, too short, too long, or contains characters outside the allowed letter and space set, then validation fails with an invalid-name outcome.
- Given a new application payload, when the contact email is missing or does not match the expected address pattern, then validation fails with an invalid-email outcome.
- Given a new application payload, when a phone value is supplied and it does not match the expected mobile pattern, then validation fails with an invalid-phone outcome.
- Given a new application payload, when a postal address value is supplied and its length exceeds the allowed maximum, then validation fails with an invalid-address outcome.

---

### US-03: Validate education entries

**As a** system  
**I want** each schooling block validated when supplied  
**So that** nested academic data is consistent before storage

**Acceptance criteria:**

- Given a new application payload that includes a list of schooling entries, when an entry is missing an institution or the institution text is too long, then validation fails with an invalid-institution outcome.
- Given such a list, when an entry is missing a qualification title or the title text is too long, then validation fails with an invalid-title outcome.
- Given such a list, when an entry has a missing or badly formatted start date, or an end date that is present but badly formatted, then validation fails with an invalid-date outcome.

---

### US-04: Validate work experience entries

**As a** system  
**I want** each employment block validated when supplied  
**So that** nested career data is consistent before storage

**Acceptance criteria:**

- Given a new application payload that includes a list of employment entries, when an entry is missing an employer name or the name is too long, then validation fails with an invalid-company outcome.
- Given such a list, when an entry is missing a role title or the title is too long, then validation fails with an invalid-position outcome.
- Given such a list, when an optional role description is longer than allowed, then validation fails with an invalid-description outcome.
- Given such a list, when an entry has a missing or badly formatted start date, or an end date that is present but badly formatted, then validation fails with an invalid-date outcome.

---

### US-05: Validate CV metadata

**As a** system  
**I want** optional attachment metadata validated when a non-empty object is supplied  
**So that** only structured file references are accepted before storage

**Acceptance criteria:**

- Given a new application payload where the attachment object is present and not empty, when the value is not a plain object, or file location or file kind is missing or not textual, then validation fails with an invalid-attachment outcome.

---

## Family 2: database persistence

### US-06: Persist new applicant record

[requires Prisma mock]

**As a** system  
**I want** a new applicant row stored when the payload is valid  
**So that** the application exists before related details are saved

**Acceptance criteria:**

- Given a valid new application payload with no existing record identifier, when the add flow runs, then the persistence layer creates a new applicant row and returns it so downstream steps can use its generated identifier.

---

### US-07: Persist education after applicant

[requires Prisma mock]

**As a** system  
**I want** each validated schooling entry stored after the main applicant exists  
**So that** academic history is linked to the new application

**Acceptance criteria:**

- Given a valid payload that includes a non-empty list of schooling entries, when the main applicant row has been created, then one stored schooling row is created per supplied entry, associated with that applicant.

---

### US-08: Persist work history after applicant

[requires Prisma mock]

**As a** system  
**I want** each validated employment entry stored after the main applicant exists  
**So that** career history is linked to the new application

**Acceptance criteria:**

- Given a valid payload that includes a non-empty list of employment entries, when the main applicant row has been created, then one stored employment row is created per supplied entry, associated with that applicant.

---

### US-09: Persist resume metadata after applicant

[requires Prisma mock]

**As a** system  
**I want** optional resume metadata stored after the main applicant exists  
**So that** file references are linked to the new application

**Acceptance criteria:**

- Given a valid payload where the attachment object is present and non-empty, when the main applicant row has been created, then one stored resume row is created with the supplied file location and kind, associated with that applicant.

---

### US-10: Reject duplicate applicant contact

[requires Prisma mock]

**As a** system  
**I want** a clear failure when the contact email is already stored  
**So that** duplicate applications are not silently merged

**Acceptance criteria:**

- Given a valid payload whose contact email would violate the uniqueness rule enforced by storage, when the add flow attempts to save the main applicant row, then the operation fails with a user-facing message stating that the contact email already exists.

---

### US-11: Report database connection failure

[requires Prisma mock]

**As a** applicant-facing system  
**I want** storage failures caused by the database being unreachable to surface a clear message  
**So that** the issue is distinguishable from validation problems

**Acceptance criteria:**

- Given that the persistence client cannot initialise a connection when saving the main applicant row, when that save runs, then the error surfaced indicates that the database could not be reached (message text as implemented in the domain save path).