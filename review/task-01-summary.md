# Task 01: Skeleton, health check, client→server call (M0)

**Date:** 2 Dec 2026 · **Author:** Claude Code · **Milestone:** M0 (setup) · **Base commit:** `bd1aa7d`. Nothing from this task is committed yet.

## What was done

| File | Purpose |
|---|---|
| `package.json` (root) | Scripts only: `install:all`, `build` (client, then server), `start` (`node server/dist/server/src/index.js`), `test` |
| `.gitignore` | Added `.claude/` (local tool config, the same treatment as the other agent files) |
| `server/package.json`, `server/package-lock.json` | Server dependencies as `^` ranges, with exact resolutions in the lockfile (corrected per review N1); `"type": "module"`; engines `node >=24` |
| `server/tsconfig.json` | `rootDir: ".."`, includes `src` and `../shared`, NodeNext, `strict`, `noUncheckedIndexedAccess` |
| `server/src/app.ts` | `createApp(deps)`: JSON body limit 1 MB, `GET /api/health`, JSON 404 for any unknown `/api/*` path, central error handler producing `{ error: { code, message } }` |
| `server/src/errors.ts` | `HttpError(status, code, message)` and `errorBody()` |
| `server/src/index.ts` | Loads `server/.env` if it exists (Node's built-in `process.loadEnvFile`), then listens on `PORT` (default 3001) |
| `server/test/health.test.ts` | Tests: the health response body, and that a 404 has the right code and message |
| `server/.env.example` | Placeholders for `GEMINI_API_KEY` and `PORT` (no real value) |
| `shared/types.ts` | `ApiError` (the error shape). Later tasks add more types here |
| `client/` | Official Vite `react-ts` template (create-vite 9.4.0), with the demo content stripped out. `vite.config.ts` adds an `/api` proxy to :3001 and `server.fs.allow: ['..']`; `tsconfig.app.json` also includes `../shared` |
| `client/src/lib/api.ts` | Typed `fetch` wrapper; throws `ApiFailure(code, message)` from the error shape. Network failures map to code `NETWORK` |
| `client/src/App.tsx` | Shows "API: ok (model)" or the error message |
| `NOTES.md` | Decision log, started (to be used for the README and Devpost write-up) |

## Why: decisions and deviations

1. **Toolchain** (all latest on 2 Dec per `npm view`, approved by Shang): Node 24.18 (LTS), Express 5.3.0, multer 2.5.0, zod 4.6.7, @google/genai 3.6.1, express-rate-limit 8.7.5, TypeScript 7.0.2, tsx 4.23, vitest 5.1.2, supertest 7.3.2, Vite 8.4.1, React 19.3.1. *(Corrected per review N1.)* Both manifests use `^` ranges: npm saves `^x.y.z` even when you install `pkg@x.y.z`. The exact versions are pinned only by each package's lockfile, which `npm ci` installs from.
2. **No `dotenv` (a deviation from the plan, approved by Shang).** Node 24's `process.loadEnvFile` replaces it. `index.ts` checks `server/.env` from both the source and `dist` paths. It never logs the file's contents.
3. **`AppDeps` is only `{ model }` for now (a ruling).** The plan's full `AppDeps` (`scanReceipt`, `store`, `uploadsDir`, `clientDist`) is added by Tasks 4, 6 and 10. Adding unused stubs now would be dead code.
4. **oxlint is kept.** It came with the official Vite template, so it's the project's linter, per Shang's rule to follow the project's own linter config. The server has no linter yet; `tsc --noEmit` is its type gate.
5. **npm 11 blocked install scripts** for `esbuild` (postinstall) and `protobufjs` (install and postinstall). I did **not** approve them. vitest and tsx run fine without esbuild's postinstall (verified below). The @google/genai path that uses protobufjs isn't exercised until Task 3; if it breaks there, I'll ask Shang before approving the script.
6. **Error handler:** `HttpError` covers known failures, and invalid JSON maps to 400 `BAD_JSON`. Anything else is a 500 `INTERNAL` that logs only `err.message`, never the request body.
7. **`.claude/` gitignored:** it holds only `launch.json` (dev-server definitions for the preview tool).

## Verification (run in this session; actual output)

- **TDD:** `health.test.ts` was written first. `npx vitest run` → **FAIL** (`Failed to load ../src/app.js`). After the implementation → **2 passed**.
  - *Process slip:* I tightened the 404 message assertion (to `"No API route for GET /api/nope"`) in the same edit as the fix (`req.path` → `req.baseUrl + req.path`), so I didn't watch that stricter assertion fail first. The original message was observed with curl as `.../GET /nope` before the fix and `.../GET /api/nope` after it.
- `npm test` (root) → `Test Files 1 passed, Tests 2 passed`.
- `npm run build` (root: client `tsc -b && vite build`, then server `tsc`) → exit 0. The server emits `dist/server/src/*.js` and `dist/shared/types.js`, which confirms the `rootDir: ".."` layout works.
- `npm --prefix client run lint` (oxlint) → exit 0. `npm --prefix server run typecheck` → exit 0.
- `curl http://localhost:3001/api/health` → `200 {"ok":true,"model":"gemini-3.5-flash-lite"}`.
- `curl http://localhost:3001/api/nope` → `{"error":{"code":"NOT_FOUND","message":"No API route for GET /api/nope"}}`.
- Browser at `http://localhost:5173` (Vite dev with proxy): the page text reads **"API: ok (gemini-3.5-flash-lite)"**, which confirms the client → proxy → server path and the client's import from `shared/`.
- **Production start:** `PORT=3002 npm start` from the repo root → the log says "listening on http://localhost:3002", and curling health returns the same JSON. The process was stopped afterwards.
- `git check-ignore`: `server/.env`, `server/dist`, `client/dist` and both `node_modules` folders are ignored; `server/.env.example` is not.
- **Not verified:** whether `.env` loading reads a real key (there's no `.env` yet; that's Task 5); Express serving the client build in production (Task 10); the Render build (Task 10).

## Known gaps / risks

- **TypeScript 7** is a new major (the native compiler). Builds and typechecks pass now, but ecosystem edge cases are possible; the fallback is `typescript@5`.
- *(Corrected per review N1.)* Both manifests use `^` ranges; reproducible installs depend on `npm ci` and the lockfiles.
- The `.env` lookup tries two paths to cover both `tsx` (source) and `node dist/...`. It's slightly clunky but tested in neither case with a real file.
- The server has no linter; type-checking is the only static check.

## Review focus: questions for Codex

1. Is the error handler safe? Check that it can't leak stack traces or request bodies, and look for a 404/500 path that could return HTML instead of JSON.
2. Is leaving the esbuild and protobufjs install scripts blocked acceptable, or is there a concrete failure it will cause?
3. Is the `rootDir: ".."` and `shared/` arrangement sound for Task 10's Render build (`npm run install:all && npm run build`, then `npm start`)?
4. Anything in the committed files (`.env.example`, lockfiles, configs) that leaks or exposes something?
5. Second-opinion questions (a)–(d), briefly if nothing has changed.

## Files to review

- `package.json`, `.gitignore`
- `server/package.json`, `server/tsconfig.json`, `server/.env.example`
- `server/src/app.ts`, `server/src/errors.ts`, `server/src/index.ts`
- `server/test/health.test.ts`
- `shared/types.ts`
- `client/vite.config.ts`, `client/tsconfig.app.json`, `client/src/lib/api.ts`, `client/src/App.tsx`, `client/index.html`, `client/package.json`
- `NOTES.md`
- Lockfiles (`server/package-lock.json`, `client/package-lock.json`): skim for anything unexpected only
