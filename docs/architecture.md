# Architecture

This document describes the system design of the Emergency First-Aid Assistant.

## Overview

The system is a three-tier application plus local AI infrastructure, all
orchestrated by Docker Compose:

1. **React frontend** (`:5173`) — UI for chat, triage, voice, map, and image.
2. **Node.js Express API** (`:3001`) — REST/SSE gateway, sessions, the
   deterministic triage engine, and safety guardrails.
3. **Python FastAPI AI service** (`:8000`) — the RAG pipeline, embeddings,
   speech, and vision.
4. **Infrastructure** — PostgreSQL (sessions/audit), ChromaDB (vectors),
   Ollama (local LLM).

### Why split Node + Python?

- Node/Express is ideal for the API gateway, session orchestration, and the
  rule-based safety logic (and matches a typical full-stack skill set).
- Python owns everything ML: `sentence-transformers`, ChromaDB, Faster-Whisper,
  and image processing all have first-class Python support.

```mermaid
flowchart TB
    subgraph client [React :5173]
        Chat[Chat]
        Triage[Triage Wizard]
        Voice[Voice Mode]
        Map[Hospital Map]
        Img[Image Upload]
    end
    subgraph gw [Express :3001]
        Routes[Routes]
        TE[Triage Engine]
        SG[Safety Guard]
        SM[Session Manager]
        AC[AI Client]
        Loc[Locator]
    end
    subgraph ai [FastAPI :8000]
        Pipe[RAG Pipeline]
        Emb[Embedder]
        Ret[Retriever]
        STT[STT]
        TTS[TTS]
        Vis[Vision]
    end
    subgraph infra [Infrastructure]
        PG[(PostgreSQL)]
        CH[(ChromaDB)]
        OL[Ollama]
    end
    OSM[OpenStreetMap]

    Chat --> Routes
    Triage --> Routes
    Voice --> Routes
    Img --> Routes
    Map --> OSM
    Routes --> TE --> SG
    Routes --> SM --> PG
    Routes --> Loc --> OSM
    Routes --> AC --> Pipe
    Pipe --> Ret --> CH
    Pipe --> Emb
    Pipe --> OL
    AC --> STT
    AC --> TTS
    AC --> Vis
```

## Request lifecycle: chat

```mermaid
sequenceDiagram
    participant U as User
    participant FE as React
    participant API as Express
    participant T as Triage Engine
    participant AI as FastAPI RAG
    participant C as ChromaDB
    participant O as Ollama
    participant DB as PostgreSQL

    U->>FE: types / speaks message
    FE->>API: POST /chat/stream (SSE)
    API->>T: classifyInput(text)
    T-->>API: {emergency_type, severity, forceCTA}
    API->>DB: persist user message + session state
    API-->>FE: event: meta {severity, emergency_cta}
    API->>AI: POST /rag/query/stream
    AI->>C: embed + similarity search (filtered)
    C-->>AI: top-k chunks
    AI->>O: system prompt + chunks + query (stream)
    O-->>AI: tokens
    AI-->>API: SSE tokens + sources
    API-->>FE: event: token (xN), event: sources
    API->>API: safetyValidate(full text)
    API-->>FE: event: replace? + event: done {disclaimer, cta}
    API->>DB: persist assistant message + safety flags
```

## Data model

PostgreSQL stores operational data; ChromaDB stores protocol vectors.

```mermaid
erDiagram
    sessions ||--o{ messages : has
    sessions ||--o{ triage_steps : has
    sessions ||--o{ image_analyses : has
    sessions ||--o{ safety_events : has
    sessions {
        uuid id PK
        string language
        decimal latitude
        decimal longitude
        enum current_emergency
        enum current_severity
        jsonb triage_state
    }
    messages {
        uuid id PK
        uuid session_id FK
        string role
        text content
        enum severity
        enum emergency_type
        jsonb metadata
    }
    triage_steps {
        uuid id PK
        uuid session_id FK
        int step_number
        text question
        text user_answer
        string branch
        enum severity
    }
    protocol_documents {
        uuid id PK
        string title
        string source
        enum emergency_type
        int chunk_count
    }
    image_analyses {
        uuid id PK
        uuid session_id FK
        text analysis_text
        enum severity
    }
    safety_events {
        uuid id PK
        uuid session_id FK
        string event_type
        jsonb details
    }
```

## Hybrid retrieval strategy

1. **Metadata pre-filter** — narrow to the detected `emergency_type` (and an
   inclusive language filter that always keeps English as a fallback).
2. **Semantic search** — cosine similarity over MiniLM embeddings.
3. **Keyword fallback** — if the best similarity is below a threshold, retry
   filtered only by emergency type.
4. **Step re-ranking** — order step chunks by `step_number` so guidance reads
   in the correct sequence.

## Graceful degradation

The system is designed to fail safe:

- **Ollama down** → `pipeline.py` assembles a deterministic answer directly from
  retrieved protocol chunks (still grounded, just not phrased by the LLM).
- **AI service down** → Express returns a safe fallback that still surfaces the
  emergency CTA for RED severities.
- **Vector index empty** → retrieval returns nothing; the prompt instructs the
  LLM to give only general safe guidance and advise calling emergency services.
- **No GPU** → all models run on CPU (slower, still functional).

## Production scale

| Concern | Local MVP | Production |
|---------|-----------|------------|
| LLM | Ollama on one machine | vLLM / TGI on GPU autoscaling group, or managed API |
| Vector DB | ChromaDB embedded | Qdrant cluster or Pinecone |
| API | Single Express process | Stateless Express pods behind a load balancer |
| Sessions | Local PostgreSQL | RDS with read replicas |
| Caching | In-memory | Redis (sessions + hot protocol chunks) |
| Rate limiting | In-memory per-IP | Redis-backed distributed limiter |
| Observability | Console logs | Prometheus + Grafana + Sentry |
| Deploy | Docker Compose | ECS Fargate / Kubernetes via CI/CD |

```mermaid
flowchart LR
    CF[CloudFront] --> S3[S3 React static]
    CF --> ALB[ALB]
    ALB --> ECS[ECS Fargate: Express + FastAPI]
    ECS --> RDS[(RDS PostgreSQL)]
    ECS --> QD[(Qdrant)]
    ECS --> RD[(Redis)]
    ECS --> GPU[GPU nodes: vLLM]
```

Patterns to highlight: circuit breaker on the LLM, idempotent UUID sessions
(survive refresh), stateless API pods (no sticky sessions), and an audit log
for every safety escalation.
