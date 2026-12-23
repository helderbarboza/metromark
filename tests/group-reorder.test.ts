import { gapZones, resolveGapTarget } from '$lib/group-reorder'
import { describe, expect, it } from 'vitest'

describe('group reorder', () => {
  const bounds = { left: 0, right: 1000 }

  it('puts each boundary midway between its rails', () => {
    expect(gapZones([50, 150, 250], bounds)).toEqual([
      { index: 0, left: 0, right: 100 },
      { index: 1, left: 100, right: 200 },
      { index: 2, left: 200, right: 1000 },
    ])
  })

  it('has no zone without rails', () => {
    expect(gapZones([], bounds)).toEqual([])
    expect(resolveGapTarget(10, [])).toBe(0)
  })

  it('resolves the rail nearest the pointer', () => {
    const zones = gapZones([50, 150, 250], bounds)
    expect(resolveGapTarget(-10, zones)).toBe(0)
    expect(resolveGapTarget(50, zones)).toBe(0)
    expect(resolveGapTarget(99, zones)).toBe(0)
    expect(resolveGapTarget(101, zones)).toBe(1)
    expect(resolveGapTarget(150, zones)).toBe(1)
    expect(resolveGapTarget(199, zones)).toBe(1)
    expect(resolveGapTarget(201, zones)).toBe(2)
    expect(resolveGapTarget(900, zones)).toBe(2)
  })
})
