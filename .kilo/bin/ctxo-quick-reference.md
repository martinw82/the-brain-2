# Ctxo Quick Reference Guide

## Essential Commands

### Pre-Change Analysis
```bash
# Use the wrapper script for comprehensive impact analysis
.kilo/bin/ctxo-check-before-change.sh "src/file.js::functionName"

# Or run individual commands:
ctxo_get_blast_radius --symbolId "src/file.js::functionName"
ctxo_find_importers --symbolId "src/file.js::functionName"
ctxo_get_context_for_task --symbolId "src/file.js::functionName" --taskType "fix"
```

### System Health Checks
```bash
# Top 20 most important symbols (run weekly)
ctxo_get_symbol_importance --limit 20

# Check for dead code (run after changes)
ctxo_find_dead_code --includeTests false

# See what changed recently
ctxo_get_changed_symbols --since HEAD~5
```

### Feature Discovery
```bash
# Find symbols related to a topic
ctxo_get_ranked_context --query "synthesis" --tokenBudget 4000

# Search for specific symbol patterns
ctxo_search_symbols --pattern "generateURI"
```

## When to Use Each Command

| Situation | Command | Why |
|-----------|---------|-----|
| Before modifying any function | `ctxo_get_blast_radius` | See what depends on it |
| Investigating bugs | `ctxo_get_context_for_task --taskType fix` | Get history + dependencies |
| Adding features | `ctxo_get_context_for_task --taskType extend` | Understand extension points |
| Refactoring code | `ctxo_get_context_for_task --taskType refactor` | See full usage context |
| Understanding new codebase | `ctxo_get_symbol_importance` | Find architectural foundations |
| After changes | `ctxo_find_dead_code` | Catch orphaned code |
| Feature location | `ctxo_get_ranked_context --query "feature name"` | Find relevant code |

## Integration with Process

- **Pre-flight:** Always run blast radius before changes
- **Post-flight:** Run dead code check after changes
- **Documentation:** Include Ctxo results in CODE_ATLAS.md entries
- **Debugging:** Use context queries for complex issues

## Common Patterns

### Critical Symbol Investigation
```bash
# For high-PageRank symbols
ctxo_get_blast_radius --symbolId "src/uri.js::generateURI"
ctxo_find_importers --symbolId "src/uri.js::generateURI"
```

### Feature Mapping
```bash
# Find all task-related code
ctxo_get_ranked_context --query "task" --tokenBudget 3000
```

### Change Impact Assessment
```bash
# After a commit
ctxo_get_changed_symbols --since HEAD~1
ctxo_find_dead_code
```