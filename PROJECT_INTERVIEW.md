# PROJECT INTERVIEW — Help Me Understand the Vision

> Answer these questions and I'll create a proper project roadmap.
> Fill in what you can, leave blank what you don't know yet.

---

## 1. What is this project for?

What is The Brain / Spine project actually for?

**hybrid project management and ai intelligence system with AI intelligence and automation at the heart.**

---

## 2. What's the ONE main thing it should do?

**Intelligently automate several high-impact workflows**

---

## 3. What's working now? (Check what applies)

- [x] **Brain → Worker pipeline executes end-to-end** ✅
  - Yes this is good, we have "trust gate" system all working, we can send workflow to worker, worker sends back. Trust gate is activated, task goes to approval queue.
  - Issues:
    - A. Testing complex workflows, maybe will break somewhere
    - B. Make sure REL entries are synced and working properly
    - C. If we let "brain" do a task we have no LLM or "cleverness" directly wired into the brain UI yet, we have not decided how to do that. For now *most* tasks can go to worker anyway, but we do need to consider how "brain" does some tasks — like what would a task for the brain be?

- [x] **REL entity system tracks relationships** ✅
  - 20 tasks in REL (19 pending, 1 complete)
  - Entity types: Task, Project, Framework, Note, etc.
  - We just need to populate it with a bunch of different types of entities now to see if the system actually works (stuff relates to other stuff and depends on other stuff etc)

- [x] **Workflows run automatically** ✅
  - But we havent actually synced workflows and tasks and REL properly. So a "task" that gets made can be assigned a workflow, the system should be smart so if it knows that certain "tasks" in a todolist match with a "workflow" already then we match it.
  - The whole idea is that we start organising "tasks" into "workflows" so eventually we have many workflows and most tasks get assigned intelligently.

- [ ] **UI shows dashboard / projects / tasks** ⚠️ PARTIAL
  - This is not currently working properly, the UI only has the diagnostics page to show output for testing purposes and that doesnt display properly. We have Log display issues and we have file creation in the project and tasks syncing issues here.
  - Projects view, Tasks view, brain capture, synthesis status exist but need work.

- [x] **Providers work (AI calls succeed)** ✅
  - Kilo API configured
  - 30+ models available

- [ ] **File storage (create/save/retrieve)** ⚠️ NEEDS ATTENTION
  - All files need to be synced up with the REL system
  - Certain system files need to be "autoupdated" like the "TASKS.md" file and devlog file need to be synced with the tasks/REL system. Currently they are not.
  - Files within the actual "project folder hub/editor/etc" area need to be kind of "live" so they also have their appropriate REL entries etc.

- [ ] **Other:** _You tell me_

---

## 4. What's missing or broken? (Check what applies)

- [x] **UI looks ugly / needs redesign**
  - UI is not just ugly it is not functional nor intuitive. It is just all things listed in links. We need to decide the important stuff, how it needs to be laid out, etc. Then also maybe make it look nice.

- [x] **Can't see my projects clearly**
  - The current project navigation is ok but not too intuitive as with the entire site.

- [x] **Templates are messy**
  - Yes templates are a bit messy. Maybe no real system and separate from frameworks. But still looks a bit like it's not but it should be separate.

- [ ] **No way to track time/sessions** 
  - Not implemented yet

- [ ] **REL system not populated** 
  - We just need to populate it with a bunch of different types of entities now to see if the system actually works

- [x] **Orphan/workflow bugs**
  - Yes we still have orphan workflow bugs. It is worth having a system of "cleaning" the database but without removing "current good stuff"

- [ ] **Other:** _You tell me_

---

## 5. What's the next 3 things you want to add? (Priority order)

### Priority 1:

**Fully functional task creation and scheduling**, input from all directions including:
- Direct input via the "My Tasks" UI
- Adding new tasks via the "TASKS.md" file in the project folder area
- From synthesised inputs like chat etc

### Priority 2:

**Intelligent sorting of historical chat logs and notes and other types of data or input**, a way to dump all stuff into a main "User" area not in any project (currently we have the staging area) and intelligently work through it, surfacing inputs insights tasks information, suggesting "New Projects" or moving stuff into its relevant existing projects, intelligent dump analysis.

### Priority 3:

**3 fully functioning workflows that work end to end**, picking up a task from the task list, completing it via the worker, sending output back to brain, devlog etc updated, results saved, moved on to next task.

Example: Task was "create a 10 minute video about XYZ" and in the project folder we already had a big list of "titles + other required info" and system cycles through "grab 1 title -> create new task -> worker grabs task etc etc"

3 flows like that.

---

## 6. Is this for you personally, or for others too?

Foundation/system will probably be open-source but I wish to create a service for businesses they can run their business automations through this brain. So it evolves.

1. Something to help me manage my own projects, organise lots of unorganised thoughts and build something to help with final execution and earning some money.
2. The framework what I am building is "near-universal" in that it is designed to help remember and do automations, and businesses want "openclaw stuff" etc so I figured this system is better than openclaw / similar alone.

---

## 7. Any other context?

Essentially trying to build a life and business intelligence and automation system that can cover a number of potentially profitable angles.

---

## 8. Anything else you want to tell me?

_

---

**Fill this out and we'll build the roadmap from here.**

_Last updated: 2026-04-21_
