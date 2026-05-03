---
phase: U1-ui-overhaul
plan: 05
type: execute
wave: 2
depends_on:
  - U1-03
files_created:
  - src/components/ProjectCard.jsx
  - src/components/ProjectGrid.jsx
  - src/components/ProjectFilters.jsx
  - src/components/ProjectDetailPanel.jsx
files_modified:
  - src/components/panels/BrainTabsPanel.jsx
  - src/components/panels/HubEditorPanel.jsx
  - src/utils/constants.js
autonomous: false
requirements:
  - UI-08
  - UI-09
---

<objective>
Upgrade Projects view with clear card-based layout, filtering, and better detail visibility - addressing "Can't see projects clearly" issue.
</objective>

<context>
@src/components/panels/BrainTabsPanel.jsx (current projects rendering, lines 150-250)
@src/components/panels/HubEditorPanel.jsx (existing project hub pattern)
@src/utils/constants.js (S style functions)

## Key Context

- User issue: "Can't see projects clearly" - current list is too dense
- Current: Projects shown as area-grouped cards in command tab
- Need: Clear project grid with filtering, sorting, search
- HubEditorPanel shows per-project detail - we need better project list/grid

## ProjectCard Design

Each project card shows:

- Project name + icon
- Health score (color-coded)
- Status badge (active/paused/complete)
- Last activity date
- Quick stats: file count, task count
- Area tag pill
- Quick actions (open, pause, archive)

## ProjectGrid Layout

- Responsive grid: 3 columns desktop, 2 tablet, 1 mobile
- Card hover: shows quick actions
- Click card: opens project in Hub (existing behavior)
- Drag to reorder (optional, future)
  </context>

<context>
@src/components/UI/SmallComponents.jsx (existing UI primitives like HealthBar, BadgeStatus)
</context>

<threat_model>

## Trust Boundaries

| Boundary   | Description                                       |
| ---------- | ------------------------------------------------- |
| client→API | ProjectGrid fetches project data via existing API |

## STRIDE Threat Register

| Threat ID | Category               | Component      | Disposition | Mitigation Plan                                                |
| --------- | ---------------------- | -------------- | ----------- | -------------------------------------------------------------- |
| T-U1-10   | Information Disclosure | ProjectGrid    | mitigate    | Filter projects by user_id, never expose unauthorized projects |
| T-U1-11   | Denial of Service      | ProjectFilters | mitigate    | Debounce search input, limit results to 100                    |

</threat_model>

<tasks>

<task type="auto">
  <name>Task 1: Create ProjectCard component</name>
  <files>src/components/ProjectCard.jsx</files>
  <read_first>
    - src/components/UI/SmallComponents.jsx (for HealthBar, BadgeStatus usage)
    - src/utils/projectFactory.js (calcHealth function)
  </read_first>
  <action>
Create ProjectCard.jsx:

1. Props:
   - project: project object
   - onClick: () => void (open project)
   - onQuickAction: (action, project) => void

2. Display:
   - Header: Project name + icon (project.icon or emoji)
   - HealthBar with score
   - Status badge (BadgeStatus component)
   - Meta row: last_activity, file_count, task_count
   - Area tag pill
   - Quick actions on hover: Open, Pause, Archive

3. Styling:
   - Card with S.card() base
   - Hover: slight lift (transform + shadow)
   - Click anywhere opens project

4. Empty state: "No projects yet" with create button
   </action>
   <verify>
   <automated>grep -l "ProjectCard" src/components/ProjectGrid.jsx</automated>
   </verify>
   <done>
   ProjectCard renders project info with hover actions
   </done>
   </task>

<task type="auto">
  <name>Task 2: Create ProjectFilters component</name>
  <files>src/components/ProjectFilters.jsx</files>
  <action>
Create ProjectFilters.jsx:

1. Filter controls:
   - Search input (debounced)
   - Status filter: All | Active | Paused | Complete
   - Area filter: dropdown of all areas
   - Sort: Newest | Oldest | Alphabetical | Health Score

2. State:
   - searchQuery: string
   - statusFilter: 'all' | 'active' | 'paused' | 'complete'
   - areaFilter: string | null (area ID)
   - sortBy: 'newest' | 'oldest' | 'alpha' | 'health'

3. Export filtered/sorted projects:
   - `useMemo` to filter and sort projects array
   - Return { filteredProjects, filterCounts }

4. Styling: Compact row with filter controls
   </action>
   <verify>
   <automated>grep -l "ProjectFilters" src/components/ProjectGrid.jsx</automated>
   </verify>
   <done>
   ProjectFilters provides search, status, area, sort controls
   </done>
   </task>

<task type="auto">
  <name>Task 3: Create ProjectGrid component</name>
  <files>src/components/ProjectGrid.jsx</files>
  <read_first>
    - src/components/ProjectCard.jsx
    - src/components/ProjectFilters.jsx
  </read_first>
  <action>
