---
phase: U1-ui-overhaul
plan: 03
type: execute
wave: 2
depends_on:
  - U1-01
files_created:
  - src/components/MainNavigation.jsx
  - src/components/InnerTabContainer.jsx
files_modified:
  - src/TheBrain.jsx
  - src/components/panels/BrainTabsPanel.jsx
  - src/utils/constants.js
autonomous: false
requirements:
  - UI-05
  - UI-06
---

<objective>
Restructure navigation with fewer main tabs but inner tab detail panels - implementing "hybrid dashboard + project management workspace" vision.
</objective>

<context>
@.planning/ROADMAP.md (Phase U1: UI Overhaul)
@src/TheBrain.jsx (lines 889-940 for current tab structure)
@src/components/panels/BrainTabsPanel.jsx (current tab content rendering)
@src/components/panels/HubEditorPanel.jsx (hub tab patterns - has inner tabs)

## Key Context

- Current: 16+ main tabs in BRAIN_TABS_ALL - overwhelming
- User vision: Fewer main tabs, inner tabs with detail
- Pattern from HubEditorPanel: main hubTab state with conditional rendering

## Proposed Navigation Structure

**Main Navigation (5-7 tabs):**

1. ⚡ Command → Dashboard (U1-01)
2. 🗂 Work → Projects + Staging (combined)
3. 🤖 Automate → Workflows + Instances + Builder
4. 💡 Ideas → Ideas + Tags
5. 🧠 Brain → AI Coach + Skills
6. ⚙️ Settings → Integrations + Diagnostics

**Inner Tabs:** Each main section has its own tab state

## InnerTabContainer Component

Reusable component for nested tab navigation:

```javascript
<InnerTabContainer
  tabs={[
    { id: 'projects', label: 'Projects' },
    { id: 'staging', label: 'Staging' },
  ]}
  activeTab={innerTab}
  onTabChange={setInnerTab}
/>
```

</context>

<context>
@src/components/panels/HubEditorPanel.jsx (lines 380-430 for hubTab pattern)
</context>

<threat_model>

## Trust Boundaries

| Boundary      | Description                                                 |
| ------------- | ----------------------------------------------------------- |
| client→client | Navigation state managed in React, no security implications |

## STRIDE Threat Register

| Threat ID | Category               | Component         | Disposition | Mitigation Plan                                    |
| --------- | ---------------------- | ----------------- | ----------- | -------------------------------------------------- |
| T-U1-06   | Tampering              | MainNavigation    | accept      | User can modify local state - not a security issue |
| T-U1-07   | Information Disclosure | InnerTabContainer | accept      | No sensitive data in tab names                     |

</threat_model>

<tasks>

<task type="auto">
  <name>Task 1: Create MainNavigation component</name>
  <files>src/components/MainNavigation.jsx</files>
  <read_first>
    - src/TheBrain.jsx (lines 1880-1920 for existing tab rendering)
  </read_first>
  <action>
Create MainNavigation.jsx:

1. Simplified main navigation bar:
   - Props: activeTab, onTabChange, tabConfig
   - Render horizontal tab bar with icons + labels
   - Visual: selected tab highlighted with primary color

2. Default tab configuration:

   ```javascript
   const MAIN_TABS = [
     { id: 'command', label: '⚡', title: 'Command' },
     { id: 'work', label: '🗂', title: 'Work' },
     { id: 'automate', label: '🤖', title: 'Automate' },
     { id: 'ideas', label: '💡', title: 'Ideas' },
     { id: 'brain', label: '🧠', title: 'Brain' },
     { id: 'settings', label: '⚙️', title: 'Settings' },
   ];
   ```

3. Responsive: Show icons only on mobile, icons+labels on desktop
4. Badge support: Show count badges (e.g., staging count)

5. Add click handler that calls onTabChange with tab ID
   </action>
   <verify>
   <automated>grep -l "MainNavigation" src/TheBrain.jsx</automated>
   </verify>
   <done>
   MainNavigation renders simplified tab bar with 6 main sections
   </done>
   </task>

<task type="auto">
  <name>Task 2: Create InnerTabContainer component</name>
  <files>src/components/InnerTabContainer.jsx</files>
  <read_first>
    - src/components/panels/HubEditorPanel.jsx (lines 380-420 for inner tab pattern)
  </read_first>
  <action>
Create InnerTabContainer.jsx:

1. Props:
   - `tabs`: array of { id, label, badge? }
   - `activeTab`: currently selected inner tab ID
   - `onTabChange`: callback(tabId)
   - `children`: content to render for active tab

2. Render:
   - Sub-tab bar below main navigation
   - Horizontal scroll on overflow
   - Active tab highlighted

3. Behavior:
   - Click tab → call onTabChange
   - Render children matching activeTab
   - Default to first tab if activeTab invalid

4. Styling: Slightly different from main nav (smaller, secondary color)
   </action>
   <verify>
   <automated>grep -l "InnerTabContainer" src/components/panels/BrainTabsPanel.jsx</automated>
   </verify>
   <done>
   InnerTabContainer provides nested tab navigation
   </done>
   </task>

