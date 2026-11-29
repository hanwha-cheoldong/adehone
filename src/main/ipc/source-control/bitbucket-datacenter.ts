import { ipcMain } from 'electron'
import type { IpcHandleRegistrar } from '../lazy-ipc-handle-group'
import {
  connectBitbucketDataCenter,
  disconnectBitbucketDataCenter,
  getBitbucketDataCenterConnectionStatus
} from '../../bitbucket-datacenter/credential-connection'
import { _resetPreflightCache } from '../../preflight/agent-detection'
import {
  type BitbucketDataCenterConnectArgs,
  type BitbucketDataCenterConnectResult,
  type BitbucketDataCenterConnectionStatus,
  bitbucketDataCenterConnectFailure
} from '../../../shared/bitbucket-datacenter-credentials'

function normalizeConnectInput(value: unknown): BitbucketDataCenterConnectArgs | null {
  if (!value || typeof value !== 'object') {
    return null
  }
  const raw = value as Record<string, unknown>
  if (typeof raw.baseUrl !== 'string') {
    return null
  }
  if (raw.authMode === 'basic') {
    if (typeof raw.username !== 'string' || typeof raw.password !== 'string') {
      return null
    }
    return {
      baseUrl: raw.baseUrl,
      authMode: 'basic',
      username: raw.username,
      password: raw.password
    }
  }
  if (raw.authMode !== undefined && raw.authMode !== 'token') {
    return null
  }
  if (typeof raw.accessToken !== 'string') {
    return null
  }
  return {
    baseUrl: raw.baseUrl,
    authMode: 'token',
    accessToken: raw.accessToken
  }
}

export function registerBitbucketDataCenterHandlers(ipc: IpcHandleRegistrar = ipcMain): void {
  ipc.handle(
    'bitbucket-datacenter:connect',
    async (_event, args: unknown): Promise<BitbucketDataCenterConnectResult> => {
      const input = normalizeConnectInput(args)
      if (!input) {
        return bitbucketDataCenterConnectFailure('invalidInput')
      }
      const result = await connectBitbucketDataCenter(input)
      if (result.ok) {
        // Refresh cached source-control preflight so reconnection needs no relaunch.
        _resetPreflightCache()
      }
      return result
    }
  )

  ipc.handle(
    'bitbucket-datacenter:disconnect',
    async (_event, baseUrl?: unknown): Promise<void> => {
      await disconnectBitbucketDataCenter(typeof baseUrl === 'string' ? baseUrl : null)
      _resetPreflightCache()
    }
  )

  ipc.handle(
    'bitbucket-datacenter:status',
    async (): Promise<BitbucketDataCenterConnectionStatus> => {
      return getBitbucketDataCenterConnectionStatus()
    }
  )
}
