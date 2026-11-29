/**
 * Along 工单 — pure projections.
 *
 * The along-health runtime (`dsh-superagent`) stores one JSON document per
 * Trigger, Decision and Ticket in `orchestrator.sqlite`. The Host half reads
 * those documents read-only; this module turns them into the two shapes the
 * panel renders: a list summary (why it ran, what came out) and one ticket's
 * full history (request → evaluation & mandate → execution → result).
 *
 * Everything here is pure so the panel's contract is unit-testable without a
 * database.
 */

/** Bound for a one-line excerpt in the list. */
export const EXCERPT = 420

/** Collapse whitespace and cut a string to `max` characters, ending in `…`. */
export function trimText(value, max = EXCERPT) {
  if (typeof value !== 'string') return ''
  const text = value.replace(/\r\n/g, '\n').trim()
  if (text.length <= max) return text
  return `${text.slice(0, Math.max(0, max - 1)).trimEnd()}…`
}

/** Flatten one `decision.reason[]` entry's text, which may be a string or a values object. */
export function reasonEntryText(entry) {
  if (typeof entry === 'string') return entry
  if (entry === null || typeof entry !== 'object') return ''
  const values = entry.values
  if (typeof values === 'string') return values
  if (values !== null && typeof values === 'object') {
    if (typeof values.text === 'string') return values.text
    return Object.values(values).filter((value) => typeof value === 'string').join(' ')
  }
  if (typeof entry.text === 'string') return entry.text
  return ''
}

/** Normalize `decision.reason[]` into `{ code, text }` items plus one joined text. */
export function decisionReasons(decision) {
  const raw = decision !== null && typeof decision === 'object' && Array.isArray(decision.reason) ? decision.reason : []
  const items = raw.map((entry) => ({
    code: typeof entry?.code === 'string' ? entry.code : '',
    text: trimText(reasonEntryText(entry), 4000),
  }))
  return { items, text: items.map((item) => item.text).filter(Boolean).join('\n') }
}

/** The Executor Session id the along-health runtime records for one ticket. */
export function workerSessionId(ticketId) {
  return `worker-${ticketId}`
}

/** `ended`, `active` (an assignment is pending/running) or `open` (waiting). */
export function ticketStatus(ticket) {
  const record = ticket !== null && typeof ticket === 'object' ? ticket : {}
  if (record.ended) return 'ended'
  const assignments = Array.isArray(record.assignments) ? record.assignments : []
  const last = assignments[assignments.length - 1]
  if (last && (last.state === 'pending' || last.state === 'running')) return 'active'
  return 'open'
}

/** The most recent assignment report that carries a non-empty summary. */
export function lastReport(ticket) {
  const assignments = ticket !== null && typeof ticket === 'object' && Array.isArray(ticket.assignments) ? ticket.assignments : []
  for (let index = assignments.length - 1; index >= 0; index -= 1) {
    const report = assignments[index]?.report
    if (report !== null && typeof report === 'object' && typeof report.summary === 'string' && report.summary.trim() !== '') return report
  }
  return undefined
}

/** Parse one DB JSON column without throwing on malformed history. */
export function parseRecord(value) {
  if (value === null || value === undefined) return undefined
  if (typeof value === 'object') return value
  if (typeof value !== 'string') return undefined
  try {
    const parsed = JSON.parse(value)
    return parsed !== null && typeof parsed === 'object' ? parsed : undefined
  } catch {
    return undefined
  }
}

function basisOf(ticket) {
  return ticket?.mandate?.basis !== null && typeof ticket?.mandate?.basis === 'object' ? ticket.mandate.basis : {}
}

function scopeOf(ticket) {
  const scope = basisOf(ticket).scope
  return scope !== null && typeof scope === 'object' ? scope : {}
}

function firstText(...values) {
  return values.find((value) => typeof value === 'string' && value.trim() !== '')?.trim() ?? ''
}

