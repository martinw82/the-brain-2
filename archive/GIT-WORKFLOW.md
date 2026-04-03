-- Archived on [03-04-2026] � see BRAIN_ARCHITECTURE_ANCHOR.md and BRAIN_WORKER_CONTRACT.md for current rules

# Git Workflow for The Brain Project

## Branches

| Branch | Purpose |
|--------|---------|
| `main` | Production-ready code. Never commit directly here. |
| `working-branch` | Active development. All changes go here first. |

---

## Session Start Checklist

**Run this at the start of EVERY session:**

```bash
# 1. Fetch latest from GitHub
git fetch origin

# 2. Check if main is ahead of your local working-branch
git log --oneline working-branch..origin/main
```

**If you see commits listed** → Main is ahead, you need to sync:
```bash
git checkout main
git pull origin main
git checkout working-branch
git merge main
```

**If you see nothing** → You're in sync, ready to work!

---

## Making Changes

```bash
# 1. Make sure you're on working-branch
git checkout working-branch

# 2. Do your work...

# 3. Stage and commit
git add -A
git commit -m "describe your changes"

# 4. Push to working-branch
git push origin working-branch
```

---

## Merging to Main

When you're ready to deploy:

```bash
# 1. Make sure working-branch is up to date with main first
git checkout main
git pull origin main
git checkout working-branch
git merge main

# 2. Merge working-branch into main
git checkout main
git merge working-branch

# 3. Push to GitHub (triggers Vercel deploy)
git push origin main

# 4. Go back to working-branch for next session
git checkout working-branch
```

---

## Quick Reference

| Task | Command |
|------|---------|
| Check current branch | `git branch` |
| Check status | `git status` |
| See commits on main not in working-branch | `git log --oneline working-branch..origin/main` |
| See your uncommitted changes | `git diff` |
| Discard all local changes (CAUTION!) | `git reset --hard HEAD` |

---

## Emergency: Reset Working Branch

If working-branch gets messed up:

```bash
# Nuclear option: reset working-branch to match main
git checkout main
git pull origin main
git branch -D working-branch
git checkout -b working-branch
git push --force origin working-branch
```

---

## Rules

1. **Never commit directly to `main`**
2. **Always check if main is ahead before starting work**
3. **Push to `working-branch` frequently**
4. **Only merge to `main` when ready to deploy**
5. **After merging to main, go back to `working-branch`**

---

Current status:
- Local: `working-branch`
- Remote: `origin/working-branch` and `origin/main`
