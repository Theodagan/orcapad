import { decodeHostStatusReply, sendHostStatusRead } from '../../query/host-status-query'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'

export async function readPadHostCapabilities(client: RpcClient): Promise<readonly string[]> {
  return decodeHostStatusReply(await sendHostStatusRead(client))?.status?.capabilities ?? []
}
