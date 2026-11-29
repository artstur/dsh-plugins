import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'
import test from 'node:test'

import { apply, ROUTE_PREFIX } from '../index.js'

const PNG_MESSAGE = { id: 'm-zoom', at: Date.now() - 60_000, mine: false, text: '点击图片无法放大捏' }

function writeChatState(home, messages, contacts = [{ id: 'c1', name: '问号' }]) {
  const threads = {}
  for (const contact of contacts) threads[contact.id] = contact.id === 'c1' ? messages : []
  const file = path.join(home, 'plugin-data', 'chat-room', 'state.json')
  fs.mkdirSync(path.dirname(file), { recursive: true })
  if (messages && messages.selfThread !== undefined) {
    // Full-state form: { contacts, threads } already assembled by the caller.
    fs.writeFileSync(file, JSON.stringify({ version: 3, contacts, threads: messages.threads }), 'utf8')
    return file
  }
  fs.writeFileSync(file, JSON.stringify({ version: 3, contacts, threads }), 'utf8')
  return file
}

/** Write the user's own 「我聊」 (self chat) thread. */
function writeSelfChatState(home, messages) {
  const file = path.join(home, 'plugin-data', 'chat-room', 'state.json')
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(
    file,
    JSON.stringify({
      version: 3,
      contacts: [
        { id: 'self', name: '我聊', self: true },
        { id: 'c1', name: '问号' },
      ],
      threads: { self: messages, c1: [] },
    }),
    'utf8',
  )
  return file
}

function makeHarness(home) {
  const routes = []
  const tools = new Map()
  const agentStatus = new Map()
  const inspections = new Map()
  const controller = {
    creates: [],
    prompts: [],
    renamed: [],
    async inspect(sessionId) {
      return inspections.get(sessionId) || {
        meta: { agentPreset: 'cordis' },
        inheritedEventCount: 0,
        events: [],
      }
    },
    async create(request) {
      this.creates.push(request)
      const sessionId = 'session-' + this.creates.length
      agentStatus.set(sessionId, 'running')
      return { sessionId, agentPreset: request.agentPreset }
    },
    async prompt(request) {
      this.prompts.push(request)
      return { accepted: true }
    },
    async rename(request) {
      this.renamed.push(request)
      return { title: request.title, seq: 1 }
    },
    cancel() {},
  }
  const services = {
    sessionController: controller,
    tools: {
      register(definition) {
        tools.set(definition.name, definition)
        return () => tools.delete(definition.name)
      },
    },
    agents: { get: (id) => (agentStatus.has(id) ? { id, status: agentStatus.get(id) } : undefined) },
    workspaceRegistry: { resolveByPath: async () => ({ id: 'ws-test' }) },
    workingDirectory: { defaultDirectory: home },
  }
  const disposers = []
  const ctx = {
    logger: { info() {}, warn() {}, error() {} },
    webServer: {
      register(route) {
        routes.push(route)
        return () => {}
      },
    },
    get(name) {
      return services[name]
    },
    effect(fn) {
      const disposer = fn()
      if (typeof disposer === 'function') disposers.push(disposer)
      return () => {}
    },
  }
  return { ctx, routes, tools, controller, agentStatus, inspections, disposers }
}

function makeRequest(method, suffix, body) {
  const stream = new Readable({ read() {} })
  stream.method = method
  stream.url = ROUTE_PREFIX + suffix
  if (body !== undefined) stream.push(JSON.stringify(body))
  stream.push(null)
  return stream
}

function makeResponse() {
  return {
    status: 0,
    body: '',
    writeHead(status) {
      this.status = status
    },
    end(body) {
      this.body = body
    },
    destroy() {},
  }
}

async function call(routes, method, suffix, body) {
  const route = routes[0]
  assert.ok(route, 'route registered')
  const response = makeResponse()
  route.handler(makeRequest(method, suffix, body), response)
  // The handler finishes within a microtask + async body read.
  for (let attempt = 0; attempt < 100 && response.status === 0; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
  assert.notEqual(response.status, 0, 'response produced for ' + method + ' ' + suffix)
  return { status: response.status, json: JSON.parse(response.body) }
}

async function waitFor(predicate, timeoutMs = 5000) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    if (await predicate()) return true
    await new Promise((resolve) => setTimeout(resolve, 25))
  }
  return false
}

