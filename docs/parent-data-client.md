# Parent data client

`src/data-sync.js` provides an explicit browser client for the parent account and SQLite progress API.

## Safety boundary

- It is not imported by the application entry point and does not start network activity automatically.
- The bearer session is stored in `sessionStorage` by default, not `localStorage`.
- The browser sends only the parent bearer token. Worker and Data Proxy secrets remain server-side.
- API requests use `credentials: 'omit'` and `cache: 'no-store'`.
- Progress writes validate the server child UUID, revision, operation ID, allowlisted keys, string values, and 160 KiB snapshot limit before sending.
- A server revision conflict is returned as `DataSyncError` with status 409 and code `revision_conflict`; callers must preserve both snapshots and resolve the conflict explicitly.

## Usage

Create the client only after the parent explicitly opens the parent account/sync flow:

```js
import { createDataSyncClient } from './data-sync.js';

const dataClient = createDataSyncClient({ apiBase: 'https://your-worker-origin' });
const session = await dataClient.login({ username, password });
const children = await dataClient.listChildren();
```

The current deployment must provide a valid Worker route at `/api/data/*`. This module does not configure or deploy Cloudflare Worker settings.

## Deliberately not included

This PR does not connect the client to `main.js`, create server accounts automatically, map local child profiles, migrate localStorage, or upload progress. Those operations require separate UI, explicit parent consent, local/remote ID mapping, and conflict-safe reconciliation.
