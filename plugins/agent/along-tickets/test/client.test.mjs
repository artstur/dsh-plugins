import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import test from 'node:test'

const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')

// Exercise the actual panel, dropdown handlers and rendered list with lightweight hooks.
function panelHarness(tickets) {
  const states = []
  const effects = []
  let pendingEffects
  let cursor = 0
  let effectCursor = 0
  let View
  let panel
  const dictionaries = new Map()
  const React = {
    createElement(type, props, ...children) { return { type, props: props || {}, children: children.flat(Infinity).filter((child) => child != null) } },
    useState(initial) {
      const index = cursor++
      if (!(index in states)) states[index] = initial
      return [states[index], (value) => { states[index] = value }]
    },
    useMemo(fn) { return fn() },
    useCallback(fn) { return fn },
    useEffect(fn, deps) {
      const index = effectCursor++
      const previous = effects[index]
      if (!previous || deps.some((value, i) => !Object.is(value, previous[i]))) {
        effects[index] = deps
        pendingEffects.push(fn)
      }
    },
  }
  const context = {
    React,
    window: { __ModuleLoader__: { load(descriptor) { panel = descriptor.factory(() => React) } } },
    fetch: () => new Promise(() => {}),
    setInterval: () => 0,
  }
  vm.runInNewContext(source, context)
  panel.apply({
    locale: {
      getSnapshot: () => ({ active: 'zh', locales: [] }),
      register(ns, id, dict) { if (id === 'zh') dictionaries.set(ns, dict); return () => {} },
      bind: (ns) => (key, params = {}) => String(dictionaries.get(ns)?.[key] || key).replace(/\{(\w+)\}/g, (_, k) => params[k] ?? ''),
    },
    effect: (fn) => fn(),
    get: () => null,
    slots: { inject: (_, fn) => fn(), register(slot, component) { if (slot.name === 'main') View = component } },
  })
  states[0] = { tickets, counts: { open: 1, active: 1, ended: 1 } }
  function render() {
    cursor = 0
    effectCursor = 0
    pendingEffects = []
    const wrapper = View({})
    const tree = wrapper.type(wrapper.props)
    pendingEffects.forEach(fn => fn())
    return tree
  }
  function nodes(tree, predicate) {
    if (!tree || typeof tree !== 'object') return []
    return [...(predicate(tree) ? [tree] : []), ...tree.children.flatMap((child) => nodes(child, predicate))]
  }
  return {
    render,
    replaceTickets(tickets) { states[0] = { ...states[0], tickets } },
    nodes,
    select(tree, label, value) {
      const select = nodes(tree, (node) => node.type === 'select' && node.props['aria-label'] === label)[0]
      select.props.onChange({ target: { value } })
    },
    cards: (tree) => nodes(tree, (node) => typeof node.type === 'function' && node.type.name === 'TicketCard').map((node) => node.props.ticket.id),
  }
}

const tickets = [
  { id: 'one', userId: 'u1', userName: 'Owner', goalId: 'g1', goalTitle: 'Exercise', status: 'open' },
  { id: 'two', userId: 'u1', userName: 'Owner', goalId: 'g2', goalTitle: 'Exercise', status: 'active' },
  { id: 'three', userId: 'u2', userName: 'Owner', goalId: 'g1', goalTitle: 'Exercise', status: 'ended' },
  { id: 'legacy', status: 'ended' },
]

test('goal options follow the selected user and an incompatible goal is cleared', () => {
  const h = panelHarness(tickets)
  const goalSelect = tree => h.nodes(tree, node => node.type === 'select' && node.props['aria-label'] === '目标')[0]
  const goalOptions = tree => goalSelect(tree).children.map(option => option.props.value)
  let tree = h.render()
  assert.deepEqual(h.cards(tree), ['one', 'two', 'three', 'legacy'])
  const selects = h.nodes(tree, (node) => node.type === 'select')
  assert.equal(selects.length, 2)
  assert.equal(selects[0].children[0].children[0], '全部用户')
  assert.equal(selects[1].children[0].children[0], '全部目标')
  assert.equal(selects[0].children.length, 4) // All, two stable owners, missing owner.
  assert.deepEqual(goalOptions(tree), ['', '["u1","g1",""]', '["u1","g2",""]', '["u2","g1",""]', '["","",""]'])
  h.select(tree, '目标', '["u1","g2",""]')
  tree = h.render()
  h.select(tree, '用户', '["u1"]')
  tree = h.render()
  assert.deepEqual(goalOptions(tree), ['', '["u1","g1",""]', '["u1","g2",""]'])
  assert.equal(goalSelect(tree).props.value, '["u1","g2",""]')
  assert.deepEqual(h.cards(tree), ['two'])
  h.select(tree, '用户', '["u2"]')
  tree = h.render()
  assert.deepEqual(goalOptions(tree), ['', '["u2","g1",""]'])
  assert.equal(goalSelect(tree).props.value, '')
  assert.deepEqual(h.cards(tree), ['three'])
  h.select(tree, '用户', '')
  tree = h.render()
  assert.equal(goalSelect(tree).props.value, '')
  assert.equal(goalOptions(tree).length, 5)
  assert.deepEqual(h.cards(tree), ['one', 'two', 'three', 'legacy'])
})

test('status joins the intersection and missing identities can be selected', () => {
  const h = panelHarness(tickets)
  let tree = h.render()
  h.select(tree, '用户', '["u1"]')
  tree = h.render()
  h.nodes(tree, (node) => node.type === 'button' && node.children[0] === '已完成')[0].props.onClick()
  tree = h.render()
  assert.deepEqual(h.cards(tree), [])
  assert.match(JSON.stringify(tree), /没有符合筛选条件的工单/)
  const goalSelect = h.nodes(tree, (node) => node.type === 'select' && node.props['aria-label'] === '目标')[0]
  assert.equal(goalSelect.children.length, 3)
  h.select(tree, '用户', '[""]')
  tree = h.render()
  assert.deepEqual(h.cards(tree), ['legacy'])
})


test('refreshing ticket nicknames updates the user option and keeps the selected user', () => {
  const h = panelHarness(tickets)
  h.select(h.render(), '用户', '["u1"]')
  h.replaceTickets(tickets.map(ticket => ticket.userId === 'u1' ? { ...ticket, userName: '当前昵称' } : ticket))
  const tree = h.render()
  const [select] = h.nodes(tree, node => node.type === 'select' && node.props['aria-label'] === '用户')
  assert.equal(select.props.value, '["u1"]')
  const option = select.children.find(node => node.props.value === '["u1"]')
  assert.equal(option.children[0], '当前昵称')
  assert.deepEqual(h.cards(tree), ['one', 'two'])
})

test('user and goal option labels show nicknames without user IDs', () => {
  const h = panelHarness([...tickets, { id: 'unnamed', userId: 'u3', userName: 'u3', goalTitle: 'Read' }])
  const [users, goals] = h.nodes(h.render(), node => node.type === 'select')
  const label = (select, value) => select.children.find(option => option.props.value === value).children[0]
  assert.equal(label(users, '["u1"]'), 'Owner')
  assert.equal(label(users, '["u2"]'), 'Owner')
  assert.equal(label(users, '["u3"]'), '未记录用户')
  assert.equal(label(goals, '["u1","g1",""]'), 'Exercise · Owner · g1')
  assert.equal(label(goals, '["u3","","Read"]'), 'Read · 未记录用户')
})