/** Stable ownership and goal identities across legacy requests and bound Along events. */
export function ticketIdentity(ticket, trigger, decision) {
  const basis = basisOf(ticket)
  const scope = scopeOf(ticket)
  const goal = scope.goal ?? trigger?.meta?.goal ?? {}
  const threads = Array.isArray(trigger?.threads) ? trigger.threads : []
  const thread = firstText(decision?.threadKey, threads.find((item) => item?.source === 'along')?.id)
  const threadGoal = /^(?:along:)?goal\/([^/]+)(?:\/|$)/.exec(thread)?.[1]
  return {
    userId: firstText(ticket?.mandate?.actor?.id, trigger?.actor?.id, scope.userId, scope.user_id, basis.sender),
    userName: firstText(basis.sender, trigger?.actor?.name),
    goalId: firstText(goal.id, goal.goalId, goal.goal_id, scope.goalId, scope.goal_id, basis.goalId, trigger?.meta?.goal_id, threadGoal),
    goalTitle: firstText(goal.title, scope.goalTitle, trigger?.meta?.goal_title),
  }
}

/** The Trigger that opened a ticket: the recorded origin first, then the decision's trigger ids. */
export function triggerForTicket(ticket, decision, triggers) {
  const byId = triggers instanceof Map ? triggers : new Map(Object.entries(triggers ?? {}))
  const origin = ticket?.origin !== null && typeof ticket?.origin === 'object' ? ticket.origin : {}
  const originId = typeof origin.triggerId === 'string' ? origin.triggerId : Array.isArray(origin.triggerIds) ? origin.triggerIds[0] : undefined
  if (originId !== undefined && byId.has(originId)) return byId.get(originId)
  const triggerIds = Array.isArray(decision?.triggerIds) ? decision.triggerIds : []
  for (const id of triggerIds) if (byId.has(id)) return byId.get(id)
  return undefined
}

/** Status of the latest assignment, if any. */
function lastAssignmentState(ticket) {
  const assignments = Array.isArray(ticket?.assignments) ? ticket.assignments : []
  const last = assignments[assignments.length - 1]
  return last && typeof last.state === 'string' ? last.state : ''
}

/** One row in the panel's list: everything needed to understand and triage a ticket. */
export function summarizeTicket({ id, ticket, decision, trigger } = {}) {
  const record = ticket !== null && typeof ticket === 'object' ? ticket : {}
  const verdict = decision !== null && typeof decision === 'object' ? decision : {}
  const reasons = decisionReasons(verdict)
  const report = lastReport(record)
  const basis = basisOf(record)
  const scope = scopeOf(record)
  const ticketId = typeof id === 'string' && id !== '' ? id : typeof record.id === 'string' ? record.id : ''
  const triggerRecord = trigger !== null && typeof trigger === 'object' ? trigger : {}
  return {
    id: ticketId,
    ...ticketIdentity(record, triggerRecord, verdict),
    title: typeof record.title === 'string' && record.title.trim() !== '' ? record.title.trim() : ticketId,
    createdAt: typeof record.createdAt === 'string' ? record.createdAt : '',
    updatedAt: typeof record.updatedAt === 'string' ? record.updatedAt : '',
    status: ticketStatus(record),
    assignmentState: lastAssignmentState(record),
    outcome: typeof record.ended?.outcome === 'string' ? record.ended.outcome : '',
    endedAt: typeof record.ended?.at === 'string' ? record.ended.at : '',
    endedBy: typeof record.ended?.by === 'string' ? record.ended.by : '',
    decisionKind: typeof verdict.kind === 'string' ? verdict.kind : '',
    decisionAt: typeof verdict.at === 'string' ? verdict.at : '',
    strength: typeof verdict.strength === 'string' ? verdict.strength : typeof record.mandate?.strength === 'string' ? record.mandate.strength : '',
    policyVersion: typeof verdict.policyVersion === 'string' ? verdict.policyVersion : typeof record.mandate?.policyVersion === 'string' ? record.mandate.policyVersion : '',
    reasonCodes: reasons.items.map((item) => item.code).filter((code) => code !== ''),
    reasonText: trimText(reasons.text, 600),
    requestId: typeof scope.requestId === 'string' ? scope.requestId : '',
    source: typeof basis.source === 'string' ? basis.source : typeof triggerRecord.source === 'string' ? triggerRecord.source : '',
    sender: typeof basis.sender === 'string' ? basis.sender : typeof triggerRecord.actor?.id === 'string' ? triggerRecord.actor.id : '',
    via: typeof basis.via === 'string' ? basis.via : '',
    addressed: typeof basis.addressed === 'string' ? basis.addressed : '',
    triggerAt: typeof triggerRecord.at === 'string' ? triggerRecord.at : '',
    triggerText: trimText(typeof triggerRecord.text === 'string' ? triggerRecord.text : '', 320),
    resultState: typeof report?.state === 'string' ? report.state : '',
    resultSummary: trimText(typeof report?.summary === 'string' ? report.summary : '', 460),
    workerSessionId: workerSessionId(ticketId),
    directory: typeof record.execution?.directory === 'string' ? record.execution.directory : '',
  }
}

