# AgentSandbox — Sandboxed Code Execution for AI Agents

AI agents write code. AgentSandbox executes it — in isolated browser sandboxes or Docker containers — and streams the results live. Features a Canvas UI inspired by ChatGPT and Claude artifacts.

```
┌─────────────────────────────┬────────────────────────────────────┐
│         Chat                │           Canvas                   │
│                             │                                    │
│  User: build a counter      │  ┌──────────────────────────────┐ │
│                             │  │ JSX  App          v1/2  ◀ ▶  │ │
│  AI: Here's a counter...    │  ├──────────────────────────────┤ │
│                             │  │ [Code]  [Preview]  [Output]  │ │
│  ┌───────────────────────┐  │  ├──────────────────────────────┤ │
│  │ ◆ App          JSX    │  │  │                              │ │
│  │   Browser   ↗ Open    │  │  │  ┌────────────────────────┐ │ │
│  └───────────────────────┘  │  │  │  Counter: 5            │ │ │
│                             │  │  │  [−]  [Reset]  [+]     │ │ │
│  User: add dark mode        │  │  └────────────────────────┘ │ │
│                             │  │                              │ │
│  AI: Updated...             │  │       Live Preview           │ │
│                             │  └──────────────────────────────┘ │
└─────────────────────────────┴────────────────────────────────────┘
```

## Features

- **Canvas UI** — Code opens in a side panel with tabs for Code, Preview, and Output
- **Live code streaming** — Watch code appear character-by-character as the AI writes it, with line numbers, typing cursor, and progress animation
- **React live preview** — JSX/TSX components render instantly in the Preview tab with Babel + React 18
- **Python in Docker** — Each execution gets a fresh, isolated container (`sandbox-python-{id}`) that is destroyed after every run
- **JS/TS in browser** — Executes instantly in a sandboxed iframe (~5ms)
- **Version history** — Every iteration creates a new version (v1, v2, v3...) that you can navigate
- **Editable code** — Modify code in the Canvas editor, save as a new version, and re-run
- **Network enabled** — Python containers can make outbound API calls (requests, urllib)
- **How it Works** — Built-in interactive architecture diagram on the landing page

## Architecture

```
┌──────────────────────────────────────────────────────────────────────┐
│                           AgentSandbox                               │
│                                                                      │
│  ┌────────────┐    ┌──────────────┐    ┌──────────────────────────┐ │
│  │            │    │              │    │    Execution Engine       │ │
│  │  Chat +    │───▶│  Claude API  │    │                          │ │
│  │  Canvas UI │◀───│  (Sonnet)    │    │  ┌────────────────────┐ │ │
│  │            │    │   SSE stream │    │  │  Browser Sandbox   │ │ │
│  └─────┬──────┘    └──────────────┘    │  │  JS / TS / React   │ │ │
│        │                               │  │  ~5ms, instant     │ │ │
│        │  code detected in stream      │  └────────────────────┘ │ │
│        │  → artifact created           │                          │ │
│        │  → canvas opens               │  ┌────────────────────┐ │ │
│        │  → code streams live          │  │  Docker Container  │ │ │
│        ▼                               │  │  Python 3.12       │ │ │
│  ┌────────────┐                        │  │  128MB, 10s max    │ │ │
│  │  Language   │──────────────────────▶│  │  sandbox-python-*  │ │ │
│  │  Router     │                       │  │  destroyed after   │ │ │
│  └────────────┘                        │  └────────────────────┘ │ │
│                                        └──────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────┘
```

## How It Works

### Step 1: User prompt
User sends a natural language request. Claude generates code in a fenced code block.

### Step 2: Real-time streaming
As the AI response streams in, the frontend detects code blocks **as they open** (not when they close). The Canvas panel slides open and code appears live with:
- Line numbers updating in real-time
- Glowing typing cursor at the insertion point
- Shimmer progress bar
- Live line/character count

### Step 3: Language detection & routing

