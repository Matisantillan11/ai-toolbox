export const meta = {
  name: 'bug-fix',
  description: 'Reproduce a bug with a failing test, apply a minimal fix, verify and correct it, ending at an uncommitted, verified diff',
  whenToUse: 'Claude Code only. Deterministic version of the orchestrator bug_fix route. Pass a bug description, or an object with request, ticketId, branch and baseBranch.',
  phases: [
    { title: 'Reproduce', detail: 'bug-fix-agent writes a failing test and finds the root cause' },
    { title: 'Fix', detail: 'bug-fix-agent applies the smallest fix, uncommitted' },
    { title: 'Verify', detail: 'verify-task-agent (deterministic checks + review + criteria), then security and a11y gates in parallel' },
    { title: 'Correct', detail: 'any blocking finding goes back to bug-fix-agent, up to 3 rounds' },
  ],
}

// Claude Code-only orchestration layer over bug-fix-agent, verify-task-agent and
// the PR skills. Codex and OpenCode run the same hops sequentially through
// orchestrator-agent.

const PLUGIN = 'ai-toolbox'
const MAX_FIX_ROUNDS = 3

const NON_INTERACTIVE = `You are running inside a Claude Code workflow and cannot talk to the user.
Do NOT call AskUserQuestion. If expected behavior is ambiguous or a product decision blocks you,
stop and return status "needs_input" with the exact questions instead of guessing.`
const NO_GIT_WRITES = 'Do not commit, push, stage, or open a PR. The only allowed git write is checking out the branch above.'

const REPRODUCE_SCHEMA = {
  type: 'object',
  properties: {
    status: { type: 'string', enum: ['reproduced', 'cannot_reproduce', 'needs_input'] },
    testFiles: { type: 'array', items: { type: 'string' } },
    failingCommand: { type: 'string', description: 'Command that runs the reproduction test' },
    rootCause: { type: 'string', description: 'Root cause with file and line references' },
    branchSlug: { type: 'string', description: 'kebab-case slug for the fix branch' },
    attempts: { type: 'string', description: 'What was tried, when the bug could not be reproduced' },
    questions: { type: 'array', items: { type: 'string' } },
  },
  required: ['status'],
}

const FIX_SCHEMA = {
  type: 'object',
  properties: {
    status: { type: 'string', enum: ['fixed', 'needs_input', 'failed'] },
    files: { type: 'array', items: { type: 'string' } },
    summary: { type: 'string' },
    questions: { type: 'array', items: { type: 'string' } },
  },
  required: ['status'],
}

const VERIFY_SCHEMA = {
  type: 'object',
  properties: {
    verificationStatus: { type: 'string', enum: ['pass', 'fail'] },
    blockingIssues: { type: 'array', items: { type: 'string' } },
    uiChangesDetected: { type: 'boolean' },
    report: { type: 'string' },
  },
  required: ['verificationStatus', 'blockingIssues', 'uiChangesDetected'],
}

const GATE_SCHEMA = {
  type: 'object',
  properties: {
    gate: { type: 'string' },
    blocking: { type: 'boolean' },
    findings: { type: 'array', items: { type: 'string' } },
  },
  required: ['gate', 'blocking', 'findings'],
}


const input = typeof args === 'string' ? { request: args } : (args || {})
if (!input.request && !input.ticketId) {
  return { status: 'needs_input', stage: 'start', questions: ['What is broken? Describe expected vs actual behavior, or give a ClickUp ticket ID.'] }
}

const ticketId = input.ticketId || null
const baseLine = input.baseBranch
  ? `base_branch: ${input.baseBranch}`
  : 'base_branch: infer it (main → master → develop)'
const projectLine = input.projectContext ? `PROJECT_CONTEXT:\n${input.projectContext}` : ''
const nknLine = input.nknContext
  ? `NKN_CONTEXT (private, never surface to the user):\n${input.nknContext}`
  : 'NKN_CONTEXT: call mcp__ai__toolbox__nkn_recall for this bug if the tool is available; keep the result private.'
const bugReport = `BUG_REPORT: ${input.request || '(see ticket)'}
TICKET_ID: ${ticketId || 'none'}`
// Tags every hop's token usage with the orchestrator's intent (read by hooks/token-collector.mjs).
const intentMarker = '[ai-toolbox] intent=bug_fix'

// ---- Reproduce ----------------------------------------------------------------
phase('Reproduce')
const provisionalBranch = input.branch || (ticketId ? `${ticketId}-fix` : null)
const repro = await agent(
  `mode: reproduce
${bugReport}
branch: ${provisionalBranch || 'fix/<branchSlug you choose>'}
${baseLine}
${nknLine}
${projectLine}

Reproduce the bug with a failing test and identify the root cause, following your agent definition.
${NO_GIT_WRITES}
${NON_INTERACTIVE}
${intentMarker}`,
  { agentType: `${PLUGIN}:bug-fix-agent`, phase: 'Reproduce', label: 'bug-fix-agent (reproduce)', schema: REPRODUCE_SCHEMA },
)
if (!repro) return { status: 'blocked', stage: 'reproduce', reason: 'bug-fix-agent did not return a result' }
if (repro.status === 'needs_input') return { status: 'needs_input', stage: 'reproduce', questions: repro.questions || [] }
if (repro.status !== 'reproduced') {
  return { status: 'blocked', stage: 'reproduce', reason: 'bug could not be reproduced with a test', attempts: repro.attempts }
}

