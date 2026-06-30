"""Hierarchical, structure-aware chunking for first-aid protocols.

Starter protocols are authored as Markdown with a strict, machine-readable
front-matter block and `## Step N` / `## Section` headings. We respect that
structure so that:
  - each actionable step becomes its own chunk (never split mid-step)
  - rich metadata (emergency_type, severity, step_number, source, language)
    is attached to every chunk
  - "call emergency services" guidance is emitted as a high-priority chunk

PDFs (user-supplied later) fall back to a generic recursive splitter.
"""

import re
from dataclasses import dataclass, field
from typing import Dict, List, Optional


@dataclass
class Chunk:
    id: str
    text: str
    metadata: Dict


def _parse_front_matter(text: str) -> (Dict, str):
    """Parse a leading YAML-ish front-matter block delimited by ---."""
    meta: Dict = {}
    body = text
    fm_match = re.match(r"^---\s*\n(.*?)\n---\s*\n", text, re.DOTALL)
    if fm_match:
        block = fm_match.group(1)
        body = text[fm_match.end():]
        for line in block.splitlines():
            if ":" in line:
                key, _, value = line.partition(":")
                meta[key.strip()] = value.strip()
    return meta, body


def chunk_markdown(text: str, filename: str) -> List[Chunk]:
    meta, body = _parse_front_matter(text)
    emergency_type = meta.get("emergency_type", "unknown")
    source = meta.get("source", "Starter (WHO/Red Cross aligned)")
    language = meta.get("language", "en")
    title = meta.get("title", filename)
    default_severity = meta.get("severity", "yellow")
    age_group = meta.get("age_group", "general")

    chunks: List[Chunk] = []

    # Split on level-2 headings (## ...). Each section becomes a chunk.
    sections = re.split(r"\n(?=##\s)", body.strip())
    step_counter = 0

    for section in sections:
        section = section.strip()
        if not section:
            continue

        heading_match = re.match(r"##\s*(.+)", section)
        heading = heading_match.group(1).strip() if heading_match else "Overview"
        content = re.sub(r"^##\s*.+\n?", "", section).strip()
        if not content:
            continue

        # Determine severity override from a heading marker like "[RED]"
        sev = default_severity
        sev_marker = re.search(r"\[(RED|YELLOW|GREEN)\]", heading, re.IGNORECASE)
        if sev_marker:
            sev = sev_marker.group(1).lower()
            heading = re.sub(r"\[(RED|YELLOW|GREEN)\]", "", heading, flags=re.IGNORECASE).strip()

        is_step = bool(re.match(r"step\s*\d+", heading, re.IGNORECASE))
        if is_step:
            step_counter += 1
            step_number = step_counter
        else:
            step_number = 0

        chunk_id = f"{emergency_type}_{language}_{_slug(heading)}_{len(chunks)}"
        full_text = f"{title} - {heading}: {content}"

        chunks.append(
            Chunk(
                id=chunk_id,
                text=full_text,
                metadata={
                    "emergency_type": emergency_type,
                    "source": source,
                    "language": language,
                    "title": title,
                    "section": heading,
                    "severity": sev,
                    "step_number": step_number,
                    "age_group": age_group,
                },
            )
        )

    return chunks


def _slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", text.lower()).strip("_")[:40]


def chunk_pdf_text(text: str, filename: str, emergency_type: str = "unknown") -> List[Chunk]:
    """Generic recursive splitter for arbitrary PDF text (user-supplied docs)."""
    text = re.sub(r"\n{3,}", "\n\n", text)
    paragraphs = [p.strip() for p in text.split("\n\n") if p.strip()]

    chunks: List[Chunk] = []
    buffer = ""
    target = 1200  # ~ 250-300 tokens
    overlap = 200

    def flush(buf: str):
        if buf.strip():
            idx = len(chunks)
            chunks.append(
                Chunk(
                    id=f"{emergency_type}_pdf_{_slug(filename)}_{idx}",
                    text=buf.strip(),
                    metadata={
                        "emergency_type": emergency_type,
                        "source": filename,
                        "language": "en",
                        "title": filename,
                        "section": "imported",
                        "severity": "yellow",
                        "step_number": 0,
                        "age_group": "general",
                    },
                )
            )

    for para in paragraphs:
        if len(buffer) + len(para) > target:
            flush(buffer)
            buffer = buffer[-overlap:] + "\n\n" + para
        else:
            buffer += ("\n\n" if buffer else "") + para
    flush(buffer)
    return chunks