Create ProjectGrid.jsx:

1. Container with ProjectFilters + responsive grid
2. Props:
   - projects: array of project objects
   - areas: array of areas
   - onProjectClick: (project) => void
   - onQuickAction: (action, project) => void

3. Layout:
   - Top: Filter bar with search + controls
   - Main: Responsive grid of ProjectCards
   - Empty: "No projects match filters" with clear filters button

4. Responsive breakpoints:
   - Desktop (>1200px): 3 columns
   - Tablet (768-1200px): 2 columns
   - Mobile (<768px): 1 column

5. Performance: Use React.memo on ProjectCard for large lists
   </action>
   <verify>
   <automated>grep -l "ProjectGrid" src/components/panels/BrainTabsPanel.jsx</automated>
   </verify>
   <done>
   ProjectGrid renders filterable project cards in responsive layout
   </done>
   </task>

<task type="auto">
  <name>Task 4: Wire ProjectGrid into Work > Projects tab</name>
  <files>src/components/panels/BrainTabsPanel.jsx</files>
  <read_first>
    - src/components/panels/BrainTabsPanel.jsx (lines 350-450 for current projects rendering)
  </read_first>
  <action>
Modify BrainTabsPanel.jsx:

1. Replace current projects rendering with ProjectGrid:

   ```javascript
   {
     mainTab === 'work' && workInnerTab === 'projects' && (
       <ProjectGrid
         projects={filteredProjects}
         areas={areas}
         onProjectClick={(p) => openHub(p.id)}
         onQuickAction={(action, p) => handleProjectAction(action, p)}
       />
     );
   }
   ```

2. Pass required props: projects, areas, openHub function

3. Keep existing project creation button (New Project) above grid

4. Add "View: Grid / List" toggle if needed (future)
   </action>
   <verify>
   <automated>grep -l "ProjectGrid" src/components/panels/BrainTabsPanel.jsx</automated>
   </verify>
   <done>
   Work > Projects renders ProjectGrid instead of old list
   </done>
   </task>

<task type="auto">
  <name>Task 5: Add quick project actions (pause, archive)</name>
  <files>src/components/ProjectCard.jsx</files>
  <action>
Add quick actions to ProjectCard:

1. Hover reveals action buttons:
   - ▶️ Open: opens in Hub (existing behavior)
   - ⏸️ Pause: changes status to paused
   - 🗂️ Archive: moves to archive (hides from default view)
   - 🗑️ Delete: with confirmation modal

2. Action handlers:
   - Call API to update project status
   - Show toast notification on success
   - Refresh project list after action

3. Visual feedback:
   - Buttons appear on hover with fade-in
   - Loading state while API call in progress
   - Error toast if action fails
     </action>
     <verify>
     <automated>grep -l "pauseProject\|archiveProject" src/components/ProjectCard.jsx</automated>
     </verify>
     <done>
     ProjectCard hover reveals quick action buttons
     </done>
     </task>

<task type="checkpoint:human-verify">
  <name>Task 6: Verify Projects view upgrade</name>
  <action>
Manual verification:

1. Navigate to Work > Projects
2. Verify grid layout displays with 3 columns (desktop)
3. Test search: type project name, verify filtering works
4. Test status filter: select "Active", verify only active show
5. Test area filter: select area, verify filtering works
6. Test sort: change sort order, verify reordering
7. Hover project card: verify quick actions appear
8. Click project card: verify opens in Hub
9. Test mobile view: verify single column layout
10. Create new project: verify appears in grid
    </action>
    <verification>
    <manual>
    Visit Work > Projects: 1. Check grid layout 2. Test all filters 3. Test hover actions 4. Verify mobile responsiveness
    </manual>
    </verification>
    <done>
    Projects view fully upgraded with grid, filters, actions
    </done>
    </task>

</tasks>

<success_criteria>

1. ✅ Projects display in card grid (not dense list)
2. ✅ Health score visible on each card
3. ✅ Status badge shows project status
4. ✅ Search filters projects by name
5. ✅ Status filter works (Active/Paused/Complete)
6. ✅ Area filter works
7. ✅ Sort options work (newest, oldest, alpha, health)
8. ✅ Hover reveals quick actions (pause, archive)
9. ✅ Click opens project in Hub
10. ✅ Mobile view shows single column

</success_criteria>

<key_links>

- from: ProjectGrid.jsx
  to: ProjectCard.jsx
  via: renders multiple ProjectCard components
- from: ProjectGrid.jsx
  to: ProjectFilters.jsx
  via: uses filter controls to filter projects
- from: BrainTabsPanel.jsx
  to: HubEditorPanel.jsx
  via: openHub(p.id) opens project detail
- from: ProjectCard.jsx
  to: api.js
  via: project status update API calls

</key_links>

</object>

<output>
After completion, create `.planning/phases/U1-ui-overhaul/U1-05-SUMMARY.md`
</output>
