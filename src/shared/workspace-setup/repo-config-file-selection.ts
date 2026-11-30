// Node-only: the renderer and phone import repo-config-file.ts instead.
import { lstat } from 'node:fs/promises'
import { join } from 'node:path'
import { isDefinitiveAbsence } from '../errors/definitive-filesystem-absence'
import { REPO_CONFIG_FILE_NAMES, type RepoConfigFileName } from './repo-config-file'

export type SelectedRepoConfigFile = { fileName: RepoConfigFileName; path: string }

/**
 * lstat, so a dangling symlink still counts as present; any error but absence does too.
 * Either way the read fails on that file instead of falling back to the next name.
 */
export async function findRepoConfigFile(
  rootPath: string,
  toFsPath: (path: string) => string = (path) => path
): Promise<SelectedRepoConfigFile | null> {
  for (const fileName of REPO_CONFIG_FILE_NAMES) {
    const path = toFsPath(join(rootPath, fileName))
    const present = await lstat(path).then(
      () => true,
      (error: unknown) => !isDefinitiveAbsence(error)
    )
    if (present) {
      return { fileName, path }
    }
  }
  return null
}
