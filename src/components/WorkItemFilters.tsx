import { WorkItemType, WorkItemState, Priority } from '@/types';
import { useApp } from '@/context/AppContext';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { AlertTriangle, X } from 'lucide-react';
import { WorkItemTypeLabel } from './WorkItemTypeManager';

interface FiltersState {
  search: string;
  type: WorkItemType | 'all';
  state: WorkItemState | 'all';
  assignee: string;
  priority: Priority | 'all';
  blockerOnly: boolean;
}

interface WorkItemFiltersProps {
  filters: FiltersState;
  onFiltersChange: (filters: FiltersState) => void;
  hideStatePriorityTags?: boolean; // Hide State, Priority, and Blocker filters (used for Daily board)
}

/**
 * WorkItemFilters Component
 * 
 * Provides filtering controls for work items:
 * - Search: Text search in task titles
 * - Type: Filter by task type (Study, Gym, Sports, etc.)
 * - State: Filter by state (New, Active, Done) - hidden on Daily board
 * - Assignee: Filter by assigned person or unassigned
 * - Priority: Filter by priority level - hidden on Daily board
 * - Blockers: Toggle to show only blocker tasks - hidden on Daily board
 * 
 * When hideStatePriorityTags=true, State, Priority, and Blocker filters are hidden
 * to match the simplified Daily board view.
 */
export function WorkItemFilters({ filters, onFiltersChange, hideStatePriorityTags = false }: WorkItemFiltersProps) {
  const { people, workItemTypes } = useApp();

  const updateFilter = <K extends keyof FiltersState>(key: K, value: FiltersState[K]) => {
    onFiltersChange({ ...filters, [key]: value });
  };

  const resetFilters = () => {
    onFiltersChange({
      search: '',
      type: 'all',
      state: 'all',
      assignee: 'all',
      priority: 'all',
      blockerOnly: false,
    });
  };

  const hasActiveFilters = 
    filters.search !== '' ||
    filters.type !== 'all' ||
    (!hideStatePriorityTags && filters.state !== 'all') ||
    filters.assignee !== 'all' ||
    (!hideStatePriorityTags && filters.priority !== 'all') ||
    (!hideStatePriorityTags && filters.blockerOnly);

  return (
    <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-3 p-2 sm:p-4 border-b border-border bg-card">
      <Input
        placeholder="Search..."
        value={filters.search}
        onChange={(e) => updateFilter('search', e.target.value)}
        className="col-span-2 w-full sm:w-auto sm:min-w-48 h-8 text-sm gap-2"
      />

      <Select value={filters.type} onValueChange={(value) => updateFilter('type', value as WorkItemType | 'all')}>
        <SelectTrigger className="w-full sm:w-auto sm:min-w-32 h-8 text-sm gap-2">
          <SelectValue placeholder="Type" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All Types</SelectItem>
          {workItemTypes.map(t => (
            <SelectItem key={t.name} value={t.name}><WorkItemTypeLabel name={t.name} /></SelectItem>
          ))}
        </SelectContent>
      </Select>

      {!hideStatePriorityTags && (
        <Select value={filters.state} onValueChange={(value) => updateFilter('state', value as WorkItemState | 'all')}>
          <SelectTrigger className="w-full sm:w-auto sm:min-w-28 h-8 text-sm gap-2">
            <SelectValue placeholder="State" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All States</SelectItem>
            <SelectItem value="New">New</SelectItem>
            <SelectItem value="Active">Active</SelectItem>
            <SelectItem value="Done">Done</SelectItem>
          </SelectContent>
        </Select>
      )}

      <Select value={filters.assignee} onValueChange={(value) => updateFilter('assignee', value)}>
        <SelectTrigger className="w-full sm:w-auto sm:min-w-36 h-8 text-sm gap-2">
          <SelectValue placeholder="Assignee" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All Assignees</SelectItem>
          <SelectItem value="unassigned">Unassigned</SelectItem>
          {people.map(p => (
            <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      {!hideStatePriorityTags && (
        <>
          <Select value={filters.priority} onValueChange={(value) => updateFilter('priority', value as Priority | 'all')}>
            <SelectTrigger className="w-full sm:w-auto sm:min-w-28 h-8 text-sm gap-2">
              <SelectValue placeholder="Priority" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Priorities</SelectItem>
              <SelectItem value="Critical">Critical</SelectItem>
              <SelectItem value="High">High</SelectItem>
              <SelectItem value="Medium">Medium</SelectItem>
              <SelectItem value="Low">Low</SelectItem>
            </SelectContent>
          </Select>

          <Button
            variant={filters.blockerOnly ? 'destructive' : 'outline'}
            size="sm"
            className="h-8 gap-2"
            onClick={() => updateFilter('blockerOnly', !filters.blockerOnly)}
          >
            <AlertTriangle className="w-4 h-4" />
            Blockers
          </Button>
        </>
      )}

      {hasActiveFilters && (
        <Button variant="ghost" size="sm" className="h-8 gap-2" onClick={resetFilters}>
          <X className="w-4 h-4" />
          Clear
        </Button>
      )}
    </div>
  );
}
