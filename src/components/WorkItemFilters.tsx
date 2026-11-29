import { WorkItemType, WorkItemState, Priority } from '@/types';
import { useApp } from '@/context/AppContext';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { AlertTriangle, SlidersHorizontal, X } from 'lucide-react';
import { useState } from 'react';
import { useIsMobile } from '@/hooks/use-mobile';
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
  const isMobile = useIsMobile();
  const [sheetOpen, setSheetOpen] = useState(false);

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

  // Filters other than search, counted for the phone's Filters button
  const activeCount = [
    filters.type !== 'all',
    !hideStatePriorityTags && filters.state !== 'all',
    filters.assignee !== 'all',
    !hideStatePriorityTags && filters.priority !== 'all',
    !hideStatePriorityTags && filters.blockerOnly,
  ].filter(Boolean).length;

  // Full width and stacked in the phone sheet, side by side on larger screens
  const trigger = isMobile ? 'w-full h-10 text-sm gap-2' : null;

  const search = (
    <Input
      placeholder="Search..."
      aria-label="Search tasks"
      value={filters.search}
      onChange={(e) => updateFilter('search', e.target.value)}
      className={isMobile ? 'flex-1 h-8 text-sm' : 'w-auto min-w-48 h-8 text-sm'}
    />
  );

  const controls = (
    <>
      <Select value={filters.type} onValueChange={(value) => updateFilter('type', value as WorkItemType | 'all')}>
        <SelectTrigger aria-label="Type" className={trigger ?? 'w-auto min-w-32 h-8 text-sm gap-2'}>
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
          <SelectTrigger aria-label="State" className={trigger ?? 'w-auto min-w-28 h-8 text-sm gap-2'}>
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
        <SelectTrigger aria-label="Assignee" className={trigger ?? 'w-auto min-w-36 h-8 text-sm gap-2'}>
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
            <SelectTrigger aria-label="Priority" className={trigger ?? 'w-auto min-w-28 h-8 text-sm gap-2'}>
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
            className={isMobile ? 'h-10 gap-2 w-full' : 'h-8 gap-2'}
            aria-pressed={filters.blockerOnly}
            onClick={() => updateFilter('blockerOnly', !filters.blockerOnly)}
          >
            <AlertTriangle className="w-4 h-4" />
            Blockers
          </Button>
        </>
      )}

    </>
  );

  const clearButton = hasActiveFilters && (
    <Button variant="ghost" size="sm" className="h-8 gap-2" onClick={resetFilters}>
      <X className="w-4 h-4" />
      Clear
    </Button>
  );

  if (isMobile) {
    return (
      <div className="flex items-center gap-2 p-2 border-b border-border bg-card">
        {search}
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetTrigger asChild>
            <Button variant={activeCount ? 'secondary' : 'outline'} size="sm" className="h-8 gap-2 shrink-0">
              <SlidersHorizontal className="w-4 h-4" />
              Filters
              {activeCount > 0 && (
                <span className="ml-0.5 rounded-full bg-primary text-primary-foreground text-[10px] leading-none px-1.5 py-1">{activeCount}</span>
              )}
            </Button>
          </SheetTrigger>
          <SheetContent side="bottom" className="rounded-t-xl max-h-[85vh] overflow-y-auto">
            <SheetHeader className="text-left">
              <SheetTitle>Filters</SheetTitle>
            </SheetHeader>
            <div className="grid gap-3 py-4">{controls}</div>
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" disabled={activeCount === 0} onClick={() => onFiltersChange({ ...filters, type: 'all', state: 'all', assignee: 'all', priority: 'all', blockerOnly: false })}>
                Clear filters
              </Button>
              <Button className="flex-1" onClick={() => setSheetOpen(false)}>Done</Button>
            </div>
          </SheetContent>
        </Sheet>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-3 p-4 border-b border-border bg-card">
      {search}
      {controls}
      {clearButton}
    </div>
  );
}
