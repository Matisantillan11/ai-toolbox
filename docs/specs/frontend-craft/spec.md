# frontend-craft

## Requirements

### Requirement: Frontend craft review
Frontend and fullstack changes are designed, built and verified against a UX, visual-craft, generic-design and trust standard adapted from tack's Dune reviewer.

#### Scenario: Proposing a frontend change
- WHEN propose writes design.md for a change whose stack is frontend or fullstack
- THEN design.md names the surface mode, the primary task and the loading, empty and error states of each data region

#### Scenario: Verifying a frontend change
- WHEN verify-task runs on a diff that touches UI files
- THEN it runs ui-scan.mjs on those files and reports its findings as Critical (p0/p1), Warning (p2) or Suggestion (p3)

### Requirement: Deterministic UI scan
ui-scan.mjs flags generic design tells, type and color overload, and trust gaps in UI source files.

#### Scenario: A file with a generic tell
- WHEN a scanned .tsx file uses gradient text (`bg-clip-text text-transparent`)
- THEN the scan reports rule gradient-text at that line and exits 1

#### Scenario: A clean file
- WHEN no rule matches in the scanned files
- THEN the scan prints no findings and exits 0
