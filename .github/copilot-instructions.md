# GitHub Copilot Instructions for TaskFlow

## Stack

- NX 23 monorepo
- NestJS 11.1 microservices (TypeORM, class-validator, Passport JWT)
- React 19.2 SPA (Webpack 5, Axios, TypeScript 5.9)
- PostgreSQL 17
- Jest 30 for testing

## Import conventions

Use path aliases, never relative paths beyond 2 levels:

- `@taskflow/types` for all shared types and enums
- `@taskflow/utils` for utility functions
- `@taskflow/ui` for React components
- `@taskflow/data-access` for API calls from React

## NestJS patterns to follow

- Services return typed interfaces, not raw DB entities where possible
- Controllers have no business logic — they are thin HTTP adapters
- All route handlers are decorated with `@ApiOperation` for Swagger
- Guards use `@UseGuards(AuthGuard('jwt'))` on protected routes

## React patterns to follow

- Local UI state uses `useState`, form state uses `react-hook-form`
- Components receive typed props — no untyped prop drilling
- Import domain types from `@taskflow/types`

## Do not generate

- Class components
- `var` declarations
- `require()` in TypeScript files
- `console.log` (use the injected NestJS `Logger`)
- Inline styles in React beyond trivial layout (prefer CSS modules or SCSS)
