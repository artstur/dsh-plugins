/**
 * Along 工单 — Host half.
 *
 * Read-only reader for the along-health runtime's orchestrator database. The
 * along-health deployment (`dsh-superagent`) turns each Along request into a
 * Trigger, an Eval Decision and a Ticket; those JSON documents are the audit
 * trail of the Super Agent cluster's orchestration. This plugin never writes:
 * it exposes two loopback HTTP routes for its sidebar panel.
 *
 *   GET /plugin/along-tickets/state        -> ticket list summaries + counts
 *   GET /plugin/along-tickets/ticket?id=…  -> one ticket's full history
 */

import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

import { countByStatus, summarizeTicket, ticketDetail, parseRecord, triggerForTicket } from './logic.js'

/** Loopback route prefix owned by this plugin. */
export const ROUTE_PREFIX = '/plugin/along-tickets'

export const inject = ['webServer']

/** sqlite3 CLI used to read the orchestrator database without a native module. */
const DEFAULT_SQLITE = '/usr/bin/sqlite3'
const DEFAULT_DB_FILE = 'orchestrator.sqlite'
const DEFAULT_TIMEOUT_MS = 8000
const MAX_OUTPUT = 32 * 1024 * 1024

const TICKETS_SQL = `SELECT t.id AS id, t.value AS ticket, d.value AS decision
FROM ticket t LEFT JOIN decision d ON d.id = json_extract(t.value, '$.decisionId')`

const TICKET_SQL = `SELECT t.id AS id, t.value AS ticket, d.value AS decision
FROM ticket t LEFT JOIN decision d ON d.id = json_extract(t.value, '$.decisionId')
WHERE t.id = %ID%`

const TRIGGERS_SQL = 'SELECT id, value FROM trigger'
const MASTER_SQL = "SELECT value FROM kv WHERE key = 'master-id'"
const USERS_SQL = 'SELECT id, name FROM user'
const GOALS_SQL = `SELECT g.id, g.user_id AS userId, r.title
FROM goal g LEFT JOIN goal_revision r ON r.goal_id = g.id AND r.revision = g.current_revision`
const WORK_GOALS_SQL = `SELECT w.ticket_id AS ticketId,
COALESCE(w.goal_id, (SELECT c.goal_id FROM changeset c
WHERE c.work_id = w.work_id AND c.status = 'applied' AND c.goal_id IS NOT NULL
ORDER BY c.created_at, c.id LIMIT 1)) AS goalId FROM work_link w`

/** A stable, panel-readable failure (missing database, missing sqlite3, …). */
export class AlongTicketsError extends Error {
  constructor(code, message, details = undefined) {
    super(message)
    this.name = 'AlongTicketsError'
    this.code = code
    this.details = details
  }
}

/** Normalize the Loader entry's config. */
export function resolveConfig(rawConfig) {
  const config = rawConfig !== null && typeof rawConfig === 'object' ? rawConfig : {}
  const stateDir = typeof config.stateDir === 'string' ? config.stateDir.trim() : ''
  return {
    enabled: config.enabled !== false,
    stateDir,
    alongStateDir: typeof config.alongStateDir === 'string' ? config.alongStateDir.trim() : '',
    dbFile: typeof config.dbFile === 'string' && config.dbFile.trim() !== '' ? config.dbFile.trim() : DEFAULT_DB_FILE,
    sqlite: typeof config.sqlite === 'string' && config.sqlite.trim() !== '' ? config.sqlite.trim() : DEFAULT_SQLITE,
    timeoutMs: Number.isFinite(config.timeoutMs) && config.timeoutMs > 0 ? config.timeoutMs : DEFAULT_TIMEOUT_MS,
  }
}

/** Absolute path of the orchestrator database. */
export function databasePath(config) {
  if (config.stateDir === '') throw new AlongTicketsError('state-unconfigured', 'config.stateDir is not set')
  return path.join(config.stateDir, config.dbFile)
}

function rowList(stdout) {
  const text = typeof stdout === 'string' ? stdout.trim() : ''
  if (text === '') return []
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new AlongTicketsError('db-invalid-output', 'the orchestrator database did not return JSON')
  }
  return Array.isArray(parsed) ? parsed : []
}

