# Physio & Rehab Center Web Dashboard

Next.js dashboard for Physio & Rehab Center clinic analytics, CRM workflows, ERP import operations, documents, clinics, and admin tools.

## Local Setup

1. Install Node.js and project dependencies.
2. Copy `.env.example` to `.env.local`.
3. Fill in the Supabase environment variables in `.env.local`.
4. Start the local app:

```powershell
npm install
npm run dev
```

The Next.js app runs at `http://127.0.0.1:5180`.

## Environment Variables

Required for the web app:

```text
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
```

Keep `.env.local` and real credentials out of Git. Store deployment secrets in the hosting provider environment settings.

Optional operational variables are documented in `.env.example`.

## Validation

Run these checks before deployment:

```powershell
npm run build
.\node_modules\.bin\tsc.cmd --noEmit
```

## Deployment

The app uses Next.js server routes and Supabase server-side auth, so deploy it as a Next.js application with server runtime support.

Recommended production shape:

1. Private Git repository for source control.
2. Managed Next.js hosting for the app runtime.
3. Supabase hosted project for Auth, Postgres, storage, policies, and migrations.
4. Separate local, staging, and production environment values.

Do not commit raw ERP CSV exports from `source_data/`. Keep sensitive data out of the application repository.