test('Host half drives one full dry-run → start → report → auto-pump cycle', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-self-iteration-'))
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  writeChatState(home, [
    { id: 'greeting', at: Date.parse('2026-10-28T15:00:00Z'), mine: false, text: '你好' },
    PNG_MESSAGE,
  ])
  const harness = makeHarness(home)
  try {
    apply(harness.ctx, {
      enabled: true,
      autoIterate: false,
      dryRun: false,
      scanIntervalMs: 1000,
      agentPollIntervalMs: 1000,
      minIntervalMs: 0,
      maxPerHour: 10,
      workspaceRoot: home,
    })

    // 1. Scanning the Messages state produces one pending requirement.
    const scanned = await call(harness.routes, 'POST', '/action', { action: 'scanHistory', hours: 24 })
    assert.equal(scanned.json.ok, true)
    assert.equal(scanned.json.created, 1)
    let state = (await call(harness.routes, 'GET', '/state')).json.state
    assert.equal(state.requirements.length, 1)
    const requirement = state.requirements[0]
    assert.equal(requirement.contact.name, '问号')
    assert.equal(requirement.status, 'pending')
    assert.equal(requirement.title, '点击图片无法放大')
    assert.equal(harness.tools.has('self_iteration_report'), true)

    // 2. Dry run returns the exact prompt without creating a Session.
    await call(harness.routes, 'POST', '/action', { action: 'setDryRun', enabled: true })
    const dry = await call(harness.routes, 'POST', '/action', { action: 'start', id: requirement.id })
    assert.equal(dry.json.ok, true)
    assert.equal(dry.json.dryRun, true)
    assert.ok(dry.json.prompt.includes('点击图片无法放大捏'))
    assert.ok(dry.json.prompt.includes('requirement_id: ' + requirement.id))
    assert.equal(harness.controller.creates.length, 0)

    // 3. A real start creates one creation-mode root Session and delivers the prompt.
    await call(harness.routes, 'POST', '/action', { action: 'setDryRun', enabled: false })
    const started = await call(harness.routes, 'POST', '/action', { action: 'start', id: requirement.id })
    assert.equal(started.json.ok, true)
    assert.equal(started.json.sessionId, 'session-1')
    assert.equal(harness.controller.creates.length, 1)
    assert.equal(harness.controller.creates[0].workspaceId, 'ws-test')
    assert.equal(harness.controller.creates[0].agentPreset, 'cordis')
    assert.equal(harness.controller.prompts.length, 1)
    assert.equal(harness.controller.prompts[0].sessionId, 'session-1')
    assert.deepEqual(harness.controller.prompts[0].content[0].type, 'text')
    assert.ok(harness.controller.renamed[0].title.startsWith('自驱动 · '))
    state = (await call(harness.routes, 'GET', '/state')).json.state
    assert.equal(state.running.sessionId, 'session-1')

    // 4. The report tool records the iteration (and refuses foreign agents).
    const report = harness.tools.get('self_iteration_report')
    const foreign = await report.execute(
      { requirement_id: requirement.id, outcome: 'skipped', reason: 'x' },
      { agent: { id: 'someone-else' } },
    )
    assert.equal(foreign.ok, false)
    const done = await report.execute(
      {
        requirement_id: requirement.id,
        outcome: 'done',
        target_plugin: '@local/chat-room',
        plugin_name_zh: '消息',
        plugin_name_en: 'Messages',
        version: '1.9.10',
        summary_zh: '点击消息里的图片会打开灯箱预览。',
        summary_en: 'Clicking an image in a message opens a lightbox preview.',
        points_zh: ['图片支持点击放大预览'],
        points_en: ['Images open in a zoomable preview'],
      },
      {
        agent: {
          id: 'session-1',
          session: {
            header: { agentPreset: 'cordis' },
            requestHeader: () => ({ config: { provider: 'deepseek-account', model: 'deepseek-flash' } }),
          },
        },
      },
    )
    assert.equal(done.ok, true)
    state = (await call(harness.routes, 'GET', '/state')).json.state
    const doneRequirement = state.requirements.find((item) => item.id === requirement.id)
    assert.equal(doneRequirement.status, 'done')
    assert.equal(doneRequirement.iteration.pluginId, '@local/chat-room')
    assert.equal(doneRequirement.iteration.version, '1.9.10')
    assert.equal(doneRequirement.iteration.noteApplied, false)
    assert.equal(doneRequirement.iteration.agent.preset, 'cordis')
    assert.equal(doneRequirement.iteration.agent.model, 'deepseek-flash')
    assert.equal(doneRequirement.iteration.agent.label.zh, 'DeepSeek Harness')
    assert.equal(doneRequirement.iteration.agent.label.en, 'DeepSeek Harness')
    const second = await report.execute(
      { requirement_id: requirement.id, outcome: 'done', target_plugin: '@local/chat-room', version: '1.9.10' },
      { agent: { id: 'session-1' } },
    )
    assert.equal(second.ok, false)

    // 5. Once the Agent is idle the loop clears the slot; auto-iteration then
    //    starts the next queued requirement on its own.
    harness.agentStatus.set('session-1', 'idle')
    await call(harness.routes, 'POST', '/action', {
      action: 'setAuto',
      enabled: true,
    })
    await call(harness.routes, 'POST', '/action', {
      action: 'createFromText',
      text: '消息图片看不清，希望支持双击放大',
      contactName: '问号',
    })
    const pumped = await waitFor(() => harness.controller.creates.length === 2)
    assert.equal(pumped, true, 'auto pump started the queued requirement')
    const pumpedState = (await call(harness.routes, 'GET', '/state')).json.state
    const queued = pumpedState.requirements.find((item) => item.contact.name === '问号' && item.status === 'running')
    assert.ok(queued, 'second requirement is running')
    assert.equal(harness.controller.prompts.length, 2)

    // 6. Note-sync evidence is stored so the Client half can be verified.
    const reported = await call(harness.routes, 'POST', '/action', {
      action: 'reportNote',
      report: { at: Date.now(), ok: true, aggregate: true, appliedIds: [requirement.id] },
    })
    assert.equal(reported.json.ok, true)
    state = (await call(harness.routes, 'GET', '/state')).json.state
    assert.equal(state.stats.noteSync.ok, true)
    assert.equal(state.requirements.find((item) => item.id === requirement.id).iteration.noteApplied, true)

    // 7. State is persisted for a restart (writes are debounced).
    const stateFile = path.join(home, 'plugin-data', 'self-iteration', 'state.json')
    const persistedOk = await waitFor(() => {
      try {
        const persisted = JSON.parse(fs.readFileSync(stateFile, 'utf8'))
        return persisted.requirements.length >= 1 && persisted.running && persisted.running.sessionId === 'session-2'
      } catch (error) {
        return false
      }
    }, 3000)
    assert.equal(persistedOk, true, 'state file persisted the running iteration')
  } finally {
    for (const dispose of harness.disposers.reverse()) {
      try {
        dispose()
      } catch (error) {
        /* ignore */
      }
    }
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
    fs.rmSync(home, { recursive: true, force: true })
  }
})

