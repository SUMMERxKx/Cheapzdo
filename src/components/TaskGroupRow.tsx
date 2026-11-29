import { Fragment, useState, type ReactNode } from 'react'
import type { TaskGroup, WorkItem } from '@/types'
import { Button } from './ui/button'
import { ChevronDown, ChevronRight } from 'lucide-react'

export function TaskGroupRow({ group, items, visibleCount, columnCount, children }: {
  group: TaskGroup, items: WorkItem[], visibleCount: number, columnCount: number, children: ReactNode
}) {
  const key = `cheapzdo-group-${group.id}`
  const [expanded, setExpanded] = useState(() => {
    try { return localStorage.getItem(key) === 'open' } catch { return false }
  })
  const done = items.filter(item => item.state === 'Done').length
  return <Fragment>
    <tr className="bg-secondary/60 border-b border-border">
      <td colSpan={columnCount} className="px-2 sm:px-3 py-2">
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <Button size="sm" variant="ghost" aria-expanded={expanded} onClick={() => {
            setExpanded(!expanded)
            try { localStorage.setItem(key, expanded ? 'closed' : 'open') } catch { /* Storage may be unavailable */ }
          }}>
            {expanded ? <ChevronDown className="w-4 h-4 mr-2" /> : <ChevronRight className="w-4 h-4 mr-2" />}
            {group.name}
          </Button>
          <span className="text-xs text-muted-foreground">{items.length} tasks{visibleCount !== items.length ? ` (${visibleCount} match)` : ''}</span>
          <progress aria-label={`${group.name} progress`} value={done} max={items.length} className="w-20 h-2" />
          <span className="text-xs text-muted-foreground">{done}/{items.length} done</span>
        </div>
      </td>
    </tr>
    {expanded && children}
  </Fragment>
}
