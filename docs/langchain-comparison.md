# LangChain: Necessary or Not?

A common interview question for any RAG project: *"Why didn't you (or why did
you) use LangChain?"* This document explains the decision and shows the same
pipeline both ways.

## TL;DR

**LangChain is not necessary for this project.** The RAG flow here is simple
enough to implement manually in ~150 lines, which gives:

- Full control over retrieval, prompting, and streaming
- No heavy dependency or breaking-change churn
- A clearer mental model (great for learning the fundamentals)

LangChain (or LlamaIndex) becomes worthwhile when you need many swappable
components, agents/tools, complex chains, or built-in integrations you'd
otherwise hand-roll.

## What RAG actually is

RAG = retrieve relevant context, then generate an answer grounded in it. The
core is four lines of pseudo-code:

```
chunks   = vector_db.search(embed(query), filter=metadata)
prompt   = system_prompt.format(context=chunks, question=query)
answer   = llm.chat(prompt)
return answer, sources(chunks)
```

Everything else (chunking, metadata filtering, re-ranking, streaming, safety) is
"just code" around this core.

## The manual implementation (this project)

See [`ai-service/app/rag/pipeline.py`](../ai-service/app/rag/pipeline.py). Core:

```python
chunks = retrieve(query, emergency_type=emergency_type, language=language)
messages = build_messages(query, chunks, emergency_type, severity, language, triage_context)
# httpx POST to Ollama /api/chat
answer = ollama_response["message"]["content"]
return {"answer": answer, "sources": list_sources(chunks)}
```

Retrieval ([`retriever.py`](../ai-service/app/rag/retriever.py)) adds the hybrid
strategy: metadata pre-filter, semantic search, keyword fallback, and step
re-ranking — all explicit and easy to reason about.

## The same thing in LangChain

```python
from langchain_community.vectorstores import Chroma
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_community.chat_models import ChatOllama
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import RunnablePassthrough
from langchain_core.output_parsers import StrOutputParser

embeddings = HuggingFaceEmbeddings(model_name="all-MiniLM-L6-v2")
store = Chroma(collection_name="first_aid_protocols",
               persist_directory="./data/chroma_index",
               embedding_function=embeddings)

retriever = store.as_retriever(
    search_kwargs={"k": 5, "filter": {"emergency_type": "choking"}}
)

prompt = ChatPromptTemplate.from_messages([
    ("system", SYSTEM_PROMPT),     # same strict safety prompt
    ("human", "{question}"),
])

llm = ChatOllama(model="llama3.1:8b", temperature=0.2)

chain = (
    {"retrieved_chunks": retriever, "question": RunnablePassthrough()}
    | prompt
    | llm
    | StrOutputParser()
)

answer = chain.invoke("My friend is choking")
```

## Trade-offs

| Aspect | Manual (this project) | LangChain |
|--------|----------------------|-----------|
| Lines of code | ~150, all visible | Fewer at the surface, lots hidden |
| Learning value | High — you see every step | Lower — abstractions hide the flow |
| Control over retrieval/rerank | Total | Possible but indirect |
| Custom streaming + SSE | Straightforward | Works, but more framework-specific |
| Dependency weight | `httpx`, `chromadb`, `sentence-transformers` | + LangChain + its many sub-packages |
| Breaking changes | Minimal | LangChain APIs change frequently |
| Swapping vector DB / LLM | A few lines | One-line integration (its strength) |
| Agents / tools / multi-step chains | DIY | First-class (its strength) |

## When I would reach for LangChain / LlamaIndex

- The app grows into **agents** that call tools (search, calculators, APIs).
- I need **many interchangeable** vector stores / LLMs / loaders quickly.
- I want **out-of-the-box** document loaders for dozens of formats.
- The team values convention and integrations over fine-grained control.

## Interview soundbite

> "I implemented RAG manually to demonstrate I understand the fundamentals —
> embedding, similarity search, metadata filtering, re-ranking, and grounded
> prompting — rather than treating it as a black box. LangChain is excellent
> when you need agents or lots of swappable integrations, but for a focused,
> safety-critical pipeline I preferred explicit, auditable code. I keep a
> LangChain version documented to show I can use both."