test('GET /state is read-only and the periodic scan interval is configurable', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-self-iteration-'))
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  writeSelfChatState(home, [])
  const harness = makeHarness(home)
  try {
    apply(harness.ctx, {
      enabled: true,
      autoIterate: false,
      scanIntervalMs: 0,
      workspaceRoot: home,
    })
    // Wait for the one-shot startup scan to pass.
    await new Promise((resolve) => setTimeout(resolve, 1800))
    let state = (await call(harness.routes, 'GET', '/state')).json.state
    assert.equal(state.scanIntervalMs, 0, 'snapshot exposes the scan interval')
    assert.equal(state.watchActive, true, 'the immediate file watch is active')

    // Periodic scan is off: polling the state does not scan by itself.
    const before = state.stats.lastScanAt
    await new Promise((resolve) => setTimeout(resolve, 1500))
    state = (await call(harness.routes, 'GET', '/state')).json.state
    assert.equal(state.stats.lastScanAt, before, 'GET /state must not scan by itself')

    // Turning the interval on starts the timed scan.
    const interval = await call(harness.routes, 'POST', '/action', {
      action: 'setScanInterval',
      ms: 1000,
    })
    assert.equal(interval.json.ok, true)
    assert.equal(interval.json.scanIntervalMs, 1000)
    const ticked = await waitFor(async () => {
      const current = (await call(harness.routes, 'GET', '/state')).json.state
      return current.stats.lastScanAt > before
    }, 5000)
    assert.equal(ticked, true, 'the periodic timer scanned')

    // Invalid values are rejected; 0 turns the timer off again.
    const invalid = await call(harness.routes, 'POST', '/action', {
      action: 'setScanInterval',
      ms: 'soon',
    })
    assert.equal(invalid.json.ok, false)
    const off = await call(harness.routes, 'POST', '/action', {
      action: 'setScanInterval',
      ms: 0,
    })
    assert.equal(off.json.scanIntervalMs, 0)
  } finally {
    for (const dispose of harness.disposers.reverse()) {
      try {
        dispose()
      } catch (error) {
        /* ignore */
      }
    }
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
    fs.rmSync(home, { recursive: true, force: true })
  }
})

