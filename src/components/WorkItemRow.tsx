import { useState } from 'react';
import { WorkItem, WorkItemState, Priority } from '@/types';
import { useApp } from '@/context/AppContext';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ChevronRight, ChevronDown, MoreVertical, Plus, AlertTriangle, Copy, Trash2, ArrowRight, FolderInput, FolderPlus, FolderMinus, CheckSquare } from 'lucide-react';
import type { TaskGroup } from '@/types';
import { cn } from '@/lib/utils';
import { AddChildItemDialog } from './AddChildItemDialog';
import { ConfirmDialog } from './ConfirmDialog';
import { getTypeIcon, getTypeColorClass } from '@/lib/workItemTypes';

interface WorkItemRowProps {
  item: WorkItem;
  selected?: boolean
  selectionActive?: boolean // While anything is selected, a plain click selects instead of opening
  onSelect?: (mode: 'toggle' | 'range') => void
  groupTargetCount?: number // How many tasks the "Put into group" action applies to
  groups?: TaskGroup[]
  onPutIntoGroup?: (groupId: string | null | 'new') => void
  depth?: number; // Nesting depth for child items (for indentation)
  index?: number; // Row number for display
  onRowClick: (item: WorkItem) => void;
  hideSprintColumn?: boolean; // Hide sprint column in table
  hideStatePriorityTags?: boolean; // Hide State, Priority, and Tags columns (used for Daily board)
  isDragging?: boolean; // Visual state during drag operation
  isDragOver?: boolean; // Visual state when item is drag target
  onDragStart?: (e: React.DragEvent, itemId: string) => void;
  onDragOver?: (e: React.DragEvent, itemId: string) => void;
  onDragLeave?: () => void;
  onDrop?: (e: React.DragEvent, itemId: string) => void;
  onDragEnd?: () => void;
}

/**
 * Color mappings for work item states
 */
const stateColors: Record<WorkItemState, string> = {
  'New': 'bg-secondary text-secondary-foreground',
  'Active': 'bg-warning text-warning-foreground',
  'Done': 'bg-success text-success-foreground',
};

/**
 * Color mappings for priority levels
 */
const priorityColors: Record<Priority, string> = {
  'Critical': 'text-destructive',
  'High': 'text-warning',
  'Medium': 'text-info',
  'Low': 'text-muted-foreground',
};

/**
 * WorkItemRow Component
 * 
 * Renders a single work item row in the task list table.
 * 
 * Features:
 * - Displays task information (number, title, type, assignee, etc.)
 * - Supports nested child items with indentation
 * - Drag and drop reordering (top-level items only)
 * - Expandable/collapsible child items
 * - Actions menu (copy, move to sprint, delete)
 * - Add child tasks or blockers
 * 
 * When hideStatePriorityTags=true, State, Priority, and Tags columns are hidden
 * to match the simplified Daily board view.
 */
