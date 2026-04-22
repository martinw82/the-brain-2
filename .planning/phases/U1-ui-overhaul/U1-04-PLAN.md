---
phase: U1-ui-overhaul
plan: 04
type: execute
wave: 2
depends_on:
  - U1-03
files_created:
  - src/components/EnhancedBrainDumpPanel.jsx
files_modified:
  - src/components/panels/BrainTabsPanel.jsx
  - src/components/BrainDumpPanel.jsx
  - src/api.js
autonomous: true
requirements:
  - UI-07
---

<objective>
Integrate and enhance BrainDumpPanel - make it accessible from main navigation and improve entity extraction workflow.
</objective>

<context>
@src/components/BrainDumpPanel.jsx (existing component, 190 lines)
@src/components/panels/BrainTabsPanel.jsx (tab integration target)
@src/api.js (extractDump API method)

## Key Context

- BrainDumpPanel exists but buried in UI (not easily accessible)
- User vision mentions: "quick dump" as common action from dashboard
- Current: Extract entities from chat dump → suggest projects → link
- Enhancement: Better integration with staging, projects, and workflow creation

## Current BrainDumpPanel Flow

1. User pastes chat dump text
2. Click "Extract Entities" → LLM extracts Note entities
3. Review extracted entities → click Confirm
4. Link to existing project OR create new

## Enhanced Flow

1. **Quick Access**: Available from Dashboard quick actions + Ideas section
2. **Smart Routing**: After extraction, offer:
   - Link to existing project
   - Create new project from dump
   - Add to staging for review
   - Send to workflow for processing
3. **Template Support**: Quick templates for common dump types
4. **History**: Recent dumps accessible for re-use
   </context>

<context>
@src/utils/dumpParser.js (existing parser utilities)
</context>

<threat_model>

## Trust Boundaries

| Boundary   | Description                                                       |
| ---------- | ----------------------------------------------------------------- |
| client→API | BrainDumpPanel sends text to /api/extract-dump for LLM processing |

## STRIDE Threat Register

| Threat ID | Category          | Component              | Disposition | Mitigation Plan                                              |
| --------- | ----------------- | ---------------------- | ----------- | ------------------------------------------------------------ |
| T-U1-08   | Denial of Service | EnhancedBrainDumpPanel | mitigate    | Limit dump size to 50KB, show warning for large pastes       |
| T-U1-09   | Injection         | extractDump            | mitigate    | Sanitize user input before sending to LLM, validate response |

</threat_model>

<tasks>

<task type="auto">
  <name>Task 1: Enhance BrainDumpPanel with smart routing</name>
  <files>src/components/EnhancedBrainDumpPanel.jsx</files>
  <read_first>
    - src/components/BrainDumpPanel.jsx (full file for current implementation)
  </read_first>
  <action>
Create EnhancedBrainDumpPanel.jsx as enhanced version:

1. Keep existing extraction functionality
2. Add routing options after entity extraction:

   **Entity Preview Screen (after extraction):**
   - Show extracted entities in cards
   - Each entity has routing options:
     - 🔗 Link to existing project
     - 📁 Add to staging
     - 🚀 Create project + add
     - 📝 Add as Note

3. Batch actions:
   - "Link All to Project" - select one project for all
   - "Stage All" - add all to staging
   - "Create Project" - create new project from dominant theme

4. Add history sidebar:
   - List of recent dumps (last 10)
   - Click to reload previous extraction
   - Delete old dumps

5. Add template quick-select:
   - "Meeting Notes"
   - "Chat Export"
   - "Email Thread"
   - "Custom"
     </action>
     <verify>
     <automated>grep -l "EnhancedBrainDumpPanel" src/components/panels/BrainTabsPanel.jsx</automated>
     </verify>
     <done>
     Enhanced BrainDumpPanel with smart routing options
     </done>
     </task>

