# Delve client

Use Node.js 22.12 or newer and the included npm lockfile. From the frontend directory, run `npm ci --ignore-scripts`. Create a local `.env` from [.env.example](.env.example) if you do not have one.

| Setting | Local value |
| --- | --- |
| `VITE_API_BASE` | `http://127.0.0.1:8000` |
| `VITE_SUPABASE_URL` | Project URL used by the API |
| `VITE_SUPABASE_ANON_KEY` | Public browser key for that project |

Vite embeds these settings in the public build. Keep all server credentials out of the frontend. Enable Supabase email and password authentication and configure the site URL and allowed confirmation redirects for your environment.

Start the API with migrations 001 through 006 applied. Run `npm run dev -- --host 127.0.0.1 --port 5173 --strictPort` and open `http://127.0.0.1:5173`. The browser origin must appear in the API's `FRONTEND_ORIGINS` setting.

## Workspace

Sign in, choose the topic, depth, paper type and style, and optionally attach saved PDFs. Detaching keeps the file in your library. Deleting a saved file also removes its indexed passages. Delete related sessions separately to remove existing drafts. Check each cited source and any generated analysis before reuse.

## Checks and release

- `npm run typecheck` checks TypeScript. `npm run build` checks types and builds `dist/`.
- `npm test` exercises account changes in Chrome with a mock API and synthetic data. Set `CHROME_PATH` to a Chromium executable if Chrome is outside its standard location.
- `npm audit` checks the locked dependency tree.
- For hosting, set the public build variables for production, use an HTTPS API origin and publish `dist/`. Keep WebSockets enabled on the API proxy. Deploy the new client and API together because the socket ticket now travels in the first message.
