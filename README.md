# TrustNews AI — Evidence Intelligence Platform

> **"Don't just trust an AI verdict. Investigate the evidence behind it."**

[![Live Website](https://img.shields.io/badge/Live%20Website-trustnews--ai--web.onrender.com-06b6d4?style=for-the-badge)](https://trustnews-ai-web.onrender.com)
[![Backend API](https://img.shields.io/badge/API%20Health-trustnews--ai.onrender.com-10b981?style=for-the-badge)](https://trustnews-ai.onrender.com/api/health)

[![FastAPI](https://img.shields.io/badge/FastAPI-0.110+-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![Python](https://img.shields.io/badge/Python-3.10+-3776AB?logo=python&logoColor=white)](https://python.org)
[![JavaScript](https://img.shields.io/badge/JavaScript-Vanilla%20ES6+-F7DF1E?logo=javascript&logoColor=black)](https://developer.mozilla.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](#license)

---

## Live Links

- **Live Web Application:** **[https://trustnews-ai-web.onrender.com](https://trustnews-ai-web.onrender.com)**
- **Live Backend API Health:** **[https://trustnews-ai.onrender.com/api/health](https://trustnews-ai.onrender.com/api/health)**
- **Quick Reviewer Guide:** See **[`LIVE_LINK.md`](LIVE_LINK.md)**

> **Note for First-Time Visitors:** The backend is hosted on Render's free tier, which sleeps after 15 minutes of inactivity. On the very first visit or analysis request, please allow **30–50 seconds** for the server to wake up (the sidebar dot will switch to `Backend: Online`).

---

## About the Project

**TrustNews AI** is an evidence-first news verification and misinformation detection platform built to investigate headlines, viral forwarded messages, social media claims, pasted articles, and public article URLs. Rather than returning an ungrounded AI opinion, TrustNews AI retrieves live web sources, classifies source authority, breaks assertions into atomic sub-claims, and separates supporting evidence from contradicting evidence.

### Key Features

- **Strict Anti-Hallucination Pipeline**: The AI is strictly instructed never to invent URLs, citations, dates, or quotes. Only real links returned by live search retrieval are cited. If evidence is insufficient or unavailable, it returns `UNVERIFIED`.
- **Automatic Live Search Failover (RAG)**: Uses **Tavily Search** as the primary evidence retriever and automatically falls back to **Brave Search** if configured and needed. When no search key is active, it transparently runs in **AI-Only Fallback** mode with an explicit warning.
- **Automatic Cross-Provider AI Failover**: Supports **Google Gemini**, **Groq** (`llama-3.3-70b-versatile`), and **OpenAI** (`gpt-4o-mini`). If the primary AI provider hits a rate limit or error, the backend automatically fails over to the next configured provider.
- **Domain Tier Classification**: Automatically classifies retrieved evidence URLs into:
  - *Official Source* (`.gov.in`, `.gov`, `.nic.in`, `who.int`, `isro.gov.in`, `rbi.org.in`, etc.)
  - *Peer-Reviewed / Academic* (`pubmed.ncbi.nlm.nih.gov`, `.edu`, `.ac.in`, `nature.com`, etc.)
  - *Reputable Independent Reporting* (`reuters.com`, `apnews.com`, `bbc.com`, `thehindu.com`, `altnews.in`, etc.)
  - *General Web Source*
- **SSRF Defense & Rate Limiting**: Safe URL scraper resolves hostnames via DNS and blocks loopback, link-local, multicast, and private RFC1918 IP ranges. Includes an in-memory sliding-window IP rate limiter (15 requests/minute).
- **Reliable Sources Directory**: Searchable, category-filterable directory of 15+ official portals (WHO, WHO India, PubMed, IMD, PIB Fact Check, National Portal of India, ECI, UNESCO, MoSPI, MHA, ISRO, RBI, CERT-In, UNEP, Reuters Fact Check).
- **Zero Frontend Key Exposure**: The browser UI never asks for or stores API keys in `localStorage`. All secrets stay strictly in backend environment variables.
- **Modern Responsive SaaS UI**: Dark Navy default + Clean Light mode toggle, 7 SPA views (Overview, News Analyzer, Evidence Explorer, Reliable Sources, Analysis History, Settings, About & Method), local browser history, and JSON/text report export.

---

## Repository Structure

```text
trustnews-ai/
├── frontend/                  # Pure static HTML/CSS/JS (Hosted on Render Static Site / GitHub Pages)
│   ├── index.html             # Single-Page Application with 7 views, mobile drawer, and toasts
│   ├── styles.css             # Modern SaaS design system (Dark/Light themes, Inter + JetBrains Mono)
│   ├── app.js                 # Modular SPA controller (StorageService, XSS sanitization, API client)
│   └── assets/
│       └── logo.svg           # Vector shield emblem
├── backend/                   # Lightweight Python FastAPI server (Hosted on Render Web Service)
│   ├── main.py                # FastAPI API, SSRF protection, rate limiter, search RAG, AI failover
│   ├── requirements.txt       # Minimal dependencies (fastapi, uvicorn, httpx, python-dotenv, pydantic)
│   └── .env.example           # Template for Gemini, Groq, OpenAI, Tavily, and Brave keys
├── .gitignore                 # Excludes .env, __pycache__, venv, logs, and editor files
├── LIVE_LINK.md               # Dedicated file containing live website & API links for reviewers
└── README.md                  # Complete project documentation, setup, and deployment guide
```

---

## Running Locally (Developer Setup)

### 1. Start the Backend Server

```bash
# 1. Navigate to the backend directory
cd backend

# 2. Create and activate a virtual environment (optional but recommended)
python -m venv venv
# On Windows:
venv\Scripts\activate
# On macOS/Linux:
source venv/bin/activate

# 3. Install dependencies
pip install -r requirements.txt

# 4. Create your local .env file from the template
cp .env.example .env
```

Open `backend/.env` and add your API keys:

```env
GEMINI_API_KEY=your_gemini_key_here
GROQ_API_KEY=your_optional_groq_key_here
TAVILY_API_KEY=your_tavily_key_here
ALLOWED_ORIGIN=*
```

Start the FastAPI server:

```bash
python -m uvicorn main:app --reload
```

The local backend is now running at `http://127.0.0.1:8000` (health check: `http://127.0.0.1:8000/api/health`).

### 2. Run the Frontend Locally

Open `frontend/index.html` directly in your browser, or serve it via Python:

```bash
cd frontend
python -m http.server 3000
```

Then visit `http://127.0.0.1:3000`.

> **Testing against your local backend:** In `frontend/app.js`, the default `backendUrl` points to the live production server (`https://trustnews-ai.onrender.com`). To test against your local Python server instead, open **Settings** in the app, set **Backend Server URL** to `http://127.0.0.1:8000`, and click **Save Settings**.

---

## Production Deployment Architecture (Render)

Both the frontend and backend are deployed on **Render** (Free Tier) directly from this GitHub repository:

### 1. Backend Web Service (`https://trustnews-ai.onrender.com`)
- **Service Type:** Web Service
- **Root Directory:** `backend`
- **Runtime:** `Python 3`
- **Build Command:** `pip install -r requirements.txt`
- **Start Command:** `uvicorn main:app --host 0.0.0.0 --port $PORT`
- **Environment Variables:** `GEMINI_API_KEY`, `GROQ_API_KEY` *(optional)*, `TAVILY_API_KEY`, `ALLOWED_ORIGIN=*`

### 2. Frontend Static Site (`https://trustnews-ai-web.onrender.com`)
- **Service Type:** Static Site
- **Root Directory:** *(blank)*
- **Build Command:** *(blank)*
- **Publish Directory:** `frontend`
- Connected to the backend via `DEFAULT_SETTINGS.backendUrl` in `frontend/app.js`.

---

## Updating & Pushing Changes to GitHub

Whenever you update any files locally, push them to GitHub with:

```bash
git add .
git commit -m "Describe your update here"
git push origin main
```

Render will automatically redeploy the updated frontend or backend on every push to `main`.

---

## API Reference

### 1. `GET /api/health`
Returns backend health and configured provider flags without exposing secret keys.

```json
{
  "ok": true,
  "service": "TrustNews AI Backend",
  "version": "1.0.0",
  "aiConfigured": true,
  "searchConfigured": true,
  "providers": { "gemini": true, "groq": false, "openai": false },
  "searchEngines": { "tavily": true, "brave": false }
}
```

### 2. `POST /api/analyze`
Investigates a text claim (8–4,000 characters) or public `http://`/`https://` article URL.

**Request Body:**
```json
{
  "text": "ISRO's Chandrayaan-3 mission successfully executed a soft landing near the lunar south pole on August 23, 2023.",
  "inputType": "text",
  "provider": "gemini",
  "verificationMode": "standard",
  "sourcePrioritization": "official_first",
  "detailLevel": "comprehensive"
}
```

**Response Body:**
Returns `verdict`, `confidence`, `claim`, `summary`, `reasoning`, `claims` (atomic sub-claims), `supportingEvidence`, `contradictingEvidence`, `limitations`, `sourceMode`, `providerUsed`, `modelUsed`, and `checkedAt`.

---

## Security Safeguards

1. **SSRF Protection**: Resolves target domains before fetching URLs and blocks loopback, link-local, multicast, and private RFC1918 IP addresses.
2. **Rate Limiting**: Limits each client IP to 15 analysis requests per 60-second sliding window.
3. **XSS Defense**: Escapes all dynamic strings before rendering into the DOM and validates all external URLs to allow only `http:` and `https:` protocols.
4. **Secret Isolation**: `.gitignore` prevents `.env` files from being committed; API keys are never sent to or stored in the browser.

---

## License

Distributed under the MIT License.
