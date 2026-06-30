#!/usr/bin/env bash
# ============================================================================
# One-time setup for the Emergency First-Aid Assistant (local-first, $0).
# Brings up infrastructure, pulls the LLM model, builds the vector index,
# then starts the full stack.
# ============================================================================
set -euo pipefail

cd "$(dirname "$0")/.."

echo "==> [1/5] Creating .env from template (if missing)"
if [ ! -f .env ]; then
  cp .env.example .env
  echo "    Created .env (defaults are fine for local use)"
else
  echo "    .env already exists, leaving it untouched"
fi

echo "==> [2/5] Starting infrastructure (postgres, ollama, ai-service)"
docker compose up -d postgres ollama ai-service

echo "==> [3/5] Pulling Ollama model (this can take a while on first run)"
# llama3.1:8b ~ 4.7GB. Change OLLAMA_MODEL in .env for a smaller model if needed.
MODEL="${OLLAMA_MODEL:-llama3.1:8b}"
docker exec efa-ollama ollama pull "$MODEL" || {
  echo "    Could not pull $MODEL automatically; you can run:"
  echo "    docker exec efa-ollama ollama pull $MODEL"
}

echo "==> [4/5] Building the ChromaDB vector index from protocols"
docker exec efa-ai-service python scripts/build_index.py

echo "==> [5/5] Starting the full stack (api + frontend)"
docker compose up -d api frontend

echo ""
echo "============================================================"
echo " Emergency First-Aid Assistant is starting up."
echo "   Frontend : http://localhost:5173"
echo "   API      : http://localhost:3001/api/v1/health"
echo "   AI svc   : http://localhost:8000/health"
echo "============================================================"
echo "Tip: run 'docker compose logs -f' to watch the services."
