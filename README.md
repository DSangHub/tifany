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
