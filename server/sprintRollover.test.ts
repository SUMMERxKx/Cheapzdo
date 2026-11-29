import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nextSprintName, planSprintRollover } from '../src/lib/sprintRollover.ts'

const DAY = 24 * 60 * 60 * 1000
const sprint1 = { id: 'sprint-1', name: 'Sprint 1', isActive: true, startDate: 0, endDate: 14 * DAY }

test('does nothing while the latest sprint is still running', () => {
  assert.equal(planSprintRollover([sprint1], [], 10 * DAY, 'sprint-1'), null)
  assert.equal(planSprintRollover([], [], 10 * DAY, null), null)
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
  const plan = planSprintRollover([sprint1], items, 15 * DAY, 'sprint-1')
  assert.ok(plan)
  assert.equal(plan.isNew, true)
  assert.deepEqual(plan.sprint, { id: `sprint-${14 * DAY}`, name: 'Sprint 2', isActive: true, startDate: 14 * DAY, endDate: 28 * DAY })
  assert.deepEqual(plan.movedItemIds, ['a', 'a-child'])
})

test('skips whole periods when the board was not opened for a while', () => {
  const plan = planSprintRollover([sprint1], [], 45 * DAY, 'sprint-1')
  assert.ok(plan)
  assert.equal(plan.sprint.startDate, 42 * DAY)
  assert.equal(plan.sprint.endDate, 56 * DAY)
})

// Someone already made the next sprint by hand, but the ended one is still active
const sprint2 = { id: 'sprint-2', name: 'Sprint2', isActive: false, startDate: 15 * DAY, endDate: 29 * DAY }

test('switches to a sprint someone already made and moves the leftovers into it', () => {
  const items = [{ id: 'a', state: 'New', sprintId: 'sprint-1', tags: [] }]
  const plan = planSprintRollover([sprint1, sprint2], items, 20 * DAY, 'sprint-1')
  assert.ok(plan)
  assert.equal(plan.isNew, false)
  assert.equal(plan.sprint.id, 'sprint-2')
  assert.deepEqual(plan.movedItemIds, ['a'])
})

test('switches the active sprint even when nothing is left to move', () => {
  const plan = planSprintRollover([sprint1, sprint2], [], 20 * DAY, 'sprint-1')
  assert.ok(plan)
  assert.equal(plan.sprint.id, 'sprint-2')
  assert.deepEqual(plan.movedItemIds, [])
})

test('stops once the current sprint is active and the ended one is empty', () => {
  assert.equal(planSprintRollover([sprint1, sprint2], [], 20 * DAY, 'sprint-2'), null)
})

test('leaves a gap before a future sprint alone', () => {
  const future = { ...sprint2, startDate: 25 * DAY, endDate: 39 * DAY }
  assert.equal(planSprintRollover([sprint1, future], [], 20 * DAY, 'sprint-1'), null)
})

test('names the next sprint from the last one', () => {
  assert.equal(nextSprintName('Sprint 9', 9), 'Sprint 10')
  assert.equal(nextSprintName('Sprint2', 2), 'Sprint3')
  assert.equal(nextSprintName('Launch week', 3), 'Sprint 4')
})
