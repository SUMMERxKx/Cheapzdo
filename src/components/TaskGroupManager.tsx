import { useState } from 'react'
import { useApp } from '@/context/AppContext'
import { Card } from './ui/card'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { ConfirmDialog } from './ConfirmDialog'
import { FolderOpen, Pencil, FolderMinus } from 'lucide-react'

/**
 * TaskGroupManager
 *
 * Dashboard card for renaming and ungrouping task groups. Tasks are put into groups
 * from the board, with the row menu's "Put into group".
 */
export function TaskGroupManager() {
  const { taskGroups, workItems, sprints, renameTaskGroup, ungroupTasks } = useApp()
  const [editingId, setEditingId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [ungroupId, setUngroupId] = useState<string | null>(null)
  const ungrouping = taskGroups.find(g => g.id === ungroupId)

  return (
    <Card className="p-4 bg-card border-border">
      <div className="flex items-center gap-2 mb-1">
        <FolderOpen className="w-4 h-4 text-muted-foreground" />
        <h3 className="text-sm font-bold text-muted-foreground">TASK GROUPS</h3>
      </div>
      <p className="text-xs text-muted-foreground mb-4">
        To group tasks, Ctrl/Cmd-click them on the board (or use ⋮ → Select), then ⋮ → Put into group.
      </p>

      {taskGroups.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-4">No groups yet</p>
      ) : (
        <ul className="divide-y divide-border">
          {taskGroups.map(group => {
            const tasks = workItems.filter(item => item.groupId === group.id && !item.parentId)
            const done = tasks.filter(item => item.state === 'Done').length
            const sprintNames = [...new Set(tasks.map(t => sprints.find(s => s.id === t.sprintId)?.name).filter(Boolean))]
            return (
              <li key={group.id} className="py-2 flex items-center gap-3 flex-wrap">
                {editingId === group.id ? (
                  <form className="flex gap-2 flex-1 min-w-0" onSubmit={e => {
                    e.preventDefault()
                    if (!name.trim()) return
                    renameTaskGroup(group.id, name)
                    setEditingId(null)
                  }}>
                    <Input aria-label="Group name" value={name} maxLength={100} autoFocus className="h-8 min-w-0"
                      onChange={e => setName(e.target.value)} />
                    <Button size="sm" type="submit" disabled={!name.trim()}>Save</Button>
                    <Button size="sm" variant="ghost" type="button" onClick={() => setEditingId(null)}>Cancel</Button>
                  </form>
                ) : (
                  <>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{group.name}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {done}/{tasks.length} done{sprintNames.length ? ` · ${sprintNames.join(', ')}` : ''}
                      </p>
                    </div>
                    <progress aria-label={`${group.name} progress`} value={done} max={Math.max(tasks.length, 1)} className="w-16 h-2" />
                    <div className="flex gap-1">
                      <Button size="sm" variant="ghost" className="h-8 px-2" aria-label={`Rename ${group.name}`}
                        onClick={() => { setName(group.name); setEditingId(group.id) }}>
                        <Pencil className="w-4 h-4" />
                      </Button>
                      <Button size="sm" variant="ghost" className="h-8 px-2" aria-label={`Ungroup ${group.name}`}
                        onClick={() => setUngroupId(group.id)}>
                        <FolderMinus className="w-4 h-4" />
                      </Button>
                    </div>
                  </>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <ConfirmDialog
        open={ungroupId !== null}
        onOpenChange={open => { if (!open) setUngroupId(null) }}
        title="Ungroup tasks"
        description={`Remove the group "${ungrouping?.name ?? ''}"? Its tasks stay on the board, just without a group.`}
        confirmText="Ungroup"
        cancelText="Cancel"
        onConfirm={() => { if (ungroupId) ungroupTasks(ungroupId) }}
      />
    </Card>
  )
}
