import type { Armable } from './safety-latch'
import { WHEEL_COPY } from './wheel-copy'

type Option = Readonly<{ key: string; label: string }>
type Request = Readonly<{
  id: string
  title: string
  detail: string
  options: readonly Option[]
  answer: (key: string) => Promise<string | null>
}>

/** An answer to one option of one pending request. `read` resolves what is pending on screen now. */
export function armedDecision(
  request: Request,
  optionKey: string,
  read: () => Promise<Request | null>
): Armable | null {
  const option = request.options.find((candidate) => candidate.key === optionKey)
  if (!option) {
    return null
  }
  return {
    requestId: request.id,
    view: {
      id: `decision:${request.id}:${option.key}`,
      title: option.label,
      detail: request.detail ? `${request.title} — ${request.detail}` : request.title
    },
    recheck: async () => {
      const now = await read()
      const same = now?.options.find(
        (candidate) => candidate.key === option.key && candidate.label === option.label
      )
      if (!now || now.id !== request.id || !same) {
        return WHEEL_COPY.requestChanged
      }
      return async () => (await now.answer(same.key)) ?? WHEEL_COPY.sent
    }
  }
}

type Agent = Readonly<{ key: string; state: string | null }>

/** Stopping the agent on one tab. `read` resolves the tab on screen now. */
export function armedStop<TAgent extends Agent>(
  agent: TAgent,
  name: string,
  read: () => Promise<TAgent | null>,
  stop: (agent: TAgent) => Promise<string | null>
): Armable {
  return {
    view: { id: `stop:${agent.key}`, title: WHEEL_COPY.stopAgent, detail: name },
    recheck: async () => {
      const now = await read()
      if (!now || now.key !== agent.key || now.state !== 'working') {
        return WHEEL_COPY.agentChanged
      }
      return async () => (await stop(now)) ?? WHEEL_COPY.stopped
    }
  }
}
