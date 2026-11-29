// When a sprint ends, move to the sprint running now (creating it if there is none)
// and carry the unfinished work into it. Pure so it can be tested; AppContext applies the result.

const DAY = 24 * 60 * 60 * 1000
const DEFAULT_LENGTH = 14 * DAY

type SprintLike = { id: string, name: string, isActive: boolean, startDate: number, endDate: number }
type ItemLike = { id: string, state: string, sprintId?: string, parentId?: string, tags: string[] }

export interface SprintRollover<S extends SprintLike> {
  /** The sprint to make active. */
  sprint: S
  /** True when the sprint has to be created; false when it already exists. */
  isNew: boolean
  /** Ids of the items to move into it. */
  movedItemIds: string[]
}

// 'Sprint 7' -> 'Sprint 8'; a name without a trailing number gets 'Sprint <count + 1>'
export function nextSprintName(previousName: string, sprintCount: number) {
  const match = previousName.match(/^(.*?)(\d+)\s*$/)
  return match ? `${match[1]}${Number(match[2]) + 1}` : `Sprint ${sprintCount + 1}`
}

export function planSprintRollover<S extends SprintLike>(
  sprints: S[],
  items: ItemLike[],
  now: number,
  activeSprintId?: string | null,
): SprintRollover<S> | null {
  // The sprint that ended most recently is the one whose leftovers move on
  const ended = sprints.filter(s => s.endDate <= now).sort((a, b) => b.endDate - a.endDate)
  const source = ended[0]
  if (!source) return null

  // Unfinished top-level sprint tasks move, and their subtasks go with them. Daily tasks stay put.
  const parents = new Set(items
    .filter(item => item.sprintId === source.id && !item.parentId && item.state !== 'Done' && !item.tags.includes('Daily'))
    .map(item => item.id))
  const movedItemIds = items
    .filter(item => parents.has(item.id) || (item.parentId !== undefined && parents.has(item.parentId)))
    .map(item => item.id)

  // Use the sprint running now if someone already made it
  const current = sprints
    .filter(s => s.startDate <= now && now < s.endDate)
    .sort((a, b) => b.startDate - a.startDate)[0]
  if (current) {
    if (movedItemIds.length === 0 && activeSprintId !== source.id) return null
    return { sprint: current, isNew: false, movedItemIds }
  }

  // Only create one when every sprint is over; a gap before a future sprint is left alone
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
  return { sprint, isNew: true, movedItemIds }
}
