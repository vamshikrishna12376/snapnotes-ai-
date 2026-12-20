# SnapNotes AI

SnapNotes AI is a full-stack notes app built for clarity and learning. Users can sign up and log in securely, create/edit/delete/search notes with tags, attach images or PDFs (up to 5 MB), and click **Summarize with AI** to generate a concise summary and suggested tags.

## Architecture

```mermaid
flowchart LR
  Browser["Browser (Next.js UI)"] -->|httpOnly cookie| Next["Next.js App Router (web/)"]
  Next -->|Authorization: Bearer JWT| API["Express API (api/)"]
  API --> DB[("MongoDB / Cosmos DB")]
  API --> Storage[("Local Disk / Azure Blob (SAS)")]
  API --> LLM["LLM Provider (OpenAI / Anthropic / Azure OpenAI)"]
  API -.-> KV["Azure Key Vault (Managed Identity)"]
  Jenkins["Local Jenkins (Docker)"] -->|pollSCM + az deploy| API
  Jenkins -->|SWA CLI deploy| Next
```

## Repo Structure

```text
snapnotes-ai/
├── api/                     # Node.js + Express REST API (CommonJS)
│   ├── src/{config,models,routes,controllers,middleware,services,utils}/
│   ├── src/app.js           # Express app (exported, no listen)
│   ├── src/server.js        # Connects DB and starts HTTP server
│   ├── tests/               # Jest + Supertest + mongodb-memory-server
│   └── .env.example
├── web/                     # Next.js 15 App Router + Tailwind CSS (ESM, JS only)
│   ├── src/app/             # Pages, layouts, loading/error, API proxy routes
│   ├── src/components/      # Server & Client UI components
│   ├── src/hooks/           # Custom React hooks (useDebounce)
│   ├── src/lib/             # Server fetch helper, cookie config, formatters
│   └── src/middleware.js    # Route protection guard
├── infra/
│   └── azure-setup.sh       # Azure free-tier provisioning script
├── jenkins/
│   ├── Dockerfile           # Jenkins LTS + Node 20 + zip + Azure CLI
│   ├── docker-compose.yml   # Local Jenkins server with persistent volume
│   └── plugins.txt          # Preinstalled Jenkins plugins
├── Jenkinsfile              # Declarative Multibranch Pipeline
├── .gitignore
└── README.md
```

## Local Setup

### Prerequisites
- Node.js 20 LTS (or newer)
- MongoDB running locally (e.g. `mongod` or Docker `mongo:7`)
- Optional: An API key from OpenAI, Anthropic, or Azure OpenAI for the **Summarize with AI** button
- Optional: Docker Desktop (to run Jenkins locally)

### 1. Start the API (`api/`)

```bash
cd api
cp .env.example .env
# Edit .env: set MONGO_URI, JWT_SECRET, and optionally an LLM API key
npm install
npm run dev
```

The API runs on `http://localhost:5000`. Verify with:

```bash
curl http://localhost:5000/api/health
```

Run the API test suite (uses `mongodb-memory-server`, no local MongoDB or LLM key needed):

```bash
cd api
npm test
```

### 2. Start the Frontend (`web/`)

```bash
cd web
cp .env.example .env.local
npm install
npm run dev
```

Open `http://localhost:3000`.

> **Auth note:** The browser never stores the JWT in `localStorage`. Next.js Route Handlers (`/api/auth/login`, `/api/auth/register`) call the Express API and store the JWT in an `httpOnly`, `sameSite=lax` cookie (`secure` in production). Server Components and Next.js proxy routes read that cookie and forward `Authorization: Bearer <token>` to the Express API.

## Environment Variables

