export interface GapZone {
  index: number
  left: number
  right: number
}

/**
 * One zone per rail. Boundaries sit midway between adjacent rails, so each
 * rail is the center of its zone. The first zone starts at `bounds.left` and
 * the last ends at `bounds.right`.
 */
export function gapZones(
  railLefts: number[],
  bounds: { left: number, right: number },
): GapZone[] {
  return railLefts.map((rail, index) => {
    const left = index === 0
      ? bounds.left
      : (railLefts[index - 1] + rail) / 2
    const right = index === railLefts.length - 1
      ? Math.max(bounds.right, rail)
      : (rail + railLefts[index + 1]) / 2
    return { index, left, right }
  })
}

/** The index of the zone at the pointer, clamped to the first and last zone. */
export function resolveGapTarget(pointerX: number, zones: GapZone[]): number {
  for (const zone of zones) {
    if (pointerX < zone.right)
      return zone.index
  }
  return zones[zones.length - 1]?.index ?? 0
}
