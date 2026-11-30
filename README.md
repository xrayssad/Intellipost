# IntelliPost

IntelliPost takes an official letter from a scan or a file and moves it through one government office, or from one office to another. The receiving office classifies it, chooses the department, and runs its own approvals. A platform administrator decides which organizations may join. That account sees how the network is growing. It does not open another office's letters.

## Layout

| Path | Role |
| --- | --- |
| `backend/` | FastAPI service, PostgreSQL, file storage |
| `frontend/` | Next.js application |

Interactive API documentation is served at `/docs` when the backend is running.

## Requirements

- Python 3.11
- Node.js 20 or newer
- PostgreSQL 14 or newer
- Poppler, so a PDF can be rendered before text is read from it (`poppler-utils` on Debian)

## Configuration

Create `backend/.env`. Do not commit it.

```
DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/intellipost_db
SECRET_KEY=replace-with-a-long-random-string
OPENROUTER_API_KEY=
OPENROUTER_MODEL=openai/gpt-4o-mini
```

`OPENROUTER_API_KEY` is optional. When it is set, classification uses that model. When the call fails, the office still receives a department suggestion from local rules, and the reason says the model was unavailable.

Create `frontend/.env.local`:

```
NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1
```

## Run

```bash
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

```bash
cd frontend
npm install
npm run dev
```

The application is at `http://localhost:3000`. The API is at `http://localhost:8000`.

## Hosted demo

| Piece | Host |
| --- | --- |
| Next.js app | Vercel, root directory `frontend` |
| FastAPI | Render, Blueprint in `render.yaml` |
| PostgreSQL | Supabase |

On Supabase, copy the **Session pooler** URI (host `pooler.supabase.com`, port `5432`). Put that value in Render as `DATABASE_URL`. Render cannot use the direct `db.<project>.supabase.co` host. Set `SEED_DEMO=1` on the first boot so the demo office is created once.

On Vercel, set `NEXT_PUBLIC_API_URL` to `https://<render-service>.onrender.com/api/v1` before the production build. The browser calls Render directly.

The free Render service sleeps. Open the API URL once before a demonstration so the process is awake. Uploaded scans live on that service disk and disappear when the instance is replaced.

## Local data

`python seed.py`, run from `backend/` with the virtualenv active, drops every table and loads one sample office. It prints the local accounts when it finishes. Run it only on a database you can afford to lose.

A real office joins from `/register`. The organization stays unable to sign in until the platform administrator approves it. Approval and rejection show up inside the application. No confirmation email is sent.

## Letters

An office can lodge a letter for itself or send one to another approved organization. The sender chooses the organization by name. The receiving office chooses the department and the approval path.

A confidential letter is stored with the receiving office, and the full text is limited to the people who have to act on it: the registry, the head of that office, the department it is routed to, and anyone placed on the approval path. Other staff see the reference and the status. The platform administrator is not one of those readers, and does not receive the office audit log.

Scans and reply files are written under `backend/uploads/`. That directory is local. It is not part of the repository.
