🇺🇸 English | [🇧🇷 Português](README.pt-BR.md)

# 🤖 Oráculo IA: RAG chatbot + WhatsApp

A Django app that builds a knowledge base from **websites, text and PDFs** and answers questions about it using **RAG** (Retrieval-Augmented Generation), through a web interface or directly on **WhatsApp**.

<img width="800" height="500" alt="demo-oraculo" src="https://github.com/user-attachments/assets/832d6687-feef-4b6f-beaf-5ea2d423633f" />


## Features

- **Training** from a URL, typed text or a PDF, processed in the background so the interface never freezes
- **Web chat** with streamed answers and the sources used for each one
- **WhatsApp:** receives messages through a webhook, groups messages sent in a row and answers based on the documents
- **Users and permissions** with two roles (manager and employee)

## Architecture

**Training** (in the background)

```mermaid
flowchart LR
    P["Web panel<br/>URL · text · PDF"] -->|post_save| Q["Django Q<br/>worker"]
    Q -->|"extraction + chunks"| EMB["Ollama<br/>nomic-embed-text"]
    EMB -->|vectors| F[("FAISS")]
```

**Question** (from the web or WhatsApp)

```mermaid
flowchart LR
    W["WhatsApp"] <-->|webhook| EV["Evolution API"]
    EV <--> D["Django"]
    CH["Web chat"] <--> D
    D -->|"MMR search"| F[("FAISS")]
    D <-->|"prompt + context"| LLM["Ollama<br/>llama3"]
```

| Django app | Responsibility |
|---|---|
| `core/` | Project settings and main URLs |
| `usuarios/` | Sign-up, login, roles (manager/employee) and team management |
| `oraculo/` | Training (signals + Django Q), RAG pipeline, web chat and WhatsApp webhook |

## How it works

**Training**
1. The user submits a website, text or PDF in the panel
2. A `post_save` signal triggers an asynchronous task in **Django Q**
3. The content is extracted (HTML cleaned with BeautifulSoup), split into 500-character chunks with a 100-character overlap and turned into embeddings (`nomic-embed-text` via **Ollama**)
4. The vectors are saved in the **FAISS** index. If the index is missing or corrupted, it is rebuilt

**Question on WhatsApp**
1. The **Evolution API** sends a webhook to Django, which validates the API key
2. The message waits in a cache buffer for a few seconds, so consecutive messages are grouped
3. The most relevant chunks are retrieved from FAISS with **MMR** (relevance with diversity)
4. The prompt with that context goes to the LLM (`llama3` via Ollama), and the answer is sent back on WhatsApp

## Technical decisions

- **Ollama instead of a paid API:** runs locally, with no per-request cost and without sending documents to third parties
- **Django Q for training:** generating embeddings for a large PDF takes time, and a web request can't wait for it
- **MMR instead of plain similarity:** keeps the retrieved chunks from being near-duplicates of each other
- **Message buffer:** on WhatsApp people split a question into several short messages, and answering each one separately produced answers with no context

## Tests

72 automated tests with Django's test runner:
- **Functional:** authentication, permissions, models, chunking, HTML cleaning, Unicode and webhook
- **Security:** privilege escalation, CSRF, XSS, SQL injection, path traversal on upload and webhook without an API key (401)

```bash
python manage.py test
```

## Stack

Python 3.13 · Django · Django Q · LangChain · FAISS · Ollama · BeautifulSoup · Evolution API · Docker · Tailwind CSS

## Running locally

**Requirements:** Python 3.13, [Ollama](https://ollama.com) and Docker.

```bash
ollama pull nomic-embed-text
ollama pull llama3

git clone https://github.com/Johnny-Duart/Oraculo_IA.git
cd Oraculo_IA/mysite
cp .env.example .env      # fill in SECRET_KEY and the Evolution API keys

poetry install            # or: pip install -r ../requirements.txt
poetry run python manage.py migrate
```

In three terminals:

```bash
poetry run python manage.py runserver 8001   # web app
poetry run python manage.py qcluster         # training worker
ngrok http 8001                              # only for the WhatsApp webhook
```

**WhatsApp (optional):** start the Evolution API with `docker compose up -d`, run `python oraculo/create_instance.py` and `python oraculo/connect.py`, scan the QR code and register the ngrok URL + `/oraculo/webhook_whatsapp/` as the webhook.

> Configured for local development (SQLite and `DEBUG=True`). Not production-ready.

## Team

- [Jonathan Duarte](https://www.linkedin.com/in/johnny-duart/): architecture, back-end, RAG pipeline, WhatsApp integration, authentication and tests
- [Ramon Nogueira](https://www.linkedin.com/in/ramon-nogueira-98a1a6404/): UI styling (HTML/Tailwind)
- [Matheus Santos](https://www.linkedin.com/in/matheus-r-santos/): fixed the Evolution API version so message sending works
