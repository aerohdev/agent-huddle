/** One session as the Agent Huddle widget reports it (POST /pane/state). */
export type Bot = {
  id: string
  name: string
  mood: 'idle' | 'working' | 'needsYou' | 'done'
  detail: string
  color: string
  app: string
  desktop: boolean
}

/** offline: the widget isn't running (no ~/.agent-huddle/server.json or no answer). */
export type Huddle = { bots: Bot[]; offline: boolean }

declare module 'claude-code' {
  interface PluginState {
    'agent-huddle-pane': { huddle: Shaped<Huddle> }
  }
}
