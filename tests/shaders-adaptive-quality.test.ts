import type {
  AdaptiveQualityState,
  AdaptiveQualityStepInput,
} from '$lib/shaders/adaptive-quality'
import {
  advanceAdaptiveQuality,
  createAdaptiveQualityState,
} from '$lib/shaders/adaptive-quality'
import { describe, expect, it } from 'vitest'

function makeInput(overrides: Partial<AdaptiveQualityStepInput> = {}): AdaptiveQualityStepInput {
  return {
    verdict: 'ok',
    now: 0,
    preference: 'motion',
    maximumScale: 0.5,
    maximumFps: 60,
    displayHz: 60,
    currentScale: 0.5,
    ...overrides,
  }
}

describe('advanceAdaptiveQuality', () => {
  it('starts disengaged at full load', () => {
    const state = createAdaptiveQualityState()
    expect(state).toEqual({
      load: 1,
      frozen: false,
      cooldownUntil: 0,
      healthySince: 0,
    })
    const result = advanceAdaptiveQuality(state, makeInput({ now: 100_000 }))
    expect(result.state).toEqual(state)
    expect(result.scaleToApply).toBeNull()
    expect(result.becameFrozen).toBe(false)
  })

  it('drops load by 25 percent and starts the cooldown when struggling', () => {
    const result = advanceAdaptiveQuality(
      createAdaptiveQualityState(),
      makeInput({ verdict: 'struggling', now: 1_000 }),
    )
    expect(result.state.load).toBeCloseTo(0.75, 5)
    expect(result.state.cooldownUntil).toBe(11_000)
    expect(result.state.healthySince).toBe(0)
    expect(result.scaleToApply).toBeCloseTo(0.5 * Math.sqrt(0.75), 5)
    expect(result.becameFrozen).toBe(false)
  })

  it('ignores struggling verdicts inside the cooldown', () => {
    const state: AdaptiveQualityState = {
      load: 0.75,
      frozen: false,
      cooldownUntil: 11_000,
      healthySince: 0,
    }
    const result = advanceAdaptiveQuality(
      state,
      makeInput({ verdict: 'struggling', now: 5_000, currentScale: 0.5 * Math.sqrt(0.75) }),
    )
    expect(result.state).toEqual(state)
    expect(result.scaleToApply).toBeNull()
  })

  it('recovers in 25 percent steps and disengages at full load', () => {
    let state = createAdaptiveQualityState()
    let currentScale = 0.5
    const step = (now: number, verdict: AdaptiveQualityStepInput['verdict']) => {
      const result = advanceAdaptiveQuality(state, makeInput({ now, verdict, currentScale }))
      state = result.state
      if (result.scaleToApply !== null)
        currentScale = result.scaleToApply
      return result
    }

    const dropped = step(0, 'struggling')
    expect(dropped.state.load).toBeCloseTo(0.75, 5)
    expect(currentScale).toBeCloseTo(0.5 * Math.sqrt(0.75), 5)

    expect(step(10_000, 'ok').scaleToApply).toBeNull()
    expect(state.healthySince).toBe(10_000)
    expect(step(19_999, 'ok').scaleToApply).toBeNull()

    const firstStep = step(20_000, 'ok')
    expect(firstStep.state.load).toBeCloseTo(0.9375, 5)
    expect(firstStep.scaleToApply).toBeCloseTo(0.5 * Math.sqrt(0.9375), 5)

    expect(step(25_000, 'suspect').scaleToApply).toBeNull()
    expect(state.healthySince).toBe(0)
    expect(step(35_000, 'ok').scaleToApply).toBeNull()
    expect(state.healthySince).toBe(35_000)

    const restored = step(45_000, 'ok')
    expect(restored.state.load).toBe(1)
    expect(restored.scaleToApply).toBeCloseTo(0.5, 5)
    expect(restored.state.cooldownUntil).toBe(0)
    expect(restored.state.healthySince).toBe(0)

    expect(step(55_000, 'ok').scaleToApply).toBeNull()
    expect(step(65_000, 'ok').scaleToApply).toBeNull()
    expect(step(75_000, 'ok').scaleToApply).toBeNull()
    expect(state.load).toBe(1)
    expect(state.cooldownUntil).toBe(0)
  })

  it('does not reapply an unchanged scale in detail mode', () => {
    const result = advanceAdaptiveQuality(
      createAdaptiveQualityState(),
      makeInput({ verdict: 'struggling', now: 0, preference: 'detail' }),
    )
    expect(result.state.load).toBeCloseTo(0.75, 5)
    expect(result.state.cooldownUntil).toBe(10_000)
    expect(result.scaleToApply).toBeNull()
  })

  it('reports becameFrozen once and then stays frozen', () => {
    const frozen = advanceAdaptiveQuality(
      createAdaptiveQualityState(),
      makeInput({
        verdict: 'struggling',
        now: 0,
        maximumScale: 0.25,
        currentScale: 0.25,
      }),
    )
    expect(frozen.becameFrozen).toBe(true)
    expect(frozen.state.frozen).toBe(true)
    const after = advanceAdaptiveQuality(frozen.state, makeInput({
      verdict: 'ok',
      now: 100_000,
      maximumScale: 0.25,
      currentScale: 0.25,
    }))
    expect(after.state).toEqual(frozen.state)
    expect(after.becameFrozen).toBe(false)
    expect(after.scaleToApply).toBeNull()
  })
})
