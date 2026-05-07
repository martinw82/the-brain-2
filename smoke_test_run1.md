USER FLOW TEST AND ENDTOEND SMOKE TEST

Signup form render	src/pages/LandingPage.jsx (or AuthPage.jsx)	N/A (static)	—	—	Email + password fields; agree to TOS
Submit register	handleSubmit → fetch('/api/data?resource=auth&action=register')	POST /api/data?resource=auth&action=register	api/_lib/handlers/auth.js:register	users (INSERT)	Creates user; returns JWT (30d expiry); 201 on success; password hashed bcrypt 12 rounds; AUTH_EXEMPT
Auto-login after register	Same as login below	redirect to /projects	—	—	Client stores JWT in localStorage (check security)
Login form	Same page	—	—	—	Email/password
Submit login	POST /api/data?resource=auth&action=login	auth handler login	users SELECT + bcrypt compare	Returns JWT + full user profile (goal, monthly_target, currency, timezone)	
Logout	localStorage.removeItem('token') + redirect	client-side only	—	—	Token cleared; no server invalidation (JWT stateless)
Password reset	Not implemented?	—	—	—	Check if "Forgot password" present
Test status:

✅ Register: Verified via smoke test (returns 201)
✅ Login: Verified (returns token + user)
⚠️ Security: JWT stored where? (likely localStorage — XSS risk). Check implementation.
<<<<<<<<<<<<<<<<<<<<<<USER COMMENTS SCTION A <<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<
User registrtion works fine.  auto login after registration presents user onboarding wizard.  Also a "how are you doing today" daily checkin modal appears,  daily checkin modal should not be seen on first login, perhaps it should be an optional setting (do you want daily logins/checkins or not?)

Dont know about jwt how do i help yo answer tht?
<<<<<<<<<<<<<<<<<<<<<<<<<<<<END USER COMMENTS<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<


Dashboard load	Dashboard.jsx useEffect → GET /api/projects?action=list	GET /api/projects?action=list	api/projects.js:handleList	projects JOIN project_files	Returns array with fileCount, lastActivity
Create project (wizard)	ProjectWizard.jsx multi-step	POST /api/projects?action=create	api/projects.js:handleCreate	projects INSERT; also creates default files via projectFactory.js if template_id provided	Template expansion: BUIDL, Agile, Blank, etc.
Project template files	src/utils/projectFactory.js:generateProjectFromTemplate()	—	—	Creates PROJECT_OVERVIEW.md, TASKS.md, INDEX.md, SYSTEM_REFERENCE.md, folders	Files inserted into project_files; also creates REL shadow via captureToREL?
Project settings edit	ProjectSettings.jsx	POST /api/projects?action=update	handleUpdate	projects UPDATE	Fields: name, emoji, phase, status, priority, revenue_ready, income_target, momentum, last_touched, description, next_action, blockers, tags, skills, integrations, active_file, health
Delete/Archive project	ProjectCard dropdown → Delete	POST /api/projects?action=delete	handleDelete	projects soft-delete? Actually likely hard DELETE with cascades (check CASCADE in DB)	Confirm dialog before
Key files:

Handler: api/projects.js (1045 lines) — full CRUD
Template engine: src/utils/projectFactory.js
Default templates stored in DB templates table (seed data)
Test status:

✅ Create project: Smoke test passed (200)
✅ List projects: Smoke test passed
⚠️ Need to verify default files actually created in DB; check project_files rows

<<<<<<<<<<<<<<<<<<<<<<USER COMMENTS SCTION B <<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<

Add new project works as normal a new project is added to the workspace a new crd is displayed.  
File sytem appears to display good.
<!> we need to make the file system "physical files" that get stored in project folders inside the projects ctual local filesystem, database storage is not good for long term usage and agent reading etc.  An AI Agent will sit on top of this system in the same machine having root file access so it is easier for them to navigate rel folders and files instead of sql queries, having sql power for relational and deep lerning search + real files I think is best for long term.
<!><!> Re-run onbording wizard, failure at step "Project template selection" , when select project type and fraework,click next then error screen "selectedTemplate is not defined"  I think I selected "Business project type + Scrum project management template"
<<<<<<<<<<<<<<<<<<<<<<END USER COMMENTS SCTION <<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<

