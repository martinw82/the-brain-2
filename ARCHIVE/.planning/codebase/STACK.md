# Technology Stack

**Analysis Date:** 2026-04-21

## Languages

**Primary:**

- JavaScript (ES2022, ES Modules) - Frontend and backend API
- JSX - React components
- TypeScript definitions via JSDoc patterns in some files

**Secondary:**

- TypeScript definitions via JSDoc patterns in certain modules

## Runtime

**Environment:**

- Node.js 24.x (engine requirement in `package.json`)
- Node.js 18.x+ minimum for `packages/spine-worker`

**Package Manager:**

- npm (version varies by environment)
- Lockfile: `package-lock.json` present (confirmed)

## Frameworks

**Core:**

- React 18.3.1 - UI framework
- Express 5.2.1 - Backend API server

**Testing:**

- Jest 30.3.0 - Unit testing with jsdom environment
- Cypress 15.12.0 - E2E testing
- babel-jest 30.3.0 - Babel integration for Jest
- @testing-library/react 16.3.2 - React component testing
- @testing-library/jest-dom 6.9.1 - DOM assertions
- jest-environment-jsdom 30.3.0 - jsdom test environment

**Build/Dev:**

- Vite 6.0.0 - Build tool and dev server
- Rollup 4.27.0 - Bundling
- Prettier 3.8.1 - Code formatting
- ESLint 10.0.3 - Linting

**Linting Plugins:**

- eslint-plugin-react 7.37.5
- eslint-plugin-react-hooks 7.0.1
- eslint-plugin-jsx-a11y 6.10.2
- @eslint/js 10.0.1

**Babel:**

- @babel/core 7.29.0
- @babel/preset-env 7.29.0
- @babel/preset-react 7.28.5
- babel-jest 30.3.0

**Vite Plugins:**

- @vitejs/plugin-react 4.3.1

## Key Dependencies

**Database:**

- mysql2 3.11.3 - MySQL/TiDB driver (via mysql2/promise)

**Authentication:**

- jsonwebtoken 9.0.2 - JWT handling
- bcryptjs 2.4.3 - Password hashing

**Frontend:**

- react 18.3.1
- react-dom 18.3.1

**Utilities:**

- dotenv 17.3.1 - Environment configuration
- dompurify 3.3.3 - HTML sanitization
- jsonpath-plus 10.0.0 - JSONPath queries
- cors 2.8.6 - CORS handling (server-side)

**Spine Worker Package** (`packages/spine-worker`):

- commander 11.0.0 - CLI framework
- chalk 5.3.0 - Terminal styling
- inquirer 9.2.0 - Interactive prompts
- node-fetch 3.3.0 - HTTP client
- eventsource 2.0.2 - SSE client
- fs-extra 11.1.0 - File system utilities
- os 0.1.2 - OS utilities
- path 0.12.7 - Path utilities

**AWS SDK (lazy-loaded):**

- @aws-sdk/client-s3 - S3 operations
- @aws-sdk/s3-request-presigner - Presigned URLs

## Configuration

**Environment:**

- `.env` file with environment variables (not committed)
- `.env.example` as template (not committed)

**Key env vars:**

- `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` - Database connection
- `JWT_SECRET` - Auth secret
- AI provider API keys: `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GOOGLE_API_KEY`, `GROQ_API_KEY`, `DEEPSEEK_API_KEY`, `MISTRAL_API_KEY`, `MOONSHOT_API_KEY`, `OPENROUTER_API_KEY`, `KILOCODE_API_KEY`, `TOGETHER_API_KEY`
- Cloudflare R2: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`

**Build:**

- `vite.config.js` - Vite configuration with React plugin and API proxy to localhost:3100
- `eslint.config.js` - ESLint configuration with React/JSX support
- `jest.config.cjs` - Jest configuration for unit tests (jsdom environment, 50% coverage threshold)
- `vercel.json` - Vercel deployment configuration
- `cypress.config.js` - Cypress E2E configuration
- `.husky/` - Git hooks via Husky (pre-commit, pre-push)

## Platform Requirements

**Development:**

- Node.js 24.x
- MySQL/TiDB database (local or cloud)
- npm dependencies

**Production:**

- Vercel deployment (inferred from vercel.json and hardcoded URLs like `https://the-brain-2.vercel.app`)
- Cloud database (TiDB Cloud recommended per .env.example)
- Cloudflare R2 for file storage (configured in `api/_lib/storage/index.js`)

---

_Stack analysis: 2026-04-21_
