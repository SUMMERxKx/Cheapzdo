// When the latest sprint has ended, plan the next one and carry the unfinished work into it.
// Pure so it can be tested; AppContext applies the result and saves it.

const DAY = 24 * 60 * 60 * 1000
const DEFAULT_LENGTH = 14 * DAY

type SprintLike = { id: string, name: string, isActive: boolean, startDate: number, endDate: number }
type ItemLike = { id: string, state: string, sprintId?: string, parentId?: string, tags: string[] }

export interface SprintRollover<S extends SprintLike> {
  sprint: S
  /** Ids of the items to move into the new sprint. */
  movedItemIds: string[]
}

// 'Sprint 7' -> 'Sprint 8'; a name without a trailing number gets 'Sprint <count + 1>'
export function nextSprintName(previousName: string, sprintCount: number) {
  const match = previousName.match(/^(.*?)(\d+)\s*$/)
  return match ? `${match[1]}${Number(match[2]) + 1}` : `Sprint ${sprintCount + 1}`
}

export function planSprintRollover<S extends SprintLike>(sprints: S[], items: ItemLike[], now: number): SprintRollover<S> | null {
  if (sprints.length === 0) return null
  const latest = [...sprints].sort((a, b) => b.endDate - a.endDate)[0]
  if (latest.endDate > now) return null

  // Keep the same length and cadence, skipping whole periods if nobody opened the board for a while
  const length = latest.endDate - latest.startDate > DAY ? latest.endDate - latest.startDate : DEFAULT_LENGTH
  let start = latest.endDate
  while (start + length <= now) start += length

  // A fixed id means two tabs rolling over at once save the same sprint instead of two
  const sprint = {
    id: `sprint-${start}`,
    name: nextSprintName(latest.name, sprints.length),
    isActive: true,
    startDate: start,
    endDate: start + length,
  } as S

  // Unfinished top-level sprint tasks move, and their subtasks go with them. Daily tasks stay put.
  const parents = new Set(items
    .filter(item => item.sprintId === latest.id && !item.parentId && item.state !== 'Done' && !item.tags.includes('Daily'))
    .map(item => item.id))
  const movedItemIds = items
    .filter(item => parents.has(item.id) || (item.parentId !== undefined && parents.has(item.parentId)))
    .map(item => item.id)

  return { sprint, movedItemIds }
}
