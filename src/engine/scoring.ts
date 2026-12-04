/** Each hint revealed costs a star, but a solved mission keeps at least one. */
export function starsFor(hintsUsed: number): number {
  return Math.max(1, 3 - hintsUsed)
}

/** Each hint revealed takes 20% of the mission XP, down to a floor of 40%. */
export function xpFor(baseXp: number, hintsUsed: number): number {
  const factor = Math.max(0.4, 1 - 0.2 * hintsUsed)
  return Math.round(baseXp * factor)
}

/** XP a hint would cost right now, shown on the hint button. */
export function hintCost(baseXp: number, hintsUsed: number): number {
  return xpFor(baseXp, hintsUsed) - xpFor(baseXp, hintsUsed + 1)
}
