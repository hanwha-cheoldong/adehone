// A bot's skill-rename record in app data, and the checks of what its owner still has to resolve.
import { mkdir, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { Automation } from '../../shared/automations/automation-definition'
import type { Bot } from '../../shared/bot-types'
import { ELECTRON_DEV_SKILL_RENAMES } from '../../shared/bots/electron-dev-skill-renames'
import { durableWriteTempPath, writeFileDurable } from '../filesystem/durable-file-write'
import {
  AGENT_SKILL_FOLDERS,
  newSkillNameHolder,
  readRewritableText,
  SKILL_NAMING_HOME_FILES,
  skillDeclaring,
  skillNameRewrite,
  type OldSkillBlock
} from './bot-skill-rename-home'

export type RenameAutomationsRead = {
  automations: () => readonly Pick<Automation, 'id' | 'prompt' | 'bot'>[]
}

export type BotSkillRenameIssue =
  /** `partly`: an earlier run had already started on it, so references may use the new name. */
  | ({ skill: string; partly?: boolean } & OldSkillBlock)
  | { kind: 'oldNameStillLoads'; skill: string; where: string }
  | { kind: 'linkedFile'; where: string; skills: string[] }
  | { kind: 'failed'; error: string }

/** What app data keeps for a bot from before the first change until nothing is left to report. */
export type RenameRecord = {
  /** Old names Orca renamed. */
  moved: string[]
  /** Old names whose rename or links aren't done. */
  moving: string[]
  /** The next start runs in full, even with no old folder left: a step failed or a skill was kept. */
  unfinished: boolean
  /** Left for the owner once the renames are done: only re-checked, never rewritten. */
  watch: BotSkillRenameIssue[]
}

export const recordPath = (folder: string, botId: string): string =>
  join(folder, `${encodeURIComponent(botId)}.json`)

export async function readRecord(path: string): Promise<RenameRecord | null> {
  const text = await readFile(path, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') {
      return null
    }
    throw error
  })
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: only writeRecord writes this file, whole or not at all; unparsable text throws.
  return text === null ? null : (JSON.parse(text) as RenameRecord)
}

export async function writeRecord(path: string, record: RenameRecord): Promise<void> {
  await mkdir(join(path, '..'), { recursive: true })
  await writeFileDurable(durableWriteTempPath(path), path, `${JSON.stringify(record)}\n`)
}

export const newNameOf = (oldName: string): string =>
  ELECTRON_DEV_SKILL_RENAMES.find((entry) => entry.from === oldName)?.to ?? oldName

/** Whether the bot's text still names any of these, wherever a rename would have rewritten it. */
export async function referenced(
  deps: RenameAutomationsRead,
  bot: Bot,
  home: string,
  oldName: string
): Promise<boolean> {
  for (const file of SKILL_NAMING_HOME_FILES) {
    const text = await readRewritableText(join(home, ...file.split('/'))).catch(() => null)
    if (text !== null && namesAny(text, [oldName])) {
      return true
    }
  }
  return deps
    .automations()
    .some((entry) => entry.bot?.botId === bot.id && namesAny(entry.prompt, [oldName]))
}

/** Entries an agent would still load under a renamed skill's old name. */
export async function oldNameHolders(
  home: string,
  oldName: string
): Promise<BotSkillRenameIssue[]> {
  const places: string[] = []
  for (const folder of AGENT_SKILL_FOLDERS) {
    const loads = await stat(join(home, folder, oldName)).catch(() => null)
    if (loads) {
      places.push(`${folder}/${oldName}`)
    }
  }
  if (places.length === 0) {
    const declared = await skillDeclaring(home, oldName, null)
    places.push(...(declared ? [declared] : []))
  }
  return places.map((where) => ({ kind: 'oldNameStillLoads', skill: oldName, where }))
}

export const namesAny = (text: string, names: readonly string[]): boolean =>
  skillNameRewrite(new Map(names.map((name) => [name, ''])))(text) !== text

/** A linked file is left as it is; it is reported while it still names a renamed skill. */
export async function linkedFileIssue(
  home: string,
  where: string,
  skills: string[]
): Promise<BotSkillRenameIssue[]> {
  const text = await readRewritableText(join(home, ...where.split('/'))).catch(() => null)
  return text !== null && namesAny(text, skills) ? [{ kind: 'linkedFile', where, skills }] : []
}

export async function stillOpen(
  deps: RenameAutomationsRead,
  bot: Bot,
  home: string,
  issue: BotSkillRenameIssue
): Promise<BotSkillRenameIssue[]> {
  if (issue.kind === 'oldNameStillLoads') {
    return oldNameHolders(home, issue.skill)
  }
  if (issue.kind === 'linkedFile') {
    return linkedFileIssue(home, issue.where, issue.skills)
  }
  if (issue.kind === 'newNameTaken') {
    const where = await newSkillNameHolder(home, newNameOf(issue.skill), null)
    return where && (await referenced(deps, bot, home, issue.skill)) ? [{ ...issue, where }] : []
  }
  return []
}
