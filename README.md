# 🤖 Oráculo IA: chatbot com RAG + WhatsApp

Sistema em Django que monta uma base de conhecimento a partir de **sites, textos e PDFs** e responde perguntas sobre ela usando **RAG** (Retrieval-Augmented Generation), pela interface web ou direto pelo **WhatsApp**.

<img width="800" height="500" alt="demo-oraculo" src="https://github.com/user-attachments/assets/832d6687-feef-4b6f-beaf-5ea2d423633f" />


## O que ele faz

- **Treinamento** a partir de URL, texto digitado ou PDF, processado em segundo plano para não travar a interface
- **Chat web** com resposta em streaming e indicação das fontes usadas
- **WhatsApp:** recebe a mensagem por webhook, agrupa mensagens enviadas em sequência e responde com base nos documentos
- **Usuários e permissões** com dois papéis (gerente e funcionário)

## Arquitetura

```mermaid
flowchart TB
    subgraph T["Treinamento (em segundo plano)"]
        direction LR
        P["Painel web<br/>URL · texto · PDF"] -->|post_save| Q["Django Q<br/>worker"]
        Q -->|"extração + chunks"| EMB["Ollama<br/>nomic-embed-text"]
        EMB -->|vetores| F[("FAISS")]
    end

    subgraph C["Pergunta"]
        direction LR
        W["WhatsApp"] --> EV["Evolution API"]
        EV -->|webhook| D["Django"]
        CH["Chat web"] --> D
        D -->|"busca MMR"| F
        D -->|"prompt + contexto"| LLM["Ollama<br/>llama3"]
        LLM -->|resposta| D
        D -->|resposta| EV
    end
```

| App Django | Responsabilidade |
|---|---|
| `core/` | Configurações do projeto e URLs principais |
| `usuarios/` | Cadastro, login, papéis (gerente/funcionário) e gestão de colaboradores |
| `oraculo/` | Treinamento (signals + Django Q), pipeline de RAG, chat web e webhook do WhatsApp |

## Como funciona

**Treinamento**
1. O usuário envia um site, texto ou PDF pelo painel
2. Um `post_save` dispara uma tarefa assíncrona no **Django Q**
3. O conteúdo é extraído (HTML limpo com BeautifulSoup), dividido em chunks de 500 caracteres com 100 de overlap e transformado em embeddings (`nomic-embed-text` via **Ollama**)
4. Os vetores são salvos no índice **FAISS**. Se o índice estiver ausente ou corrompido, ele é recriado

**Pergunta pelo WhatsApp**
1. A **Evolution API** envia um webhook para o Django, que valida a API key
2. A mensagem fica num buffer em cache por alguns segundos, para juntar mensagens seguidas
3. Os trechos mais relevantes são buscados no FAISS com **MMR** (relevância com diversidade)
4. O prompt com esse contexto vai para o LLM (`llama3` via Ollama), e a resposta volta pelo WhatsApp

## Decisões técnicas

- **Ollama em vez de API paga:** roda localmente, sem custo por requisição e sem enviar documentos para terceiros
- **Django Q para o treinamento:** gerar embeddings de um PDF grande leva tempo, e a requisição web não pode esperar
- **MMR em vez de similaridade pura:** evita que os trechos recuperados sejam quase iguais entre si
- **Buffer de mensagens:** no WhatsApp as pessoas mandam a pergunta em várias mensagens curtas, e responder cada uma separada gerava respostas sem contexto

## Testes

72 testes automatizados com o test runner do Django:
- **Funcionais:** autenticação, permissões, modelos, chunking, limpeza de HTML, Unicode e webhook
- **Segurança:** escalada de privilégio, CSRF, XSS, SQL injection, path traversal no upload e webhook sem API key (401)

```bash
python manage.py test
```

## Stack

Python 3.13 · Django · Django Q · LangChain · FAISS · Ollama · BeautifulSoup · Evolution API · Docker · Tailwind CSS

## Como rodar

**Pré-requisitos:** Python 3.13, [Ollama](https://ollama.com) e Docker.

```bash
ollama pull nomic-embed-text
ollama pull llama3

git clone https://github.com/Johnny-Duart/Oraculo_IA.git
cd Oraculo_IA/mysite
cp .env.example .env      # preencha SECRET_KEY e as chaves da Evolution API

poetry install            # ou: pip install -r ../requirements.txt
poetry run python manage.py migrate
```

Em três terminais:

```bash
poetry run python manage.py runserver 8001   # aplicação web
poetry run python manage.py qcluster         # worker do treinamento
ngrok http 8001                              # só para o webhook do WhatsApp
```

**WhatsApp (opcional):** suba a Evolution API com `docker compose up -d`, rode `python oraculo/create_instance.py` e `python oraculo/connect.py`, escaneie o QR code e cadastre a URL do ngrok + `/oraculo/webhook_whatsapp/` como webhook.

> Projeto configurado para desenvolvimento local (SQLite e `DEBUG=True`). Não está pronto para produção.

## Equipe

- [Jonathan Duarte](https://www.linkedin.com/in/johnny-duart/): arquitetura, back-end, pipeline de RAG, integração com o WhatsApp, autenticação e testes 
- [Ramon Nogueira](https://www.linkedin.com/in/ramon-nogueira-98a1a6404/): estilização das telas (HTML/Tailwind) 
- [Matheus Santos](https://www.linkedin.com/in/matheus-r-santos/): ajuste da versão da Evolution API para o envio de mensagens funcionar
