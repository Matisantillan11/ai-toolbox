# init-project

## Requirements

### Requirement: Agent docs per project
init-project writes or updates the agent docs a project needs, placed by package kind.

#### Scenario: Monorepo
- WHEN init-project runs on a workspace with a Next.js app, a Hono API and a shared library
- THEN the root gets AGENTS.md and CLAUDE.md, the Next.js app gets AGENTS, CLAUDE, FOUNDATIONS, DESIGN, SEO, ACCESSIBILITY and SECURITY, the API gets AGENTS, CLAUDE, FOUNDATIONS and SECURITY, and the library gets AGENTS and CLAUDE

#### Scenario: Existing docs
- WHEN a planned doc already exists
- THEN it is updated with the missing sections and keeps its existing content and generated blocks

### Requirement: Version-aware foundations
FOUNDATIONS.md follows the installed versions, or the current Node LTS and latest stable packages on a blank project.

#### Scenario: Blank project offline
- WHEN versions.mjs cannot reach the registry for an undeclared package
- THEN it reports that package as unknown and exits 1
