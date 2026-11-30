// What a skill rename reads and rewrites inside one bot home. Only exact old names change, only in
// regular UTF-8 files, and no link is ever followed or written through.
import { chmod, lstat, readdir, readFile, readlink, realpath, stat } from 'node:fs/promises'
import { dirname, join, relative, resolve } from 'node:path'
import { BOT_AGENT_SKILLS_FOLDERS, BOT_OWN_SKILLS_FOLDER } from '../../shared/bots/bot-package'
import { BOT_SHARED_SETUP_FILE } from '../../shared/bots/bot-shared-from'
import { normalizeRuntimePathForComparison } from '../../shared/file-access/cross-platform-path'
import { declaredSkillMetadata } from '../../shared/skills/discovery/skill-metadata'
import { realFolderUnderRoot } from '../filesystem/real-folder-under-root'
import { readBotOwnSkills } from './bot-own-skills'

export const AGENT_SKILL_FOLDERS = Object.values(BOT_AGENT_SKILLS_FOLDERS)

/** The home's own files that name its skills. MEMORY.md and memory/ are the bot's own records. */
export const SKILL_NAMING_HOME_FILES = ['SOUL.md', 'AUTOMATIONS.md', BOT_SHARED_SETUP_FILE]

const MAX_REWRITTEN_BYTES = 4 * 1024 * 1024

export type SkillNameRewrite = (text: string) => string

/** Replaces each whole name only: `adehone-planner-custom` is another name. */
export function skillNameRewrite(names: ReadonlyMap<string, string>): SkillNameRewrite {
  if (names.size === 0) {
    return (text) => text
  }
  const whole = new RegExp(
    `(?<![A-Za-z0-9_-])(?:${[...names.keys()].join('|')})(?![A-Za-z0-9_-])`,
    'g'
  )
  return (text) => text.replace(whole, (name) => names.get(name) ?? name)
}

export const entryAt = (path: string) => lstat(path).catch(() => null)

export const ownSkillPath = (home: string, name: string): string =>
  join(home, BOT_OWN_SKILLS_FOLDER, name)

/** Whether `path` is the link Orca makes to skills/<name>. Orca records no links it makes, so only
 *  that exact name and target count as its own. */
export async function isOrcaSkillLink(home: string, path: string, name: string): Promise<boolean> {
  const target = await readlink(path).catch(() => null)
  if (target === null) {
    return false
  }
  const comparable = (value: string): string =>
    normalizeRuntimePathForComparison(resolve(dirname(path), value.replace(/^\\\\\?\\/, '')))
  const realHome = await realpath(home)
  return [home, realHome].some(
    (root) => comparable(target) === comparable(ownSkillPath(root, name))
  )
}

/** The agent folders that are plain folders (or not there yet), where Orca makes and removes links. */
export async function ownAgentSkillFolders(home: string): Promise<string[]> {
  const realHome = await realpath(home)
  const states = await Promise.all(
    AGENT_SKILL_FOLDERS.map(async (folder) => ({
      folder,
      state: await realFolderUnderRoot(home, realHome, folder.split('/'))
    }))
  )
  return states.filter(({ state }) => state !== 'other').map(({ folder }) => folder)
}

const homeRelative = (realHome: string, path: string): string =>
  relative(realHome, path).replace(/\\/g, '/')

/** What keeps a name from becoming this skill's: a skills/ entry, something Orca didn't make in an
 *  agent folder, or another skill declaring it. `ownFolder` is the skill being renamed. */
export async function newSkillNameHolder(
  home: string,
  newName: string,
  ownFolder: string | null
): Promise<string | null> {
  if (await entryAt(ownSkillPath(home, newName))) {
    return `${BOT_OWN_SKILLS_FOLDER}/${newName}`
  }
  for (const folder of AGENT_SKILL_FOLDERS) {
    const path = join(home, folder, newName)
    if ((await entryAt(path)) && !(await isOrcaSkillLink(home, path, newName))) {
      return `${folder}/${newName}`
    }
  }
  return skillDeclaring(home, newName, ownFolder)
}

