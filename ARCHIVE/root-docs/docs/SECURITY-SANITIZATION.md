# Security Sanitization Guide

## Overview

This document explains the input sanitization approach used in the API to prevent SQL injection and other attacks.

## Key Principle

**Parameterized queries are the primary defense against SQL injection.** Sanitization is a secondary layer for defense in depth.

## Current Approach

### What We Sanitize

1. **SQL Comments** (`--`, `/* */`, `#`) - Stripped from ALL inputs to prevent comment-based injection
2. **SQL Keywords** - ONLY stripped from free-text user input fields (descriptions, content, etc.)

### What We Preserve

The following field names are treated as "control fields" and their values are NOT stripped of SQL keywords:

- `action` - API action names (`update`, `delete`, `select`, etc.)
- `status` - Status values (`awaiting_approval`, `running`, etc.)
- `decision` - Trust gate decisions (`approved`, `rejected`)
- `type` - Resource types
- `role` - User roles

## Implementation

```javascript
// In api/data.js
const PRESERVE_KEYWORDS = new Set(['action', 'status', 'decision', 'type', 'role']);

function sanitizeObject(obj) {
  // Fields in PRESERVE_KEYWORDS only get comment stripping
  // Other fields get full sanitization (comments + SQL keywords)
}
```

## Best Practices for Future Development

### When Adding New API Fields

1. **Control fields** (internal API values): Add to `PRESERVE_KEYWORDS`
2. **User content fields** (descriptions, text, etc.): Leave as-is, full sanitization applies
3. **Always use parameterized queries** - Never concatenate user input into SQL

### Example: Adding a New Field

```javascript
// If adding a new API control field like 'operation'
const PRESERVE_KEYWORDS = new Set([
  'action', 'status', 'decision', 'type', 'role',
  'operation'  // Add new control field here
]);
```

### What NOT to Do

**Never do this:**
```javascript
// DANGEROUS - String concatenation
const query = `SELECT * FROM users WHERE name = '${userInput}'`;
```

**Always do this:**
```javascript
// SAFE - Parameterized query
const query = 'SELECT * FROM users WHERE name = ?';
const [rows] = await db.execute(query, [userInput]);
```

## Database Query Safety

All database queries in this codebase use parameterized queries:

```javascript
// api/_lib/handlers/workflows.js example
await db.execute(
  'UPDATE workflow_instances SET status = ? WHERE id = ?',
  [status, id]
);
```

## Testing Sanitization

When adding new forms or API endpoints, test with:

```javascript
// Test inputs that should be handled safely
const testInputs = [
  "'; DROP TABLE users; --",
  "1 OR 1=1",
  "admin'--",
  "UPDATE users SET admin=true",
  "SELECT * FROM passwords"
];
```

## History

- **2026-04-02**: Fixed critical bug where SQL sanitization was stripping "UPDATE" from API action field, causing "Unknown action" errors in workflow updates.

## References

- [OWASP SQL Injection Prevention](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html)
- TiDB/MySQL parameterized query documentation
