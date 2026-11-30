import type {
  OrcaHooks,
  RepoHookSettings,
  SetupRunPolicy
} from '../../workspace-setup/orca-yaml-hook-types'
import type { RepoConfigFileName } from '../../workspace-setup/repo-config-file'
import type { SetupConfig } from '../../workspace-setup/hooks/orca-hook-setup-config'
export type GroupHookCheckResult = {
  status?: 'ok' | 'error'
  hasHooks: boolean
  hooks: OrcaHooks | null
  mayNeedUpdate: boolean
  configFileName?: RepoConfigFileName
  unavailable?: 'wsl-distro-stopped' | 'wsl-distro-unverifiable'
  hookSettings?: RepoHookSettings
  setupRunPolicy: SetupRunPolicy
  setupConfig: SetupConfig | null
}
