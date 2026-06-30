#!/usr/bin/env bash
# Rebuild the vector index after adding new protocol files (.md or .pdf)
# into ai-service/data/protocols/.
set -euo pipefail
cd "$(dirname "$0")/.."
docker exec efa-ai-service python scripts/build_index.py --reset
echo "Index rebuilt. New protocols are now searchable."
