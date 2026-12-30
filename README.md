# Tifany MVP

Next.js dashboard, Supabase email/password authentication, private AI-generated Tifs, and optional read-only Gmail OAuth.

## Local development
Use Node 22. Run `npm install` and `npm run dev`. Gmail OAuth requires an HTTPS callback matching the configured production origin.

## Gmail setup
1. In Google Cloud Console, choose the Tifany project and enable Gmail API.
2. Configure Google Auth Platform branding, audience (External, Testing initially), test accounts, privacy policy URL `/privacy`, and the restricted read-only scope `https://www.googleapis.com/auth/gmail.readonly`.
3. Create a Web application OAuth client. Register the exact HTTPS URI `https://YOUR_PRODUCTION_HOST/api/gmail/callback`. Use the actual Tifany domain; do not use preview hosts.
4. Set the variables below in Vercel Production and redeploy. Do not commit credentials.
   - `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`: current project
   - `OPENAI_API_KEY`: server-only
   - `GOOGLE_CLIENT_ID`: OAuth client ID
   - `GOOGLE_CLIENT_SECRET`: server-only OAuth client secret
   - `GMAIL_REDIRECT_URI`: exact registered callback URL
   - `GMAIL_TOKEN_ENCRYPTION_KEY`: server-only base64-encoded 32 random bytes, generated with `openssl rand -base64 32`; keep stable or reconnect all accounts after rotation.
5. Existing Supabase project must have the Tifany AI tables plus the Gmail migration. The migration was applied to project weltamomvkdljrsrpokf and is recorded in the Supabase migration history.
6. Sign in, connect Gmail, approve read-only access, list recent inbox messages and select a nonsensitive test message. Explicitly consent before its subject/date/snippet are sent to OpenAI. Check the resulting Tif, duplicate prevention, disconnect and deletion.
7. Google restricted scopes require verification and potentially a security assessment before general public release. Review the privacy policy and verify provider data handling (including human access and retention) before public launch. Testing-mode Google refresh tokens can expire after seven days. No background ingestion, mail modification or attachment processing is enabled.

Gmail-derived Tifs are user-controlled, never used for ads, and can be deleted independently. Keep test mode until the consent flow and Google requirements are validated.


## Personal inbound email forwarding

Every auth account receives a random `tif-<uuid>@inbox.tifany.app` address. Supabase backfill and registration trigger issue addresses; private RLS inbox rows are imported only through an authenticated provider webhook. AI analysis always requires the owner’s per-message consent. Plain-text previews are limited to 4,000 characters; attachments and HTML are not displayed. Successful analysis/discard clears the preview and keeps a minimal receipt for deduplication. Up to 20 imports per 24 hours and 50 pending per account, and 2 MiB maximum provider response.

### Activate receiving (administrator)

1. Use a dedicated Resend account/project for Tifany. Add and verify `inbox.tifany.app`; enable receiving and add the exact MX record Resend displays at the DNS host for this subdomain only. Do not change the root domain's mail records.
2. Add an `email.received` webhook to `https://www.tifany.app/api/forwarding/inbound`. Copy its signing secret directly into Vercel as a sensitive server variable `RESEND_WEBHOOK_SECRET`.
3. Create a dedicated Resend API credential capable of retrieving received mail, and set `RESEND_API_KEY` in Vercel as a sensitive server variable. Set the existing project's legacy Supabase `service_role` JWT as `SUPABASE_SERVICE_ROLE_KEY` (server-only, never NEXT_PUBLIC). Keep these credentials secret; don't commit or paste them in chat.
4. Redeploy, leave `TIFANY_FORWARDING_ENABLED` unset, and manually forward a harmless test message to a reserved address shown in the signed-in dashboard. Confirm the webhook succeeds and only the correct account can see the preview. Verify AI conversion and discard behavior; then set `TIFANY_FORWARDING_ENABLED=true` in Production and redeploy. This flag controls whether the dashboard presents the address as ready for use.
5. Recheck Resend retention and quotas before onboarding customers. For non-plain-text messages, users need to consult the original or paste selected safe text manually.

## Sponsored Tifs
Advertiser registration and dashboard: /advertisers. Customer opt-in: /dashboard#sponsored-tifs. Matching only uses explicitly chosen categories; no mailbox, email, private Tif, or derived email data is used. No billing or customer tracking. In Supabase Table Editor, review tifany_advertisers and set status to approved or rejected. Review tifany_sponsored_campaigns (terms, link, category, advertiser identity) and set status approved, rejected or paused. Only approved, active offers for opted-in matching users are shown. Suspending an advertiser pauses published offers. Migration 20261229234302_tifany_sponsored_tifs_opt_in already applied; all three tables use RLS.
