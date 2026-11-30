import { describe, expect, it } from 'vitest'
import { getDefaultOnboardingState } from '../../../shared/onboarding/onboarding-defaults'
import { normalizeLoadedOnboardingState } from './onboarding-normalization'

const load = (saved: Record<string, unknown>) =>
  normalizeLoadedOnboardingState(saved, getDefaultOnboardingState())

describe('flow v4 progress after the starter bots step was appended', () => {
  it.each([1, 3, 5])('keeps open progress at step %i', (lastCompletedStep) => {
    const saved = { flowVersion: 4, closedAt: null, outcome: null, lastCompletedStep }
    expect(load(saved).lastCompletedStep).toBe(lastCompletedStep)
  })

  it('keeps a finished flow finished', () => {
    const saved = { flowVersion: 4, closedAt: 1, outcome: 'completed', lastCompletedStep: 5 }
    expect(load(saved)).toMatchObject({ closedAt: 1, lastCompletedStep: 6, flowVersion: 5 })
  })
})