### API (`api/.env`)

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `PORT` | No | `5000` | Port Express listens on |
| `NODE_ENV` | No | `development` | `development`, `test`, or `production` |
| `MONGO_URI` | Prod | `mongodb://127.0.0.1:27017/snapnotes` | Local MongoDB or Cosmos DB connection string |
| `JWT_SECRET` | Prod | dev fallback | Strong random secret for signing JWTs |
| `JWT_EXPIRES_IN` | No | `7d` | Token lifetime |
| `CLIENT_ORIGIN` | No | `http://localhost:3000` | Allowed CORS origin(s), comma-separated |
| `AUTH_RATE_LIMIT_WINDOW_MS` | No | `900000` | Rate limit window for `/api/auth/*` (15 min) |
| `AUTH_RATE_LIMIT_MAX` | No | `20` | Max `/api/auth/*` requests per window |
| `STORAGE_PROVIDER` | No | `local` | `local` (disk `/uploads`) or `azure` (Blob SAS) |
| `UPLOAD_DIR` | No | `uploads` | Local upload directory relative to `api/` |
| `MAX_FILE_SIZE_MB` | No | `5` | Max upload size in MB |
| `AZURE_STORAGE_CONNECTION_STRING` | If `azure` | — | Azure Storage account connection string |
| `AZURE_STORAGE_CONTAINER` | If `azure` | `snapnotes-attachments` | Private blob container name |
| `LLM_PROVIDER` | No | `openai` | `openai`, `anthropic`, or `azure-openai` |
| `LLM_TIMEOUT_MS` | No | `20000` | Request timeout for LLM calls (ms) |
| `SUMMARIZE_RATE_LIMIT_MAX` | No | `10` | Max AI summaries per user per hour |
| `OPENAI_API_KEY` | If `openai` | — | OpenAI API key |
| `OPENAI_MODEL` | No | `gpt-4o-mini` | OpenAI model name |
| `ANTHROPIC_API_KEY` | If `anthropic` | — | Anthropic API key |
| `ANTHROPIC_MODEL` | No | `claude-3-5-haiku-latest` | Anthropic model name |
| `AZURE_OPENAI_ENDPOINT` | If `azure-openai` | — | Azure OpenAI resource endpoint |
| `AZURE_OPENAI_API_KEY` | If `azure-openai` | — | Azure OpenAI key |
| `AZURE_OPENAI_DEPLOYMENT` | If `azure-openai` | — | Azure OpenAI deployment name |
| `AZURE_OPENAI_API_VERSION` | No | `2024-08-01-preview` | Azure OpenAI API version |

### Web (`web/.env.local`)

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `API_URL` | Yes (prod) | `http://localhost:5000` | Server-side base URL of the Express API |
| `NEXT_PUBLIC_API_URL` | Yes (prod) | `http://localhost:5000` | Base URL for local `/uploads/...` links |

## API Endpoints

All responses return `{ "data": ... }` on success or `{ "error": "message" }` on failure.

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Health check + live database connection state |
| `POST` | `/api/auth/register` | Public | Register a new user, returns JWT + user |
| `POST` | `/api/auth/login` | Public | Log in, returns JWT + user |
| `GET` | `/api/auth/me` | Bearer JWT | Return current authenticated user |
| `GET` | `/api/notes?search=&tag=&page=1&limit=10` | Bearer JWT | List user's notes (newest first, paginated) |
| `POST` | `/api/notes` | Bearer JWT | Create a note |
| `GET` | `/api/notes/:id` | Bearer JWT | Get a single note (404 if not owned) |
| `PUT` | `/api/notes/:id` | Bearer JWT | Update a note (404 if not owned) |
| `DELETE` | `/api/notes/:id` | Bearer JWT | Delete a note and its attached files |
| `POST` | `/api/notes/:id/attachments` | Bearer JWT | Upload PNG/JPEG/PDF (multipart field `file`, max 5 MB) |
| `DELETE` | `/api/notes/:id/attachments/:attId` | Bearer JWT | Delete an attachment and its stored file |
| `POST` | `/api/notes/:id/summarize` | Bearer JWT | AI summarize note & merge up to 10 tags (10/hr limit) |

> **Cosmos DB text-search fallback:** The API queries MongoDB's text index on `{ title, content }` first. If a Cosmos DB tier/version rejects `$text` or lacks a text index, `notes.controller.js` automatically falls back to an escaped case-insensitive regex search on `title` and `content`.

## Azure Setup (Free Tier)

1. Install Azure CLI and sign in:
   ```bash
   az login
   az account set --subscription "<YOUR_SUBSCRIPTION_ID>"
   ```
2. Run the provisioning script:
   ```bash
   ./infra/azure-setup.sh
   ```
   The script creates:
   1. Resource group (`snapnotes-rg`)
   2. Cosmos DB account for MongoDB API (`--enable-free-tier true`)
   3. Storage Account (`Standard_LRS`) + **private** blob container
   4. Key Vault storing `MONGO-URI`, `JWT-SECRET`, `LLM-API-KEY`, and `AZURE-STORAGE-CONNECTION-STRING`
   5. Linux App Service plan (`F1` Free) + Node 20 LTS Web App with Managed Identity Key Vault references and `SCM_DO_BUILD_DURING_DEPLOYMENT=true`
   6. Azure Static Web Apps (`Free`) for Next.js (with CORS `CLIENT_ORIGIN` and `API_URL` configured)
   7. Resource-group-scoped service principal (`snapnotes-jenkins`) for Jenkins
   8. `$5` monthly budget alert
3. Copy the printed `RG`, `API_APP`, and `SWA_NAME` values into the `environment` block of `Jenkinsfile`.
4. Save the printed service principal credentials and SWA token **only** inside Jenkins Credentials (never commit them).

