import { checkResult, type Verdict } from './checker'
import type { Mission, QueryResult, QueryRun, RunOptions } from './types'

export function isScriptMission(mission: Mission): boolean {
  return mission.verify !== undefined
}

/**
 * How to run SQL for a mission. The reference solution runs once; the player's
 * attempt runs twice when the mission requires an idempotent script.
 */
export function runOptionsFor(mission: Mission, purpose: 'reference' | 'attempt'): RunOptions {
  return {
    setup: mission.setup,
    verify: mission.verify,
    runTwice: purpose === 'attempt' && mission.idempotent === true,
  }
}

/** Flattens a result into text, one row per line, for pattern checks such as EXPLAIN plans. */
export function resultText(result: QueryResult): string {
  return result.rows.map((row) => row.map((v) => (v === null ? 'NULL' : String(v))).join(' ')).join('\n')
}

/** What the reference run produced that grading compares against. */
export function expectedOf(mission: Mission, reference: QueryRun): QueryResult | undefined {
  return isScriptMission(mission) ? reference.verify : reference.result
}

/**
 * Grades an attempt. Query missions compare the attempt's result with the
 * reference result. Script missions compare the state the verification query
 * sees after each script, or match it against a pattern.
 */
export function grade(mission: Mission, expected: QueryResult | undefined, attempt: QueryRun): Verdict {
  if (!isScriptMission(mission)) {
    return checkResult(expected!, attempt.result, mission.check)
  }

  const seen = attempt.verify
  if (!seen) return { correct: false, messages: ['Não consegui conferir o estado do banco depois do seu script.'] }

  if (mission.check.verifyPattern) {
    const ok = new RegExp(mission.check.verifyPattern, 'i').test(resultText(seen))
    return ok
      ? { correct: true, messages: [] }
      : { correct: false, messages: ['Depois do seu script, o banco ainda não está como a missão pede.'] }
  }

  const verdict = checkResult(expected!, seen, mission.check)
  if (verdict.correct) return verdict
  return {
    ...verdict,
    messages: ['Conferi o banco depois do seu script e ele não ficou como deveria.', ...verdict.messages],
  }
}