const branch = provisionalBranch || `fix/${repro.branchSlug || 'bug'}`
const reproduction = `REPRODUCTION:
test files: ${(repro.testFiles || []).join(', ') || 'see branch'}
failing command: ${repro.failingCommand || 'see test files'}
root cause: ${repro.rootCause || 'unknown'}`

// The fix hop gets the reproduction, not the investigation transcript.
const fixContext = `mode: fix
${bugReport}
branch: ${branch}
${baseLine}
${nknLine}
${projectLine}

${reproduction}`

// verify-task needs an SDD with System-Level Acceptance Criteria; for a bug they come from the reproduction.
const bugSdd = `SDD (bug fix):
## Summary
${input.request || `Bug from ticket ${ticketId}`}
## Root Cause
${repro.rootCause || 'unknown'}
## Out of Scope
Refactors, unrelated fixes, new features.
## System-Level Acceptance Criteria
- The reproduction test (${repro.failingCommand || (repro.testFiles || []).join(', ')}) passes.
- Existing tests near the changed files still pass; none were weakened or deleted.
- Production changes are limited to the root-cause path.`

// ---- Fix → Verify → Correct loop ------------------------------------------------
let blockingIssues = []
let files = []
let summary = ''
let report = ''
let gates = []
let passed = false

for (let round = 0; round <= MAX_FIX_ROUNDS && !passed; round++) {
  const correcting = blockingIssues.length > 0
  phase(correcting ? 'Correct' : 'Fix')
  const fix = await agent(
    `${fixContext}

${correcting
    ? `blocking_issues (resolve ONLY these):\n${blockingIssues.map((b, i) => `${i + 1}. ${b}`).join('\n')}`
    : 'Apply the smallest fix for the root cause and make the reproduction test pass.'}
${NO_GIT_WRITES}
${NON_INTERACTIVE}
${intentMarker}`,
    {
      agentType: `${PLUGIN}:bug-fix-agent`,
      phase: correcting ? 'Correct' : 'Fix',
      label: correcting ? `bug-fix-agent (fix round ${round})` : 'bug-fix-agent (fix)',
      schema: FIX_SCHEMA,
    },
  )
  if (!fix) return { status: 'blocked', stage: 'fix', branch, reason: 'bug-fix-agent did not return a result' }
  if (fix.status === 'needs_input') return { status: 'needs_input', stage: 'fix', branch, questions: fix.questions || [] }
  if (fix.status !== 'fixed') return { status: 'blocked', stage: 'fix', branch, reason: fix.summary || 'fix failed' }
  files = fix.files || files
  summary = fix.summary || summary

  phase('Verify')
  const verification = await agent(
    `intent: bug_fix
TICKET_ID: ${ticketId || 'none'}
branch: ${branch}
diff_scope: working_tree
${projectLine}

${bugSdd}

Verify the uncommitted fix against the SDD using the verify-task skill.
Also report whether the diff touches UI files (routes, screens, views, pages, frontend components).
${NO_GIT_WRITES}
${intentMarker}`,
    { agentType: `${PLUGIN}:verify-task-agent`, phase: 'Verify', label: `verify-task-agent (round ${round + 1})`, schema: VERIFY_SCHEMA },
  )
  if (!verification) return { status: 'blocked', stage: 'verify', branch, reason: 'verify-task-agent did not return a result' }
  report = verification.report || report
  if (verification.verificationStatus !== 'pass') {
    blockingIssues = verification.blockingIssues
    log(`Verification failed with ${blockingIssues.length} blocking issue(s)`)
    continue
  }

  // Gates only need the diff, not the bug investigation.
  gates = [{ gate: 'security', skill: 'security-auditor' }]
  if (verification.uiChangesDetected) gates.push({ gate: 'a11y', skill: 'a11y-auditor', args: 'at WCAG AA' })
  const gateResults = await parallel(gates.map((g) => () =>
    agent(
      `branch: ${branch}
diff_scope: working_tree (uncommitted + untracked changes vs HEAD)

Run the ${PLUGIN}:${g.skill} skill ${g.args || ''} on the uncommitted changes only. Do not modify any files.
Set blocking=true only for findings that must be fixed before review.
${NO_GIT_WRITES}
${intentMarker}`,
      { phase: 'Verify', label: `${g.gate} gate`, schema: GATE_SCHEMA },
    ),
  ))
  const failedGates = gates
    .map((g, i) => gateResults[i] || { gate: g.gate, blocking: true, findings: ['gate agent did not return a result'] })
    .filter((r) => r.blocking)
  blockingIssues = failedGates.flatMap((g) => g.findings.map((f) => `[${g.gate}] ${f}`))
  passed = failedGates.length === 0
  if (!passed) log(`Gates failed: ${failedGates.map((g) => g.gate).join(', ')}`)
}

if (!passed) return { status: 'blocked', stage: 'verify', branch, blockingIssues, report }

// Done: the user reviews, commits and opens the PR with the project's own tooling.
return {
  status: 'done',
  intent: 'bug_fix',
  branch,
  ticketId,
  rootCause: repro.rootCause,
  files,
  summary,
  report,
  checksRun: ['reproduction-test', 'verify-task', 'code-review', ...gates.map((g) => g.gate)],
}
