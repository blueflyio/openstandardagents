# OSSA LangChain Extension

Native integration with the LangChain framework for building LLM applications with chains, agents, memory, and RAG capabilities.

## Schema

`langchain.schema.json` — validates the `langchain` block in an OSSA manifest.

## Key fields

| Field | Description |
|---|---|
| `enabled` | Enable/disable LangChain integration |
| `chain_type` | Chain variant: `llm`, `retrieval`, `agent`, `sequential`, `custom` |
| `memory` | Conversation memory config (type, token limit, storage key) |
| `retrieval` | RAG config: vector store, search type, result count |
| `callbacks` | Observability handlers (LangSmith, W&B, MLflow, etc.) |
| `tools` | Tool definitions exposed to LangChain agent executor |
| `verbose` | Enable verbose chain logging |
| `return_intermediate_steps` | Expose agent's reasoning steps in output |
| `tags` | Labels for tracing and observability |

## Chain types

| Type | Use case |
|---|---|
| `llm` | Simple prompt → LLM → output |
| `retrieval` | RAG: retrieve docs, stuff into prompt |
| `agent` | Autonomous tool-using agent |
| `sequential` | Multi-step chains in sequence |
| `custom` | User-defined chain |

## Memory types

| Type | Description |
|---|---|
| `buffer` | Store full conversation history |
| `summary` | Summarize history beyond token limit |
| `conversation` | Standard conversation buffer |
| `vector` | Semantic search over conversation history |

## Vector stores (for memory and retrieval)

`qdrant`, `pinecone`, `chroma`, `weaviate`, `faiss`

## Example

```yaml
langchain:
  chain_type: retrieval
  memory:
    type: buffer
    max_token_limit: 4000
    memory_key: chat_history
  retrieval:
    vectorstore:
      type: qdrant
      collection_name: platform-docs
      embedding_model: text-embedding-3-small
    search_type: mmr
    search_kwargs:
      k: 6
      lambda_mult: 0.5
  callbacks:
    - type: langsmith
      config:
        project_name: my-agent
  verbose: false
  return_intermediate_steps: true
  tags:
    - production
    - rag
```

## References

- [LangChain documentation](https://python.langchain.com/docs)
- [LangSmith observability](https://smith.langchain.com)
- [OSSA agent.schema.json](../../agent.schema.json)
