import { Checkbox } from '@/components/ui/checkbox'
import { useTranslate } from '@/i18n/use-translate'
import { MOBILE_BOT_KINDS, type MobileBotKind } from '../../../../shared/bots/mobile-bot-setup'

function botCopy(
  kind: MobileBotKind,
  t: ReturnType<typeof useTranslate>
): { title: string; description: string } {
  switch (kind) {
    case 'android-dev':
      return {
        title: t('components.onboarding.starterBots.android.title', 'Android'),
        description: t(
          'components.onboarding.starterBots.android.description',
          'Plans and builds Android apps.'
        )
      }
    case 'ios-dev':
      return {
        title: t('components.onboarding.starterBots.ios.title', 'iOS'),
        description: t(
          'components.onboarding.starterBots.ios.description',
          'Plans and builds iOS apps.'
        )
      }
    case 'mobile-web-dev':
      return {
        title: t('components.onboarding.starterBots.mobileWeb.title', 'Mobile web'),
        description: t(
          'components.onboarding.starterBots.mobileWeb.description',
          'Plans and builds mobile web apps.'
        )
      }
  }
}

function BotRowText({ title, description }: { title: string; description: string }) {
  return (
    <span>
      <span className="block text-sm font-medium">{title}</span>
      <span className="block text-xs text-muted-foreground">{description}</span>
    </span>
  )
}

export function OnboardingStarterBots({
  kinds,
  onKindsChange
}: {
  kinds: readonly MobileBotKind[]
  onKindsChange: (kinds: readonly MobileBotKind[]) => void
}): React.JSX.Element {
  const t = useTranslate()
  const toggle = (kind: MobileBotKind, checked: boolean): void => {
    onKindsChange(
      MOBILE_BOT_KINDS.filter((entry) => (entry === kind ? checked : kinds.includes(entry)))
    )
  }

  return (
    <div className="space-y-2">
      <div className="flex items-start gap-3 rounded-lg border border-border bg-accent/50 px-4 py-3">
        <Checkbox checked disabled aria-hidden className="mt-0.5" />
        <BotRowText
          title={t(
            'components.onboarding.starterBots.productPlanning.title',
            'Mobile product planning'
          )}
          description={t(
            'components.onboarding.starterBots.productPlanning.description',
            'Plans Android, iOS, and mobile web products and slices the work for development bots.'
          )}
        />
      </div>
      {MOBILE_BOT_KINDS.map((kind) => {
        const copy = botCopy(kind, t)
        const checked = kinds.includes(kind)
        // At least one development bot stays picked, whichever way onboarding is finished.
        const isLastPicked = checked && kinds.length === 1
        return (
          <label
            key={kind}
            className="flex cursor-pointer items-start gap-3 rounded-lg border border-border px-4 py-3 transition-colors hover:bg-accent has-[:disabled]:cursor-default"
          >
            <Checkbox
              checked={checked}
              disabled={isLastPicked}
              onCheckedChange={(next) => toggle(kind, next === true)}
              className="mt-0.5"
              aria-label={copy.title}
            />
            <BotRowText title={copy.title} description={copy.description} />
          </label>
        )
      })}
      <p className="pt-1 text-xs text-muted-foreground">
        {t(
          'components.onboarding.starterBots.minimumOne',
          'Keep at least one mobile development bot selected.'
        )}
      </p>
    </div>
  )
}