### Cost Notes
- **Cosmos DB Free Tier:** 1,000 RU/s and 25 GB free (limit: **one** free-tier account per Azure subscription).
- **App Service F1 (Linux):** Free tier; includes daily CPU quota limits suitable for learning/demos.
- **Static Web Apps Free:** Free tier. *Note:* if hybrid Next.js Server Components/middleware behave unreliably on SWA Free, switch the frontend to a second Linux App Service (`F1` or `B1`) and update the `Deploy Web` stage in `Jenkinsfile`.
- **Storage Account (Standard_LRS) & Key Vault:** Very low pay-as-you-go cost (typically pennies/month for light personal usage).
- **Budget Alert:** Set to `$5` USD/month (email alert at 80% actual spend). Verify current Azure free-tier terms before creating resources.

## Jenkins Setup (Local Docker)

### 1. Start Jenkins
```bash
cd jenkins
docker compose up -d --build
```
Jenkins starts at `http://localhost:8080`.

### 2. Unlock Jenkins
Fetch the initial admin password:
```bash
docker exec snapnotes-jenkins cat /var/jenkins_home/secrets/initialAdminPassword
```
Paste it in the browser. Plugins from `jenkins/plugins.txt` are already preinstalled (`workflow-aggregator`, `git`, `github-branch-source`, `credentials-binding`, `junit`, `timestamper`, `ws-cleanup`, `pipeline-stage-view`), so complete the admin account setup.

### 3. Add Credentials
Go to **Manage Jenkins → Credentials → System → Global credentials** and add these exact IDs:

| Credential ID | Kind | Value |
| --- | --- | --- |
| `azure-sp` | Username with password | `appId` (username) and `password` from `azure-setup.sh` |
| `azure-tenant-id` | Secret text | `tenant` from `azure-setup.sh` |
| `azure-subscription-id` | Secret text | Azure subscription ID |
| `swa-deployment-token` | Secret text | Static Web App deployment token (also in Portal → SWA → Manage deployment token) |
| `github-repo` | Username with password | GitHub username + Personal Access Token *(only if repo is private)* |

### 4. Create the Multibranch Pipeline Job
1. Click **New Item → Multibranch Pipeline**, name it `snapnotes-ai`.
2. Under **Branch Sources → Add source → GitHub**, enter your repository URL (and select `github-repo` if private).
3. Under **Scan Multibranch Pipeline Triggers**, enable **Periodically if not otherwise run** and set interval to **5 minutes** (local Jenkins uses SCM polling instead of GitHub webhooks).
4. Save. Jenkins discovers branches containing `Jenkinsfile`:
   - **Feature branches / PRs:** Run stages 1–4 only (Checkout, Install, Lint & Test, Package API). They do **not** deploy.
   - **`main`:** Also runs Deploy API (when `api/**` changed), Deploy Web (when `web/**` changed), and the `/api/health` Smoke Test.

## Troubleshooting

- **`az: command not found` in Jenkins:** Ensure you built the image with `docker compose up -d --build` (using `jenkins/Dockerfile`, not stock `jenkins/jenkins`).
- **Permission denied on Jenkins workspace:** Avoid running `docker exec` commands as `root` inside `/var/jenkins_home`. Fix ownership with `docker exec -u root snapnotes-jenkins chown -R jenkins:jenkins /var/jenkins_home`.
- **`npm ci` failing in pipeline:** Make sure both `api/package-lock.json` and `web/package-lock.json` are committed and in sync with `package.json`.
- **SCM polling not triggering:** Verify **Scan Multibranch Pipeline Triggers** is enabled (5 min interval), check the **Scan Multibranch Pipeline Log**, and ensure your Jenkins container has outbound internet access to GitHub.
- **API 503 on `/api/health`:** Confirm `MONGO_URI` is reachable and Key Vault Managed Identity references resolve in Azure Portal → App Service → Environment variables.
- **Hybrid Next.js issues on Azure Static Web Apps:** If Server Components or `middleware.js` fail on SWA Free, deploy `web/` to a second Free Linux App Service (`npm run build` + `npm start`) and set `API_URL` in its App Settings.
- **AI Summarize returns 503:** Set the API key matching `LLM_PROVIDER` (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, or the three `AZURE_OPENAI_*` variables).

## What I Learned

_Fill this section in as you build and deploy SnapNotes AI!_

- **Auth & cookies:** _e.g., why httpOnly cookies beat localStorage for JWTs..._
- **MongoDB & Cosmos DB:** _e.g., scoping every query to `req.user._id` and handling `retryWrites=false`..._
- **File storage abstraction:** _e.g., swapping local disk for private Azure Blob + 1-hour SAS URLs..._
- **AI prompt & parsing:** _e.g., strict JSON schemas, fence stripping, and retry-once recovery..._
- **Jenkins CI/CD:** _e.g., Declarative Pipelines, `changeset`, credential masking, and Multibranch jobs..._
