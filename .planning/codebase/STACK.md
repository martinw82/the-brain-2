# Technology Stack

**Analysis Date:** 2026-04-06

## Languages

**Primary:**

- JavaScript (ES Modules) - Frontend and backend API
- Node.js 24.x - Runtime environment

**Build Target:**

- Browser (React SPA) - Target frontend platform

## Runtime

**Environment:**

- Node.js 24.x specified in `package.json` engines

**Package Manager:**

- npm (Node Package Manager)
- Lockfile: Present (`package-lock.json` expected)

## Frameworks

**Core:**

- React 18.3.1 - UI framework
- React DOM 18.3.1 - DOM rendering

**Build/Dev:**

- Vite 6.0.0 - Build tool and dev server
- Rollup 4.27.0 - Module bundler

**Testing:**

- Jest 30.3.0 - Test runner
- Babel-Jest 30.3.0 - JavaScript transpilation for tests
- Cypress 15.12.0 - E2E testing
- @testing-library/react 16.3.2 - React component testing
- @testing-library/jest-dom 6.9.1 - DOM assertions
- jest-environment-jsdom 30.3.0 - jsdom test environment

**Linting/Formatting:**

- ESLint 10.0.3 - Code linting
- @eslint/js 10.0.1 - ESLint config
- Prettier 3.8.1 - Code formatting
- eslint-plugin-react 7.37.5 - React rules
- eslint-plugin-react-hooks 7.0.1 - React hooks rules
- eslint-plugin-jsx-a11y 6.10.2 - Accessibility rules

**Babel:**

- @babel/core 7.29.0 - Core transpiler
- @babel/preset-env 7.29.0 - Environment presets
- @babel/preset-react 7.28.5 - React JSX transpilation
- babel-jest 30.3.0 - Babel integration for Jest

**Vite Plugins:**

- @vitejs/plugin-react 4.3.1 - React Fast Refresh

## Key Dependencies

**Core Runtime:**

- react 18.3.1 - UI library
- react-dom 18.3.1 - React DOM renderer

**Backend/Database:**

- mysql2 3.11.3 - MySQL database client
- bcryptjs 2.4.3 - Password hashing
- jsonwebtoken 9.0.2 - JWT authentication

**Utilities:**

- dotenv 17.3.1 - Environment variable loading
- dompurify 3.3.3 - HTML sanitization

## API/Server

**Backend Stack:**

- Custom Node.js API in `api/` directory
- Vercel serverless functions (Vercel-compatible API routes)
- No additional backend framework listed

## Configuration

**Build Configuration:**

- `vite.config.js` - Vite build config
- `babel.config.cjs` - Babel transpilation config
- `eslint.config.js` - ESLint rules
- `jest.config.cjs` - Jest test configuration

**Project Configuration:**

- `package.json` - Project metadata and scripts

## Database

**Primary Database:**

- MySQL (via mysql2 3.11.3)
- Connection string: Environment variable `DATABASE_URL` or separate env vars

**Migrations:**

- `src/migrations/*.sql` - Database migrations in source
- `api/_lib/db/migrations/*.sql` - Additional migrations
- Location: `scripts/migrate.js` - Migration runner

**Schema Management:**

- Manual SQL migrations
- Migration files include schema for users, sessions, projects, tasks, etc.

## Platform Requirements

**Development:**

- Node.js 24.x
- npm for package management

**Production:**

- Vercel (inferred from API structure and Vercel references in code)
- MySQL database (external)
- Environment variables for configuration

---

_Stack analysis: 2026-04-06_