/** Where a skill other than `ownFolder` declares `name`, as the bot's agents would load it. */
export async function skillDeclaring(
  home: string,
  name: string,
  ownFolder: string | null
): Promise<string | null> {
  const own = await readBotOwnSkills(home)
  const except = ownFolder ? await realpath(ownFolder).catch(() => null) : null
  const holder = [...own.skills, ...own.agentFound].find(
    (skill) => skill.name === name && skill.folder !== except
  )
  return holder ? homeRelative(await realpath(home), holder.folder) : null
}

export type OldSkillBlock =
  | { kind: 'notPlainSkill' }
  | { kind: 'nameChanged'; name: string }
  | { kind: 'newNameTaken'; where: string }

/** Why the skills/<oldName> entry must stay as it is; null when it can be renamed. A SKILL.md that
 *  already declares the new name is this rename, stopped partway. */
export async function oldSkillBlock(
  home: string,
  oldName: string,
  newName: string
): Promise<OldSkillBlock | null> {
  const folder = ownSkillPath(home, oldName)
  const realHome = await realpath(home)
  const parent = await realFolderUnderRoot(home, realHome, [BOT_OWN_SKILLS_FOLDER])
  const skillFile = join(folder, 'SKILL.md')
  if (
    parent !== 'real' ||
    !(await entryAt(folder))?.isDirectory() ||
    !(await entryAt(skillFile))?.isFile()
  ) {
    return { kind: 'notPlainSkill' }
  }
  const declared = declaredSkillMetadata(await readFile(skillFile, 'utf8'))
  if (!declared) {
    return { kind: 'notPlainSkill' }
  }
  if (declared.name !== oldName && declared.name !== newName) {
    return { kind: 'nameChanged', name: declared.name }
  }
  const where = await newSkillNameHolder(home, newName, folder)
  return where ? { kind: 'newNameTaken', where } : null
}

/** A file's text when it can be rewritten without loss; null for anything binary or oversized. */
export async function readRewritableText(path: string): Promise<string | null> {
  const info = await stat(path)
  if (!info.isFile() || info.size > MAX_REWRITTEN_BYTES) {
    return null
  }
  const bytes = await readFile(path)
  if (bytes.includes(0)) {
    return null
  }
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
  } catch {
    return null
  }
}

/** The regular files under `folder`; links and .git are never entered. */
export async function plainFilesUnder(folder: string): Promise<string[]> {
  const entries = await readdir(folder, { withFileTypes: true })
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const path = join(folder, entry.name)
      if (entry.isDirectory()) {
        return entry.name === '.git' ? [] : plainFilesUnder(path)
      }
      return entry.isFile() ? [path] : []
    })
  )
  return nested.flat()
}

/** A home file by its relative path: `linked` when it, or a folder on the way, is a link. */
export async function homeFileState(
  home: string,
  file: string
): Promise<'plain' | 'linked' | 'absent'> {
  const segments = file.split('/')
  const parents = segments.slice(0, -1)
  if (parents.length > 0) {
    const state = await realFolderUnderRoot(home, await realpath(home), parents)
    if (state !== 'real') {
      return state === 'missing' ? 'absent' : 'linked'
    }
  }
  const entry = await entryAt(join(home, ...segments))
  if (!entry) {
    return 'absent'
  }
  return entry.isFile() ? 'plain' : entry.isSymbolicLink() ? 'linked' : 'absent'
}

export type ReplaceSkillFile = (path: string, text: string) => Promise<void>

/** Rewrites one plain file if it names a renamed skill, keeping its permissions. */
export async function rewriteSkillNamesInFile(
  path: string,
  rewrite: SkillNameRewrite,
  replaceFile: ReplaceSkillFile
): Promise<void> {
  const text = await readRewritableText(path)
  const next = text === null ? null : rewrite(text)
  if (next !== null && next !== text) {
    const { mode } = await stat(path)
    await replaceFile(path, next)
    await chmod(path, mode & 0o777)
  }
}
