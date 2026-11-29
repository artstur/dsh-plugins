import assert from 'node:assert/strict'
import test from 'node:test'

import {
  countByStatus,
  decisionReasons,
  lastReport,
  parseRecord,
  summarizeTicket,
  ticketDetail,
  ticketStatus,
  ticketIdentity,
  triggerForTicket,
  trimText,
  workerSessionId,
} from '../logic.js'

const TICKET = {
  id: '52315ef03ec5a47ee8bc60aacb8fffd3',
  title: '每日睡眠与运动安排复盘',
  createdAt: '2026-11-11T13:08:59.000Z',
  updatedAt: '2026-11-11T13:12:05.000Z',
  decisionId: '9208709f8773a55bfd55dd484ffe1bf3',
  mandate: {
    strength: 'inferred',
    policyVersion: 'aa6521e624adb64ec59b47bc41f4ab2b',
    basis: {
      source: 'along',
      sender: 'Along owner',
      via: 'addressed',
      addressed: 'direct',
      scope: {
        kind: 'goal',
        requestId: 'along-review-692fb233-6dfa-414c-85a3-a9d7ae24e5c0',
        domain: 'health',
        goal: { domain: 'health', title: '我的健康目标' },
        message: '请结合目标、已有安排和最新情境，评估是否需要调整。',
      },
      observation: { mode: 'read-only' },
      rules: ['goal-review'],
    },
  },
  origin: { triggerId: 'trg-1' },
  execution: { name: 'along-health-review', directory: '/tmp/along/work/x' },
  assignments: [
    { id: 'a1', state: 'ended', createdAt: '2026-11-11T13:08:59.739Z', startedAt: '2026-11-11T13:08:59.861Z', endedAt: '2026-11-11T13:12:05.000Z', report: { state: 'ready', at: '2026-11-11T13:12:04.000Z', summary: '复盘已完成：reassessment=keep。' } },
  ],
  ended: { at: '2026-11-11T13:12:05.866Z', by: 'executor', outcome: 'completed' },
}

const DECISION = {
  id: '9208709f8773a55bfd55dd484ffe1bf3',
  threadKey: 'along:along-review-692fb233',
  evalId: 'eval-1',
  triggerIds: ['trg-1'],
  policyVersion: 'aa6521e624adb64ec59b47bc41f4ab2b',
  at: '2026-11-11T13:08:59.736Z',
  kind: 'accept',
  strength: 'inferred',
  reason: [{ code: 'said', values: { text: 'The Along health planning rule is satisfied.' } }],
  audit: {
    matches: [{ rule_id: 'goal-review', reason: 'health goal review' }],
    rule_assessments: [{ rule_id: 'goal-review', reason: 'health goal review', matched: true }],
    direction: { implementation_requested: true, evidence: 'review requested by Along' },
    intent_evidence: 'explicit review',
  },
}

const TRIGGER = {
  id: 'trg-1',
  source: 'along',
  actor: { source: 'along', id: 'context-reviewer' },
  at: '2026-11-11T13:08:54.137Z',
  text: 'Along full goal orchestration request: 请结合目标、已有安排和最新情境，评估是否需要调整。',
}

test('trimText collapses whitespace and cuts with an ellipsis', () => {
  assert.equal(trimText('  a\nb  '), 'a\nb')
  assert.equal(trimText('abcdef', 4), 'abc…')
  assert.equal(trimText(undefined), '')
})

test('decisionReasons normalizes string and object values', () => {
  const { items, text } = decisionReasons({
    reason: [
      { code: 'said', values: { text: 'first' } },
      { code: 'other', values: 'second' },
    ],
  })
  assert.deepEqual(items.map((item) => item.code), ['said', 'other'])
  assert.equal(items[1].text, 'second')
  assert.equal(text, 'first\nsecond')
  assert.deepEqual(decisionReasons(undefined).items, [])
})

test('ticketStatus, lastReport and worker id follow the recorded assignment', () => {
  assert.equal(ticketStatus(TICKET), 'ended')
  assert.equal(ticketStatus({ assignments: [{ state: 'running' }] }), 'active')
  assert.equal(ticketStatus({ assignments: [] }), 'open')
  assert.equal(lastReport(TICKET).state, 'ready')
  assert.equal(lastReport({ assignments: [{ report: { summary: '  ' } }] }), undefined)
  assert.equal(workerSessionId('abc'), 'worker-abc')
})