test('a recent unrecognized message is re-checked after the detector improves', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-self-iteration-'))
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  const now = Date.now()
  writeSelfChatState(home, [{ id: 'm-reeval', at: now, mine: true, text: '今天天气不错' }])
  const harness = makeHarness(home)
  try {
    apply(harness.ctx, { enabled: true, autoIterate: false, scanIntervalMs: 0, workspaceRoot: home })
    await new Promise((resolve) => setTimeout(resolve, 1800))
    const first = await call(harness.routes, 'POST', '/action', { action: 'scan' })
    assert.equal(first.json.created, 0, 'unrecognized text creates no requirement')

    // The same message id now carries an understandable complaint/request —
    // as if a newer detector release re-read the message.
    writeSelfChatState(home, [
      { id: 'm-reeval', at: now, mine: true, text: '这个人像点了没有反应，可以把这个 button 去掉' },
    ])
    const second = await call(harness.routes, 'POST', '/action', { action: 'scan' })
    assert.equal(second.json.created, 1, 'the recent message is re-evaluated by a normal scan')
    const state = (await call(harness.routes, 'GET', '/state')).json.state
    assert.equal(state.requirements[0].messageId, 'm-reeval')
  } finally {
    for (const dispose of harness.disposers.reverse()) {
      try {
        dispose()
      } catch (error) {
        /* ignore */
      }
    }
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
    fs.rmSync(home, { recursive: true, force: true })
  }
})

test('a Messages state change triggers an immediate scan even with the timer off', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-self-iteration-'))
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  const chatState = writeSelfChatState(home, [])
  const harness = makeHarness(home)
  try {
    apply(harness.ctx, {
      enabled: true,
      autoIterate: false,
      scanIntervalMs: 0, // periodic timer explicitly off: only the file watch can react
      workspaceRoot: home,
    })
    await new Promise((resolve) => setTimeout(resolve, 1800))
    let state = (await call(harness.routes, 'GET', '/state')).json.state
    assert.equal(state.scanIntervalMs, 0)
    assert.equal(state.watchActive, true, 'the Messages state watcher is active')

    // Simulate the Messages plugin writing a new self-chat note.
    writeSelfChatState(home, [
      {
        id: 'self-idea-watch',
        at: Date.now(),
        mine: true,
        text: '消息图片太小，希望支持点击放大',
      },
    ])
    const found = await waitFor(async () => {
      const current = (await call(harness.routes, 'GET', '/state')).json.state
      return current.requirements.some((item) => item.messageId === 'self-idea-watch')
    }, 6000)
    assert.equal(found, true, 'file watch triggered the scan without the periodic timer')
    state = (await call(harness.routes, 'GET', '/state')).json.state
    assert.equal(state.requirements[0].title, '消息图片太小，希望支持点击放大')
    // The watch debounce is short; nothing here waits for a 5s tick.
    assert.ok(state.stats.lastScanAt > 0)
  } finally {
    for (const dispose of harness.disposers.reverse()) {
      try {
        dispose()
      } catch (error) {
        /* ignore */
      }
    }
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
    fs.rmSync(home, { recursive: true, force: true })
  }
})

