import { BridgeCapExceededError } from './bridge-host-errors'
import { createNativeVerbServer } from '../native-capabilities/bridge-host-native-verbs'
import { BridgeHostRequests } from './bridge-host-requests'
import { BridgeHostSubscriptions } from '../host-streams/bridge-host-subscriptions'
import { createBridgeHostStreamFrames } from '../host-streams/bridge-host-stream-frames'
import type { BridgeHostDiagnostic } from './bridge-host-contract'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import type { BridgeNativeVerb } from '../bridge/native-capabilities/bridge-native-verbs'

/**
 * The page's two exchange lanes — one-shot requests with their native-verb server, and
 * subscriptions with their frame sender — built once per host. Split from `bridge-host.ts`, whose
 * remaining job is the protocol's state machine.
 */
export function createBridgeHostExchanges(args: {
  client: RpcClient
  granted: readonly string[]
  sendReply: (id: string, payload: import('../../transport/rpc/rpc-wire-types').RpcResponse) => void
  sendError: (id: string, error: unknown) => void
  subscriptions: BridgeHostSubscriptions
  readClientIdentity: () => string | null
  serveNativeVerb: (verb: BridgeNativeVerb, params: unknown) => Promise<unknown>
  onDiagnostic?: (diagnostic: BridgeHostDiagnostic) => void
}) {
  const requests = new BridgeHostRequests({
    client: args.client,
    isIdTaken: (id) => args.subscriptions.has(id),
    sendReply: args.sendReply,
    sendError: args.sendError,
    capExceeded: (message) => new BridgeCapExceededError(message),
    readClientIdentity: args.readClientIdentity,
    serveNative: createNativeVerbServer({
      granted: args.granted,
      serveVerb: (verb, params) => args.serveNativeVerb(verb, params)
    })
  })

  const streamFrames = createBridgeHostStreamFrames({
    requests,
    subscriptions: args.subscriptions,
    sendError: args.sendError,
    granted: args.granted,
    readClientIdentity: args.readClientIdentity,
    report: (diagnostic) => args.onDiagnostic?.(diagnostic)
  })

  return { requests, streamFrames }
}
