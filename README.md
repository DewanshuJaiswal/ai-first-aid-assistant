# 🚑 Emergency First-Aid Assistant

An AI-powered, **local-first** emergency first-aid assistant that provides
evidence-based, step-by-step guidance during medical emergencies — until
professional help arrives. Built with a Retrieval-Augmented Generation (RAG)
pipeline grounded in trusted first-aid protocols, a deterministic triage
engine, multi-layer safety guardrails, voice support, a hospital locator, and
optional wound/burn image analysis.

> ⚠️ **Important:** This project is for education and first-aid guidance only.
> It does **not** diagnose conditions and is **not** a substitute for
> professional medical care. In an emergency, call **102 / 108 / 112** (India).

**Cost to run: ₹0 / $0.** Everything runs locally via Docker — no paid APIs,
no cloud bills, no API keys required.

---

## Table of contents

- [Why this project](#why-this-project)
- [Features](#features)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Quick start](#quick-start)
- [How the RAG pipeline works](#how-the-rag-pipeline-works)
- [Safety architecture (defense in depth)](#safety-architecture-defense-in-depth)
- [API reference](#api-reference)
- [Project structure](#project-structure)
- [Adding official protocol PDFs](#adding-official-protocol-pdfs)
- [Cost breakdown](#cost-breakdown)
- [Production evolution path](#production-evolution-path)
- [Roadmap](#roadmap)
- [Disclaimer](#disclaimer)

---

## Why this project

Most "AI chatbot" portfolio projects are thin wrappers over an LLM API. This
one is deliberately different and interview-ready:

- **Grounded, not hallucinated** — answers come from retrieved first-aid
  protocols, not the model's imagination.
- **Safety-first design** — a 6-layer guardrail system catches life-threatening
  situations even if the LLM is down.
- **Runs offline for $0** — local LLM (Ollama), local embeddings, local vector
  DB. No keys, no bills.
- **Full-stack + AI** — React, Node/Express, Python/FastAPI, PostgreSQL,
  ChromaDB, all orchestrated with Docker Compose.

## Features

| Feature | Description |
|---------|-------------|
| 🩹 First-aid guidance | 13 emergencies: choking, CPR, bleeding, burns, fractures, stroke, heart attack, seizures, allergic reactions, poisoning, drowning, snake bites, heat stroke |
| 🧭 Interactive triage | Deterministic yes/no decision trees ("Is the person breathing?") that guide users step-by-step |
| 🎙️ Voice support | Hands-free speech-to-text and text-to-speech via the Web Speech API (optional local Faster-Whisper + Piper for higher quality) |
| 🚦 Severity classification | Green (mild) / Yellow (urgent) / Red (critical) with automatic emergency escalation |
| 🏥 Hospital locator | Finds nearby hospitals using OpenStreetMap (Overpass) with a live Leaflet map and tap-to-call |
| 🌐 Multi-language | English + Hindi UI; the LLM answers in the user's language |
| 📷 Image analysis | Optional wound/burn photo assessment (decision-support only, never diagnosis) |
| 🔒 Safety guardrails | Diagnosis/medication blocking, forced emergency CTAs, audit logging |
| ⚡ Streaming responses | Server-Sent Events stream guidance token-by-token |

## Architecture

```mermaid
flowchart TB
    subgraph client [React Frontend :5173]
        UI[Chat + Triage + Voice + Map + Image]
    end
    subgraph api [Node.js Express API :3001]
        REST[REST + SSE]
        Triage[Rule-Based Triage Engine]
        Safety[Safety Guardrails]
        Sessions[Session Manager]
    end
    subgraph ai [Python FastAPI :8000]
        RAG[RAG Pipeline]
        Embed[sentence-transformers]
        Vision[Image Analyzer]
        Voice[STT / TTS]
    end
    subgraph data [Data]
        PG[(PostgreSQL)]
        Chroma[(ChromaDB)]
        Ollama[Ollama LLM]
    end
    Overpass[OpenStreetMap Overpass]

    UI --> REST
    REST --> Triage --> Safety
    REST --> Sessions --> PG
    REST --> RAG
    RAG --> Embed --> Chroma
    RAG --> Ollama
    REST --> Vision
    REST --> Voice
    UI --> Overpass
```

See [docs/architecture.md](docs/architecture.md) for the full design,
sequence diagrams, and data flows.

## Tech stack

| Layer | Technology | Why |
|-------|-----------|-----|
| Frontend | React + TypeScript + Vite | Fast, modern, rich triage UI |
| API gateway | Node.js + Express | Sessions, routing, guardrails |
| AI service | Python + FastAPI | Best ecosystem for ML/RAG |
| LLM | Ollama (`llama3.1:8b`) | Free, offline, private |
| Embeddings | `all-MiniLM-L6-v2` | 384-dim, CPU-fast, free |
| Vector DB | ChromaDB | Embedded, zero-config, free |
| Database | PostgreSQL 16 | Sessions, audit logs |
| Voice | Web Speech API / Faster-Whisper / Piper | Free STT/TTS |
| Maps | Leaflet + OpenStreetMap | Free, no API key |
| Orchestration | Docker Compose | One command to run everything |

## Quick start

### Prerequisites

- **Docker Desktop** (the only thing you must install)
- ~8GB free RAM (16GB recommended), ~6GB disk for the LLM model

### Run it

```bash
# 1. Clone
git clone <your-repo-url>
cd "Emergency assistance bot"

# 2. One-command setup (creates .env, starts services, pulls the LLM,
#    builds the vector index, then starts the full stack)
./scripts/setup.sh
```

Then open:

- **App:** http://localhost:5173
- **API health:** http://localhost:3001/api/v1/health
- **AI service health:** http://localhost:8000/health

> First run downloads the `llama3.1:8b` model (~4.7GB) and the embedding model
> (~80MB). Subsequent runs are fast. To use a smaller LLM, set `OLLAMA_MODEL`
> in `.env` (e.g. `llama3.2:3b`).

### Manual steps (if you prefer)

```bash
cp .env.example .env
docker compose up -d postgres ollama ai-service
docker exec efa-ollama ollama pull llama3.1:8b
docker exec efa-ai-service python scripts/build_index.py
docker compose up -d api frontend
```

## How the RAG pipeline works

RAG = **Retrieval-Augmented Generation**. Instead of trusting the LLM's memory
(which can hallucinate dangerous medical advice), we retrieve real protocol text
and make the LLM answer *only* from it.

```mermaid
sequenceDiagram
    participant U as User
    participant E as Express
    participant T as Triage Engine
    participant R as RAG (FastAPI)
    participant C as ChromaDB
    participant L as Ollama

    U->>E: "My friend is choking"
    E->>T: classify (keywords)
    T-->>E: type=choking, severity=RED
    E->>R: query + filter(emergency_type=choking)
    R->>C: embed query, similarity search top-5
    C-->>R: choking protocol chunks
    R->>L: system prompt + chunks + query
    L-->>R: grounded step-by-step answer
    R-->>E: answer + sources
    E->>E: safety validate + inject CTA
    E-->>U: RED banner + steps + "Call 102/108/112"
```

**Steps:**

1. **Chunking** — protocols are split into structure-aware chunks (one step =
   one chunk) with rich metadata (`emergency_type`, `severity`, `step_number`,
   `source`, `language`). See [`ai-service/scripts/chunker.py`](ai-service/scripts/chunker.py).
2. **Embedding** — each chunk becomes a 384-dim vector via `all-MiniLM-L6-v2`.
3. **Storage** — vectors + metadata are stored in ChromaDB (cosine similarity).
4. **Retrieval** — the query is embedded and matched against chunks, pre-filtered
   by the detected emergency type (hybrid: metadata filter + semantic search +
   keyword fallback + step re-ranking).
5. **Generation** — retrieved chunks + a strict system prompt go to Ollama,
   which generates guidance grounded in the protocols.

**Is LangChain necessary?** No. This project implements RAG manually in ~150
lines (see [`ai-service/app/rag/pipeline.py`](ai-service/app/rag/pipeline.py))
for full control and learning. A side-by-side comparison with a LangChain
implementation is in [docs/langchain-comparison.md](docs/langchain-comparison.md).

## Safety architecture (defense in depth)

Medical AI must never rely on the LLM alone. Six layers protect the user:

```mermaid
flowchart TD
    I[User Input] --> L1[1. Keyword Triage Engine]
    L1 --> L2[2. Severity Classifier]
    L2 --> L3[3. RAG Protocol Grounding]
    L3 --> L4[4. LLM Generation]
    L4 --> L5[5. Output Validator]
    L5 --> L6[6. UI Safety Layer]
    L6 --> O[Safe Response]
    L1 -->|RED detected| CTA[Force Emergency CTA]
    L5 -->|diagnosis/dosage| Block[Block & Replace]
```

1. **Keyword triage** — deterministic detection of life-threatening phrases
   *before* the LLM runs ([`triageEngine.js`](api/src/services/triageEngine.js)).
2. **Severity classifier** — green/yellow/red; some emergencies are always RED.
3. **RAG grounding** — the LLM only sees retrieved protocols.
4. **LLM generation** — strict system prompt forbids diagnosis & dosages.
5. **Output validator** — blocks diagnosis/medication/dismissive language and
   injects the emergency CTA if missing ([`safetyGuard.js`](api/src/services/safetyGuard.js)).
6. **UI safety layer** — persistent red banner with tap-to-call and a
   disclaimer on every screen.

Every RED escalation and blocked response is written to the `safety_events`
audit table.

## API reference

Base URL: `http://localhost:3001/api/v1`. Full docs in [docs/api.md](docs/api.md).

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/sessions` | Create a session |
| GET | `/sessions/:id` | Session + message history |
| POST | `/chat` | RAG-grounded response (JSON) |
| POST | `/chat/stream` | RAG-grounded response (SSE) |
| POST | `/triage/start` | Start a triage flow |
| POST | `/triage/answer` | Submit answer, get next step |
| GET | `/triage/tree/:type` | Full decision tree |
| POST | `/voice/transcribe` | Audio → text |
| POST | `/voice/synthesize` | Text → audio |
| POST | `/image/analyze` | Wound/burn photo → triage assist |
| GET | `/locator/hospitals` | Nearby hospitals |
| GET | `/locator/emergency-numbers` | India emergency numbers |
| GET | `/protocols` | Indexed protocol list |
| GET | `/health` | Service health |

## Project structure

```
.
├── docker-compose.yml          # 5 services: frontend, api, ai-service, postgres, ollama
├── scripts/
│   ├── setup.sh                # one-command setup
│   └── rebuild_index.sh        # rebuild vector index after adding PDFs
├── frontend/                   # React + TypeScript + Vite
│   └── src/components/         # Chat, TriageWizard, HospitalMap, ImageUpload, ...
├── api/                        # Node.js Express
│   └── src/
│       ├── routes/             # chat, triage, voice, image, locator, sessions
│       ├── services/           # triageEngine, safetyGuard, sessionManager, aiClient, locator
│       └── db/                 # schema.sql, seed.sql
├── ai-service/                 # Python FastAPI
│   ├── app/
│   │   ├── rag/                # embedder, retriever, prompts, pipeline
│   │   ├── voice/              # stt (Faster-Whisper), tts (Piper)
│   │   └── vision/             # analyzer (Gemini optional / offline)
│   ├── scripts/                # build_index.py, chunker.py
│   └── data/protocols/         # 13 starter protocols (.md) + your PDFs
├── shared/triage-trees/        # 13 JSON decision trees
└── docs/                       # architecture, api, langchain comparison
```

## Adding official protocol PDFs

The app ships with starter protocol content so it works immediately. To add
authoritative sources (WHO, Indian Red Cross, NHM, St John Ambulance):

1. Drop PDF files into `ai-service/data/protocols/`. Name them with the
   emergency type prefix for auto-tagging, e.g. `choking_who.pdf`.
2. Rebuild the index: `./scripts/rebuild_index.sh`

The ingestion pipeline chunks and embeds them alongside the starter content.

## Cost breakdown

| Component | Cost |
|-----------|------|
| Ollama + llama3.1:8b | $0 (your hardware) |
| Embeddings, ChromaDB, PostgreSQL | $0 (local) |
| Faster-Whisper, Piper, Web Speech API | $0 |
| OpenStreetMap Overpass (hospitals) | $0 (no key) |
| Gemini Flash (optional image) | $0 (free tier, only if you opt in) |
| **Total** | **$0 / month** |

## Production evolution path

This runs local-first, but is designed to scale. See
[docs/architecture.md](docs/architecture.md#production-scale) for how each
component maps to production (vLLM/TGI for the LLM, Qdrant cluster, Redis
caching, RDS, horizontal API scaling, Prometheus/Grafana, AWS ECS Fargate).

## Roadmap

- [x] RAG pipeline + 13 protocols + chat
- [x] Triage decision trees + 6-layer safety
- [x] Voice (Web Speech) + hospital locator + Hindi UI
- [x] Image analysis + audit logging + SSE streaming
- [ ] Hindi protocol corpus (currently English protocols, Hindi LLM output)
- [ ] LangChain refactor branch for comparison
- [ ] Demo video (add link here)

## Disclaimer

This software provides general first-aid information for educational purposes.
It is **not a medical device**, does **not diagnose** conditions, and is **not a
substitute** for professional medical care, emergency services, or a qualified
clinician. Always call your local emergency number (India: **102 / 108 / 112**)
in a real emergency. The authors accept no liability for decisions made based on
this software.
