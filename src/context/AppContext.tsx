import React, { createContext, useContext, useState, useRef, useEffect, ReactNode } from 'react';
import { WorkItem, Person, Sprint, AppState, WorkItemType, WorkItemState, Priority, Comment, Board, BoardNote, Announcement, WorkItemTypeDefinition, AIGeneratedTask, AIInsights } from '@/types';
import { supabase } from '@/lib/supabase';
import { DEFAULT_WORK_ITEM_TYPES, FALLBACK_TYPE } from '@/lib/workItemTypes';
import { shouldPingAssignment } from '@/lib/assignment'
import { planSprintRollover } from '@/lib/sprintRollover'
import { toast } from 'sonner'
import { queryAI, isAIConfigured } from '@/lib/ai';

interface AppContextType extends AppState {
  createTaskGroup: (name: string, itemIds: string[]) => void
  moveTasksToGroup: (itemIds: string[], groupId: string | undefined) => void
  renameTaskGroup: (id: string, name: string) => void
  ungroupTasks: (id: string) => void
  emailNote: string
  migrationNote: string
  addWorkItem: (item: Omit<WorkItem, 'id' | 'createdAt' | 'comments'>) => void;
  updateWorkItem: (id: string, updates: Partial<WorkItem>) => void;
  reorderWorkItems: (itemIds: string[]) => void;
  deleteWorkItem: (id: string) => void;
  copyWorkItem: (id: string) => void;
  addComment: (workItemId: string, text: string, authorId?: string) => void;
  addPerson: (person: Omit<Person, 'id'>) => void;
  updatePerson: (id: string, updates: Partial<Person>) => void;
  deletePerson: (id: string) => void;
  addSprint: (name: string, startDate?: number) => void;
  updateSprint: (id: string, updates: Partial<Sprint>) => void;
  deleteSprint: (id: string) => void;
  setActiveSprint: (id: string | null) => void;
  getNextSprint: () => Sprint | null;
  getPreviousSprint: () => Sprint | null;
  navigateToNextSprint: () => void;
  navigateToPreviousSprint: () => void;
  authenticate: (password: string) => Promise<boolean>;
  logout: () => void;
  getChildItems: (parentId: string) => WorkItem[];
  getPersonById: (id: string) => Person | undefined;
  addBoard: (name: string) => void;
  deleteBoard: (id: string) => void;
  setActiveBoard: (id: string | null) => void;
  addBoardNote: (boardId: string, title: string, content?: string, color?: string) => void;
  updateBoardNote: (id: string, updates: Partial<BoardNote>) => void;
  deleteBoardNote: (id: string) => void;
  addAnnouncement: (title: string, description: string) => void;
  updateAnnouncement: (id: string, updates: Partial<Announcement>) => void;
  deleteAnnouncement: (id: string) => void;
  addWorkItemType: (type: Omit<WorkItemTypeDefinition, 'createdAt'>) => Promise<boolean>;
  updateWorkItemType: (name: string, updates: Partial<Pick<WorkItemTypeDefinition, 'icon' | 'color'>>) => void;
  deleteWorkItemType: (name: string) => Promise<boolean>;
  isLoading: boolean;
  isAIEnabled: boolean;
  generateAITask: (inputText: string) => Promise<AIGeneratedTask>;
  generateAIInsights: (options?: { sprintId: string | null }) => Promise<AIInsights>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const getSprintDates = (startDate?: number) => {
  const start = startDate || Date.now();
  const end = start + (14 * 24 * 60 * 60 * 1000); // 14 days in milliseconds
  return { startDate: start, endDate: end };
};

// Default data for initial setup
const defaultPeople: Person[] = [
  { id: '1', name: 'Alex Chen', handle: 'alex' },
  { id: '2', name: 'Jordan Lee', handle: 'jordan' },
  { id: '3', name: 'Sam Rivera', handle: 'sam' },
  { id: '4', name: 'Casey Kim', handle: 'casey' },
  { id: '5', name: 'Morgan Wu', handle: 'morgan' },
  { id: '6', name: 'Taylor Patel', handle: 'taylor' },
];

const defaultSprints: Sprint[] = [
  { 
    id: 'sprint-1', 
    name: 'Sprint 1', 
    isActive: true,
    ...getSprintDates()
  },
];

// Load all data from Supabase
const loadDataFromSupabase = async (): Promise<Partial<AppState>> => {
  try {
    // Check if Supabase is configured
    if (!supabase || !import.meta.env.VITE_SUPABASE_URL) {
      console.warn('Supabase not configured, using defaults');
      return {};
    }

    const { data: taskGroups } = await supabase.from('task_groups').select('id,name')

    // Load people
    const { data: peopleData, error: peopleError } = await supabase
      .from('people')
      .select('*')
      .order('created_at', { ascending: true });

    if (peopleError) {
      console.error('Error loading people:', peopleError);
    }

    // Load sprints
    const { data: sprintsData, error: sprintsError } = await supabase
      .from('sprints')
      .select('*')
      .order('start_date', { ascending: true });

    if (sprintsError) {
      console.error('Error loading sprints:', sprintsError);
    }

    // Load work items
    const { data: workItemsData, error: workItemsError } = await supabase
      .from('work_items')
      .select('*')
      .order('created_at', { ascending: true });

    if (workItemsError) {
      console.error('Error loading work items:', workItemsError);
    }

    // Load comments
    const { data: commentsData, error: commentsError } = await supabase
      .from('comments')
      .select('*')
      .order('created_at', { ascending: true });

    if (commentsError) {
      console.error('Error loading comments:', commentsError);
    }

    // Combine comments with work items
    const workItemsWithComments: WorkItem[] = (workItemsData || []).map(item => {
      const comments = (commentsData || [])
        .filter(comment => comment.work_item_id === item.id)
        .map(comment => ({
          id: comment.id,
          text: comment.text,
          createdAt: comment.created_at,
          authorId: comment.author_id || undefined,
        }));
      
      return {
        id: item.id,
        title: item.title,
        type: item.type as WorkItemType,
        state: item.state as WorkItemState,
        assigneeId: item.assignee_id || undefined,
        priority: item.priority as Priority,
        tags: item.tags || [],
        parentId: item.parent_id || undefined,
        sprintId: item.sprint_id || undefined,
        createdAt: item.created_at,
        description: item.description || '',
        comments: comments,
        order: item.order ?? undefined,
        pingOnAssign: item.ping_on_assign ?? false,
        groupId: item.group_id || undefined,
      };
    });

    // Convert people data
    const people: Person[] = (peopleData || []).map(p => ({
      id: p.id,
      name: p.name,
      handle: p.handle || undefined,
      email: p.email || undefined,
    }));

    // Convert sprints data
    const sprints: Sprint[] = (sprintsData || []).map(s => ({
      id: s.id,
      name: s.name,
      isActive: s.is_active,
      startDate: s.start_date,
      endDate: s.end_date,
    }));

    // Find active sprint
    const activeSprint = sprints.find(s => s.isActive)?.id || sprints[0]?.id || null;

    // Load boards
    const { data: boardsData, error: boardsError } = await supabase
      .from('boards')
      .select('*')
      .order('created_at', { ascending: true });

    if (boardsError) {
      console.error('Error loading boards:', boardsError);
    }

    // Load board notes
    const { data: boardNotesData, error: boardNotesError } = await supabase
      .from('board_notes')
      .select('*')
      .order('created_at', { ascending: true });

    if (boardNotesError) {
      console.error('Error loading board notes:', boardNotesError);
  }

    // Load announcements
    const { data: announcementsData, error: announcementsError } = await supabase
      .from('announcements')
      .select('*')
      .order('created_at', { ascending: false });

    if (announcementsError) {
      console.error('Error loading announcements:', announcementsError);
    }

    // Load work item types (falls back to the built-in types if the table is missing or empty)
    const { data: typesData, error: typesError } = await supabase
      .from('work_item_types')
      .select('*')
      .order('created_at', { ascending: true });

    if (typesError) {
      console.error('Error loading work item types:', typesError);
    }

    // Convert boards data
    const boards = (boardsData || []).map(b => ({
      id: b.id,
      name: b.name,
      createdAt: typeof b.created_at === 'number' ? b.created_at : new Date(b.created_at).getTime(),
    }));

    // Convert board notes data
    const boardNotes = (boardNotesData || []).map(n => ({
      id: n.id,
      boardId: n.board_id,
      title: n.title,
      content: n.content || undefined,
      x: n.x,
      y: n.y,
      color: n.color || undefined,
      createdAt: typeof n.created_at === 'number' ? n.created_at : new Date(n.created_at).getTime(),
    }));

    // Convert announcements data
    const announcements = (announcementsData || []).map(a => ({
      id: a.id,
      title: a.title,
      description: a.description || undefined,
      createdAt: typeof a.created_at === 'number' ? a.created_at : new Date(a.created_at).getTime(),
    }));

    // Convert work item types data
    const workItemTypes = (typesData || []).map(t => ({
      name: t.name,
      icon: t.icon,
      color: t.color,
      createdAt: t.created_at,
    }));

    // Find active board
    const activeBoard = boards.length > 0 ? boards[0].id : null;

    return {
      taskGroups: taskGroups || [],
      workItems: workItemsWithComments,
      people: people.length > 0 ? people : defaultPeople,
      sprints: sprints.length > 0 ? sprints : defaultSprints,
      activeSprint: activeSprint || 'sprint-1',
      boards,
      boardNotes,
      activeBoard,
      announcements,
      workItemTypes: workItemTypes.length > 0 ? workItemTypes : DEFAULT_WORK_ITEM_TYPES,
    };
  } catch (error) {
    console.error('Error loading data from Supabase:', error);
    return {};
  }
};

// Initialize database with default data if empty
const initializeDatabase = async () => {
  try {
    if (!supabase || !import.meta.env.VITE_SUPABASE_URL) {
      return;
    }

    // Check if people table is empty
    const { data: peopleData } = await supabase.from('people').select('id').limit(1);
    if (!peopleData || peopleData.length === 0) {
      // Insert default people
      const peopleToInsert = defaultPeople.map(p => ({
        id: p.id,
        name: p.name,
        handle: p.handle || null,
      }));
      await supabase.from('people').insert(peopleToInsert);
    }

    // Check if sprints table is empty
    const { data: sprintsData } = await supabase.from('sprints').select('id').limit(1);
    if (!sprintsData || sprintsData.length === 0) {
      // Insert default sprint
      const sprintToInsert = defaultSprints.map(s => ({
        id: s.id,
        name: s.name,
        is_active: s.isActive,
        start_date: s.startDate,
        end_date: s.endDate,
      }));
      await supabase.from('sprints').insert(sprintToInsert);
    }
  } catch (error) {
    console.error('Error initializing database:', error);
  }
};

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>({
    taskGroups: [],
    workItems: [],
    people: [],
    sprints: [],
    activeSprint: null,
    boards: [],
    boardNotes: [],
    activeBoard: null,
    announcements: [],
    workItemTypes: DEFAULT_WORK_ITEM_TYPES,
      isAuthenticated: false,
  });
  const [isLoading, setIsLoading] = useState(false);
  const [emailNote, setEmailNote] = useState('')
  const [migrationNote, setMigrationNote] = useState('')
  const stateRef = useRef(state)
  stateRef.current = state
  const missingMigration = () => setMigrationNote('Apply the database migration to save emails, ping preferences and groups. New fields are kept for this visit only.')
  const isMissingColumn = (error: { code?: string }) => ['PGRST204', '42703'].includes(error?.code || '')

