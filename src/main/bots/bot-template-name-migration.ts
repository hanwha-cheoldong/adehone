import type { BotController } from './bot-controller'

const LEGACY_ADEHONE_DEV_BOT_NAMES = new Map([
  ['Synapse Lab development', 'Electron development'],
  ['Synapse Lab 개발', '일렉트론 개발']
])

/** Renames the built-in development bot once without touching user-renamed bots. */
export async function migrateLegacyTemplateBotNames(
  bots: Pick<BotController, 'list' | 'update'>
): Promise<void> {
  await Promise.all(
    bots
      .list()
      .filter(
        (bot) => bot.templateId === 'adehone-dev' && LEGACY_ADEHONE_DEV_BOT_NAMES.has(bot.name)
      )
      .map(async (bot) => {
        const name = LEGACY_ADEHONE_DEV_BOT_NAMES.get(bot.name)
        if (name) {
          await bots.update(bot.id, { name })
        }
      })
  )
}