/** Read-only SQL query through the sqlite3 CLI; resolves to the row array. */
export function queryRows(config, sql) {
  const dbPath = databasePath(config)
  if (!fs.existsSync(dbPath)) {
    throw new AlongTicketsError('db-missing', `orchestrator database not found: ${dbPath}`, { path: dbPath })
  }
  if (!fs.existsSync(config.sqlite)) {
    throw new AlongTicketsError('sqlite-missing', `sqlite3 not found at ${config.sqlite}`, { path: config.sqlite })
  }
  return new Promise((resolve, reject) => {
    execFile(
      config.sqlite,
      ['-readonly', '-cmd', '.timeout 3000', '-json', dbPath, sql],
      { timeout: config.timeoutMs, maxBuffer: MAX_OUTPUT, encoding: 'utf8' },
      (error, stdout, stderr) => {
        if (error) {
          if (error.killed === true) {
            reject(new AlongTicketsError('db-timeout', `reading ${dbPath} timed out`, { path: dbPath }))
            return
          }
          reject(new AlongTicketsError('db-read-failed', String(stderr || error.message).trim(), { path: dbPath }))
          return
        }
        try {
          resolve(rowList(stdout))
        } catch (failure) {
          reject(failure)
        }
      },
    )
  })
}

/** Trigger documents keyed by trigger id, parsed once per request. */
async function readTriggers(config) {
  const rows = await queryRows(config, TRIGGERS_SQL)
  const map = new Map()
  for (const row of rows) {
    const value = parseRecord(row.value)
    if (row.id !== undefined && value !== undefined) map.set(row.id, value)
  }
  return map
}

/** The orchestrator's main Session id, when the runtime has recorded one. */
async function readMasterSessionId(config) {
  const rows = await queryRows(config, MASTER_SQL)
  const raw = rows[0]?.value
  if (typeof raw !== 'string') return ''
  try {
    const parsed = JSON.parse(raw)
    return typeof parsed === 'string' ? parsed : ''
  } catch {
    return ''
  }
}

function compareTicketsDesc(left, right) {
  const leftTime = Date.parse(left.createdAt || '') || 0
  const rightTime = Date.parse(right.createdAt || '') || 0
  return rightTime - leftTime
}

/** Along profile names override historical sender labels for the same user. */
async function addUserNicknames(config, tickets) {
  if (!config.alongStateDir || tickets.length === 0) return
  const alongConfig = { ...config, stateDir: config.alongStateDir, dbFile: 'along.sqlite' }
  let rows
  try {
    rows = await queryRows(alongConfig, USERS_SQL)
  } catch (error) {
    if (error instanceof AlongTicketsError) return
    throw error
  }
  const names = new Map(rows.map(({ id, name }) => [id, name]))
  for (const ticket of tickets) {
    const nickname = names.get(ticket.userId)
    if (typeof nickname === 'string') ticket.userName = nickname.trim()
  }
}

/** Optional current goal names; ownership must match before a name is attached. */
async function addGoalTitles(config, tickets) {
  if (!config.alongStateDir || tickets.length === 0) return
  const goalConfig = { ...config, stateDir: config.alongStateDir, dbFile: 'along.sqlite' }
  let rows
  try {
    rows = await queryRows(goalConfig, GOALS_SQL)
  } catch (error) {
    // Historical tickets remain readable when the optional goal store is unavailable.
    if (error instanceof AlongTicketsError) return
    throw error
  }
  const goals = new Map(rows.map((row) => [JSON.stringify([row.userId, row.id]), row.title]))
  let workGoals = new Map()
  try {
    workGoals = new Map((await queryRows(goalConfig, WORK_GOALS_SQL)).map((row) => [row.ticketId, row.goalId]))
  } catch (error) {
    // Older goal stores can still supply names without the work-link tables.
    if (!(error instanceof AlongTicketsError)) throw error
  }
  for (const ticket of tickets) {
    const linkedGoal = workGoals.get(ticket.id)
    if (!ticket.goalId && typeof linkedGoal === 'string' && goals.has(JSON.stringify([ticket.userId, linkedGoal]))) {
      ticket.goalId = linkedGoal
    }
    const title = goals.get(JSON.stringify([ticket.userId, ticket.goalId]))
    if (typeof title === 'string' && title.trim()) ticket.goalTitle = title.trim()
  }
}

