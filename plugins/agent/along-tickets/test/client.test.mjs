import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import test from 'node:test'

const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')

// Exercise the actual panel, dropdown handlers and rendered list with lightweight hooks.
function panelHarness(tickets) {
  const states = []
  let cursor = 0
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
    useEffect() {},
  }
  const context = {
    React,
    window: { __ModuleLoader__: { load(descriptor) { panel = descriptor.factory(() => React) } } },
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
    const wrapper = View({})
    return wrapper.type(wrapper.props)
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

test('user and goal dropdowns intersect, retain mismatches and restore All independently', () => {
  const h = panelHarness(tickets)
  let tree = h.render()
  assert.deepEqual(h.cards(tree), ['one', 'two', 'three', 'legacy'])
  const selects = h.nodes(tree, (node) => node.type === 'select')
  assert.equal(selects.length, 2)
  assert.equal(selects[0].children[0].children[0], '全部用户')
  assert.equal(selects[1].children[0].children[0], '全部目标')
  assert.equal(selects[0].children.length, 4) // All, two stable owners, missing owner.
  assert.equal(selects[1].children.length, 5) // Same names and IDs across owners stay distinct.
  h.select(tree, '用户', '["u1"]')
  tree = h.render()
  assert.deepEqual(h.cards(tree), ['one', 'two'])
  h.select(tree, '目标', '["u1","g2",""]')
  tree = h.render()
  assert.deepEqual(h.cards(tree), ['two'])
  h.select(tree, '用户', '["u2"]')
  tree = h.render()
  assert.deepEqual(h.cards(tree), [])
  assert.match(JSON.stringify(tree), /没有符合筛选条件的工单/)
  assert.equal(h.nodes(tree, (node) => node.type === 'select')[1].props.value, '["u1","g2",""]')
  h.select(tree, '用户', '')
  tree = h.render()
  assert.deepEqual(h.cards(tree), ['two'])
  h.select(tree, '目标', '')
  tree = h.render()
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
  assert.match(option.children[0], /^当前昵称/)
  assert.deepEqual(h.cards(tree), ['one', 'two'])
})
