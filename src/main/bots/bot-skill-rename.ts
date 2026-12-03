// Moves a bot made from adehone-dev to its electron-* skill names, changing names only. Every
// condition for keeping a skill is checked before anything changes. A record in app data, written
// first, lets a stopped run finish even after no old folder is left. Folders are renamed only once
// every reference, automation prompts included, is durably saved.
import { realpath, rm } from 'node:fs/promises'
import { join } from 'node:path'
import type { Bot } from '../../shared/bot-types'
import { resolveBotTemplateId } from '../../shared/bots/bot-templates'
import { ELECTRON_DEV_SKILL_RENAMES } from '../../shared/bots/electron-dev-skill-renames'
import { durableWriteTempPath, writeFileDurable } from '../filesystem/durable-file-write'
import { renameFileWithWindowsRetryAsync } from '../../shared/file-write/windows-retry-file-operations'
import { linkBotOwnSkills } from './bot-own-skills'
import {
  entryAt,
  homeFileState,
  isOrcaSkillLink,
  newSkillNameHolder,
  oldSkillBlock,
  ownAgentSkillFolders,
  ownSkillPath,
  plainFilesUnder,
  rewriteSkillNamesInFile,
  SKILL_NAMING_HOME_FILES,
  skillNameRewrite,
  type SkillNameRewrite
} from './bot-skill-rename-home'
import {
  linkedFileIssue,
  newNameOf,
  oldNameHolders,
  readRecord,
  recordPath,
  referenced,
  stillOpen,
  writeRecord,
  type BotSkillRenameIssue,
  type RenameAutomationsRead,
  type RenameRecord
} from './bot-skill-rename-record'

export type { BotSkillRenameIssue }

const TEMPLATE_ID = 'synapse-lab-dev'

/** The disk steps that can fail partway. */
export type BotSkillRenameSteps = {
  replaceFile: (path: string, text: string) => Promise<void>
  renameFolder: (from: string, to: string) => Promise<void>
  linkSkills: (home: string) => Promise<void>
  removeLink: (path: string) => Promise<void>
}

export const BOT_SKILL_RENAME_STEPS: BotSkillRenameSteps = {
  replaceFile: (path, text) => writeFileDurable(durableWriteTempPath(path), path, text),
  renameFolder: async (from, to) => {
    await renameFileWithWindowsRetryAsync(from, to)
  },
  linkSkills: linkBotOwnSkills,
  removeLink: (path) => rm(path, { force: true })
}

export type BotSkillRenameDeps = RenameAutomationsRead & {
  bots: () => readonly Bot[]
  homeOf: (bot: Bot) => string
  recordFolder: string
  setAutomationPrompt: (id: string, prompt: string) => void
  /** Resolves only once the automation prompts are on disk. */
  saveAutomations: () => Promise<void>
  report: (bot: Bot, issues: readonly BotSkillRenameIssue[]) => void
  steps?: BotSkillRenameSteps
}

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error))

async function oldSkillEntries(home: string): Promise<string[]> {
  const found = await Promise.all(
    ELECTRON_DEV_SKILL_RENAMES.map(async ({ from }) =>
      (await entryAt(ownSkillPath(home, from))) ? [from] : []
    )
  )
  return found.flat()
}

/** Which names to rewrite and which skills/ folders to rename, decided before anything changes. */
async function planRename(home: string, record: RenameRecord | null) {
  const present = await oldSkillEntries(home)
  const names = new Map<string, string>()
  const movable: string[] = []
  const blocked: BotSkillRenameIssue[] = []
  /** Skills the owner removed whose new name is taken: their references stay, said only if any. */
  const kept: { skill: string; where: string }[] = []
  for (const { from, to } of ELECTRON_DEV_SKILL_RENAMES) {
    if (present.includes(from)) {
      const block = await oldSkillBlock(home, from, to)
      if (block) {
        const partly = record?.moving.includes(from)
        blocked.push({ skill: from, ...block, ...(partly ? { partly } : {}) })
        continue
      }
      movable.push(from)
    } else if (!record?.moved.includes(from) && !record?.moving.includes(from)) {
      const where = await newSkillNameHolder(home, to, null)
      if (where) {
        kept.push({ skill: from, where })
        continue
      }
    }
    names.set(from, to)
  }
  return { present, names, movable, blocked, kept }
}

async function rewriteReferences(
  deps: BotSkillRenameDeps,
  bot: Bot,
  home: string,
  rewrite: SkillNameRewrite,
  skillFolders: readonly string[],
  renamedNames: readonly string[],
  steps: BotSkillRenameSteps
): Promise<BotSkillRenameIssue[]> {
  const linked: BotSkillRenameIssue[] = []
  for (const file of SKILL_NAMING_HOME_FILES) {
    const state = await homeFileState(home, file)
    const path = join(home, ...file.split('/'))
    if (state === 'plain') {
      await rewriteSkillNamesInFile(path, rewrite, steps.replaceFile)
    }
    if (state === 'linked') {
      linked.push(...(await linkedFileIssue(home, file, [...renamedNames])))
    }
  }
  for (const folder of skillFolders) {
    for (const path of await plainFilesUnder(folder)) {
      await rewriteSkillNamesInFile(path, rewrite, steps.replaceFile)
    }
  }
  for (const automation of deps.automations()) {
    if (automation.bot?.botId === bot.id) {
      const prompt = rewrite(automation.prompt)
      if (prompt !== automation.prompt) {
        deps.setAutomationPrompt(automation.id, prompt)
      }
    }
  }
  // Always: a prompt an earlier run changed in memory may not have reached the disk.
  await deps.saveAutomations()
  return linked
}

