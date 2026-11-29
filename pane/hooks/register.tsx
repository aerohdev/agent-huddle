// Agent Huddle as a pane beside the chat. The Agent Huddle widget (the Mac app) keeps every session's state;
// this pane asks it once a second over 127.0.0.1 (port and token in ~/.agent-huddle/server.json) and draws
// the bots. While the pane is on screen in the Claude app, the widget hides its floating window.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Bot, Huddle } from '../types'

const PANE = 'agent-huddle'
const huddle = atom({ plugin: 'agent-huddle-pane', key: 'huddle' } as const, { bots: [], offline: true } as Huddle, {
  shape: 'huddle-1',
})

let surface = '' // the surface that last drew the pane
let last = '' // the widget's last answer, so the pane only redraws on a change

async function widget($: EngineInterface, route: string, body: object): Promise<string | undefined> {
  const home = await $.env.get('HOME')
  const file = `${home}/.agent-huddle/server.json`
  if (!(await $.fs.exists(file))) return undefined
  const { port, token } = JSON.parse(await $.fs.read(file)) as { port: number; token: string }
  const res = await $.http.fetch(`http://127.0.0.1:${port}${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  })
  return res.ok ? res.text : undefined
}

async function poll($: EngineInterface) {
  // "shown" tells the widget to step aside while the Claude app is in front
  const shown = surface === 'desktop' && (await $.ui.panes()).some(p => p.id === PANE && p.isPlaced && p.isShown)
  const text = await widget($, '/pane/state', { shown }).catch(() => undefined)
  if (text === last) return
  last = text ?? ''
  const bots = text ? ((JSON.parse(text) as { agents: Bot[] }).agents ?? []) : []
  await update($, huddle, () => ({ bots, offline: text === undefined }))
}

// The bot from the widget, as SVG: hops while working, blinks solid ↔ outline while it needs you (like the
// widget, so it stays recognizable), stands still when done with its task, hollow with "– –" eyes once closed.
const BOT = 56
function botSvg(b: Bot): string {
  const c = b.color
  const flip = (a: string, z: string) =>
    `<animate attributeName="fill" values="${a};${z}" calcMode="discrete" dur="0.6s" repeatCount="indefinite"/>`
  const blinking = b.mood === 'needsYou'
  const body =
    b.mood === 'done'
      ? `<rect x="13" y="10" width="26" height="32" rx="3.5" fill="none" stroke="${c}" stroke-width="2.2"/>`
      : `<rect x="13" y="10" width="26" height="32" rx="3.5" fill="${c}" stroke="${c}" stroke-width="2.2">${blinking ? flip(c, 'transparent') : ''}</rect>`
  const eye = (x: number) =>
    b.mood === 'done'
      ? `<rect x="${x - 1.5}" y="21" width="5.5" height="1.8" fill="${c}"/>`
      : `<rect x="${x}" y="19.5" width="4" height="5" rx="1" fill="#0b0b0b">${blinking ? flip('#0b0b0b', c) : ''}</rect>`
  const legs = `<rect x="19" y="41" width="3" height="6" rx="1.5" fill="${c}"/><rect x="30" y="41" width="3" height="6" rx="1.5" fill="${c}"/>`
  const hop =
    b.mood === 'working'
      ? `<animateTransform attributeName="transform" type="translate" values="0 0;0 -6;0 0" dur="0.5s" repeatCount="indefinite"/>`
      : ''
  const badge = blinking
    ? `<rect x="37" y="2" width="15" height="15" rx="3" fill="#d7ff3f"/>` +
      `<text x="44.5" y="13.5" text-anchor="middle" font-family="ui-monospace,monospace" font-weight="900" font-size="11" fill="#000">?</text>`
    : ''
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 54 52" width="${BOT}" height="${BOT}">` +
    `<ellipse cx="26" cy="49.5" rx="11" ry="1.75" fill="#000" opacity="0.3"/>` +
    `<g>${hop}${legs}${body}${eye(20)}${eye(28)}</g>${badge}</svg>`
  )
}

const label: Record<Bot['mood'], string> = {
  working: 'working',
  needsYou: 'needs you',
  idle: 'done',
  done: 'closed',
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'huddle', description: 'Show Agent Huddle (all your Claude Code sessions) in a pane' })
    $.clock.every(1000, () => void poll($))
    void $.ui.open({ id: PANE, title: 'Agent Huddle' })
    return next(e)
  })

  on('command.run', { command: 'huddle' }, async $ => {
    await $.ui.open({ id: PANE, title: 'Agent Huddle' })
    return { text: 'Agent Huddle pane opened.' }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    surface = e.surface
    const table = $.ui.resolve(e)
    const { Box, Text, Button } = table
    const Svg = 'Svg' in table ? table.Svg : undefined // the terminal has no Svg: a dot stands in
    const { bots, offline } = await read($, huddle)
    if (offline) {
      return (
        <Box flexDirection="column" gap={1}>
          <Text dimColor>The Agent Huddle app isn't running.</Text>
          <Text dimColor>Open it from ~/Applications, or the menu bar bot.</Text>
        </Box>
      )
    }
    if (bots.length === 0) return <Text dimColor>No agents running.</Text>
    return (
      <Box flexDirection="column" gap={1}>
        {bots.map(b => (
          // a card per session, as in the floating widget: big bot, its name (the link to the chat) and status
          // (only Buttons take clicks, and they hold text only: the name is the link, the border lights on hover)
          <Box key={b.id} flexDirection="row" gap={2} alignItems="center" borderStyle="round"
            borderColor={b.mood === 'needsYou' ? 'warning' : 'subtle'} hover={{ borderColor: 'suggestion' }}
            paddingX={2} paddingY={1}>
            <Box flexShrink={0}>
              {Svg ? (
                <Svg source={botSvg(b)} alt={`${b.name}: ${label[b.mood]}`} width={BOT} height={BOT} isInteractive />
              ) : (
                <Text>{b.mood === 'needsYou' ? '●' : '○'}</Text>
              )}
            </Box>
            <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0} gap={0}>
              <Text weight="semibold" maxLines={2} wrap="truncate-end">{b.name}</Text>
              <Text dimColor size="footnote" maxLines={2} wrap="truncate-end">{b.detail}</Text>
            </Box>
            {/* one fixed label on every card, so the button is the same width everywhere and nothing shifts */}
            <Box flexShrink={0}>
              <Button key={`go-${b.id}`} label="Open ↗" variant="secondary"
                onPress={() => void widget($, '/pane/focus', { id: b.id })} />
            </Box>
          </Box>
        ))}
      </Box>
    )
  })
}