test('triggerForTicket prefers the recorded origin and falls back to the decision', () => {
  const triggers = new Map([['trg-1', TRIGGER]])
  assert.equal(triggerForTicket(TICKET, DECISION, triggers).source, 'along')
  assert.equal(triggerForTicket({}, { triggerIds: ['trg-1'] }, triggers).id, 'trg-1')
  assert.equal(triggerForTicket({}, {}, triggers), undefined)
})

test('summarizeTicket carries the reason, result and identities the panel lists', () => {
  const summary = summarizeTicket({ id: TICKET.id, ticket: TICKET, decision: DECISION, trigger: TRIGGER })
  assert.equal(summary.title, '每日睡眠与运动安排复盘')
  assert.equal(summary.status, 'ended')
  assert.equal(summary.outcome, 'completed')
  assert.equal(summary.decisionKind, 'accept')
  assert.match(summary.reasonText, /planning rule is satisfied/)
  assert.match(summary.resultSummary, /reassessment=keep/)
  assert.equal(summary.requestId, 'along-review-692fb233-6dfa-414c-85a3-a9d7ae24e5c0')
  assert.equal(summary.workerSessionId, 'worker-' + TICKET.id)
  assert.equal(summary.directory, '/tmp/along/work/x')
  assert.deepEqual(summary.reasonCodes, ['said'])
  assert.equal(summary.resultState, 'ready')
})

test('ticketDetail keeps the trigger text, reasons, audit and assignments', () => {
  const detail = ticketDetail({ id: TICKET.id, ticket: TICKET, decision: DECISION, trigger: TRIGGER, masterSessionId: 'orchestrator-1' })
  assert.match(detail.triggerText, /Along full goal orchestration request/)
  assert.equal(detail.reasons[0].code, 'said')
  assert.equal(detail.audit.direction.implementation_requested, true)
  assert.equal(detail.audit.matches.length, 1)
  assert.equal(detail.assignments.length, 1)
  assert.match(detail.assignments[0].reportSummary, /reassessment=keep/)
  assert.equal(detail.masterSessionId, 'orchestrator-1')
  assert.equal(detail.threadKey, 'along:along-review-692fb233')
  assert.equal(detail.mandate.strength, 'inferred')
})

test('parseRecord tolerates malformed and non-object values', () => {
  assert.deepEqual(parseRecord('{"a":1}'), { a: 1 })
  assert.equal(parseRecord('not json'), undefined)
  assert.equal(parseRecord(null), undefined)
  assert.deepEqual(parseRecord({ b: 2 }), { b: 2 })
})

test('countByStatus counts each bucket', () => {
  assert.deepEqual(countByStatus([{ status: 'ended' }, { status: 'open' }, { status: 'active' }, { status: 'ended' }]), { open: 1, active: 1, ended: 2 })
  assert.deepEqual(countByStatus(undefined), { open: 0, active: 0, ended: 0 })
})

test('ticketIdentity uses bound actors and the goal identifiers of current Along events', () => {
  assert.deepEqual(ticketIdentity({ mandate: { actor: { id: 'u-one' }, basis: {
    sender: 'Owner', scope: { goal_id: 'g-one' },
  } } }, { actor: { id: 'u-other' }, meta: { goal_id: 'g-other' } }), {
    userId: 'u-one', userName: 'Owner', goalId: 'g-one', goalTitle: '',
  })
  assert.equal(ticketIdentity({ mandate: { basis: { via: 'health', goalId: 'g-health' } } }).goalId, 'g-health')
  assert.equal(ticketIdentity({}, { actor: { id: 'u-two' }, meta: { goal_id: 'g-two' } }).userId, 'u-two')
  assert.equal(ticketIdentity({}, { meta: { goal_id: 'g-two' } }).goalId, 'g-two')
  assert.equal(ticketIdentity({}, {}, { threadKey: 'along:goal/g-thread/work/w-one' }).goalId, 'g-thread')
  assert.equal(ticketIdentity({}, { threads: [{ source: 'along', id: 'goal/g-thread/request/r-one' }] }).goalId, 'g-thread')
})

test('legacy goal titles remain available and missing or malformed identities stay empty', () => {
  const summary = summarizeTicket({ ticket: TICKET, trigger: TRIGGER })
  assert.equal(summary.goalTitle, '我的健康目标')
  assert.deepEqual(ticketIdentity(undefined, undefined), { userId: '', userName: '', goalId: '', goalTitle: '' })
  assert.equal(ticketIdentity({ mandate: { basis: { scope: { goal: 'malformed' } } } }).goalId, '')
})