  const notifyAssignment = async (item: WorkItem, previous?: WorkItem) => {
    if (!shouldPingAssignment(item, previous)) return
    const person = stateRef.current.people.find(p => p.id === item.assigneeId)
    if (!person?.email) return
    try {
      const response = await fetch('/api/assign-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ taskId: item.id, eventId: crypto.randomUUID(), to: person.email, title: item.title,
          board: item.tags.includes('Daily') ? 'Daily' : `Sprint Board: ${stateRef.current.sprints.find(s => s.id === item.sprintId)?.name || 'No sprint'}`,
          priority: item.priority, description: item.description || '', appUrl: window.location.origin }),
      })
      const result = await response.json()
      if (result.status === 'not_configured') setEmailNote('Email not set up')
      else if (!response.ok) setEmailNote(response.status === 401 ? 'Log in again to send assignment email' : 'Assignment saved. Email could not be sent')
      else setEmailNote('')
    } catch { setEmailNote('Assignment saved. Email could not be sent') }
  }


  // Wait for the server password check before loading or seeding the board.
  useEffect(() => {
    if (!state.isAuthenticated) return;
    let cancelled = false;
    const loadData = async () => {
      setIsLoading(true);
      await initializeDatabase();
      const data = await loadDataFromSupabase();
      if (cancelled) return;
      stateRef.current = {
        ...stateRef.current,
        taskGroups: data.taskGroups || [],
        workItems: data.workItems || [],
        people: data.people || defaultPeople,
        sprints: data.sprints || defaultSprints,
        activeSprint: data.activeSprint || 'sprint-1',
        boards: data.boards || [],
        boardNotes: data.boardNotes || [],
        activeBoard: data.activeBoard || null,
        announcements: data.announcements || [],
        workItemTypes: data.workItemTypes || DEFAULT_WORK_ITEM_TYPES,
      };
      setState(stateRef.current);
      setIsLoading(false);
      void rollOverEndedSprint();
    };
    loadData();
    return () => { cancelled = true; };
  }, [state.isAuthenticated]);

  // Check again while the board stays open, so a sprint that ends overnight still rolls over
  useEffect(() => {
    if (!state.isAuthenticated) return;
    const check = () => { if (document.visibilityState === 'visible') void rollOverEndedSprint(); };
    const timer = window.setInterval(check, 30 * 60 * 1000);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [state.isAuthenticated]);

  const saveWorkItemToSupabase = async (item: WorkItem) => {
    if (!supabase || !import.meta.env.VITE_SUPABASE_URL) return
    const base = { id: item.id, title: item.title, type: item.type, state: item.state,
      assignee_id: item.assigneeId || null, priority: item.priority, tags: item.tags,
      parent_id: item.parentId || null, sprint_id: item.sprintId || null,
      description: item.description || null, created_at: item.createdAt, order: item.order ?? null }
    let { error } = await supabase.from('work_items').upsert({ ...base, ping_on_assign: !!item.pingOnAssign, group_id: item.groupId || null })
    if (isMissingColumn(error)) {
      missingMigration()
      const fallback = await supabase.from('work_items').upsert(base)
      error = fallback.error
    }
    if (error) console.error('Error saving work item:', error)
  }

  const savePersonToSupabase = async (person: Person) => {
    if (!supabase || !import.meta.env.VITE_SUPABASE_URL) return
    const base = { id: person.id, name: person.name, handle: person.handle || null }
    let { error } = await supabase.from('people').upsert({ ...base, email: person.email || null })
    if (isMissingColumn(error)) {
      missingMigration()
      const fallback = await supabase.from('people').upsert(base)
      error = fallback.error
    }
    if (error) console.error('Error saving person:', error)
  }

  // Save sprint to Supabase
  const saveSprintToSupabase = async (sprint: Sprint) => {
    if (!supabase || !import.meta.env.VITE_SUPABASE_URL) return;
    
    try {
      const { error } = await supabase
        .from('sprints')
        .upsert({
          id: sprint.id,
          name: sprint.name,
          is_active: sprint.isActive,
          start_date: sprint.startDate,
          end_date: sprint.endDate,
        });
      if (error) throw error;
    } catch (error) {
      console.error('Error saving sprint:', error);
    }
  };

  // When a sprint ends, switch to the one running now (creating it if needed) and carry the unfinished tasks into it
  const rollOverEndedSprint = async () => {
    const current = stateRef.current;
    const plan = planSprintRollover(current.sprints, current.workItems, Date.now(), current.activeSprint);
    if (!plan) return;
    const target = plan.sprint;
    const moved = new Set(plan.movedItemIds);
    const sprints = [...(plan.isNew ? [...current.sprints, target] : current.sprints)]
      .map(s => ({ ...s, isActive: s.id === target.id }));
    const changedSprints = sprints.filter(s => s.isActive !== current.sprints.find(c => c.id === s.id)?.isActive);
    const movedItems = current.workItems.filter(item => moved.has(item.id)).map(item => ({ ...item, sprintId: target.id }));
    stateRef.current = {
      ...current,
      sprints,
      workItems: current.workItems.map(item => moved.has(item.id) ? { ...item, sprintId: target.id } : item),
      activeSprint: target.id,
    };
    setState(stateRef.current);
    if (plan.isNew || movedItems.length) {
      toast.success(plan.isNew ? `${target.name} started` : `Switched to ${target.name}`, {
        description: movedItems.length ? `Moved ${movedItems.length} unfinished task${movedItems.length === 1 ? '' : 's'} from the last sprint.` : undefined,
      });
    }
    await Promise.all(changedSprints.map(saveSprintToSupabase));
    await Promise.all(movedItems.map(saveWorkItemToSupabase));
  };

  // Save comment to Supabase
  const saveCommentToSupabase = async (comment: Comment, workItemId: string) => {
    if (!supabase || !import.meta.env.VITE_SUPABASE_URL) return;
    
    try {
      const { error } = await supabase
        .from('comments')
        .insert({
          id: comment.id,
          work_item_id: workItemId,
          text: comment.text,
          author_id: comment.authorId || null,
          created_at: comment.createdAt,
        });
      if (error) throw error;
    } catch (error) {
      console.error('Error saving comment:', error);
    }
  };

  const addWorkItem = async (item: Omit<WorkItem, 'id' | 'createdAt' | 'comments'>) => {
    const newItem: WorkItem = {
      ...item,
      id: `wi-${Date.now()}`,
      createdAt: Date.now(),
      comments: [],
    };
    
    // Update state immediately (optimistic update)
    setState(prev => ({ ...prev, workItems: [...prev.workItems, newItem] }));
    
    void notifyAssignment(newItem)

    // Save to Supabase in background (won't block if Supabase not configured)
    try {
      await saveWorkItemToSupabase(newItem);
    } catch (error) {
      console.error('Failed to save to Supabase, but item added locally:', error);
      // Item is already in state, so it will still show up
    }
  };

  const updateWorkItem = async (id: string, updates: Partial<WorkItem>) => {
    const previous = stateRef.current.workItems.find(item => item.id === id)
    if (!previous) return
    const updated = { ...previous, ...updates }
    stateRef.current = { ...stateRef.current, workItems: stateRef.current.workItems.map(item => item.id === id ? updated : item) }
    setState(stateRef.current)
    void notifyAssignment(updated, previous)
    await saveWorkItemToSupabase(updated)
  }

  const createTaskGroup = async (name: string, itemIds: string[]) => {
    if (!name.trim() || itemIds.length === 0) return
    const group = { id: crypto.randomUUID(), name: name.trim() }
    if (supabase && import.meta.env.VITE_SUPABASE_URL) {
      const { error } = await supabase.from('task_groups').insert(group)
      if (error) missingMigration()
    }
    itemIds.forEach(id => { void updateWorkItem(id, { groupId: group.id }) })
    setState(prev => ({ ...prev, taskGroups: [...prev.taskGroups, group] }))
  }

  const moveTasksToGroup = (itemIds: string[], groupId: string | undefined) => {
    itemIds.forEach(id => { void updateWorkItem(id, { groupId }) })
  }

  const renameTaskGroup = async (id: string, name: string) => {
    if (!name.trim()) return
    setState(prev => ({ ...prev, taskGroups: prev.taskGroups.map(g => g.id === id ? { ...g, name: name.trim() } : g) }))
    if (supabase && import.meta.env.VITE_SUPABASE_URL) {
      const { error } = await supabase.from('task_groups').update({ name: name.trim() }).eq('id', id)
      if (error) missingMigration()
    }
  }

  const ungroupTasks = async (id: string) => {
    stateRef.current.workItems.filter(item => item.groupId === id).forEach(item => { void updateWorkItem(item.id, { groupId: undefined }) })
    setState(prev => ({ ...prev, taskGroups: prev.taskGroups.filter(group => group.id !== id) }))
    if (supabase && import.meta.env.VITE_SUPABASE_URL) await supabase.from('task_groups').delete().eq('id', id)
  }

  const reorderWorkItems = async (itemIds: string[]) => {
    setState(prev => {
      // Only reorder top-level items (no parent)
      const topLevelIds = itemIds.filter(id => {
        const item = prev.workItems.find(i => i.id === id);
        return item && !item.parentId;
      });

      const updatedItems = prev.workItems.map(item => {
        const newIndex = topLevelIds.indexOf(item.id);
        if (newIndex !== -1 && !item.parentId) {
          return { ...item, order: newIndex };
        }
        return item;
      });
      
      // Save all reordered items to Supabase
      topLevelIds.forEach((id, index) => {
        const item = updatedItems.find(i => i.id === id);
        if (item) {
          saveWorkItemToSupabase(item);
        }
      });
      
      return { ...prev, workItems: updatedItems };
    });
  };

  const deleteWorkItem = async (id: string) => {
    setState(prev => ({
      ...prev,
      workItems: prev.workItems.filter(item => item.id !== id && item.parentId !== id),
    }));
    
    if (supabase && import.meta.env.VITE_SUPABASE_URL) {
      try {
        // Delete comments first (cascade should handle this, but being explicit)
        await supabase.from('comments').delete().eq('work_item_id', id);
        // Delete work item (cascade will delete children)
        await supabase.from('work_items').delete().eq('id', id);
      } catch (error) {
        console.error('Error deleting work item:', error);
      }
    }
  };

  const copyWorkItem = async (id: string) => {
    const originalItem = state.workItems.find(item => item.id === id);
    if (!originalItem) return;

    const copiedItem: WorkItem = {
      ...originalItem,
      id: `wi-${Date.now()}`,
      title: `${originalItem.title} (Copy)`,
      createdAt: Date.now(),
      comments: [],
      parentId: undefined, // Don't copy parent relationship
    };

    setState(prev => ({ ...prev, workItems: [...prev.workItems, copiedItem] }));
    void notifyAssignment(copiedItem)
    await saveWorkItemToSupabase(copiedItem);
  };

  const addPerson = async (person: Omit<Person, 'id'>) => {
    if (person.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(person.email)) { toast.error('Enter a valid email address'); return }
    const newPerson: Person = {
      ...person,
      id: `person-${Date.now()}`,
    };
    setState(prev => ({ ...prev, people: [...prev.people, newPerson] }));
    await savePersonToSupabase(newPerson);
  };

  const updatePerson = async (id: string, updates: Partial<Person>) => {
    if (updates.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(updates.email)) { toast.error('Enter a valid email address'); return }
    setState(prev => {
      const updatedPeople = prev.people.map(p => (p.id === id ? { ...p, ...updates } : p));
      const updatedPerson = updatedPeople.find(p => p.id === id);
      if (updatedPerson) {
        savePersonToSupabase(updatedPerson);
      }
      return { ...prev, people: updatedPeople };
    });
  };

  const deletePerson = async (id: string) => {
    setState(prev => ({
      ...prev,
      people: prev.people.filter(p => p.id !== id),
      workItems: prev.workItems.map(item =>
        item.assigneeId === id ? { ...item, assigneeId: undefined } : item
      ),
    }));
    
    if (supabase && import.meta.env.VITE_SUPABASE_URL) {
      try {
        // Update work items to remove assignee
        await supabase.from('work_items').update({ assignee_id: null }).eq('assignee_id', id);
        // Delete person
        await supabase.from('people').delete().eq('id', id);
      } catch (error) {
        console.error('Error deleting person:', error);
      }
    }
  };

  const addSprint = async (name: string, startDate?: number) => {
    const { startDate: sprintStartDate, endDate } = getSprintDates(startDate);
    const newSprint: Sprint = {
      id: `sprint-${Date.now()}`,
      name,
      isActive: true,
      startDate: sprintStartDate,
      endDate,
    };
    setState(prev => {
      // Deactivate all other sprints
      const updatedSprints = prev.sprints.map(s => ({ ...s, isActive: false }));
      // Save all sprints to update is_active flags
      updatedSprints.forEach(sprint => saveSprintToSupabase(sprint));
      return {
        ...prev,
        sprints: [...updatedSprints, newSprint],
        activeSprint: newSprint.id,
      };
    });
    await saveSprintToSupabase(newSprint);
  };

  const updateSprint = async (id: string, updates: Partial<Sprint>) => {
    setState(prev => {
      const updatedSprints = prev.sprints.map(sprint =>
        sprint.id === id ? { ...sprint, ...updates } : sprint
      );
      const updatedSprint = updatedSprints.find(s => s.id === id);
      if (updatedSprint) {
        saveSprintToSupabase(updatedSprint);
      }
      return { ...prev, sprints: updatedSprints };
    });
  };

  const deleteSprint = async (id: string) => {
    setState(prev => {
      const newSprints = prev.sprints.filter(s => s.id !== id);
      // If deleted sprint was active, set first sprint as active or null
      let newActiveSprint = prev.activeSprint;
      if (prev.activeSprint === id) {
        newActiveSprint = newSprints.length > 0 ? newSprints[0].id : null;
      }
      // Remove sprintId from work items
      const updatedWorkItems = prev.workItems.map(item =>
        item.sprintId === id ? { ...item, sprintId: undefined } : item
      );
      return {
        ...prev,
        sprints: newSprints,
        activeSprint: newActiveSprint,
        workItems: updatedWorkItems,
      };
    });

    if (supabase && import.meta.env.VITE_SUPABASE_URL) {
      try {
        // Update work items to remove sprint
        await supabase.from('work_items').update({ sprint_id: null }).eq('sprint_id', id);
        // Delete sprint
        await supabase.from('sprints').delete().eq('id', id);
      } catch (error) {
        console.error('Error deleting sprint:', error);
      }
    }
  };

  const addComment = async (workItemId: string, text: string, authorId?: string) => {
    const newComment: Comment = {
      id: `comment-${Date.now()}`,
      text,
      createdAt: Date.now(),
      authorId,
    };
    setState(prev => ({
      ...prev,
      workItems: prev.workItems.map(item => {
        if (item.id === workItemId) {
          return {
            ...item,
            comments: [...(item.comments || []), newComment],
          };
        }
        return item;
      }),
    }));
    await saveCommentToSupabase(newComment, workItemId);
  };

  const setActiveSprint = async (id: string | null) => {
    setState(prev => {
      const updatedSprints = prev.sprints.map(s => ({ ...s, isActive: s.id === id }));
      // Save all sprints to update is_active flags
      updatedSprints.forEach(sprint => saveSprintToSupabase(sprint));
      return {
        ...prev,
        activeSprint: id,
        sprints: updatedSprints,
      };
    });
  };

  // Get next sprint (chronologically by start date)
  const getNextSprint = (): Sprint | null => {
    if (!state.activeSprint) {
      return null;
    }
    const currentSprint = state.sprints.find(s => s.id === state.activeSprint);
    if (!currentSprint) {
      return null;
    }
    const sortedSprints = [...state.sprints].sort((a, b) => a.startDate - b.startDate);
    const currentIndex = sortedSprints.findIndex(s => s.id === state.activeSprint);
    if (currentIndex >= 0 && currentIndex < sortedSprints.length - 1) {
      return sortedSprints[currentIndex + 1];
    }
    return null;
  };

  // Get previous sprint (chronologically by start date)
  const getPreviousSprint = (): Sprint | null => {
    if (!state.activeSprint) {
      return null;
    }
    const currentSprint = state.sprints.find(s => s.id === state.activeSprint);
    if (!currentSprint) {
      return null;
    }
    const sortedSprints = [...state.sprints].sort((a, b) => a.startDate - b.startDate);
    const currentIndex = sortedSprints.findIndex(s => s.id === state.activeSprint);
    if (currentIndex > 0) {
      return sortedSprints[currentIndex - 1];
    }
    return null;
  };

  // Navigate to next sprint
  const navigateToNextSprint = () => {
    const nextSprint = getNextSprint();
    if (nextSprint) {
      setActiveSprint(nextSprint.id);
    }
  };

  // Navigate to previous sprint
  const navigateToPreviousSprint = () => {
    const previousSprint = getPreviousSprint();
    if (previousSprint) {
      setActiveSprint(previousSprint.id);
    }
  };

  const authenticate = async (password: string): Promise<boolean> => {
    const response = await fetch('/api/board-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
      cache: 'no-store',
    });
    if (response.status === 401) return false;
    if (!response.ok) {
      throw new Error('The board is temporarily unavailable. Please try again later.');
    }
    const result: unknown = await response.json();
    if (!result || typeof result !== 'object' || !('ok' in result) || result.ok !== true) {
      throw new Error('The board is temporarily unavailable. Please try again later.');
    }
    setIsLoading(true);
    setState(prev => ({ ...prev, isAuthenticated: true }));
    return true;
  };

  const logout = () => {
    void fetch('/api/board-login', { method: 'DELETE' })
    setState(prev => ({ ...prev, isAuthenticated: false }));
  };

  const getChildItems = (parentId: string): WorkItem[] => {
    return state.workItems.filter(item => item.parentId === parentId);
  };

  const getPersonById = (id: string): Person | undefined => {
    return state.people.find(p => p.id === id);
  };

  // Save board to Supabase
  const saveBoardToSupabase = async (board: Board) => {
    if (!supabase || !import.meta.env.VITE_SUPABASE_URL) return;
    try {
      const { error } = await supabase
        .from('boards')
        .upsert({
          id: board.id,
          name: board.name,
          created_at: board.createdAt,
        });
      if (error) throw error;
    } catch (error) {
      console.error('Error saving board:', error);
    }
  };

  // Save board note to Supabase
  const saveBoardNoteToSupabase = async (note: BoardNote) => {
    if (!supabase || !import.meta.env.VITE_SUPABASE_URL) return;
    try {
      const { error } = await supabase
        .from('board_notes')
        .upsert({
          id: note.id,
          board_id: note.boardId,
          title: note.title,
          content: note.content || null,
          x: note.x,
          y: note.y,
          color: note.color || null,
          created_at: note.createdAt,
        });
      if (error) throw error;
    } catch (error) {
      console.error('Error saving board note:', error);
    }
  };

  // Save announcement to Supabase
  const saveAnnouncementToSupabase = async (announcement: Announcement) => {
    if (!supabase || !import.meta.env.VITE_SUPABASE_URL) return;
    try {
      const { error } = await supabase
        .from('announcements')
        .upsert({
          id: announcement.id,
          title: announcement.title,
          description: announcement.description || null,
          created_at: announcement.createdAt,
        });
      if (error) throw error;
    } catch (error) {
      console.error('Error saving announcement:', error);
    }
  };

  // Board management functions
  const addBoard = async (name: string) => {
    const newBoard: Board = {
      id: `board-${Date.now()}`,
      name,
      createdAt: Date.now(),
    };
    setState(prev => {
      const newBoards = [...prev.boards, newBoard];
      // Set as active if it's the first board or no active board
      const newActiveBoard = prev.boards.length === 0 || !prev.activeBoard ? newBoard.id : prev.activeBoard;
      return {
        ...prev,
        boards: newBoards,
        activeBoard: newActiveBoard,
      };
    });
    await saveBoardToSupabase(newBoard);
  };

  const deleteBoard = async (id: string) => {
    setState(prev => {
      const newBoards = prev.boards.filter(b => b.id !== id);
      const newNotes = prev.boardNotes.filter(n => n.boardId !== id);
      // If deleted board was active, set first board as active or null
      let newActiveBoard = prev.activeBoard;
      if (prev.activeBoard === id) {
        newActiveBoard = newBoards.length > 0 ? newBoards[0].id : null;
      }
      return {
        ...prev,
        boards: newBoards,
        boardNotes: newNotes,
        activeBoard: newActiveBoard,
      };
    });

    if (supabase && import.meta.env.VITE_SUPABASE_URL) {
      try {
        // Delete board notes first (cascade should handle this, but being explicit)
        await supabase.from('board_notes').delete().eq('board_id', id);
        // Delete board
        await supabase.from('boards').delete().eq('id', id);
      } catch (error) {
        console.error('Error deleting board:', error);
      }
    }
  };

  const setActiveBoard = (id: string | null) => {
    setState(prev => ({ ...prev, activeBoard: id }));
  };

  const addBoardNote = async (boardId: string, title: string, content?: string, color?: string) => {
    const newNote: BoardNote = {
      id: `note-${Date.now()}`,
      boardId,
      title,
      content,
      x: Math.random() * 400 + 50, // Random position
      y: Math.random() * 300 + 50,
      color: color || '#fef3c7', // Default yellow sticky note color
      createdAt: Date.now(),
    };
    setState(prev => ({
      ...prev,
      boardNotes: [...prev.boardNotes, newNote],
    }));
    await saveBoardNoteToSupabase(newNote);
  };

  const updateBoardNote = async (id: string, updates: Partial<BoardNote>) => {
    setState(prev => {
      const updatedNotes = prev.boardNotes.map(note =>
        note.id === id ? { ...note, ...updates } : note
      );
      const updatedNote = updatedNotes.find(n => n.id === id);
      if (updatedNote) {
        saveBoardNoteToSupabase(updatedNote);
      }
      return {
        ...prev,
        boardNotes: updatedNotes,
      };
    });
  };

  const deleteBoardNote = async (id: string) => {
    setState(prev => ({
      ...prev,
      boardNotes: prev.boardNotes.filter(note => note.id !== id),
    }));

    if (supabase && import.meta.env.VITE_SUPABASE_URL) {
      try {
        await supabase.from('board_notes').delete().eq('id', id);
      } catch (error) {
        console.error('Error deleting board note:', error);
      }
    }
  };

  // Announcement management functions
  const addAnnouncement = async (title: string, description: string) => {
    const newAnnouncement: Announcement = {
      id: `announcement-${Date.now()}`,
      title,
      description,
      createdAt: Date.now(),
    };
    setState(prev => ({
      ...prev,
      announcements: [...prev.announcements, newAnnouncement],
    }));
    await saveAnnouncementToSupabase(newAnnouncement);
  };

  const updateAnnouncement = async (id: string, updates: Partial<Announcement>) => {
    setState(prev => {
      const updatedAnnouncements = prev.announcements.map(announcement =>
        announcement.id === id ? { ...announcement, ...updates } : announcement
      );
      const updatedAnnouncement = updatedAnnouncements.find(a => a.id === id);
      if (updatedAnnouncement) {
        saveAnnouncementToSupabase(updatedAnnouncement);
      }
      return {
        ...prev,
        announcements: updatedAnnouncements,
      };
    });
  };

  const deleteAnnouncement = async (id: string) => {
    setState(prev => ({
      ...prev,
      announcements: prev.announcements.filter(announcement => announcement.id !== id),
    }));

    if (supabase && import.meta.env.VITE_SUPABASE_URL) {
      try {
        await supabase.from('announcements').delete().eq('id', id);
      } catch (error) {
        console.error('Error deleting announcement:', error);
      }
    }
  };

  const saveWorkItemTypeToSupabase = async (type: WorkItemTypeDefinition): Promise<boolean> => {
    if (!supabase || !import.meta.env.VITE_SUPABASE_URL) return true;

    const { error } = await supabase
      .from('work_item_types')
      .upsert({
        name: type.name,
        icon: type.icon,
        color: type.color,
        created_at: type.createdAt,
      });

    if (error) {
      console.error('Error saving work item type:', error);
      return false;
    }
    return true;
  };

  const addWorkItemType = async (type: Omit<WorkItemTypeDefinition, 'createdAt'>) => {
    const name = type.name.trim();
    const exists = state.workItemTypes.some(t => t.name.toLowerCase() === name.toLowerCase());
    if (!name || exists) return false;

    const newType: WorkItemTypeDefinition = { ...type, name, createdAt: Date.now() };
    if (!(await saveWorkItemTypeToSupabase(newType))) return false;

    setState(prev => ({ ...prev, workItemTypes: [...prev.workItemTypes, newType] }));
    return true;
  };

  const updateWorkItemType = (name: string, updates: Partial<Pick<WorkItemTypeDefinition, 'icon' | 'color'>>) => {
    setState(prev => {
      const updatedTypes = prev.workItemTypes.map(t => (t.name === name ? { ...t, ...updates } : t));
      const updatedType = updatedTypes.find(t => t.name === name);
      if (updatedType) {
        saveWorkItemTypeToSupabase(updatedType);
      }
      return { ...prev, workItemTypes: updatedTypes };
    });
  };

  // Types still used by a work item are kept so no task ends up without a type
  const deleteWorkItemType = async (name: string) => {
    if (name === FALLBACK_TYPE || state.workItems.some(item => item.type === name)) return false;

    if (supabase && import.meta.env.VITE_SUPABASE_URL) {
      const { error } = await supabase.from('work_item_types').delete().eq('name', name);
      if (error) {
        console.error('Error deleting work item type:', error);
        return false;
      }
    }

    setState(prev => ({ ...prev, workItemTypes: prev.workItemTypes.filter(t => t.name !== name) }));
    return true;
  };

  // ─── AI Feature Layer ────────────────────────────────────────────────

  const aiEnabled = isAIConfigured();

  const VALID_TYPES: WorkItemType[] = state.workItemTypes.map(t => t.name);
  const VALID_STATES: WorkItemState[] = ['New', 'Active', 'Done'];
  const VALID_PRIORITIES: Priority[] = ['Critical', 'High', 'Medium', 'Low'];

  const buildTaskCreatorSystemPrompt = (): string => {
    const peopleList = state.people.map(p => `id="${p.id}" name="${p.name}"`).join('; ');
    const sprintList = state.sprints.map(s => `id="${s.id}" name="${s.name}"${s.isActive ? ' (active)' : ''}`).join('; ');
    return `You are a structured task generator for the Cheapzdo Task Board.

SCHEMA:
- title: string (concise, actionable)
- description: string (optional detail)
- type: one of ${JSON.stringify(VALID_TYPES)}
- state: one of ${JSON.stringify(VALID_STATES)} — default "New"
- priority: one of ${JSON.stringify(VALID_PRIORITIES)} — map P0/P1=Critical, P2=High, P3=Medium, P4=Low
- assignee_id: a valid person id or null. People: ${peopleList}
- tags: string[] — use relevant short tags. If the task is a daily routine use ["Daily"]. If it is a blocker use ["Blocker"].
- sprint_id: a valid sprint id or null. Sprints: ${sprintList}
- parent_id: null (only set if user explicitly references a parent task)

RULES:
- Return ONLY a single JSON object, no markdown, no explanation.
- Choose the most appropriate type from the list.
- Infer priority from urgency cues in the user text.
- If a person name is mentioned, match to the closest person id.
- If no person is mentioned, set assignee_id to null.
- If no sprint is mentioned, set sprint_id to the active sprint id if one exists, else null.`;
  };

  const buildInsightsSystemPrompt = (): string => {
    return `You are an executive analytics assistant for the Cheapzdo Task Board.

SCORING MODEL (for context):
- Completion Rate (50 pts): done / total assigned
- Priority Impact (30 pts): avg priority weight of done items (Critical=1, High=0.75, Medium=0.5, Low=0.25)
- Momentum (20 pts): active / (active + new) ratio

You will receive a JSON snapshot of all tasks, people, and sprints.

Return ONLY a JSON object with this exact shape:
{
  "summary": "<2-3 sentence executive summary>",
  "risks": ["<risk 1>", ...],
  "blockers": ["<blocker description>", ...],
  "workload_imbalance": [{ "person_id": "<id>", "reason": "<why>" }, ...],
  "momentum_analysis": "<paragraph>",
  "priority_distribution_comment": "<paragraph>",
  "recommendations": ["<recommendation 1>", ...]
}

No markdown. No commentary outside the JSON. Keep it concise and actionable.`;
  };

  const validateAITask = (raw: any): AIGeneratedTask => {
    const type = VALID_TYPES.includes(raw.type) ? raw.type : FALLBACK_TYPE;
    const stateVal = VALID_STATES.includes(raw.state) ? raw.state : 'New';
    const priority = VALID_PRIORITIES.includes(raw.priority) ? raw.priority : 'Medium';

    let assigneeId: string | undefined;
    if (raw.assignee_id && state.people.some(p => p.id === raw.assignee_id)) {
      assigneeId = raw.assignee_id;
    }

    let sprintId: string | undefined;
    if (raw.sprint_id && state.sprints.some(s => s.id === raw.sprint_id)) {
      sprintId = raw.sprint_id;
    }

    return {
      title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : 'Untitled Task',
      description: typeof raw.description === 'string' ? raw.description : undefined,
      type,
      state: stateVal,
      priority,
      assigneeId,
      tags: Array.isArray(raw.tags) ? raw.tags.filter((t: any) => typeof t === 'string') : [],
      sprintId,
      parentId: typeof raw.parent_id === 'string' ? raw.parent_id : undefined,
    };
  };

  const validateAIInsights = (raw: any): AIInsights => {
    return {
      summary: typeof raw.summary === 'string' ? raw.summary : 'No summary available.',
      risks: Array.isArray(raw.risks) ? raw.risks.filter((r: any) => typeof r === 'string') : [],
      blockers: Array.isArray(raw.blockers) ? raw.blockers.filter((b: any) => typeof b === 'string') : [],
      workloadImbalance: Array.isArray(raw.workload_imbalance)
        ? raw.workload_imbalance
            .filter((w: any) => w && typeof w.person_id === 'string')
            .map((w: any) => ({ personId: w.person_id, reason: typeof w.reason === 'string' ? w.reason : '' }))
        : [],
      momentumAnalysis: typeof raw.momentum_analysis === 'string' ? raw.momentum_analysis : '',
      priorityDistributionComment: typeof raw.priority_distribution_comment === 'string' ? raw.priority_distribution_comment : '',
      recommendations: Array.isArray(raw.recommendations) ? raw.recommendations.filter((r: any) => typeof r === 'string') : [],
    };
  };

  const generateAITask = async (inputText: string): Promise<AIGeneratedTask> => {
    const raw = await queryAI<any>({
      prompt: inputText,
      systemPrompt: buildTaskCreatorSystemPrompt(),
      temperature: 0.2,
    });
    return validateAITask(raw);
  };

  const generateAIInsights = async (options?: { sprintId: string | null }): Promise<AIInsights> => {
    const sprintId = options?.sprintId ?? null;

    const filteredItems = sprintId
      ? state.workItems.filter(w => w.sprintId === sprintId)
      : state.workItems;

    const compactItems = filteredItems.map(w => ({
      id: w.id,
      title: w.title,
      state: w.state,
      priority: w.priority,
      assignee_id: w.assigneeId || null,
      sprint_id: w.sprintId || null,
      tags: w.tags,
    }));
    const compactPeople = state.people.map(p => ({ id: p.id, name: p.name }));
    const compactSprints = state.sprints.map(s => ({ id: s.id, name: s.name, is_active: s.isActive }));

    const scopeNote = sprintId
      ? `Scope: Analyze ONLY the sprint "${state.sprints.find(s => s.id === sprintId)?.name ?? sprintId}". Tasks below are already filtered to this sprint.`
      : 'Scope: Analyze the ENTIRE board across all sprints.';

    const snapshot = JSON.stringify({ tasks: compactItems, people: compactPeople, sprints: compactSprints });

    const raw = await queryAI<any>({
      prompt: `${scopeNote}\n\nHere is the board snapshot:\n${snapshot}`,
      systemPrompt: buildInsightsSystemPrompt(),
      temperature: 0.4,
    });
    return validateAIInsights(raw);
  };

  return (
    <AppContext.Provider
      value={{
        ...state,
        createTaskGroup, moveTasksToGroup, renameTaskGroup, ungroupTasks, emailNote, migrationNote,
        addWorkItem,
        updateWorkItem,
        reorderWorkItems,
        deleteWorkItem,
        copyWorkItem,
        addComment,
        addPerson,
        updatePerson,
        deletePerson,
        addSprint,
        updateSprint,
        deleteSprint,
        setActiveSprint,
        getNextSprint,
        getPreviousSprint,
        navigateToNextSprint,
        navigateToPreviousSprint,
        authenticate,
        logout,
        getChildItems,
        getPersonById,
        addBoard,
        deleteBoard,
        setActiveBoard,
        addBoardNote,
        updateBoardNote,
        deleteBoardNote,
        addAnnouncement,
        updateAnnouncement,
        deleteAnnouncement,
        addWorkItemType,
        updateWorkItemType,
        deleteWorkItemType,
        isLoading,
        isAIEnabled: aiEnabled,
        generateAITask,
        generateAIInsights,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within AppProvider');
  }
  return context;
}
