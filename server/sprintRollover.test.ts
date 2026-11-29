import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nextSprintName, planSprintRollover } from '../src/lib/sprintRollover.ts'

const DAY = 24 * 60 * 60 * 1000
const sprint1 = { id: 'sprint-1', name: 'Sprint 1', isActive: true, startDate: 0, endDate: 14 * DAY }

test('does nothing while the latest sprint is still running', () => {
  assert.equal(planSprintRollover([sprint1], [], 10 * DAY), null)
  assert.equal(planSprintRollover([], [], 10 * DAY), null)
})

test('creates the next sprint right after the last one and moves unfinished work', () => {
  const items = [
    { id: 'a', state: 'Active', sprintId: 'sprint-1', tags: [] },
    { id: 'b', state: 'Done', sprintId: 'sprint-1', tags: [] },
    { id: 'c', state: 'New', sprintId: 'sprint-1', tags: ['Daily'] },
    { id: 'a-child', state: 'Done', sprintId: 'sprint-1', parentId: 'a', tags: [] },
    { id: 'b-child', state: 'New', sprintId: 'sprint-1', parentId: 'b', tags: [] },
    { id: 'other', state: 'New', sprintId: 'sprint-0', tags: [] },
  ]
  const plan = planSprintRollover([sprint1], items, 15 * DAY)
  assert.ok(plan)
  assert.deepEqual(plan.sprint, { id: `sprint-${14 * DAY}`, name: 'Sprint 2', isActive: true, startDate: 14 * DAY, endDate: 28 * DAY })
  assert.deepEqual(plan.movedItemIds, ['a', 'a-child'])
})

test('skips whole periods when the board was not opened for a while', () => {
  const plan = planSprintRollover([sprint1], [], 45 * DAY)
  assert.ok(plan)
  assert.equal(plan.sprint.startDate, 42 * DAY)
  assert.equal(plan.sprint.endDate, 56 * DAY)
})

test('stops once the new sprint exists', () => {
  const created = { id: `sprint-${14 * DAY}`, name: 'Sprint 2', isActive: false, startDate: 14 * DAY, endDate: 28 * DAY }
  const plan = planSprintRollover([sprint1, created], [], 15 * DAY)
  assert.equal(plan, null, 'the created sprint is now the latest and still running')
})

test('names the next sprint from the last one', () => {
  assert.equal(nextSprintName('Sprint 9', 9), 'Sprint 10')
  assert.equal(nextSprintName('Launch week', 3), 'Sprint 4')
})