export function WorkItemRow({ 
  item,
  selected,
  selectionActive = false,
  onSelect,
  groupTargetCount = 1,
  groups = [],
  onPutIntoGroup,
  depth = 0,
  index,
  onRowClick, 
  hideSprintColumn = false,
  hideStatePriorityTags = false,
  isDragging = false,
  isDragOver = false,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
}: WorkItemRowProps) {
  const { deleteWorkItem, copyWorkItem, getChildItems, getPersonById, sprints, updateWorkItem, workItemTypes } = useApp();
  const [expanded, setExpanded] = useState(false);
  const [isAddChildOpen, setIsAddChildOpen] = useState(false);
  const [isAddBlockerOpen, setIsAddBlockerOpen] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);

  const children = getChildItems(item.id);
  const hasChildren = children.length > 0;
  // All task types can have children, but only main tasks (not children) can have children
  const canHaveChildren = !item.parentId;
  const isBlocker = item.tags.includes('Blocker');
  const typeDef = workItemTypes.find(t => t.name === item.type);
  const Icon = getTypeIcon(typeDef?.icon);
  const typeColor = getTypeColorClass(typeDef?.color);
  const assignee = item.assigneeId ? getPersonById(item.assigneeId) : null;

  const handleRowClick = (e: React.MouseEvent) => {
    // Don't trigger row click if clicking on buttons or dropdowns
    const target = e.target as HTMLElement;
    if (target.closest('button') || target.closest('[role="menuitem"]')) {
      return;
    }
    if (onSelect && (e.metaKey || e.ctrlKey)) return onSelect('toggle');
    if (onSelect && e.shiftKey) return onSelect('range');
    if (onSelect && selectionActive) return onSelect('toggle');
    onRowClick(item);
  };

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsDeleteConfirmOpen(true);
  };

  const confirmDelete = () => {
    deleteWorkItem(item.id);
  };

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    copyWorkItem(item.id);
  };

  const handleExpandClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setExpanded(!expanded);
  };

  const handleMoveToSprint = (sprintId: string) => {
    updateWorkItem(item.id, { sprintId: sprintId || undefined });
  };

  // Only make top-level items draggable (no parent)
  const isDraggable = !item.parentId && depth === 0 && !!onDragStart;

  const handleDragStart = (e: React.DragEvent<HTMLTableRowElement>) => {
    if (onDragStart) {
      onDragStart(e, item.id);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLTableRowElement>) => {
    if (onDragOver) {
      onDragOver(e, item.id);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLTableRowElement>) => {
    if (onDrop) {
      onDrop(e, item.id);
    }
  };

  return (
    <>
      <tr 
        className={cn(
          'border-b border-border hover:bg-secondary/30 transition-colors cursor-pointer',
          isBlocker && 'bg-destructive/5 hover:bg-destructive/10',
          isDragging && 'opacity-50',
          isDragOver && 'bg-primary/20 border-t-2 border-t-primary',
          selected && 'bg-primary/15 hover:bg-primary/20'
        )}
        aria-selected={onSelect ? !!selected : undefined}
        onClick={handleRowClick}
        onMouseDown={(e) => { if (onSelect && e.shiftKey) e.preventDefault(); }} // Keep Shift-click from highlighting text
        draggable={isDraggable}
        onDragStart={isDraggable ? handleDragStart : undefined}
        onDragOver={isDraggable ? handleDragOver : undefined}
        onDragLeave={isDraggable ? onDragLeave : undefined}
        onDrop={isDraggable ? handleDrop : undefined}
        onDragEnd={isDraggable ? onDragEnd : undefined}
      >
        {/* Number, plus button and expand arrow */}
        <td className="py-2 px-1 sm:px-3 w-16 sm:w-20">
          <div className="flex items-center gap-0.5 sm:gap-1">
            {index !== undefined && (
              <span className="text-xs text-muted-foreground w-5 sm:w-6 text-right">{index}</span>
            )}
            {canHaveChildren && hideStatePriorityTags && (
              <Button
                variant="ghost"
                size="sm"
                className="hidden sm:inline-flex w-6 h-6 p-0"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsAddChildOpen(true);
                }}
                title="Add child task"
              >
                <Plus className="w-4 h-4" />
              </Button>
            )}
            {canHaveChildren && !hideStatePriorityTags && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="hidden sm:inline-flex w-6 h-6 p-0"
                    onClick={(e) => e.stopPropagation()}
                    title="Add child task or blocker"
                  >
                    <Plus className="w-4 h-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" onClick={(e) => e.stopPropagation()}>
                  <DropdownMenuItem onClick={(e) => {
                    e.stopPropagation();
                    setIsAddChildOpen(true);
                  }}>
                    Add Task
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={(e) => {
                    e.stopPropagation();
                    setIsAddBlockerOpen(true);
                  }}>
                    Add Blocker
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            {hasChildren ? (
              <Button
                variant="ghost"
                size="sm"
                className="w-6 h-6 p-0"
                onClick={handleExpandClick}
              >
                {expanded ? (
                  <ChevronDown className="w-4 h-4" />
                ) : (
                  <ChevronRight className="w-4 h-4" />
                )}
              </Button>
            ) : (
              <span className="hidden sm:inline-block w-6" />
            )}
          </div>
        </td>

        {/* Title with icon */}
        <td className="py-2 px-2 sm:px-3" style={{ paddingLeft: `${depth * 16 + 8}px` }}>
          <div className="flex items-center gap-2 min-w-0">
            <Icon className={cn('w-4 h-4 flex-shrink-0', typeColor)} />
            {isBlocker && <AlertTriangle className="w-4 h-4 text-destructive flex-shrink-0" />}
            <div className="min-w-0">
              <span className={cn('text-sm [overflow-wrap:anywhere]', isBlocker && 'text-destructive font-medium')}>
                {item.title}
              </span>
              {/* Phones hide the Type, Assigned and Priority columns, so show them here */}
              <p className="md:hidden text-[11px] text-muted-foreground truncate">
                {[item.type, assignee ? assignee.name : 'Unassigned', !hideStatePriorityTags ? item.priority : null].filter(Boolean).join(' · ')}
              </p>
            </div>
          </div>
        </td>

        {/* Type */}
        <td className="hidden md:table-cell py-2 px-3 w-28">
          <span className={cn('text-xs', typeColor)}>{item.type}</span>
        </td>

        {/* Assigned */}
        <td className="hidden md:table-cell py-2 px-3 w-36">
          <span className="text-xs">
            {assignee ? assignee.name : 'Unassigned'}
          </span>
        </td>

        {!hideStatePriorityTags && (
          <>
            {/* State */}
            <td className="py-2 px-2 sm:px-3 w-20 sm:w-24">
              <Badge className={cn('text-xs', stateColors[item.state])}>
                {item.state}
              </Badge>
            </td>

            {/* Priority */}
            <td className="hidden md:table-cell py-2 px-3 w-24">
              <span className={cn('text-xs font-medium', priorityColors[item.priority])}>
                {item.priority}
              </span>
            </td>

            {/* Tags */}
            <td className="hidden lg:table-cell py-2 px-3">
              <div className="flex flex-wrap gap-1 justify-end">
                {item.tags.map(tag => (
                  <Badge
                    key={tag}
                    variant={tag === 'Blocker' ? 'destructive' : 'secondary'}
                    className="text-xs"
                  >
                    {tag}
                  </Badge>
                ))}
              </div>
            </td>
          </>
        )}

        {/* Three dots menu */}
        <td className="py-2 px-1 sm:px-3 w-10">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="w-8 h-8 sm:w-6 sm:h-6 p-0"
                onClick={(e) => e.stopPropagation()}
                aria-label={`Actions for ${item.title}`}
              >
                <MoreVertical className="w-4 h-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
              {onSelect && (
                <DropdownMenuItem onClick={() => onSelect('toggle')}>
                  <CheckSquare className="w-4 h-4 mr-2" />
                  {selected ? 'Deselect' : 'Select'}
                </DropdownMenuItem>
              )}
              {onPutIntoGroup && (
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>
                    <FolderInput className="w-4 h-4 mr-2" />
                    Put into group{groupTargetCount > 1 ? ` (${groupTargetCount})` : ''}
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuItem onClick={() => onPutIntoGroup('new')}>
                      <FolderPlus className="w-4 h-4 mr-2" />
                      New group...
                    </DropdownMenuItem>
                    {groups.length > 0 && <DropdownMenuSeparator />}
                    {groups.map(group => (
                      <DropdownMenuItem key={group.id} onClick={() => onPutIntoGroup(group.id)}>
                        {group.name}
                      </DropdownMenuItem>
                    ))}
                    {item.groupId && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={() => onPutIntoGroup(null)}>
                          <FolderMinus className="w-4 h-4 mr-2" />
                          Remove from group
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              )}
              {canHaveChildren && (
                <>
                  <DropdownMenuItem className="sm:hidden" onClick={() => setIsAddChildOpen(true)}>
                    <Plus className="w-4 h-4 mr-2" />
                    Add subtask
                  </DropdownMenuItem>
                  {!hideStatePriorityTags && (
                    <DropdownMenuItem className="sm:hidden" onClick={() => setIsAddBlockerOpen(true)}>
                      <AlertTriangle className="w-4 h-4 mr-2" />
                      Add blocker
                    </DropdownMenuItem>
                  )}
                </>
              )}
              {(onSelect || onPutIntoGroup) && <DropdownMenuSeparator />}
              <DropdownMenuItem onClick={handleCopy}>
                <Copy className="w-4 h-4 mr-2" />
                Copy Item
              </DropdownMenuItem>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <ArrowRight className="w-4 h-4 mr-2" />
                  Move to Sprint
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <DropdownMenuItem onClick={() => handleMoveToSprint('')}>
                    No Sprint
                  </DropdownMenuItem>
                  {sprints.map((sprint) => (
                    <DropdownMenuItem key={sprint.id} onClick={() => handleMoveToSprint(sprint.id)}>
                      {sprint.name}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleDelete} className="text-destructive">
                <Trash2 className="w-4 h-4 mr-2" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </td>
      </tr>

      {/* Child items */}
      {expanded && children.map(child => (
        <WorkItemRow 
          key={child.id} 
          item={child} 
          depth={depth + 1}
          onRowClick={onRowClick}
          hideSprintColumn={hideSprintColumn}
          isDragging={false}
          isDragOver={false}
        />
      ))}

      {/* Add Child Task Dialog */}
      <AddChildItemDialog
        open={isAddChildOpen}
        onOpenChange={setIsAddChildOpen}
        parentItem={item}
        isBlocker={false}
      />

      {/* Add Blocker Dialog */}
      <AddChildItemDialog
        open={isAddBlockerOpen}
        onOpenChange={setIsAddBlockerOpen}
        parentItem={item}
        isBlocker={true}
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={isDeleteConfirmOpen}
        onOpenChange={setIsDeleteConfirmOpen}
        title="Delete Item"
        description="Are you sure you want to delete this item? This action cannot be undone."
        confirmText="Delete"
        cancelText="Cancel"
        onConfirm={confirmDelete}
        variant="destructive"
      />
    </>
  );
}