test('startup backfills the Agent attribution of existing iterations from their Session logs', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-self-iteration-'))
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  writeSelfChatState(home, [])
  const stateDir = path.join(home, 'plugin-data', 'self-iteration')
  fs.mkdirSync(stateDir, { recursive: true })
  fs.writeFileSync(
    path.join(stateDir, 'state.json'),
    JSON.stringify({
      version: 1,
      createdAt: Date.now() - 60_000,
      installTime: Date.now() - 60_000,
      enabled: true,
      autoIterate: false,
      dryRun: false,
      scanIntervalMs: 0,
      requirements: [
        {
          id: 'req-old',
          title: '旧迭代',
          text: '旧迭代',
          contact: { id: 'c1', name: '问号' },
          messageId: 'm-old',
          receivedAt: Date.now() - 30_000,
          detectedAt: Date.now() - 30_000,
          status: 'done',
          sessionId: 'session-old',
          finishedAt: Date.now() - 20_000,
          iteration: {
            pluginId: '@local/chat-room',
            pluginName: { zh: '消息', en: 'Messages' },
            version: '1.10.0',
            summary: { zh: '旧', en: 'old' },
            points: { zh: ['旧'], en: ['old'] },
            recordedAt: Date.now() - 20_000,
            noteApplied: true,
          },
        },
      ],
      running: null,
      seen: {},
      stats: { lastScanAt: 0, noteSync: null, lastError: '' },
    }),
    'utf8',
  )
  const harness = makeHarness(home)
  harness.inspections.set('session-old', {
    meta: { agentPreset: 'cordis' },
    inheritedEventCount: 0,
    events: [
      {
        type: 'request/header',
        seq: 1,
        time: Date.now() - 25_000,
        data: { header: { config: { provider: 'deepseek-account', model: 'deepseek-flash' } }, reason: 'initial' },
      },
    ],
  })
  try {
    apply(harness.ctx, { enabled: true, autoIterate: false, scanIntervalMs: 0, workspaceRoot: home })
    const found = await waitFor(async () => {
      const current = (await call(harness.routes, 'GET', '/state')).json.state
      const requirement = current.requirements.find((item) => item.id === 'req-old')
      return requirement && requirement.iteration && requirement.iteration.agent
    }, 5000)
    assert.equal(found, true, 'backfill ran on startup')
    const state = (await call(harness.routes, 'GET', '/state')).json.state
    const requirement = state.requirements.find((item) => item.id === 'req-old')
    assert.equal(requirement.iteration.agent.preset, 'cordis')
    assert.equal(requirement.iteration.agent.model, 'deepseek-flash')
    assert.equal(requirement.iteration.agent.label.zh, 'DeepSeek Harness')
    assert.equal(requirement.iteration.noteApplied, false, 'the note is re-written with attribution')
  } finally {
    for (const dispose of harness.disposers.reverse()) {
      try {
        dispose()
      } catch (error) {
        /* ignore */
      }
    }
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
    fs.rmSync(home, { recursive: true, force: true })
  }
})

test('Host half reports a clean failure when the Session controller is missing', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-self-iteration-'))
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  writeChatState(home, [PNG_MESSAGE])
  const harness = makeHarness(home)
  // Remove the Session service, then start from a requirement created by hand.
  const originalGet = harness.ctx.get
  harness.ctx.get = (name) => (name === 'sessionController' ? undefined : originalGet.call(harness.ctx, name))
  try {
    apply(harness.ctx, { enabled: true, autoIterate: false, workspaceRoot: home, minIntervalMs: 0 })
    const created = await call(harness.routes, 'POST', '/action', {
      action: 'createFromText',
      text: '希望消息列表支持按联系人搜索',
    })
    assert.equal(created.json.ok, true)
    const started = await call(harness.routes, 'POST', '/action', { action: 'start', id: created.json.id })
    assert.equal(started.json.ok, false)
    assert.equal(started.json.error, 'session-service-unavailable')
    const state = (await call(harness.routes, 'GET', '/state')).json.state
    const requirement = state.requirements.find((item) => item.id === created.json.id)
    assert.equal(requirement.status, 'failed')
    assert.match(requirement.reason, /session-service-unavailable/)
  } finally {
    for (const dispose of harness.disposers.reverse()) {
      try {
        dispose()
      } catch (error) {
        /* ignore */
      }
    }
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
    fs.rmSync(home, { recursive: true, force: true })
  }
})