/** The panel's list payload. */
export async function readState(config) {
  const rows = await queryRows(config, TICKETS_SQL)
  const triggers = await readTriggers(config)
  const masterSessionId = await readMasterSessionId(config)
  const tickets = []
  for (const row of rows) {
    const ticket = parseRecord(row.ticket)
    if (ticket === undefined) continue
    const decision = parseRecord(row.decision)
    const trigger = triggerForTicket(ticket, decision, triggers)
    tickets.push(summarizeTicket({ id: row.id, ticket, decision, trigger }))
  }
  await Promise.all([addGoalTitles(config, tickets), addUserNicknames(config, tickets)])
  tickets.sort(compareTicketsDesc)
  return {
    stateDir: config.stateDir,
    database: databasePath(config),
    generatedAt: new Date().toISOString(),
    masterSessionId,
    counts: countByStatus(tickets),
    tickets,
  }
}

/** One ticket's full history payload. */
export async function readTicketDetail(config, id) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,160}$/.test(id)) {
    throw new AlongTicketsError('bad-id', 'ticket id is missing or malformed')
  }
  const rows = await queryRows(config, TICKET_SQL.replace('%ID%', `'${id}'`))
  const row = rows[0]
  const ticket = parseRecord(row?.ticket)
  if (ticket === undefined) throw new AlongTicketsError('not-found', `ticket not found: ${id}`)
  const triggers = await readTriggers(config)
  const masterSessionId = await readMasterSessionId(config)
  const decision = parseRecord(row.decision)
  const trigger = triggerForTicket(ticket, decision, triggers)
  const detail = ticketDetail({ id, ticket, decision, trigger, masterSessionId })
  await Promise.all([addGoalTitles(config, [detail]), addUserNicknames(config, [detail])])
  return {
    stateDir: config.stateDir,
    generatedAt: new Date().toISOString(),
    ticket: detail,
  }
}

function sendJson(res, status, value) {
  let payload
  try {
    payload = JSON.stringify(value)
  } catch {
    payload = JSON.stringify({ ok: false, error: { code: 'encode-failed', message: 'response could not be encoded' } })
  }
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
  res.end(payload)
}

function failure(error) {
  if (error instanceof AlongTicketsError) return { code: error.code, message: error.message, details: error.details }
  return { code: 'internal', message: error instanceof Error ? error.message : String(error) }
}

export function apply(ctx, rawConfig) {
  const config = resolveConfig(rawConfig)
  const logger = ctx.logger
  if (!config.enabled) {
    logger?.info?.('along-tickets: disabled by config')
    return
  }
  if (config.stateDir === '') {
    logger?.warn?.('along-tickets: config.stateDir is empty; the panel will show a hint instead of tickets')
  }

  async function handleHttp(req, res) {
    let url
    try {
      url = new URL(req.url ?? '/', 'http://127.0.0.1')
    } catch {
      sendJson(res, 400, { ok: false, error: { code: 'bad-url', message: 'bad request URL' } })
      return
    }
    const suffix = url.pathname.slice(ROUTE_PREFIX.length) || '/'
    if (req.method !== 'GET') {
      sendJson(res, 405, { ok: false, error: { code: 'method-not-allowed', message: 'read-only plugin' } })
      return
    }
    try {
      if (suffix === '/state' || suffix === '/') {
        sendJson(res, 200, { ok: true, state: await readState(config) })
        return
      }
      if (suffix === '/ticket') {
        const id = url.searchParams.get('id') ?? ''
        sendJson(res, 200, { ok: true, ticket: (await readTicketDetail(config, id)).ticket })
        return
      }
      sendJson(res, 404, { ok: false, error: { code: 'not-found', message: 'unknown route' } })
    } catch (error) {
      if (!(error instanceof AlongTicketsError && error.code === 'not-found')) {
        logger?.warn?.('along-tickets: request failed: %s', error instanceof Error ? error.message : String(error))
      }
      const status = error instanceof AlongTicketsError && error.code === 'not-found' ? 404 : 200
      sendJson(res, status, { ok: false, error: failure(error) })
    }
  }

  ctx.effect(
    () =>
      ctx.webServer.register({
        kind: 'prefix',
        path: ROUTE_PREFIX,
        handler: (req, res) => {
          void handleHttp(req, res)
        },
      }),
    'along-tickets-routes',
  )

  logger?.info?.('along-tickets: reading %s', config.stateDir === '' ? '(unconfigured)' : path.join(config.stateDir, config.dbFile))
}