C. Brain Dump Capture → Synthesis → REL
Step	UI Component	API Route	Handler / Worker	DB Tables	Notes
Capture tab open	CaptureTab.jsx	—	—	—	Large textarea; char count; file picker (future)
Submit capture	fetch('/api/data?resource=brain-capture', ...)	POST /api/data?resource=brain-capture	api/data.js:brain-capture (line ~275)	rel_entities (Chat inserted), project_files (file backup)	content in body (markdown); project_uri optional; MAX_CAPTURE_SIZE enforced (default 100KB). Returns {uri, status:'captured'}
Enqueue synthesis	The brain-capture handler does NOT directly enqueue; instead, synthesisWorker.js polls rel_entities for status='pending_synthesis'? Actually check: In data.js, after insert, status='pending_synthesis'? Looking at code: Insert status='pending_synthesis', status_detail='captured'. Yes line 303.	—	—	rel_entities row ready for worker	
SynthesisWorker pick-up	Background Node process (start manually with node src/synthesisWorker.js)	Polls SELECT ... FROM rel_entities WHERE status='pending_synthesis' AND (user_id OR priority)	src/synthesisWorker.js:processBatch()	Reads rel_entities, calls LLM, writes back updated entities, creates links	Worker runs continuously; uses workOffQueue
LLM extraction	LLM call to provider (Anthropic/OpenAI) with extraction prompt	synthesisWorker.js:callLLM()	API provider libs (api/ai.js)	Raw LLM response stored in rel_entities.metadata.llm_raw	Prompt asks for rel_entities array + relationships
Entity creation	synthesisWorker.js:createEntitiesFromChunk() → entityGraph.createNode()	INSERT rel_entities with type, domain, confidence, l0_raw, l1_summary, l2_insight	rel_entities (multiple rows)	Each entity gets user_id from source chat; derived_from link to chat	
Relationship persistence	synthesisWorker.js after entity loop: iterate allRelationships and linkNodes()	INSERT IGNORE INTO rel_entity_links	rel_entity_links	Relations like depends_on, part_of, implements, contradicts, etc., resolved by normalized title	
Deduplication	Before entity creation, dedupEngine runs (exact, title, fuzzy)	deduplicationEngine.js → queries with user_id = ? filter	Matches existing entities for same user; merges if similar	Ensures cross-user isolation; duplicate_count incremented	
Status update	Chat entity status → 'complete' or 'failed'	UPDATE rel_entities SET status=...	—	—	On parse error → failed, parse_error in metadata
Key modules:

Capture: api/data.js brain-capture block
Worker: src/synthesisWorker.js (main orchestrator)
Dedup: src/deduplicationEngine.js
REL core: src/entityGraph.js
LLM providers: api/ai.js (calls Anthropic/OpenAI/Moonshot etc.)
Test status:

✅ Capture size limits: Smoke test confirmed 413 for >100KB
✅ Synthesis E2E: synthesisWorker.run.test.js 5/5 passes (includes multi-chunk merge, cost cap)
✅ Dedup cross-user isolation: Unit tests verify user_id filter
✅ Relationship persistence: Verified in unit tests + E2E (links count >0)
⚠️ Need manual: Live UI capture panel (frontend) and real-time status updates via polling/WebSocket


<<<<<<<<<<<<<<<<<<<<<<USER COMMENTS SCTION C <<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<
BRAIN DUMP TAB.  
 - using new user, brain dump tb displys "3 in que" in the tab heder but when entering that tab it has none in que.  This is before I have added any, perhaps they are in the que from the main existing user account, and not this new test ccount.
 - Dump Tb UI (Work - Project - Dump)  is broken, the main ui area is not scrollable so I cnnot navigate down to the submit button,  stops the rest of this test!

 - logging in s main user I can see same "que - 3" open que tab there is one existing session capture in the UI, it is valid, I click "process now" nothing happens.

"Quick Dump" link in quickl inks does nothing.


OK lets stop there A - C , lets fix those before moving on to D+
<<<<<<<<<<<<<<<<<<<<<<END USER COMMENTS SCTION C <<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<