<task type="auto">
  <name>Task 2: Add BrainDumpPanel to Ideas section</name>
  <files>src/components/panels/BrainTabsPanel.jsx</files>
  <read_first>
    - src/components/panels/BrainTabsPanel.jsx (lines 600-700 for ideas tab)
  </read_first>
  <action>
Modify BrainTabsPanel.jsx:

1. Add BrainDumpPanel to Ideas inner tab section:

   ```javascript
   {mainTab === 'ideas' && innerTab === 'dump' && (
     <EnhancedBrainDumpPanel
       projects={projects}
       staging={staging}
       onCreateProject={...}
       onAddToStaging={...}
       onLinkToProject={...}
     />
   )}
   ```

2. Add "Dump" to Ideas inner tabs:

   ```javascript
   { id: 'ideas', label: 'Ideas' },
   { id: 'dump', label: '⚡ Quick Dump' },  // Prominent placement
   { id: 'tags', label: 'Tags' },
   ```

3. Wire context props: projects, staging, createProject, addStaging functions
   </action>
   <verify>
   <automated>grep -l "dump" src/components/panels/BrainTabsPanel.jsx</automated>
   </verify>
   <done>
   BrainDumpPanel accessible from Ideas section
   </done>
   </task>

<task type="auto">
  <name>Task 3: Add Quick Dump to Dashboard actions</name>
  <files>src/components/widgets/QuickActionsWidget.jsx</files>
  <read_first>
    - src/components/widgets/QuickActionsWidget.jsx (from U1-01)
  </read_first>
  <action>
Modify QuickActionsWidget.jsx:

1. "📝 Quick Dump" button already exists - verify it triggers dump panel
2. If not present, add:

   ```javascript
   {
     id: 'quickDump',
     icon: '📝',
     label: 'Quick Dump',
     action: () => {
       setMainTab('ideas');
       setInnerTab('dump');
     },
   }
   ```

3. On click: switch to Ideas > Quick Dump tab
4. Add tooltip: "Extract ideas from chat dumps, meeting notes, emails"
   </action>
   <verify>
   <automated>grep -l "quickDump\|Quick Dump" src/components/widgets/QuickActionsWidget.jsx</automated>
   </verify>
   <done>
   Quick Dump accessible from Dashboard quick actions
   </done>
   </task>

<task type="auto">
<parameter name="Task 4: Add dump history persistence</name>
  <files>src/components/EnhancedBrainDumpPanel.jsx</files>
  <action>
Add localStorage-based dump history:

1. On successful entity confirmation:
   - Save dump to localStorage with timestamp
   - Store: { id, preview, entityCount, timestamp, linkedProject? }

2. Load history on component mount

3. History item shows:
   - Preview (first 50 chars of original text)
   - Entity count
   - Timestamp
   - Linked project (if any)

4. Click history item → reload full dump + extracted entities

5. Clear history option (older than 30 days auto-cleanup)
   </action>
   <verify>
   <automated>grep -l "dumpHistory\|localStorage" src/components/EnhancedBrainDumpPanel.jsx</automated>
   </verify>
   <done>
   Dump history persists and reloads past extractions
   </done>
   </task>

</tasks>

<success_criteria>

1. ✅ BrainDumpPanel accessible from Ideas > Quick Dump tab
2. ✅ Quick Dump button in Dashboard triggers dump panel
3. ✅ After extraction, user can link to project / add to staging / create project
4. ✅ Batch actions work on multiple entities
5. ✅ Dump history persists and is reloadable
6. ✅ Template quick-select available

</success_criteria>

<key_links>

- from: QuickActionsWidget.jsx
  to: BrainTabsPanel.jsx
  via: mainTab + innerTab state
- from: EnhancedBrainDumpPanel.jsx
  to: api.js
  via: extractDump API call
- from: EnhancedBrainDumpPanel.jsx
  to: localStorage
  via: dump history persistence

</key_links>

</object>

<output>
After completion, create `.planning/phases/U1-ui-overhaul/U1-04-SUMMARY.md`
</output>