<task type="auto">
  <name>Task 3: Wire Work section with Projects + Staging</name>
  <files>src/components/panels/BrainTabsPanel.jsx</files>
  <read_first>
    - src/components/panels/BrainTabsPanel.jsx (lines 1-50, 108-180 for current structure)
  </read_first>
  <action>
Modify BrainTabsPanel.jsx:

1. Add innerTab state for 'work' main section:

   ```javascript
   const [workInnerTab, setWorkInnerTab] = useState('projects');
   ```

2. Create work section tabs:
   - projects: existing project list view
   - staging: existing staging list view

3. Render InnerTabContainer for 'work' main tab:

   ```javascript
   {
     mainTab === 'work' && (
       <InnerTabContainer
         tabs={[
           { id: 'projects', label: 'Projects' },
           { id: 'staging', label: `Staging (${staging.length})` },
         ]}
         activeTab={workInnerTab}
         onTabChange={setWorkInnerTab}
       >
         {/* Render projects or staging based on workInnerTab */}
       </InnerTabContainer>
     );
   }
   ```

4. Update TheBrain.jsx to pass necessary props to BrainTabsPanel
   </action>
   <verify>
   <automated>grep -l "InnerTabContainer" src/components/panels/BrainTabsPanel.jsx</automated>
   </verify>
   <done>
   Work section shows Projects/Staging as inner tabs
   </done>
   </task>

<task type="auto">
  <name>Task 4: Wire Automate section with Workflows tabs</name>
  <files>src/components/panels/BrainTabsPanel.jsx</files>
  <read_first>
    - src/components/panels/BrainTabsPanel.jsx (lines 400-500 for workflow tabs if any)
  </read_first>
  <action>
Modify BrainTabsPanel.jsx:

1. Add innerTab state for 'automate' main section:

   ```javascript
   const [automateInnerTab, setAutomateInnerTab] = useState('workflows');
   ```

2. Create automate section tabs:
   - workflows: Workflow list/runner
   - instances: Running workflow instances
   - builder: Workflow builder UI

3. Render InnerTabContainer for 'automate' main tab

4. Lazy load WorkflowBuilder only when needed
   </action>
   <verify>
   <automated>grep -l "automateInnerTab" src/components/panels/BrainTabsPanel.jsx</automated>
   </verify>
   <done>
   Automate section shows Workflows/Instances/Builder as inner tabs
   </done>
   </task>

<task type="auto">
  <name>Task 5: Wire remaining sections (Ideas, Brain, Settings)</name>
  <files>src/components/panels/BrainTabsPanel.jsx</files>
  <action>
Add inner tabs for remaining main sections:

**Ideas section:**

- ideas: Current ideas list
- tags: Tag management

**Brain section:**

- ai: AI Coach chat
- skills: Skills management

**Settings section:**

- integrations: Integration settings
- diagnostics: Provider diagnostics
- export: Data export

For each, add innerTab state + InnerTabContainer rendering.
</action>
<verify>
<automated>grep -l "ideasInnerTab\|brainInnerTab\|settingsInnerTab" src/components/panels/BrainTabsPanel.jsx</automated>
</verify>
<done>
All main sections have inner tab navigation
</done>
</task>

<task type="checkpoint:human-verify">
  <name>Task 6: Verify new navigation structure</name>
  <action>
Manual verification:

1. Check main navigation shows 6 tabs (reduced from 16+)
2. Click each main tab - verify inner tabs appear
3. Test "Work" section - switch between Projects/Staging
4. Test "Automate" section - switch between Workflows/Instances/Builder
5. Test "Ideas", "Brain", "Settings" inner tabs
6. Verify badge counts work (staging count, etc.)
7. Check mobile view - simplified navigation works
8. Verify back navigation works correctly
   </action>
   <verification>
   <manual>
   Visit app with new navigation: 1. Check main tabs reduced 2. Test inner tab switching 3. Verify all sections accessible 4. Test mobile responsiveness
   </manual>
   </verification>
   <done>
   New navigation structure functional with inner tabs
   </done>
   </task>

</tasks>

<success_criteria>

1. ✅ Main navigation reduced to 6 tabs (from 16+)
2. ✅ Each main tab has inner tab navigation
3. ✅ Work section shows Projects + Staging inner tabs
4. ✅ Automate section shows Workflows + Instances + Builder inner tabs
5. ✅ Ideas, Brain, Settings sections have inner tabs
6. ✅ Badge counts display correctly
7. ✅ Mobile view works with simplified nav
8. ✅ Navigation state persists during session

</success_criteria>

<key_links>

- from: MainNavigation.jsx
  to: TheBrain.jsx
  via: replaces BRAIN_TABS_ALL rendering
- from: BrainTabsPanel.jsx
  to: InnerTabContainer.jsx
  via: nested tab rendering
- from: InnerTabContainer.jsx
  to: BrainTabsPanel.jsx
  via: children rendering based on activeTab

</key_links>

</object>

<output>
After completion, create `.planning/phases/U1-ui-overhaul/U1-03-SUMMARY.md`
</output>
