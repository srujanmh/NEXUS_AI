# 🚀 NEXUS AI - Next-Generation AI Assistant Platform

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![FastAPI](https://img.shields.io/badge/Backend-FastAPI-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![Next.js](https://img.shields.io/badge/Frontend-Next.js-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)](https://www.docker.com)
[![PostgreSQL](https://img.shields.io/badge/Database-PostgreSQL-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org)
[![Redis](https://img.shields.io/badge/Cache-Redis-DC382D?logo=redis&logoColor=white)](https://redis.io)
[![ChromaDB](https://img.shields.io/badge/VectorDB-ChromaDB-fc6d26?logo=chroma&logoColor=white)](https://www.trychroma.com)

NEXUS AI is a premium, full-stack AI Assistant application. Equipped with a modern glassmorphism UI, a robust FastAPI backend, cognitive memory systems, document-grounded RAG engines, multi-LLM support, and voice orchestration, NEXUS AI provides a state-of-the-art interface for interactive AI agent conversations.

---

## ✨ Key Features

*   **🤖 Multi-LLM Orchestration**: Native integration with Google Gemini 2.5 Flash, Anthropic Claude, OpenAI GPT, and local Ollama models.
*   **⚡ Real-Time Streaming**: Live streaming chat responses using Server-Sent Events (SSE) for zero-latency interactions.
*   **🧠 Long-Term Semantic Memory**: Periodically extracts entity relationships and user insights from chats and stores them in ChromaDB. Automatically retrieves relevant memories during chat.
*   **📄 Document Chat (RAG)**: Upload PDFs and chat with them using vector embeddings and database retrieval with sources and citations.
*   **🎨 Rich Media & Image Generation**: Generate stunning artwork and interface designs directly inside the chat using the `/image <prompt>` command.
*   **🎙️ Voice Interaction (TTS & STT)**: Speak directly to the AI and have it reply with native-sounding text-to-speech using the Web Speech API.
*   **📊 Monitoring & DevOps**: Ready-to-go Docker Compose configurations, Kubernetes manifests, and Prometheus/Grafana monitoring dashboard configurations.

---

## 🛠️ Architecture Overview

NEXUS AI is split into three main parts:
1.  **Next.js Frontend**: Responsive, modern user interface utilizing glassmorphism themes, interactive chat elements, real-time audio components, and automated scrolling.
2.  **FastAPI Backend**: High-performance async Python server driving the chat stream engine, memory extractor, LangGraph agent orchestrator, and authentication pipelines.
3.  **Data & Cache Tier**:
    *   **PostgreSQL**: Handles relational data (Users, Chats, and Messages).
    *   **Redis**: High-speed cache for chat titles, rate-limiting, and short-term sessions.
    *   **ChromaDB**: High-speed vector index for long-term semantic memory and document RAG.

---

## ⚡ Quick Start (Windows)

The simplest way to run NEXUS AI on Windows is using the provided **`run.bat`** control panel.

### 📋 Prerequisites
*   [Docker Desktop](https://www.docker.com/products/docker-desktop) installed and running.
*   A Gemini API Key (get one from [Google AI Studio](https://aistudio.google.com/)).

### 🚀 Launching the App
1.  Double-click on **`run.bat`** (or execute it in PowerShell/CMD: `.\run.bat`).
2.  Select **Option 2** (Start in Background) or **Option 1** (Start in Foreground to see logs).
3.  If this is your first startup, the script will automatically create a `.env` file and open it in Notepad. Enter your `GEMINI_API_KEY`, save the file, and press any key to continue.
4.  Wait for the containers to compile and boot.
5.  Access the applications:
    *   **Frontend Client**: [http://localhost:3000](http://localhost:3000)
    *   **Backend Swagger API Docs**: [http://localhost:8000/docs](http://localhost:8000/docs)

---

## 📁 Repository Structure

```
nexus-ai/
├── backend/                # FastAPI Application & APIs
│   ├── app/                # Core logic, services, routers, models
│   ├── Dockerfile          # Production backend image configuration
│   └── requirements.txt    # Python dependency manifest
├── frontend/               # Next.js Frontend Application
│   ├── src/                # React components, pages, hooks, state
│   ├── Dockerfile          # Frontend image configuration
│   └── package.json        # Node dependency manifest
├── k8s/                    # Kubernetes Deployments, Services, and Ingress
├── monitoring/             # Prometheus configuration files
├── .env.example            # Environment variables template
├── .gitignore              # Repository file exclusion rules
├── docker-compose.yml      # Multi-container orchestration config
└── run.bat                 # Windows startup console utility
```

---

## 🔑 Default Credentials (Testing)
If you want to test the auth flow directly without signing up:
*   **Email**: `testuser_935296@example.com`
*   **Password**: `Password123!`

---

## 🔧 Environment Configuration

Customize settings in your `.env` file:
```env
# Required for Gemini LLM and image generation
GEMINI_API_KEY=your_gemini_api_key_here

# Optional LLM Provider Keys
OPENAI_API_KEY=your_openai_api_key_here
ANTHROPIC_API_KEY=your_anthropic_api_key_here

# Ollama Connection (Local LLMs)
OLLAMA_BASE_URL=http://host.docker.internal:11434
```

---

## 🤝 Contributing
Contributions are welcome! Please open an issue or submit a pull request. Ensure that you do not commit any files containing active API keys (e.g. `.env` files).

---

*Made with ❤️ for NEXUS AI.*
