# TaskFlow

A production-style **NX 23 monorepo** demonstrating a full-stack task-management platform: one React 19 SPA and three NestJS 11 microservices, sharing typed libraries, with JWT auth, TypeORM/PostgreSQL, Docker, and CI/CD.

> **Toolchain:** Node 22 LTS · NX 23 · NestJS 11.1 · React 19.2 · TypeScript 5.9 · Jest 30 · Webpack 5 · PostgreSQL 17
>
> Run everything under Node 22 (`nvm use 22`). ESLint uses **flat config** (`eslint.config.mjs`).

> 📘 **Want to build a workspace like this from scratch?** Follow [docs/NX-MONOREPO-BOOTSTRAP.md](docs/NX-MONOREPO-BOOTSTRAP.md) — a verified, step-by-step guide (with a troubleshooting table) for bootstrapping a NestJS + React NX monorepo from an empty folder to green `lint`/`test`/`build`.

---

## Table of Contents

1. [Architecture](#architecture)
2. [API Design Flow](#api-design-flow)
3. [Project Structure](#project-structure)
4. [Prerequisites](#prerequisites)
5. [Getting Started](#getting-started)
6. [NX Commands Reference](#nx-commands-reference)
7. [Adding New Projects (NX Generators)](#adding-new-projects-nx-generators)
8. [Module Boundaries](#module-boundaries)
9. [Environment Variables](#environment-variables)

---

## Architecture

TaskFlow splits responsibilities across **deployable apps** (`apps/`) and **shared libraries** (`libs/`). Apps are leaves on the dependency tree; libs are the reusable branches. Nothing in `libs/` may import from `apps/` — this is enforced at lint time.

```mermaid
flowchart TB
  subgraph Client
    WEB["web — React 19 SPA<br/>:4200"]
  end

  subgraph Gateway["Local: Webpack devServer proxy · Prod: API Gateway"]
    PROXY{{"prefix routing<br/>/api/&lt;service&gt;"}}
  end

  subgraph Services["NestJS microservices"]
    AUTH["auth-service :3001<br/>login / register / me"]
    TASKS["tasks-service :3002<br/>task CRUD"]
    USERS["users-service :3003<br/>user management"]
  end

  DB[("PostgreSQL 17")]
  REDIS[("Redis")]

  WEB -->|/api/auth/*| PROXY
  WEB -->|/api/tasks/*| PROXY
  WEB -->|/api/users/*| PROXY
  PROXY -->|strip /api/auth| AUTH
  PROXY -->|strip /api/tasks| TASKS
  PROXY -->|strip /api/users| USERS
  AUTH --> DB
  TASKS --> DB
  USERS --> DB
  AUTH -.refresh tokens.-> REDIS
```

### Projects

| Project         | Type         | Tag                | Port | Responsibility                                |
| --------------- | ------------ | ------------------ | ---- | --------------------------------------------- |
| `web`           | app (React)  | `type:app`         | 4200 | SPA — TaskBoard UI                            |
| `auth-service`  | app (NestJS) | `type:app`         | 3001 | JWT issuance: register / login / me           |
| `tasks-service` | app (NestJS) | `type:app`         | 3002 | Task CRUD (JWT-guarded)                       |
| `users-service` | app (NestJS) | `type:app`         | 3003 | User management (JWT-guarded)                 |
| `types`         | lib (tsc)    | `type:util`        | —    | Shared interfaces, enums, API endpoint paths  |
| `utils`         | lib (tsc)    | `type:util`        | —    | Shared helpers (date formatting)              |
| `ui`            | lib (React)  | `type:ui`          | —    | Shared React components (`Button`)            |
| `data-access`   | lib          | `type:data-access` | —    | Axios client + typed API modules (React side) |

### Dependency graph

Only these import edges exist (run `npm run graph` to explore interactively):

```mermaid
flowchart LR
  web --> ui
  web --> data-access
  web --> utils
  web --> types
  data-access --> types
  auth-service --> types
  tasks-service --> types
  users-service --> types
```

The single source of truth for domain types (`User`, `Task`) and API paths lives in `libs/types` and is consumed by **both** the frontend and the backend — change a type once, every consumer is type-checked against it.

---

## API Design Flow

Requests never hit a service directly from the browser. They go through a prefix-based router (Webpack devServer proxy locally, an API Gateway in production) that **strips the `/api/<service>` segment**. The frontend code is identical in both environments — only the gateway changes.

> **Routing convention**
>
> - `/api/auth/login` → proxy strips `/api/auth` → auth-service receives `/login` (root `@Controller()`)
> - `/api/tasks/tasks` → proxy strips `/api/tasks` → tasks-service receives `/tasks` (`@Controller('tasks')`)
> - `/api/users/users/me` → proxy strips `/api/users` → users-service receives `/users/me` (`@Controller('users')`)

### End-to-end request sequence (login, then an authenticated call)

```mermaid
sequenceDiagram
    participant U as React SPA (web)
    participant DA as libs/data-access<br/>(axios + interceptors)
    participant PX as Proxy / API Gateway
    participant AS as auth-service :3001
    participant TS as tasks-service :3002
    participant DB as PostgreSQL

    Note over U,DA: Endpoint paths come from libs/types (api.enum.ts)
    U->>DA: authApi.login({ email, password })
    DA->>PX: POST /api/auth/login
    PX->>AS: POST /login  (prefix stripped)
    AS->>DB: find user, bcrypt.compare
    AS-->>DA: { access_token, user }
    DA-->>U: store token in localStorage

    Note over DA: request interceptor attaches<br/>Authorization: Bearer <token>
    U->>DA: tasksApi.getAll()
    DA->>PX: GET /api/tasks/tasks  (+ Bearer)
    PX->>TS: GET /tasks
    TS->>TS: AuthGuard('jwt') verifies signature
    TS->>DB: SELECT tasks
    TS-->>DA: Task[]
    DA-->>U: render TaskBoard

    Note over DA: response interceptor: on 401,<br/>clear token → redirect /login
```

### Layered request path inside a NestJS service

```
HTTP request
    │
    ▼
ValidationPipe ──▶ rejects payloads that fail class-validator DTO rules
    │
    ▼
AuthGuard('jwt') ──▶ Passport JwtStrategy verifies token, sets request.user
    │
    ▼
Controller ──▶ thin HTTP adapter, no business logic
    │
    ▼
Service ──▶ business logic
    │
    ▼
TypeORM Repository ──▶ PostgreSQL
```

- **DTOs** (`class-validator`) validate every request body; the global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`) strips unknown fields and coerces types.
- **`ConfigService`** reads all env vars — services never touch `process.env` directly.
- **Swagger** is auto-generated from decorators and served at `/docs` on each service (non-production only).

---

## Project Structure

```
taskflow/
├── apps/
│   ├── web/                    # React 19 SPA (port 4200)
│   ├── auth-service/           # NestJS — JWT auth (3001)
│   ├── tasks-service/          # NestJS — task CRUD (3002)
│   └── users-service/          # NestJS — user mgmt (3003)
├── libs/
│   ├── types/                  # Shared TS types, enums, API paths  → @taskflow/types
│   ├── utils/                  # Shared helpers                     → @taskflow/utils
│   ├── ui/                     # Shared React components            → @taskflow/ui
│   └── data-access/            # Axios API layer                    → @taskflow/data-access
├── .github/workflows/          # ci.yml, deploy-azure.yml, deploy-aws.yml
├── docker-compose.yml          # PostgreSQL 17 + Redis
├── eslint.config.mjs           # Flat ESLint config + module boundaries
├── nx.json                     # Workspace config (plugins, caching, target defaults)
└── tsconfig.base.json          # Path aliases (@taskflow/*)
```

Import shared code via path aliases, never deep relative paths:

```ts
import { Task, TasksApi } from '@taskflow/types';
import { tasksApi } from '@taskflow/data-access';
import { Button } from '@taskflow/ui';
import { formatDate } from '@taskflow/utils';
```

---

## Prerequisites

- **Node 22 LTS** (`nvm use 22`) — NX 23 dropped Node 20
- **Docker Desktop** (for local PostgreSQL + Redis)
- npm 10+

---

## Getting Started

```bash
# 1. Use the correct Node version
nvm use 22

# 2. Install dependencies
npm ci

# 3. Copy env template and start the database
cp .env.example .env
npm run db:up

# 4. Run everything (SPA + 3 services)
npm run serve:all
```

Then open:

| URL                        | What                  |
| -------------------------- | --------------------- |
| http://localhost:4200      | React SPA (TaskBoard) |
| http://localhost:3001/docs | auth-service Swagger  |
| http://localhost:3002/docs | tasks-service Swagger |
| http://localhost:3003/docs | users-service Swagger |

---

## NX Commands Reference

### Convenience scripts (`package.json`)

| Script                    | Runs                                         |
| ------------------------- | -------------------------------------------- |
| `npm start`               | Serve the web SPA only                       |
| `npm run serve:all`       | Serve SPA + all 3 services (`--parallel=4`)  |
| `npm run serve:backend`   | Serve the 3 services only                    |
| `npm run build:all`       | Build every project                          |
| `npm run build:prod`      | Production build of every project            |
| `npm run build:affected`  | Build only projects affected by your changes |
| `npm run test:all`        | Test every project                           |
| `npm run test:affected`   | Test only affected projects                  |
| `npm run lint:all`        | Lint every project                           |
| `npm run lint:affected`   | Lint only affected projects                  |
| `npm run graph`           | Open the interactive dependency graph        |
| `npm run format`          | Prettier-format the whole repo               |
| `npm run db:up` / `:down` | Start / stop PostgreSQL + Redis              |
| `npm run db:reset`        | Wipe volumes and recreate the database       |

### Raw NX commands

| Command                                       | Usage                                                       |
| --------------------------------------------- | ----------------------------------------------------------- |
| `npx nx serve <project>`                      | Run a single app in watch mode                              |
| `npx nx build <project>`                      | Build one project (dependencies build first via `^build`)   |
| `npx nx test <project>`                       | Unit-test one project                                       |
| `npx nx lint <project>`                       | Lint one project                                            |
| `npx nx run <project>:<target>`               | Run any target explicitly                                   |
| `npx nx run-many --target=<t> --all`          | Run a target across every project                           |
| `npx nx run-many --target=<t> --projects=a,b` | Run a target across selected projects                       |
| `npx nx affected --target=<t>`                | Run a target only where the code (or a dependency) changed  |
| `npx nx affected --target=build --base=main`  | Compare against a specific base branch                      |
| `npx nx graph`                                | Visualise the whole dependency graph                        |
| `npx nx graph --affected`                     | Visualise only what your change affects                     |
| `npx nx show project <project>`               | List a project's inferred targets and config                |
| `npx nx show projects`                        | List every project in the workspace                         |
| `npx nx sync`                                 | Sync TypeScript project references to the dependency graph  |
| `npx nx reset`                                | Clear the NX cache and daemon (fixes stale-cache weirdness) |

**Why `affected` matters:** in a monorepo, running all tests/builds on every change is wasteful. NX computes the impact set from the dependency graph — change `libs/types` and all four apps rebuild; change only `apps/web` and just `web` rebuilds. CI uses this to stay proportional to the size of the change.

**Caching:** targets marked `cache: true` in `nx.json` replay prior outputs when inputs are unchanged. Add `--skip-nx-cache` to force a fresh run.

---

## Adding New Projects (NX Generators)

Always scaffold with a generator — never hand-create a project — so NX wires the `project.json`, tsconfig references, path alias, and lint/test targets correctly. Pass the name with `--name=` (positional args are rejected in NX 23) and always set a `--tags` value so [module boundaries](#module-boundaries) apply.

### New NestJS microservice

```bash
npx nx generate @nx/nest:app \
  --name=notifications-service \
  --directory=apps/notifications-service \
  --tags=type:app
```

Then, following the existing services:

1. Rewrite `src/main.ts` using the bootstrap in `apps/auth-service/src/main.ts` (ValidationPipe, CORS, Swagger) and pick a new port.
2. Add unit-test wiring the Nest generator omits: a `jest.config.ts` + `tsconfig.spec.json`, and add `"src/**/*.spec.ts"` to the `exclude` in `tsconfig.app.json` (copy from `apps/auth-service`).
3. Add the port to `.env` / `.env.example` and to `docker-compose.yml` if it needs its own resources.
4. Add a proxy entry in `apps/web/webpack.config.js` → `devServer.proxy`.
5. Add endpoint enums to `libs/types/src/lib/api.enum.ts`.
6. Add a `Dockerfile` (copy the multi-stage one from `apps/auth-service`).
7. Add a deploy step to `.github/workflows/deploy-*.yml`.

### New utility / types library (built with tsc)

```bash
npx nx generate @nx/js:lib \
  --name=validation \
  --directory=libs/validation \
  --bundler=tsc \
  --importPath=@taskflow/validation \
  --tags=type:util
```

If the lib uses a runtime npm package (e.g. `date-fns`), add it to that lib's own `libs/<name>/package.json` `dependencies` — the `@nx/dependency-checks` lint rule enforces this.

### New shared React component library

```bash
npx nx generate @nx/react:lib \
  --name=forms \
  --directory=libs/forms \
  --bundler=none \
  --importPath=@taskflow/forms \
  --tags=type:ui
```

### New data-access (API) library

```bash
npx nx generate @nx/js:lib \
  --name=reporting-data \
  --directory=libs/reporting-data \
  --bundler=none \
  --importPath=@taskflow/reporting-data \
  --tags=type:data-access
```

> After generating, run `npx nx sync` and a quick `npx nx lint <new-project>` to confirm the wiring and boundaries are correct.

---

## Module Boundaries

The most important lint rule in the workspace is `@nx/enforce-module-boundaries` (in `eslint.config.mjs`). It enforces the dependency direction using each project's `tags`:

| Source tag         | May depend on                                              |
| ------------------ | ---------------------------------------------------------- |
| `type:app`         | `type:feature`, `type:ui`, `type:util`, `type:data-access` |
| `type:feature`     | `type:ui`, `type:util`, `type:data-access`                 |
| `type:ui`          | `type:util`                                                |
| `type:data-access` | `type:util`                                                |
| `type:util`        | (nothing — leaves of the graph)                            |

If `libs/utils` ever tries to import from an app, or `libs/ui` imports `data-access`, lint fails. This prevents circular dependencies and accidental coupling at review time instead of at 2am in production.

---

## Environment Variables

Copy `.env.example` → `.env` (the real `.env` is git-ignored; commit `.env.example` only). Backend services read these via `ConfigService`.

| Variable                                                          | Purpose                                                                          |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `PG_HOST` / `PG_PORT` / `PG_USER` / `PG_PASSWORD` / `PG_DATABASE` | PostgreSQL connection                                                            |
| `JWT_SECRET` / `JWT_EXPIRES_IN`                                   | Access-token signing                                                             |
| `JWT_REFRESH_SECRET` / `JWT_REFRESH_EXPIRES_IN`                   | Refresh-token signing                                                            |
| `AUTH_SERVICE_PORT` / `TASKS_SERVICE_PORT` / `USERS_SERVICE_PORT` | Service ports                                                                    |
| `NX_PUBLIC_API_URL`                                               | Frontend API base URL (the `NX_PUBLIC_` prefix exposes it to the browser bundle) |
| `REDIS_HOST` / `REDIS_PORT`                                       | Redis connection                                                                 |
| `NODE_ENV`                                                        | `development` enables Swagger + TypeORM `synchronize`                            |

> `synchronize: true` is used only when `NODE_ENV !== 'production'`. Never enable it in production — use migrations.