/** One ticket's full history for the detail view. */
export function ticketDetail({ id, ticket, decision, trigger, masterSessionId } = {}) {
  const record = ticket !== null && typeof ticket === 'object' ? ticket : {}
  const verdict = decision !== null && typeof decision === 'object' ? decision : {}
  const summary = summarizeTicket({ id, ticket: record, decision: verdict, trigger })
  const reasons = decisionReasons(verdict)
  const basis = basisOf(record)
  const scope = scopeOf(record)
  const audit = verdict.audit !== null && typeof verdict.audit === 'object' ? verdict.audit : {}
  const triggerRecord = trigger !== null && typeof trigger === 'object' ? trigger : {}
  const assignments = (Array.isArray(record.assignments) ? record.assignments : []).map((assignment) => ({
    id: typeof assignment?.id === 'string' ? assignment.id : '',
    state: typeof assignment?.state === 'string' ? assignment.state : '',
    createdAt: typeof assignment?.createdAt === 'string' ? assignment.createdAt : '',
    startedAt: typeof assignment?.startedAt === 'string' ? assignment.startedAt : '',
    endedAt: typeof assignment?.endedAt === 'string' ? assignment.endedAt : '',
    reportState: typeof assignment?.report?.state === 'string' ? assignment.report.state : '',
    reportAt: typeof assignment?.report?.at === 'string' ? assignment.report.at : '',
    reportSummary: typeof assignment?.report?.summary === 'string' ? assignment.report.summary : '',
  }))
  return {
    ...summary,
    scopeKind: typeof scope.kind === 'string' ? scope.kind : '',
    goal: scope.goal !== null && typeof scope.goal === 'object' ? scope.goal : null,
    message: typeof scope.message === 'string' ? scope.message : '',
    observationMode: typeof basis.observation?.mode === 'string' ? basis.observation.mode : '',
    rules: Array.isArray(basis.rules) ? basis.rules.filter((rule) => typeof rule === 'string') : [],
    mandate: {
      strength: typeof record.mandate?.strength === 'string' ? record.mandate.strength : '',
      policyVersion: typeof record.mandate?.policyVersion === 'string' ? record.mandate.policyVersion : '',
      scope: typeof record.mandate?.scope === 'string' ? record.mandate.scope : '',
      ticketCount: Number.isFinite(record.mandate?.ticketCount) ? record.mandate.ticketCount : null,
    },
    triggerText: trimText(typeof triggerRecord.text === 'string' ? triggerRecord.text : '', 24000),
    triggerAt: typeof triggerRecord.at === 'string' ? triggerRecord.at : summary.triggerAt,
    triggerActor: triggerRecord.actor !== null && typeof triggerRecord.actor === 'object' ? triggerRecord.actor : null,
    threadKey: typeof verdict.threadKey === 'string' ? verdict.threadKey : '',
    evalId: typeof verdict.evalId === 'string' ? verdict.evalId : '',
    triggerIds: Array.isArray(verdict.triggerIds) ? verdict.triggerIds.filter((value) => typeof value === 'string') : [],
    reasons: reasons.items,
    audit: {
      direction: audit.direction !== null && typeof audit.direction === 'object' ? audit.direction : null,
      intentEvidence: trimText(typeof audit.intent_evidence === 'string' ? audit.intent_evidence : '', 8000),
      matches: Array.isArray(audit.matches) ? audit.matches : [],
      ruleAssessments: Array.isArray(audit.rule_assessments) ? audit.rule_assessments : [],
    },
    assignments,
    masterSessionId: typeof masterSessionId === 'string' ? masterSessionId : '',
    channels: Array.isArray(record.channels) ? record.channels : [],
  }
}

/** Status buckets for the list toolbar. */
export function countByStatus(tickets) {
  const counts = { open: 0, active: 0, ended: 0 }
  for (const ticket of Array.isArray(tickets) ? tickets : []) {
    if (ticket && Object.hasOwn(counts, ticket.status)) counts[ticket.status] += 1
  }
  return counts
}
