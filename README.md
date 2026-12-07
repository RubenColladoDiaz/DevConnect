# DevConnect

DevConnect is a social network for developers where users can share content, ask technical questions, showcase projects, and receive feedback. It combines features similar to LinkedIn and StackOverflow, with a strong focus on technical profiles and user interactions.

## Features

### User System
- **Registration & Login:** JWT-based authentication with refresh tokens.
- **Public Profile:** Avatar, biography, favorite technologies, and user level (junior, mid, senior).

### Posts (LinkedIn-style)
- Create text posts, share code, and GitHub links.
- Add tags like `angular`, `node`, `python`.
- Interactions: likes, comments, shares.

### Questions & Answers (StackOverflow-style)
- Ask questions, answer, vote, and mark solutions.
- Demonstrates advanced business logic.

### Technical User Profile
- Show technologies used, projects, statistics, and reputation.
- Example stats:
  - Questions asked
  - Accepted answers
  - Likes received
  - Reputation level

### Follow System
- Follow other users
- Personalized feed
- Demonstrates relationships between users

## Architecture

### Microservices
- **Auth Service (Node.js):** handles registration, login, JWTs, and refresh tokens. Uses SQL database.
- **User Service:** manages profiles, followers, and technologies. Uses SQL database.
- **Post Service:** manages posts, comments, likes. Uses NoSQL (MongoDB).
- **Question Service:** manages questions, answers, votes. Uses MongoDB.
- **Notification Service:** manages likes, comments, new followers, and question responses. Uses MongoDB.

### Databases
- **SQL (PostgreSQL or MySQL):** structured data (users, followers, roles, auth)
- **NoSQL (MongoDB):** dynamic content (posts, comments, questions, answers, notifications)

## Frontend (Angular)
- **Auth:** login, registration
- **Feed:** view posts and interactions
- **Questions:** list, detail, and answer questions
- **Profile:** public profile and statistics
- **Explorer:** search users and technologies

## Testing
- Unit tests for components, services, and pipes using [Vitest](https://vitest.dev/)
- Examples:
  - API service test
  - Login component test
  - Feed component test

## Development server

### SkillMap integration

SkillMap is a separate application and editor; DevConnect stores its roadmaps in
the `skillmaps` MongoDB collection. The profile shows all of your roadmaps and
only published roadmaps on other profiles. Roadmaps are private when created;
publish or make them private from SkillMap's dashboard.
Links from another user's profile open an anonymous read-only view, regardless
of the account signed in to SkillMap.

Start the DevConnect API (`node src/server.js`) with its existing MySQL/MariaDB,
MongoDB and JWT configuration, and run the Angular app on port 4200. On startup,
the API adds `users.skillmap_uid` if necessary and assigns UUIDs to existing
accounts; the SQL user needs permission to alter and update the table. Existing
DevConnect sessions must sign in again to use SkillMap after this change.

Run the separate SkillMap project on port 3001 (`pnpm dev -p 3001`).
Sign in to DevConnect; SkillMap reads the same session through
`session-bridge.html` and does not keep a separate login. When the session
changes in another tab, SkillMap blocks the current view until reloaded.
Published maps can still be opened without signing in.

### Production configuration

- Set `apiUrl` and `skillmapUrl` in [`public/config.js`](public/config.js)
  to the HTTPS origins of the API and SkillMap, without paths or trailing
  slashes. This file is public and must never contain secrets. Publish it along
  with `session-bridge.html` and configure the static host to serve these
  files directly, not the Angular SPA fallback.
- Set the API variables shown in [`.env.example`](.env.example). In
  particular, `DEVCONNECT_ORIGIN` and `SKILLMAP_ORIGIN` are the exact allowed
  browser origins; `PORT`, `SQL_PORT`, `SQL_SSL` and `MONGO_DATABASE` are
  configurable. Use TLS and keep database credentials and `JWT_SECRET` in the
  hosting provider's secret store.
- At SkillMap **build time**, set `NEXT_PUBLIC_DEVCONNECT_URL` to the Angular
  origin and `NEXT_PUBLIC_DEVCONNECT_API_URL` to the API origin. The
  `skillmapUrl` in DevConnect must match SkillMap's origin exactly.
- Use HTTPS subdomains of the same site, for example `dev.example.com`,
  `skillmap.example.com` and `api.example.com`. Browser restrictions on
  cross-site iframe storage can prevent the shared session from working on
  unrelated hosting-provider domains. Allow the SkillMap origin to frame
  `session-bridge.html` in any hosting CSP or frame restrictions.
- Build Angular with `pnpm build` and serve `dist/DevConnect/browser`, with an
  SPA fallback for application routes. Run the API with `node src/server.js`.
  Build SkillMap with `pnpm build` and run it with `pnpm start` or deploy it
  to a Next.js-compatible host. The Angular initial bundle budget is 950 kB
  (currently about 836 kB); component-style warnings remain.

Before deploying, test the exact domains, session changes, access controls,
database connections, migrations and backup restoration in a staging environment.

Run the API and session tests with
`node --test src/skillmap.test.js src/session-bridge.test.js`; these
use in-memory database doubles and do not replace testing against real databases.

Run `ng serve` for a dev server. Navigate to `http://localhost:4200/`. The app will reload automatically if you change any source files.

```bash
ng serve
```