| Language | Tag | Routed to | Execution |
|----------|-----|-----------|-----------|
| JavaScript | ` ```js ` | Browser sandbox | Sandboxed iframe, ~5ms |
| TypeScript | ` ```ts ` | Browser sandbox | Sandboxed iframe, ~5ms |
| React / JSX | ` ```jsx ` | Browser sandbox | Babel + React 18, live preview |
| React / TSX | ` ```tsx ` | Browser sandbox | Babel + TypeScript + React 18 |
| Python | ` ```python ` | Docker container | Fresh container per run |

### Step 4: Sandboxed execution

**Browser path (JS/TS/React):**
```
Code → Babel transpile → injected into <iframe sandbox="allow-scripts"> → output captured
```
- React components: Babel transforms JSX/TSX → `React.createElement` calls → rendered via `ReactDOM.createRoot`
- Console output captured and displayed in Output tab

**Docker path (Python):**
```
Code → tar archive → Docker API → new container (sandbox-python-{id}) → python3 code.py → stdout/stderr → container destroyed
```
- Fresh container for every execution (no state leaks between runs)
- Pre-installed: numpy, pandas, matplotlib, requests
- Network access enabled for outbound API calls
- Container limits: 128MB RAM, 50% CPU, 64 processes, 10s timeout
- Container force-removed after every run

### Step 5: Results in Canvas
- **React**: Auto-switches to Preview tab and renders the component live
- **JS/Python**: Output tab shows stdout/stderr with execution time
- Code is editable — modify and re-run, or save as a new version

## Request Flow

```
Browser                    Backend                   Docker
  │                          │                         │
  │  POST /api/chat          │                         │
  │  {messages}              │                         │
  │─────────────────────────▶│                         │
  │                          │  stream to Claude API   │
  │                          │─────────▶               │
  │  SSE: delta chunks       │◀─────────               │
  │◀─────────────────────────│                         │
  │                          │                         │
  │  (canvas opens,          │                         │
  │   code streams live)     │                         │
  │                          │                         │
  │  User clicks Run         │                         │
  │                          │                         │
  │  POST /api/execute       │                         │
  │  {code, language}        │                         │
  │─────────────────────────▶│  create container       │
  │                          │────────────────────────▶│
  │                          │  inject code via tar    │
  │                          │────────────────────────▶│
  │                          │  start & wait           │
  │                          │────────────────────────▶│
  │                          │  stdout/stderr          │
  │                          │◀────────────────────────│
  │                          │  force remove           │
  │  {stdout, stderr,        │────────────────────────▶│
  │   exitCode, timedOut}    │                         │
  │◀─────────────────────────│                         │
```

## Security Model

| Layer | Protection |
|-------|-----------|
| Python containers | 128MB memory, 50% CPU, 64 process limit, 10s timeout |
| Container isolation | All Linux capabilities dropped, no privilege escalation |
| Container naming | `sandbox-python-{8-char-uuid}` — identifiable in `docker ps` |
| Network | Enabled for outbound API calls |
| Lifecycle | Container destroyed after every single execution |
| JS/React | `<iframe sandbox="allow-scripts">` — no DOM access to parent |
| API keys | Passed via environment variables, never exposed to frontend |

## Quick Start

```bash
# 1. Create .env with your Anthropic API key
echo "ANTHROPIC_API_KEY=sk-ant-xxxxx" > .env

# 2. Build and run
docker-compose up --build

# 3. Open
http://localhost:3000
```

First build takes 2-3 minutes. Subsequent starts are fast.

## Project Structure

```
agent-sandbox/
├── docker-compose.yml
├── .env                         # ANTHROPIC_API_KEY
├── frontend/
│   ├── Dockerfile
│   ├── vite.config.js
│   └── src/
│       ├── main.jsx             # Entry point + ArtifactProvider
│       ├── App.jsx              # Split layout, streaming, artifact creation
│       ├── styles.css           # All styles + animations
│       ├── context/
│       │   └── ArtifactContext.jsx  # State management for artifacts/canvas
│       ├── utils/
│       │   └── artifactUtils.js    # Code extraction, preview HTML, browser sandbox
│       └── components/
│           ├── ChatMessage.jsx     # Messages with artifact references
│           ├── ArtifactReference.jsx # Compact card linking to canvas
│           ├── CanvasPanel.jsx     # Code editor, preview, output tabs
│           ├── CodeBlock.jsx       # Legacy inline JS/Python execution
│           └── ReactPreview.jsx    # Legacy inline React preview
├── backend/
│   ├── Dockerfile
│   └── src/
│       ├── server.js            # Express entry
│       ├── routes/
│       │   ├── chat.js          # SSE streaming from Claude
│       │   └── execute.js       # Python execution endpoint
│       └── services/
│           └── executor.js      # Docker container lifecycle
└── runners/
    └── python/Dockerfile        # Python 3.12 + pandas/numpy/matplotlib/requests
```

## Key Components

| Component | Purpose |
|-----------|---------|
| `ArtifactContext` | React context + reducer managing artifacts, versions, canvas state |
| `CanvasPanel` | Side panel with Code/Preview/Output tabs, version navigation, editor |
| `ArtifactReference` | Compact clickable card in chat messages (replaces inline code blocks) |
| `artifactUtils` | `buildPreviewHTML()`, `execInBrowser()`, `extractCodeBlocks()`, `classifyLanguage()` |
| `executor.js` | Creates Docker containers, injects code via tar, collects output, destroys container |

## Things to Try

- "Build a React todo list with add and delete"
- "Create a React weather card component with a gradient background"
- "Write Python to generate 100 random numbers and compute stats"
- "Write Python to fetch data from a public API and display it"
- "Build a React calculator app"
- "Use pandas to create a sales summary from sample data"
- Then ask: "add dark mode" — watch it create v2 in the canvas

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, Vite, react-markdown, lucide-react |
| Backend | Node.js, Express, Anthropic SDK, dockerode |
| AI | Claude Sonnet 4.6 via SSE streaming |
| Execution | Docker containers (Python), sandboxed iframes (JS/React) |
| Transpilation | Babel standalone (JSX + TypeScript presets) |

## License

Educational use — built as a teaching POC for AI agent sandboxed code execution architecture.
