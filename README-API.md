# QR Studio API (Cloudflare Workers + D1)

Single-owner workspace API. The first account registered becomes the only owner; later registration is disabled. Passwords are PBKDF2-SHA256 hashed and API sessions are stored as SHA-256 token hashes.

## Files
- `src/index.js`: Worker API
- `schema.sql`: D1 schema
- `wrangler.toml`: Worker and D1 binding (replace database_id)

## Cloudflare setup
1. In Cloudflare Dashboard, open Workers & Pages → D1 SQL Database → Create database named `qr-studio-db`.
2. Copy its Database ID into `wrangler.toml`.
3. In the D1 console, execute `schema.sql`.
4. Create a Worker named `qr-studio-api` and deploy this project with Wrangler, or paste `src/index.js` into the Worker editor.
5. Add the D1 binding: variable name `DB`, select database `qr-studio-db`.
6. Deploy and test `https://YOUR-WORKER.YOUR-SUBDOMAIN.workers.dev/api/health`.

## API
- POST `/api/auth/register` — one-time owner registration, body: `{ "email": "...", "password": "at-least-10-chars" }`
- POST `/api/auth/login` — body: `{ "email": "...", "password": "..." }`
- GET `/api/auth/me` — Bearer token
- POST `/api/auth/logout` — Bearer token
- GET/POST `/api/qr` — authenticated list/create
- DELETE `/api/qr/:id` — authenticated delete

## Important
The API scaffold is ready, but it is not live until a D1 database is created, the real database ID is added, the schema is applied, and the Worker is deployed. The existing GitHub Pages frontend still uses browser localStorage until its UI is connected to the deployed Worker URL. Configure a restrictive CORS allowlist before production use, add rate limiting and password reset/email verification before public launch.
