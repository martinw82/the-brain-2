# Task: Add Password Change to User Settings Modal

## Summary

Add a "Change Password" section to the existing Settings modal (inline in `src/TheBrain.jsx`) so the user can update their password from within the UI.

## Backend Changes

### 1. Add new endpoint in `api/_lib/handlers/auth.js`

Add a new handler block BEFORE the `return err(res, "Not found", 404)` fallback:

```
// POST ?action=change-password
if (req.method === "POST" && action === "change-password") {
  if (!userId) return err(res, "Unauthorised", 401);
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword) return err(res, "Current password and new password required");
  if (newPassword.length < 8) return err(res, "New password must be at least 8 characters");

  const [users] = await db.execute(
    "SELECT id, password_hash FROM users WHERE id = ?",
    [userId]
  );
  if (!users.length) return err(res, "User not found", 404);

  const valid = await bcrypt.compare(currentPassword, users[0].password_hash);
  if (!valid) return err(res, "Current password is incorrect", 401);

  const hash = await bcrypt.hash(newPassword, 12);
  await db.execute(
    "UPDATE users SET password_hash = ? WHERE id = ?",
    [hash, userId]
  );
  return ok(res, { success: true });
}
```

Import note: `bcrypt` and `crypto` are already imported at the top of the file.

### 2. Add the API method in `src/api.js`

Add a method to the `auth` object (around line 189):

```
changePassword: (currentPassword, newPassword) =>
  post(`${BASE}/api/data?resource=auth&action=change-password`, { currentPassword, newPassword }),
```

## Frontend Changes

### 3. Add "Change Password" form in the Settings modal

In `src/TheBrain.jsx`, inside the Settings modal section (around lines 3402-3634), add a new section **after the "User Goals & Targets" section and before "AI Provider Settings"**.

The section should:

- Have a heading: "Change Password"
- Three fields (all password type):
  - Current Password
  - New Password
  - Confirm New Password
- A "Update Password" button
- On click: validate new passwords match, call `authApi.changePassword(current, new)`, show success/error feedback
- Use the existing inline modal pattern (same as the "Font Family" select or "Restart Onboarding" button)

Use local state (useState) for the three fields. Use a local feedback message (success green / error red) rather than a toast/notification.

The existing modal already has a `<div style={{ display: "flex", flexDirection: "column", gap: 8 }}>` pattern.

## Test

- Restart the Brain API server if needed: `kill -9 $(lsof -t -i:3100) 2>/dev/null; cd ~/the-brain-2 && node scripts/local-server.js > /tmp/brain-server.log 2>&1 &`
- Restart the Vite dev server if needed: `kill -9 $(lsof -t -i:5173) 2>/dev/null; cd ~/the-brain-2 && npm run dev > /tmp/brain-dev.log 2>&1 &`
- Open the UI at http://145.241.200.156:5173, go to Settings, and verify the Change Password form appears and works.
