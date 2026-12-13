# VCab

Smart English vocabulary learning monorepo built with React 19, Vite, Tailwind CSS v4, NestJS, Prisma, and PostgreSQL 16.

## Quick Start

1. Copy `.env.example` to `server/.env` and configure your environment variables.
2. Install workspace dependencies:
   ```bash
   pnpm install
   ```
3. Start PostgreSQL and push the Prisma schema:
   ```bash
   pnpm db:up
   pnpm prisma:push
   ```
4. Start the backend and frontend dev servers:
   ```bash
   pnpm dev:server
   pnpm dev:client
   ```
