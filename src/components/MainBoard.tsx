import { useState } from 'react';
import { useApp } from '@/context/AppContext';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { WorkItemList } from './WorkItemList';
import { Dashboard } from './Dashboard';
import { Header } from './Header';
import { SprintNavigation } from './SprintNavigation';
import { Announcements } from './Announcements';
import { DailyContent } from './Daily';
import { LayoutDashboard, Zap, Megaphone, CalendarDays } from 'lucide-react';

type TabValue = 'dashboard' | 'sprint' | 'announcements' | 'daily';

/**
 * MainBoard Component
 * 
 * Main application board with tabbed interface containing:
 * - Announcements: Team announcements and updates
 * - Dashboard: Analytics and team overview (+ AI Insights)
 * - Sprint Board: Sprint-based task management (+ AI Task Creator)
 * - Daily: Daily task management (+ AI Task Creator)
 * 
 * Task Separation:
 * - Sprint tasks: Have sprintId and do NOT have "Daily" tag
 * - Daily tasks: Have "Daily" tag (regardless of sprintId)
 */
export function MainBoard() {
  const { workItems, activeSprint, emailNote, migrationNote } = useApp();
  const [activeTab, setActiveTab] = useState<TabValue>('dashboard');

  // Filter Sprint tasks: items in active sprint, excluding Daily items
  const sprintTasks = activeSprint 
    ? workItems.filter(item => item.sprintId === activeSprint && !item.tags.includes('Daily'))
    : [];


  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header />
      {(emailNote || migrationNote) && <p role="status" className="px-3 sm:px-4 py-2 text-xs text-muted-foreground">{[emailNote, migrationNote].filter(Boolean).join('. ')}</p>}
      
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as TabValue)} className="flex-1 flex flex-col">
        <div className="border-b border-border bg-card overflow-x-auto">
          <TabsList className="h-12 bg-transparent rounded-none border-0 px-2 sm:px-4 w-max min-w-full justify-start">
            <TabsTrigger
              value="announcements"
              aria-label="Announcements"
              className="group data-[state=active]:bg-secondary data-[state=active]:text-foreground gap-2 px-2.5 sm:px-3"
            >
              <Megaphone className="w-4 h-4" />
              <span className="hidden sm:inline group-data-[state=active]:inline">Announcements</span>
            </TabsTrigger>
            <TabsTrigger
              value="dashboard"
              aria-label="Dashboard"
              className="group data-[state=active]:bg-secondary data-[state=active]:text-foreground gap-2 px-2.5 sm:px-3"
            >
              <LayoutDashboard className="w-4 h-4" />
              <span className="hidden sm:inline group-data-[state=active]:inline">Dashboard</span>
            </TabsTrigger>
            <TabsTrigger
              value="sprint"
              aria-label="Sprint Board"
              className="group data-[state=active]:bg-secondary data-[state=active]:text-foreground gap-2 px-2.5 sm:px-3"
            >
              <Zap className="w-4 h-4" />
              <span className="hidden sm:inline group-data-[state=active]:inline">Sprint Board</span>
              <span className="text-xs text-muted-foreground">({sprintTasks.filter(i => !i.parentId).length})</span>
            </TabsTrigger>
            <TabsTrigger
              value="daily"
              aria-label="Daily"
              className="group data-[state=active]:bg-secondary data-[state=active]:text-foreground gap-2 px-2.5 sm:px-3"
            >
              <CalendarDays className="w-4 h-4" />
              <span className="hidden sm:inline group-data-[state=active]:inline">Daily</span>
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="announcements" className="flex-1 mt-2 overflow-hidden">
          <Announcements />
        </TabsContent>

        <TabsContent value="dashboard" className="flex-1 mt-2">
          <Dashboard />
        </TabsContent>

        {/* Sprint Board: Full-featured task management with all columns */}
        <TabsContent value="sprint" className="flex-1 m-0 !mt-0 p-0 flex flex-col overflow-hidden min-h-0">
          <SprintNavigation />
          <div className="flex-1 overflow-hidden min-h-0">
            <WorkItemList 
              items={sprintTasks} 
              title="SPRINT BOARD" 
              defaultSprintId={activeSprint || undefined}
              hideSprintColumn={true}
            />
          </div>
        </TabsContent>


        {/* Daily Board: Simplified daily task management */}
        <TabsContent value="daily" className="flex-1 m-0 !mt-0 p-0 flex flex-col overflow-hidden min-h-0">
          <DailyContent />
        </TabsContent>


      </Tabs>
    </div>
  );
}
