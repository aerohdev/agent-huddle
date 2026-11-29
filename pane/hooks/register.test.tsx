import { expect, test } from 'claude-code/testing'

const PANE = {
  plugin: 'agent-huddle-pane',
  component: 'Pane',
  requestId: 'agent-huddle',
  props: {
    title: 'Agent Huddle',
    isFocused: false,
    bodyColumns: 40,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const

const bots = [
  { id: 'a', name: 'Fix login', mood: 'needsYou', detail: 'asked you something', color: '#4a86f7', app: 'Terminal', desktop: false },
  { id: 'b', name: 'Write docs', mood: 'idle', detail: 'done · waiting for you', color: '#ff7aa8', app: 'Claude app', desktop: true },
]

test('without the widget the pane says so, on every surface', async ($, on) => {
  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /isn't running/ }))?.text).toBe("The Agent Huddle app isn't running.")
    await ui.unmount()
  }
})

test('lists the bots, each with a jump button', async ($, on) => {
  on('state.get', () => ({ value: { value: { shape: 'huddle-1', value: { bots, offline: false } }, version: 1 } }))
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /asked you something/ }))?.text).toBe('asked you something')
    expect((await ui.find({ type: 'Text', text: /waiting for you/ }))?.text).toContain('done · waiting for you')
    expect(await ui.find({ type: 'Button', key: 'go-a' })).toBeTruthy()
    expect(await ui.find({ type: 'Button', key: 'go-b' })).toBeTruthy()
    await ui.unmount()
  }
})
