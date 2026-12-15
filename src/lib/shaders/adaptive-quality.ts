import type { HealthVerdict } from '$lib/shaders/health'
import type { QualityPreference } from '$lib/shaders/quality'
import {
  isFrozen,
  loadFloor,
  nextLoad,
  solveQuality,
} from '$lib/shaders/quality'

export interface AdaptiveQualityState {
  load: number
  frozen: boolean
  cooldownUntil: number
  healthySince: number
}

export interface AdaptiveQualityStepInput {
  verdict: HealthVerdict
  now: number
  preference: QualityPreference
  maximumScale: number
  maximumFps: number
  displayHz: number
  currentScale: number
}

export interface AdaptiveQualityStepResult {
  state: AdaptiveQualityState
  scaleToApply: number | null
  becameFrozen: boolean
}

const COOLDOWN_MS = 10_000
const HEALTHY_RECOVERY_MS = 10_000

export function createAdaptiveQualityState(): AdaptiveQualityState {
  return {
    load: 1,
    frozen: false,
    cooldownUntil: 0,
    healthySince: 0,
  }
}

export function advanceAdaptiveQuality(
  state: AdaptiveQualityState,
  input: AdaptiveQualityStepInput,
): AdaptiveQualityStepResult {
  if (state.frozen)
    return { state, scaleToApply: null, becameFrozen: false }
  if (input.verdict === 'suspect') {
    return {
      state: { ...state, healthySince: 0 },
      scaleToApply: null,
      becameFrozen: false,
    }
  }
  if (input.verdict === 'struggling') {
    if (input.now < state.cooldownUntil) {
      return {
        state: { ...state, healthySince: 0 },
        scaleToApply: null,
        becameFrozen: false,
      }
    }
    const floor = loadFloor(input.preference, input.maximumScale, input.maximumFps)
    const load = nextLoad(state.load, 'decrease', floor)
    const solution = solveQuality(
      input.preference,
      load,
      input.maximumScale,
      input.maximumFps,
      input.displayHz,
    )
    const becameFrozen = isFrozen(load, input.preference, input.maximumScale, input.maximumFps)
    return {
      state: {
        load,
        frozen: becameFrozen,
        cooldownUntil: input.now + COOLDOWN_MS,
        healthySince: 0,
      },
      scaleToApply: solution.scale !== input.currentScale
        ? solution.scale
        : null,
      becameFrozen,
    }
  }
  if (state.cooldownUntil === 0 || input.now < state.cooldownUntil)
    return { state, scaleToApply: null, becameFrozen: false }
  const healthySince = state.healthySince === 0
    ? input.now
    : state.healthySince
  if (input.now - healthySince < HEALTHY_RECOVERY_MS) {
    return {
      state: { ...state, healthySince },
      scaleToApply: null,
      becameFrozen: false,
    }
  }
  const floor = loadFloor(input.preference, input.maximumScale, input.maximumFps)
  const load = nextLoad(state.load, 'increase', floor)
  const solution = solveQuality(
    input.preference,
    load,
    input.maximumScale,
    input.maximumFps,
    input.displayHz,
  )
  const scaleToApply = solution.scale !== input.currentScale
    ? solution.scale
    : null
  if (load >= 1) {
    return {
      state: {
        ...state,
        load,
        cooldownUntil: 0,
        healthySince: 0,
      },
      scaleToApply,
      becameFrozen: false,
    }
  }
  return {
    state: { ...state, load, healthySince: input.now },
    scaleToApply,
    becameFrozen: false,
  }
}