/** Links the renamed skill for each agent, then removes Orca's link under the old name. The old
 *  link goes last, so a failure leaves the record unfinished and the next start tries again. */
async function relinkRenamed(
  home: string,
  oldName: string,
  steps: BotSkillRenameSteps
): Promise<void> {
  const newName = newNameOf(oldName)
  const target = await realpath(ownSkillPath(home, newName))
  const folders = await ownAgentSkillFolders(home)
  for (const folder of folders) {
    if ((await realpath(join(home, folder, newName)).catch(() => null)) !== target) {
      throw new Error(`couldn't link ${folder}/${newName}`)
    }
  }
  for (const folder of folders) {
    const old = join(home, folder, oldName)
    if (await isOrcaSkillLink(home, old, oldName)) {
      await steps.removeLink(old)
    }
  }
}

/** One bot's rename, or the next part of it; returns what its owner should still hear about. */
export async function renameBotTemplateSkills(
  deps: BotSkillRenameDeps,
  bot: Bot
): Promise<BotSkillRenameIssue[]> {
  const steps = deps.steps ?? BOT_SKILL_RENAME_STEPS
  const home = deps.homeOf(bot)
  const path = recordPath(deps.recordFolder, bot.id)
  const record = await readRecord(path)
  if (!(await entryAt(home))) {
    return []
  }
  const present = await oldSkillEntries(home)
  if (present.length === 0 && !record?.unfinished) {
    if (!record) {
      return []
    }
    const open = await Promise.all(record.watch.map((issue) => stillOpen(deps, bot, home, issue)))
    const watch = open.flat()
    await (watch.length > 0 ? writeRecord(path, { ...record, watch }) : rm(path, { force: true }))
    return watch
  }

  const plan = await planRename(home, record)
  // A skill the owner removed since the last run has nothing left to move.
  const pending: string[] = []
  for (const name of record?.moving ?? []) {
    const renamed = await entryAt(ownSkillPath(home, newNameOf(name)))
    if (plan.present.includes(name) || renamed) {
      pending.push(name)
    }
  }
  const progress: RenameRecord = {
    moved: record?.moved ?? [],
    moving: [...new Set([...pending, ...plan.movable])],
    unfinished: true,
    watch: []
  }
  await writeRecord(path, progress)

  const failures: string[] = []
  const watch: BotSkillRenameIssue[] = []
  try {
    for (const { skill, where } of plan.kept) {
      if (await referenced(deps, bot, home, skill)) {
        watch.push({ kind: 'newNameTaken', skill, where })
      }
    }
    // Folders this rename owns: those about to move, and those an earlier run moved.
    const renamedEarlier = [...progress.moved, ...progress.moving].filter(
      (name) => !plan.present.includes(name)
    )
    const folders: string[] = plan.movable.map((name) => ownSkillPath(home, name))
    for (const name of renamedEarlier) {
      const folder = ownSkillPath(home, newNameOf(name))
      if ((await entryAt(folder))?.isDirectory()) {
        folders.push(folder)
      }
    }
    watch.push(
      ...(await rewriteReferences(
        deps,
        bot,
        home,
        skillNameRewrite(plan.names),
        folders,
        [...plan.names.keys()],
        steps
      ))
    )
    for (const name of plan.movable) {
      const target = ownSkillPath(home, newNameOf(name))
      try {
        // A rename replaces an empty folder, so look again right before it.
        if (await entryAt(target)) {
          throw new Error(`skills/${newNameOf(name)} already exists`)
        }
        await steps.renameFolder(ownSkillPath(home, name), target)
      } catch (error) {
        failures.push(`${name}: ${message(error)}`)
      }
    }
    const stillOld = await oldSkillEntries(home)
    const renamed = progress.moving.filter((name) => !stillOld.includes(name))
    if (renamed.length > 0) {
      await steps.linkSkills(home)
    }
    for (const name of renamed) {
      try {
        await relinkRenamed(home, name, steps)
        progress.moved = [...new Set([...progress.moved, name])]
        progress.moving = progress.moving.filter((entry) => entry !== name)
      } catch (error) {
        failures.push(`${name}: ${message(error)}`)
      }
    }
    for (const name of progress.moved) {
      watch.push(...(await oldNameHolders(home, name)))
    }
  } catch (error) {
    failures.push(message(error))
  }

  const remaining = await oldSkillEntries(home)
  const failed = failures.length > 0
  const unfinished = failed || plan.blocked.length > 0
  // A blocked skill stays listed if an earlier run had started on it.
  const moving = failed ? progress.moving : progress.moving.filter((n) => remaining.includes(n))
  const done = !unfinished && remaining.length === 0 && watch.length === 0
  await (done
    ? rm(path, { force: true })
    : writeRecord(path, { ...progress, moving, unfinished, watch }))
  return [
    ...plan.blocked,
    ...watch,
    ...(failed ? [{ kind: 'failed' as const, error: failures.join('; ') }] : [])
  ]
}

/** Every synapse-lab-dev (and legacy adehone-dev) bot on this host, one at a time; one bot's failure never stops the others. */
export async function renameHostBotTemplateSkills(deps: BotSkillRenameDeps): Promise<void> {
  for (const bot of deps
    .bots()
    .filter((entry) => resolveBotTemplateId(entry.templateId) === TEMPLATE_ID)) {
    let issues: readonly BotSkillRenameIssue[]
    try {
      issues = await renameBotTemplateSkills(deps, bot)
    } catch (error) {
      issues = [{ kind: 'failed', error: message(error) }]
    }
    if (issues.length > 0) {
      try {
        deps.report(bot, issues)
      } catch (error) {
        console.warn('[bots] a skill rename notice could not be sent', bot.id, error)
      }
    }
  }
}
