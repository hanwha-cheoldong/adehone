import { describe, expect, it } from 'vitest'
import { templateProposalSoul } from './bot-template-soul-extras'
import { SKILL as WORK_BREAKDOWN_SKILL } from './bot-template-skills/work-breakdown'

const DEV_TEMPLATE_IDS = ['adehone-dev', 'android-dev', 'ios-dev', 'mobile-web-dev'] as const

describe('bot template owner-question relay rules', () => {
  it.each(DEV_TEMPLATE_IDS)(
    '%s SOUL includes routing owner decisions to 제품 기획 and keeping technical decisions',
    (templateId) => {
      const soul = templateProposalSoul('Test Bot', { purpose: 'Test purpose' }, templateId)
      expect(soul).toBeDefined()
      expect(soul).toContain('orca orchestration send --to "bot:제품 기획" --type question')
      expect(soul).toContain('needs-you')
      expect(soul).toContain('make technical decisions that do not need owner input yourself')
    }
  )

  it('product-planning SOUL includes the 2-reply owner-question relay rule and no-invention guard', () => {
    const soul = templateProposalSoul('제품 기획', { purpose: 'Test purpose' }, 'product-planning')
    expect(soul).toBeDefined()
    expect(soul).toContain('소유자 확인 중')
    expect(soul).toContain('orca orchestration reply --id <msg>')
    expect(soul).toContain('Needs you')
    expect(soul).toContain('without altering or adding to it')
    expect(soul).toContain('Never invent an owner decision on my own')
  })

  it('work-breakdown skill documents the owner-decision question relay rule', () => {
    expect(WORK_BREAKDOWN_SKILL).toContain(
      'orca orchestration send --to "bot:제품 기획" --type question'
    )
    expect(WORK_BREAKDOWN_SKILL).toContain('소유자 확인 중')
    expect(WORK_BREAKDOWN_SKILL).toContain('orca orchestration reply --id <msg>')
  })
})
