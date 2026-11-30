import { describe, expect, it } from 'vitest'
import { remapOpenOnboardingLastCompletedStep } from './onboarding-flow-state'

describe('resuming flow v4 progress after the starter bots step was appended', () => {
  it.each([1, 3, 5])('keeps open progress at step %i', (lastCompletedStep) => {
    expect(
      remapOpenOnboardingLastCompletedStep({ flowVersion: 4, outcome: null, lastCompletedStep })
    ).toBe(lastCompletedStep)
  })
})
