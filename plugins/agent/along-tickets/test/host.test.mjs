import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { readState, readTicketDetail, resolveConfig } from '../index.js'

test('state and detail enrich goal names by both owner and goal without changing the database', { skip: !existsSync('/usr/bin/sqlite3') }, async () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'along-tickets-test-'))
  const sqlite = '/usr/bin/sqlite3'
  const quote = (value) => "'" + value.replaceAll("'", "''") + "'"
  const ticket = (id, owner) => ({ id, mandate: { actor: { id: owner }, basis: { sender: 'Historical sender', scope: { goal_id: 'same-goal' } } }, createdAt: '2026-11-29T00:00:00Z' })
  try {
    execFileSync(sqlite, [path.join(directory, 'orchestrator.sqlite'), `
      CREATE TABLE ticket(id TEXT, value TEXT);
      CREATE TABLE decision(id TEXT, value TEXT);
      CREATE TABLE trigger(id TEXT, value TEXT);
      CREATE TABLE kv(key TEXT, value TEXT);
      INSERT INTO ticket VALUES ('one', ${quote(JSON.stringify(ticket('one', 'u1')))}), ('two', ${quote(JSON.stringify(ticket('two', 'u2')))});
      INSERT INTO ticket VALUES ('create', ${quote(JSON.stringify({ id: 'create', mandate: { actor: { id: 'u1' } } }))}),
        ('wrong-owner', ${quote(JSON.stringify({ id: 'wrong-owner', mandate: { actor: { id: 'u2' } } }))});
    `])
    execFileSync(sqlite, [path.join(directory, 'along.sqlite'), `
      CREATE TABLE user(id TEXT PRIMARY KEY, name TEXT);
      INSERT INTO user VALUES ('u1', 'Current nickname'), ('u2', NULL);
      CREATE TABLE goal(id TEXT, user_id TEXT, current_revision INTEGER);
      CREATE TABLE goal_revision(goal_id TEXT, revision INTEGER, title TEXT);
      CREATE TABLE work_link(ticket_id TEXT, work_id TEXT, goal_id TEXT);
      CREATE TABLE changeset(id TEXT, work_id TEXT, goal_id TEXT, status TEXT, created_at TEXT);
      INSERT INTO goal VALUES ('same-goal', 'u1', 2);
      INSERT INTO goal_revision VALUES ('same-goal', 1, 'Previous name'), ('same-goal', 2, 'Current name');
      INSERT INTO work_link VALUES ('create', 'work-create', NULL), ('wrong-owner', 'work-create', NULL);
      INSERT INTO changeset VALUES ('rejected', 'work-create', 'wrong-goal', 'rejected', '2026-11-28'),
        ('accepted', 'work-create', 'same-goal', 'applied', '2026-11-29');
    `])
    const config = resolveConfig({ stateDir: directory, alongStateDir: directory })
    const state = await readState(config)
    assert.equal(state.tickets.find((row) => row.id === 'one').goalTitle, 'Current name')
    assert.equal(state.tickets.find((row) => row.id === 'two').goalTitle, '')
    assert.equal(state.tickets.find((row) => row.id === 'create').goalId, 'same-goal')
    assert.equal(state.tickets.find((row) => row.id === 'create').goalTitle, 'Current name')
    assert.equal(state.tickets.find((row) => row.id === 'wrong-owner').goalId, '')
    assert.equal((await readTicketDetail(config, 'one')).ticket.goalTitle, 'Current name')
    assert.equal((await readTicketDetail(config, 'create')).ticket.goalId, 'same-goal')
    assert.equal(state.tickets.find((row) => row.id === 'one').userName, 'Current nickname')
    assert.equal(state.tickets.find((row) => row.id === 'two').userName, 'Historical sender')
    assert.equal((await readTicketDetail(config, 'one')).ticket.userName, 'Current nickname')
    const setNickname = (name) => execFileSync(sqlite, [path.join(directory, 'along.sqlite'),
      `UPDATE user SET name = ${quote(name)} WHERE id = 'u1'`])
    setNickname('New nickname')
    assert.equal((await readState(config)).tickets.find((row) => row.id === 'one').userName, 'New nickname')
    setNickname('')
    assert.equal((await readTicketDetail(config, 'one')).ticket.userName, '')
    const withoutLabels = await readState({ ...config, alongStateDir: path.join(directory, 'missing') })
    assert.equal(withoutLabels.tickets.length, 4)
    assert.equal(withoutLabels.tickets[0].goalTitle, '')
    assert.equal(execFileSync(sqlite, [path.join(directory, 'orchestrator.sqlite'), 'SELECT COUNT(*) FROM ticket'], { encoding: 'utf8' }).trim(), '4')
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
