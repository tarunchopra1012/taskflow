# Bootstrapping a NestJS + React NX Monorepo (that actually builds)

> A **verified, reproducible** guide to standing up a full-stack NX 23 monorepo — three NestJS 11 microservices, one React 19 SPA, and shared TypeScript libraries — from an empty folder to green `lint` / `test` / `build`.
>
> Every command and config here was run end-to-end. Where the "obvious" version or setting breaks (and several do, because the toolchain moved faster than most tutorials), this guide uses the combination that works and explains why in the [Troubleshooting](#troubleshooting--why-these-versions) section.

**Final stack:** Node 22 LTS · NX 23 · NestJS 11.1 · React 19.2 · TypeScript 5.9 · Jest 30 · Webpack 5 · ESLint 9 (flat config) · TypeORM 0.3 · PostgreSQL 17

---

## Table of Contents

1. [The 5 gotchas that break most tutorials](#the-5-gotchas-that-break-most-tutorials)
2. [Prerequisites](#prerequisites)
3. [Step 1 — Create the workspace](#step-1--create-the-workspace)
4. [Step 2 — Install & align plugins](#step-2--install--align-plugins)
5. [Step 3 — Root configuration](#step-3--root-configuration)
6. [Step 4 — Generate apps and libraries](#step-4--generate-apps-and-libraries)
7. [Step 5 — Shared library code](#step-5--shared-library-code)
8. [Step 6 — The auth microservice (JWT)](#step-6--the-auth-microservice-jwt)
9. [Step 7 — Tasks & users services](#step-7--tasks--users-services)
10. [Step 8 — Wire the React frontend](#step-8--wire-the-react-frontend)
11. [Step 9 — Give the services a test target](#step-9--give-the-services-a-test-target)
12. [Step 10 — Database, Docker, env](#step-10--database-docker-env)
13. [Step 11 — Validate everything](#step-11--validate-everything)
14. [Step 12 — Docker images & CI/CD](#step-12--docker-images--cicd)
15. [Troubleshooting & why these versions](#troubleshooting--why-these-versions)
16. [Command cheat sheet](#command-cheat-sheet)

---

## The 5 gotchas that break most tutorials

If you remember nothing else, remember these. Each one cost real debugging time; this guide is ordered so you never hit them.

1. **Node 22 is mandatory.** NX 23 dropped Node 20. If your shell defaults to an older Node, every generator and install fails in confusing ways. `nvm use 22` first, every time.
2. **ESLint 9, not 10.** NX 23's lint plugins (`eslint-plugin-import`, `typescript-eslint`) don't support ESLint 10 yet, and NX 23 uses **flat config** (`eslint.config.mjs`) — the legacy `.eslintrc.*` format is ignored by ESLint 9+.
3. **Don't hand-install `@babel/*`.** A bare `npm i -D @babel/core @babel/preset-env …` resolves to **Babel 8**, which breaks `ts-jest` and `@nx/react`. The React generator installs the correct Babel 7 for you.
4. **Pin `typeorm@^0.3`.** `typeorm@*` now resolves to `1.0.0`, whose strict `ts-node` peer collides with Jest 30's.
5. **`moduleResolution: "bundler"` + `module: "commonjs"` is invalid.** Many guides copy this combo into `tsconfig.base.json`; it fails every `tsc`-built library. Use `node10`.

---

## Prerequisites

```bash
nvm install 22
nvm use 22
node --version   # v22.x  ← must be 22
npm --version    # 10.x
docker --version # for local Postgres/Redis
```

> **Tip:** put `nvm use 22` in the project's `.nvmrc` (`echo "22" > .nvmrc`) so collaborators land on the right version.

Throughout this guide the workspace is called **`taskflow`** and the npm scope is **`@taskflow`**. Substitute your own names.

---

## Step 1 — Create the workspace

```bash
npx create-nx-workspace@23 taskflow --preset=ts --nxCloud=skip --packageManager=npm
cd taskflow
```

- `--preset=ts` gives a blank TypeScript workspace — no sample apps you'll have to delete. You add every project deliberately.
- `--nxCloud=skip` — set up local caching first; add NX Cloud later with `nx connect` if you want remote caching.
- Pin `@23` (not `@latest`) so a future NX 24 release doesn't change the behaviour under you.

You now have `nx.json`, `package.json`, `tsconfig.base.json`, `.gitignore`.

---

## Step 2 — Install & align plugins

All `@nx/*` packages **must match the `nx` core major version**. Mixing (e.g. `nx@23` with `@nx/react@22`) causes subtle generator failures.

```bash
npm install --save-dev \
  @nx/nest@23 @nx/react@23 @nx/js@23 @nx/webpack@23 @nx/eslint@23 @nx/jest@23
```

Now install ESLint **9** and the flat-config helpers the NX presets need. This is the step most guides get wrong — do it explicitly:

```bash
npm install --save-dev \
  eslint@^9 @eslint/js@^9 typescript-eslint@^8 \
  @typescript-eslint/eslint-plugin@^8 @typescript-eslint/parser@^8 \
  @nx/eslint-plugin@23 eslint-config-prettier jsonc-eslint-parser eslint-plugin-import
```

Formatting + git hooks:

```bash
npm install --save-dev prettier husky lint-staged pretty-quick
npx husky init
```

> Do **not** run `npm i -D @babel/*` here. See [gotcha #3](#the-5-gotchas-that-break-most-tutorials). The React app generator (Step 4) pulls in Babel 7 correctly on its own.

---

## Step 3 — Root configuration

### `nx.json`

The workspace brain: inferred plugins, cache inputs, and target defaults.

```json
{
  "$schema": "./node_modules/nx/schemas/nx-schema.json",
  "defaultBase": "main",
  "namedInputs": {
    "default": ["{projectRoot}/**/*", "sharedGlobals"],
    "production": [
      "default",
      "!{projectRoot}/**/?(*.)+(spec|test).[jt]s?(x)?(.snap)",
      "!{projectRoot}/tsconfig.spec.json",
      "!{projectRoot}/jest.config.[jt]s"
    ],
    "sharedGlobals": []
  },
  "plugins": [
    {
      "plugin": "@nx/webpack/plugin",
      "options": {
        "buildTargetName": "build",
        "serveTargetName": "serve",
        "previewTargetName": "preview"
      }
    },
    { "plugin": "@nx/eslint/plugin", "options": { "targetName": "lint" } },
    { "plugin": "@nx/jest/plugin", "options": { "targetName": "test" } }
  ],
  "targetDefaults": {
    "build": { "cache": true, "dependsOn": ["^build"] },
    "test": {
      "cache": true,
      "inputs": ["default", "^production", "{workspaceRoot}/jest.preset.js"]
    },
    "lint": { "cache": true, "inputs": ["default", "{workspaceRoot}/eslint.config.mjs"] }
  }
}
```

**Key ideas to be able to explain:** `namedInputs.production` excludes test files, so a spec change never invalidates a build cache entry. `dependsOn: ["^build"]` means "build my dependencies first". `cache: true` replays prior outputs when inputs are unchanged.

### `tsconfig.base.json`

Leave the generated file mostly alone, but set a **valid** module/resolution pair and decorator support for NestJS. Do **not** pre-populate `paths` — the library generators add each alias for you (pre-adding them causes an "import path already used" error).

```jsonc
{
  "compileOnSave": false,
  "compilerOptions": {
    "rootDir": ".",
    "sourceMap": true,
    "declaration": false,
    "moduleResolution": "node10", // NOT "bundler" — invalid with module:commonjs
    "emitDecoratorMetadata": true, // required for NestJS DI
    "experimentalDecorators": true,
    "importHelpers": true,
    "target": "ES2022",
    "module": "commonjs",
    "lib": ["ES2022", "dom"],
    "skipLibCheck": true,
    "baseUrl": ".",
    "paths": {}, // ← generators fill this in
  },
  "exclude": ["node_modules", "tmp"],
}
```

### `eslint.config.mjs` (flat config — the root ruleset)

This replaces `.eslintrc.*` entirely and encodes the module-boundary graph.

```js
import nx from '@nx/eslint-plugin';

export default [
  ...nx.configs['flat/base'],
  ...nx.configs['flat/typescript'],
  ...nx.configs['flat/javascript'],
  { ignores: ['**/dist', '**/node_modules', '**/.nx', '**/coverage'] },
  {
    files: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx'],
    rules: {
      '@nx/enforce-module-boundaries': [
        'error',
        {
          enforceBuildableLibDependency: true,
          allow: [],
          depConstraints: [
            {
              sourceTag: 'type:app',
              onlyDependOnLibsWithTags: [
                'type:feature',
                'type:ui',
                'type:util',
                'type:data-access',
              ],
            },
            {
              sourceTag: 'type:feature',
              onlyDependOnLibsWithTags: ['type:ui', 'type:util', 'type:data-access'],
            },
            { sourceTag: 'type:ui', onlyDependOnLibsWithTags: ['type:util'] },
            { sourceTag: 'type:data-access', onlyDependOnLibsWithTags: ['type:util'] },
            { sourceTag: 'type:util', onlyDependOnLibsWithTags: [] },
          ],
        },
      ],
    },
  },
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },
  {
    files: ['**/*.spec.ts', '**/*.spec.tsx', '**/*.test.ts'],
    rules: { '@typescript-eslint/no-explicit-any': 'off' },
  },
];
```

> The property is `onlyDependOnLibsWithTags` — **not** `onlyDependOn`, which older guides use and which fails schema validation in NX 23.

### `.prettierrc`

```json
{
  "singleQuote": true,
  "trailingComma": "all",
  "printWidth": 100,
  "tabWidth": 2,
  "semi": true,
  "arrowParens": "always",
  "endOfLine": "lf"
}
```

`.prettierignore`:

```
dist
node_modules
.nx
coverage
*.lock
```

### `.editorconfig`

```ini
root = true

[*]
charset = utf-8
indent_style = space
indent_size = 2
end_of_line = lf
insert_final_newline = true
trim_trailing_whitespace = true

[*.md]
trim_trailing_whitespace = false
```

### Jest preset

`jest.preset.js`:

```js
const nxPreset = require('@nx/jest/preset').default;
module.exports = { ...nxPreset };
```

`jest.config.ts`:

```ts
import { getJestProjectsAsync } from '@nx/jest';
export default async () => ({ projects: await getJestProjectsAsync() });
```

### Husky + lint-staged

`.husky/pre-commit`:

```sh
npm run prettier-pre-commit
npx lint-staged
```

`.husky/install.mjs` (skips hooks in CI):

```js
if (process.env.CI === 'true' || process.env.NODE_ENV === 'production') process.exit(0);
const husky = (await import('husky')).default;
console.log(husky());
```

Add to `package.json`:

```json
{
  "scripts": {
    "prepare": "node .husky/install.mjs",
    "format": "prettier --write .",
    "format:check": "prettier --check .",
    "prettier-pre-commit": "pretty-quick --staged"
  },
  "lint-staged": {
    "*.{ts,tsx,js,jsx}": ["eslint --fix", "prettier --write"],
    "*.{json,md,yml,yaml}": ["prettier --write"]
  }
}
```

---

## Step 4 — Generate apps and libraries

> **Two rules for every generator in NX 23:**
>
> - Pass the name with `--name=` — a **positional** name (`nx g @nx/nest:app auth-service`) is rejected.
> - Always pass a `--tags=` value so module boundaries apply.

### Backend services

```bash
npx nx g @nx/nest:app --name=auth-service  --directory=apps/auth-service  --tags=type:app --no-interactive
npx nx g @nx/nest:app --name=tasks-service --directory=apps/tasks-service --tags=type:app --no-interactive
npx nx g @nx/nest:app --name=users-service --directory=apps/users-service --tags=type:app --no-interactive
```

### React SPA

```bash
npx nx g @nx/react:app --name=web --directory=apps/web \
  --bundler=webpack --style=scss --routing=true --e2eTestRunner=none \
  --tags=type:app --no-interactive
```

This is where the correct Babel 7 gets installed for you.

### Shared libraries

```bash
# tsc-built libs (compiled to their own dist)
npx nx g @nx/js:lib    --name=types       --directory=libs/types       --bundler=tsc  --importPath=@taskflow/types       --tags=type:util --no-interactive
npx nx g @nx/js:lib    --name=utils       --directory=libs/utils       --bundler=tsc  --importPath=@taskflow/utils       --tags=type:util --no-interactive

# buildless libs (consumed from source via path alias)
npx nx g @nx/react:lib --name=ui          --directory=libs/ui          --bundler=none --importPath=@taskflow/ui          --tags=type:ui   --no-interactive
npx nx g @nx/js:lib    --name=data-access --directory=libs/data-access --bundler=none --importPath=@taskflow/data-access --tags=type:data-access --no-interactive
```

Passing `--importPath` makes the generator register the alias in `tsconfig.base.json` (that's why you left `paths` empty in Step 3). Verify:

```bash
npx nx show projects   # 11 projects: 4 apps, 4 libs, 3 *-e2e
```

### Runtime dependencies

```bash
# NestJS ecosystem  (typeorm pinned to 0.3 — see gotcha #4)
npm install @nestjs/config @nestjs/swagger @nestjs/jwt @nestjs/passport \
  @nestjs/typeorm typeorm@^0.3 pg passport passport-jwt \
  class-validator class-transformer bcryptjs
npm install --save-dev @types/passport-jwt @types/bcryptjs

# frontend
npm install axios date-fns
```

---

## Step 5 — Shared library code

Delete the generated stub files inside each `libs/*/src/lib` and replace the index + add real files.

**`libs/types/src/index.ts`**

```ts
export * from './lib/user.types';
export * from './lib/task.types';
export * from './lib/api.enum';
export * from './lib/auth.types';
```

**`libs/types/src/lib/user.types.ts`**

```ts
export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  createdAt: Date;
}
export enum UserRole {
  Admin = 'admin',
  Member = 'member',
  Viewer = 'viewer',
}
```

**`libs/types/src/lib/task.types.ts`**

```ts
export interface Task {
  id: string;
  title: string;
  description?: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId?: string;
  createdAt: Date;
  updatedAt: Date;
}
export enum TaskStatus {
  Todo = 'todo',
  InProgress = 'in_progress',
  Done = 'done',
}
export enum TaskPriority {
  Low = 'low',
  Medium = 'medium',
  High = 'high',
}
```

**`libs/types/src/lib/api.enum.ts`** — the single source of truth for URLs. Some members intentionally share a base path (differentiated by verb + `:id`), so disable the duplicate-value rule at the top:

```ts
/* eslint-disable @typescript-eslint/no-duplicate-enum-values */
export enum AuthApi {
  Login = '/api/auth/login',
  Register = '/api/auth/register',
  Logout = '/api/auth/logout',
}
export enum TasksApi {
  GetAll = '/api/tasks/tasks',
  GetOne = '/api/tasks/tasks/',
  Create = '/api/tasks/tasks',
  Update = '/api/tasks/tasks/',
  Delete = '/api/tasks/tasks/',
}
export enum UsersApi {
  GetAll = '/api/users/users',
  GetMe = '/api/users/users/me',
  GetOne = '/api/users/users/',
  Update = '/api/users/users/',
}
```

**`libs/types/src/lib/auth.types.ts`**

```ts
import { User } from './user.types';
export interface JwtPayload {
  sub: string;
  email: string;
  role: string;
}
export interface AuthResponse {
  access_token: string;
  user: Pick<User, 'id' | 'email' | 'firstName' | 'lastName' | 'role'>;
}
export interface LoginRequest {
  email: string;
  password: string;
}
export interface RegisterRequest {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
}
```

**`libs/utils/src/lib/date.utils.ts`** (+ `export * from './lib/date.utils'` in the index):

```ts
import { format, formatDistanceToNow } from 'date-fns';
export const formatDate = (date: Date | string): string => format(new Date(date), 'MMM dd, yyyy');
export const timeAgo = (date: Date | string): string =>
  formatDistanceToNow(new Date(date), { addSuffix: true });
```

> Because `utils` now imports `date-fns` at runtime, add it to **that lib's** `libs/utils/package.json` `dependencies` — the `@nx/dependency-checks` lint rule requires declared runtime deps for buildable libs:
>
> ```json
> "dependencies": { "date-fns": "^4.4.0", "tslib": "^2.3.0" }
> ```

**`libs/ui/src/lib/Button/Button.tsx`** (+ `export { Button } from './lib/Button/Button'`):

```tsx
import React from 'react';
interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger';
  loading?: boolean;
  children: React.ReactNode;
}
export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  loading = false,
  children,
  disabled,
  ...rest
}) => (
  <button
    {...rest}
    disabled={disabled || loading}
    className={`btn btn-${variant} ${loading ? 'btn-loading' : ''}`}
  >
    {loading ? <span className="spinner" /> : children}
  </button>
);
```

**`libs/data-access`** — a singleton axios client with JWT interceptors, plus typed API modules. `http.client.ts`:

```ts
import axios, { AxiosInstance, InternalAxiosRequestConfig } from 'axios';

const httpClient: AxiosInstance = axios.create({
  baseURL: process.env['NX_PUBLIC_API_URL'] || '',
  headers: { 'Content-Type': 'application/json' },
  timeout: 30_000,
});
httpClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = localStorage.getItem('access_token');
  if (token && config.headers) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
httpClient.interceptors.response.use(
  (r) => r,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('access_token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  },
);
export { httpClient };
```

`tasks.api.ts` (mirror for `auth.api.ts`, `users.api.ts`; export all from the index):

```ts
import { Task, TasksApi } from '@taskflow/types';
import { httpClient } from './http.client';
export const tasksApi = {
  getAll: () => httpClient.get<Task[]>(TasksApi.GetAll).then((r) => r.data),
  getOne: (id: string) => httpClient.get<Task>(`${TasksApi.GetOne}${id}`).then((r) => r.data),
  create: (p: Omit<Task, 'id' | 'createdAt' | 'updatedAt'>) =>
    httpClient.post<Task>(TasksApi.Create, p).then((r) => r.data),
  update: (id: string, p: Partial<Task>) =>
    httpClient.put<Task>(`${TasksApi.Update}${id}`, p).then((r) => r.data),
  delete: (id: string) => httpClient.delete(`${TasksApi.Delete}${id}`).then((r) => r.data),
};
```

---

## Step 6 — The auth microservice (JWT)

**Routing convention (important):** the web proxy strips `/api/<service>` before forwarding. So `/api/auth/login` reaches auth-service as `/login`. That means the auth controller has **no path prefix** — use a root `@Controller()`. (Tasks/users keep resource-named controllers, e.g. `@Controller('tasks')`, because their URLs are `/api/tasks/tasks`.)

Create these under `apps/auth-service/src/app/`. Delete the generated `app.controller.ts` / `app.service.ts` first.

**`app.module.ts`**

```ts
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from './strategies/jwt.strategy';
import { UserEntity } from './entities/user.entity';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (c: ConfigService) => ({
        type: 'postgres',
        host: c.get('PG_HOST'),
        port: c.get<number>('PG_PORT'),
        username: c.get('PG_USER'),
        password: c.get('PG_PASSWORD'),
        database: c.get('PG_DATABASE'),
        entities: [UserEntity],
        synchronize: c.get('NODE_ENV') !== 'production', // never in prod
      }),
    }),
    TypeOrmModule.forFeature([UserEntity]),
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (c: ConfigService) => ({
        secret: c.get('JWT_SECRET'),
        signOptions: { expiresIn: c.get('JWT_EXPIRES_IN') },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy],
})
export class AppModule {}
```

**`entities/user.entity.ts`** — note `select: false` on password and the `@BeforeInsert` hash:

```ts
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  BeforeInsert,
} from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { UserRole } from '@taskflow/types';

@Entity('users')
export class UserEntity {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ unique: true }) email: string;
  @Column({ select: false }) password: string;
  @Column() firstName: string;
  @Column() lastName: string;
  @Column({ type: 'enum', enum: UserRole, default: UserRole.Member }) role: UserRole;
  @CreateDateColumn() createdAt: Date;
  @UpdateDateColumn() updatedAt: Date;

  @BeforeInsert()
  async hashPassword() {
    this.password = await bcrypt.hash(this.password, 12);
  }
}
```

**`strategies/jwt.strategy.ts`**

```ts
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtPayload } from '@taskflow/types';
import { UserEntity } from '../entities/user.entity';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    @InjectRepository(UserEntity) private userRepo: Repository<UserEntity>,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: config.get<string>('JWT_SECRET') || 'dev-secret',
      ignoreExpiration: false,
    });
  }
  async validate(payload: JwtPayload) {
    const user = await this.userRepo.findOne({ where: { id: payload.sub } });
    if (!user) throw new UnauthorizedException('User no longer exists');
    return user;
  }
}
```

**`auth.service.ts`** (register + login; login must re-select the password since it's `select:false`):

```ts
import { Injectable, UnauthorizedException, ConflictException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { AuthResponse, JwtPayload, UserRole } from '@taskflow/types';
import { UserEntity } from './entities/user.entity';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(UserEntity) private userRepo: Repository<UserEntity>,
    private jwt: JwtService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResponse> {
    if (await this.userRepo.findOne({ where: { email: dto.email } }))
      throw new ConflictException('Email already registered');
    const saved = await this.userRepo.save(this.userRepo.create({ ...dto, role: UserRole.Member }));
    return this.buildResponse(saved);
  }

  async login(dto: LoginDto): Promise<AuthResponse> {
    const user = await this.userRepo.findOne({
      where: { email: dto.email },
      select: {
        id: true,
        email: true,
        password: true,
        role: true,
        firstName: true,
        lastName: true,
      },
    });
    if (!user || !(await bcrypt.compare(dto.password, user.password)))
      throw new UnauthorizedException('Invalid credentials');
    return this.buildResponse(user);
  }

  private buildResponse(u: UserEntity): AuthResponse {
    const payload: JwtPayload = { sub: u.id, email: u.email, role: u.role };
    return {
      access_token: this.jwt.sign(payload),
      user: {
        id: u.id,
        email: u.email,
        firstName: u.firstName,
        lastName: u.lastName,
        role: u.role,
      },
    };
  }
}
```

**`auth.controller.ts`** (root controller; DTOs use `class-validator`):

```ts
import {
  Controller,
  Post,
  Body,
  Get,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

@ApiTags('auth')
@Controller() // no prefix — proxy already stripped /api/auth
export class AuthController {
  constructor(private auth: AuthService) {}

  @Get('health') health() {
    return { status: 'ok' };
  }

  @Post('register') register(@Body() dto: RegisterDto) {
    return this.auth.register(dto);
  }

  @Post('login') @HttpCode(HttpStatus.OK) login(@Body() dto: LoginDto) {
    return this.auth.login(dto);
  }

  @Get('me') @UseGuards(AuthGuard('jwt')) @ApiBearerAuth() getMe(
    @Request() req: { user: unknown },
  ) {
    return req.user;
  }
}
```

**`dto/login.dto.ts`** (register DTO adds `firstName`/`lastName`):

```ts
import { IsEmail, IsString, MinLength } from 'class-validator';
export class LoginDto {
  @IsEmail() email: string;
  @IsString() @MinLength(8) password: string;
}
```

**`src/main.ts`** — bootstrap with global validation, CORS, and Swagger:

```ts
import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app/app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const port = process.env.PORT || 3001;
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  app.enableCors({ origin: process.env.CORS_ORIGIN || '*', credentials: true });
  if (process.env.NODE_ENV !== 'production') {
    const cfg = new DocumentBuilder().setTitle('Auth Service').addBearerAuth().build();
    SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, cfg));
  }
  await app.listen(port);
  Logger.log(`Auth service on http://localhost:${port}`);
}
bootstrap();
```

---

## Step 7 — Tasks & users services

Same shape, minus the users table ownership. A microservice that only **consumes** JWTs doesn't need the users table — its strategy just verifies the signature and trusts the payload:

```ts
// apps/tasks-service/src/app/strategies/jwt.strategy.ts
import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { JwtPayload } from '@taskflow/types';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(config: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: config.get<string>('JWT_SECRET') || 'dev-secret',
      ignoreExpiration: false,
    });
  }
  async validate(p: JwtPayload) {
    return { userId: p.sub, email: p.email, role: p.role };
  }
}
```

The controller is guarded and resource-named:

```ts
@ApiTags('tasks')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('tasks') // proxy stripped /api/tasks, so /api/tasks/tasks → /tasks
export class TasksController {
  /* GET, GET :id, POST, PUT :id, DELETE :id → TasksService */
}
```

`TaskEntity` maps the `Task` type from `@taskflow/types`; `CreateTaskDto` uses `@IsString/@IsEnum/@IsOptional`; `UpdateTaskDto extends PartialType(CreateTaskDto)`. The service is a thin TypeORM repository wrapper (`find`, `findOne`→`NotFoundException`, `create`+`save`, `remove`). Users-service mirrors this with a read/update view over the shared `users` table and a `GET /users/me` that resolves `req.user.userId`.

Each service's `app.module.ts` imports `ConfigModule`, `TypeOrmModule.forRootAsync` + `forFeature([Entity])`, and `PassportModule`, and registers its controller + service + `JwtStrategy`. Give each a different default port (3002, 3003).

---

## Step 8 — Wire the React frontend

Add the proxy table to `apps/web/webpack.config.js` inside `devServer` — this is what routes `/api/*` to the right service in dev:

```js
devServer: {
  port: 4200,
  historyApiFallback: { index: '/index.html' },
  proxy: [
    { context: ['/api/auth'],  target: 'http://localhost:3001', pathRewrite: { '^/api/auth': '' },  changeOrigin: true },
    { context: ['/api/tasks'], target: 'http://localhost:3002', pathRewrite: { '^/api/tasks': '' }, changeOrigin: true },
    { context: ['/api/users'], target: 'http://localhost:3003', pathRewrite: { '^/api/users': '' }, changeOrigin: true },
  ],
},
```

Then make `apps/web/src/app/app.tsx` consume the shared libs (this creates the `web → ui, data-access, types, utils` graph edges):

```tsx
import { useEffect, useState } from 'react';
import { Button } from '@taskflow/ui';
import { tasksApi } from '@taskflow/data-access';
import { Task, TaskStatus } from '@taskflow/types';
import { formatDate } from '@taskflow/utils';
// …render three columns (Todo / InProgress / Done) from tasksApi.getAll()…
```

---

## Step 9 — Give the services a test target

**This is the step almost every guide misses.** The `@nx/nest:app` generator creates a _e2e_ project with a jest config, but **no unit-test config for the service itself** — so `nx test auth-service` reports "Cannot find configuration for task". Add two files per service.

`apps/<svc>/jest.config.ts`:

```ts
export default {
  displayName: '<svc>',
  preset: '../../jest.preset.js',
  testEnvironment: 'node',
  transform: { '^.+\\.[tj]s$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json' }] },
  moduleFileExtensions: ['ts', 'js', 'html'],
  coverageDirectory: '../../coverage/apps/<svc>',
};
```

`apps/<svc>/tsconfig.spec.json`:

```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "outDir": "../../dist/out-tsc",
    "module": "commonjs",
    "moduleResolution": "node10",
    "types": ["jest", "node"]
  },
  "include": ["jest.config.ts", "src/**/*.spec.ts", "src/**/*.test.ts", "src/**/*.d.ts"]
}
```

And add a reference to it in `apps/<svc>/tsconfig.json` (`"references": [{ "path": "./tsconfig.app.json" }, { "path": "./tsconfig.spec.json" }]`).

**Also exclude specs from the build.** The service's `tsconfig.app.json` includes `src/**/*.ts`, which sweeps in `*.spec.ts` and fails the webpack build with "Cannot find name 'jest'". Add:

```jsonc
// apps/<svc>/tsconfig.app.json
"exclude": ["jest.config.ts", "src/**/*.spec.ts", "src/**/*.test.ts"]
```

Now write a spec next to a service, e.g. `auth.service.spec.ts`, mocking the repository and `JwtService` (`{ provide: getRepositoryToken(UserEntity), useValue: mockRepo }`).

---

## Step 10 — Database, Docker, env

`docker-compose.yml`:

```yaml
services:
  postgres:
    image: postgres:17-alpine
    environment:
      {
        POSTGRES_USER: taskflow,
        POSTGRES_PASSWORD: taskflow_dev_password,
        POSTGRES_DB: taskflow_dev,
      }
    ports: ['5432:5432']
    volumes: [postgres_data:/var/lib/postgresql/data]
    healthcheck:
      {
        test: ['CMD-SHELL', 'pg_isready -U taskflow -d taskflow_dev'],
        interval: 10s,
        timeout: 5s,
        retries: 5,
      }
  redis:
    image: redis:7-alpine
    ports: ['6379:6379']
    volumes: [redis_data:/data]
volumes: { postgres_data: {}, redis_data: {} }
```

Create `.env.example` (committed) and `.env` (git-ignored) with `PG_*`, `JWT_SECRET`, `JWT_EXPIRES_IN`, the service ports, `NX_PUBLIC_API_URL`, and `NODE_ENV=development`. Add to `.gitignore`:

```
.env
.env.local
!.env.example
```

Add convenience scripts to `package.json`:

```json
{
  "start": "nx serve web",
  "serve:all": "nx run-many --target=serve --all --parallel=4",
  "serve:backend": "nx run-many --target=serve --projects=auth-service,tasks-service,users-service --parallel=3",
  "build:all": "nx run-many --target=build --all",
  "test:all": "nx run-many --target=test --all",
  "lint:all": "nx run-many --target=lint --all",
  "graph": "nx graph",
  "db:up": "docker-compose up -d",
  "db:down": "docker-compose down",
  "db:reset": "docker-compose down -v && docker-compose up -d"
}
```

---

## Step 11 — Validate everything

```bash
npm run format          # normalise style first
npx nx run-many --target=lint  --all --parallel=3
npx nx run-many --target=test  --all --parallel=3
npx nx run-many --target=build --all --parallel=3
npx nx graph            # confirm the dependency edges look right
```

You should see: **lint 11 · test 6 · build 6**, all green, and the graph showing `web → ui, data-access, types, utils` with every service and `data-access` pointing at `types`.

Then run it for real:

```bash
npm run db:up
npm run serve:all       # SPA :4200 · services :3001-3003, Swagger at /docs
```

---

## Step 12 — Docker images & CI/CD

**Multi-stage Dockerfile** per service (`apps/<svc>/Dockerfile`) — builder installs everything and runs `npx nx build <svc> --configuration=production`; runtime copies only `dist/apps/<svc>` (which includes a generated `package.json`) and runs `npm ci --omit=dev`. Final image ~80 MB vs ~500 MB.

**CI** (`.github/workflows/ci.yml`): checkout with `fetch-depth: 0` (NX needs full history for `affected`), `setup-node@v4` with Node 22 + npm cache, `npm ci`, `nrwl/nx-set-shas@v4`, then `nx affected --target=lint|test|build --base=$NX_BASE --head=$NX_HEAD`. Using `affected` keeps CI proportional to the change.

For deploys, target Azure Container Apps and/or AWS ECS Fargate; loop over the affected services to build/push images, and ship the web SPA to static hosting (Azure Static Web Apps / S3+CloudFront). Use AWS **OIDC** rather than long-lived access keys.

---

## Troubleshooting & why these versions

Keep this table handy — it's the map from "the error you'll see" to "the fix". This is the part worth expanding in a write-up.

| Symptom                                                                                        | Root cause                                                         | Fix                                                                                              |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| Generators/installs fail oddly; `nx` warns about engines                                       | Shell on Node < 22                                                 | `nvm use 22` (NX 23 dropped Node 20)                                                             |
| `@nx/eslint/plugin … Could not find config file .eslintrc.json`                                | Legacy eslintrc with ESLint 9+, which uses flat config             | Delete `.eslintrc.*`, use `eslint.config.mjs`                                                    |
| `Cannot find module '@eslint/js'` from an NX flat preset                                       | Flat-config helpers not installed                                  | `npm i -D @eslint/js typescript-eslint jsonc-eslint-parser eslint-plugin-import`                 |
| `npm ERESOLVE … eslint-plugin-import` peer wants eslint ≤ 9                                    | ESLint **10** installed                                            | Downgrade to `eslint@^9` (+ `@eslint/js@^9`)                                                     |
| Boundary rule: `should NOT have additional properties … onlyDependOn`                          | Renamed rule option                                                | Use `onlyDependOnLibsWithTags`                                                                   |
| `Schema does not support positional arguments 'auth-service'`                                  | NX 23 generator API                                                | Pass the name with `--name=`                                                                     |
| `You already have a library using the import path …`                                           | `paths` pre-added in `tsconfig.base.json` before generating        | Leave `paths: {}`; let the generator (or `--importPath`) add it                                  |
| `npm ERESOLVE … @babel/core@8` breaks ts-jest/@nx/react                                        | Bare `@babel/*` install resolves to Babel 8                        | Don't hand-install Babel; if needed pin `@babel/*@^7`                                            |
| `npm ERESOLVE … typeorm@1.0.0` vs ts-node/jest                                                 | `typeorm@*` → 1.0.0 strict peer                                    | Pin `typeorm@^0.3`                                                                               |
| `error TS5095: Option 'bundler' can only be used when 'module' is 'es2015'+`                   | `moduleResolution:bundler` + `module:commonjs`                     | Set `moduleResolution:node10`                                                                    |
| `Cannot find configuration for task <svc>:test`                                                | Nest generator adds no unit-test config                            | Add `jest.config.ts` + `tsconfig.spec.json` ([Step 9](#step-9--give-the-services-a-test-target)) |
| Build fails with `Cannot find name 'jest'/'describe'`                                          | `tsconfig.app.json` compiles `*.spec.ts`                           | Exclude specs in `tsconfig.app.json`                                                             |
| Lint: `A project without tags matching at least one constraint cannot depend on any libraries` | Source tag (e.g. `type:data-access`) missing from `depConstraints` | Add a `depConstraints` entry for that tag                                                        |
| Lint: `uses the following packages, but they are missing from "dependencies"`                  | `@nx/dependency-checks` on a buildable lib                         | Add the runtime dep to that lib's own `package.json`                                             |
| Lint: `Duplicate enum member value` in `api.enum.ts`                                           | Intentional shared base paths                                      | `/* eslint-disable @typescript-eslint/no-duplicate-enum-values */`                               |
| Frontend 404s on `/api/...` in dev                                                             | Missing/incorrect devServer proxy, or controller prefix mismatch   | Add proxy entries; remember the proxy strips `/api/<svc>`                                        |

**Version summary that works together:** `nx@23`, all `@nx/*@23`, `eslint@^9`, `typescript-eslint@^8`, `@babel/*@^7` (via the React generator), `typeorm@^0.3`, `typescript@~5.9`, Node `22`.

---

## Command cheat sheet

```bash
# Serve
npx nx serve <app>                         # one app, watch mode
npm run serve:all                          # everything
npm run serve:backend                      # just the services

# Quality gates
npx nx run-many --target=lint  --all
npx nx run-many --target=test  --all
npx nx run-many --target=build --all
npx nx affected --target=build --base=main # only what changed

# Insight
npx nx graph                               # dependency graph
npx nx show projects                       # list projects
npx nx show project <name>                 # a project's targets

# Generate (always --name= and --tags=)
npx nx g @nx/nest:app  --name=<svc> --directory=apps/<svc>  --tags=type:app
npx nx g @nx/react:app --name=<app> --directory=apps/<app>  --bundler=webpack --style=scss --routing=true --tags=type:app
npx nx g @nx/js:lib    --name=<lib> --directory=libs/<lib>  --bundler=tsc  --importPath=@scope/<lib> --tags=type:util
npx nx g @nx/react:lib --name=<lib> --directory=libs/<lib>  --bundler=none --importPath=@scope/<lib> --tags=type:ui

# Maintenance
npx nx sync                                # sync TS project references
npx nx reset                               # clear cache/daemon
```

---

_Built and verified end-to-end on Node 22.23.1 / NX 23.0.1. If you follow the steps in order, you should reach green `lint`/`test`/`build` without touching the troubleshooting table — but it's there for when a dependency inevitably bumps a major version._
