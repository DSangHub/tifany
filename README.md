# Tifany MVP
Functional full-stack starter for the Tif concept. Includes landing page, pricing, Tif dashboard, Tif API, rules/watch API stubs, and a production-oriented Prisma schema.

## Run
1. `npm install`
2. `npm run dev`
3. Open http://localhost:3000

## Production integration order
1. Add authentication and PostgreSQL persistence.
2. Implement OAuth-based email provider adapters; never ask for mailbox passwords.
3. Add webhook/polling ingestion and message classification.
4. Implement user-controlled cleanup actions with explicit scopes, audit history and undo where the provider permits it.
5. Add shopping-provider/search APIs plus scheduled price checks.
6. Add push notifications.

The current demo Tif API uses memory so it runs before external credentials are configured. `prisma/schema.prisma` defines the persistent User/Tif/Watch/Rule data model for the next step.
