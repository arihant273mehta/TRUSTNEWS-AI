"""
TrustNews AI — Evidence Intelligence Platform
Backend API Server (FastAPI)

Features:
- IP sliding-window rate limiting (15 requests/minute)
- Safe URL scraping with SSRF prevention (RFC1918 / loopback protection)
- Live Web Search RAG integration via Tavily and Brave Search APIs
- Domain tier classification (Official, Academic, Reputable News, General)
- Multi-provider AI cross-examination (Gemini, Groq, OpenAI) with strict anti-hallucination rules
- Transparent AI-only fallback when search retrieval is disabled
"""

import os
import re
import time
import socket
import ipaddress
import html
import logging
from urllib.parse import urlparse
from typing import List, Dict, Optional, Literal, Any

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

# Load environment variables from .env file
load_dotenv()

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("trustnews-backend")

app = FastAPI(
    title="TrustNews AI — Evidence Intelligence Platform",
    version="1.0.0",
    description="Evidence-first misinformation detection and claim verification API"
)

# CORS Configuration
ALLOWED_ORIGIN = os.getenv("ALLOWED_ORIGIN", "*")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[ALLOWED_ORIGIN] if ALLOWED_ORIGIN != "*" else ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ------------------------------------------------------------------------------
# Rate Limiting (In-Memory Sliding Window: 15 req / min per IP)
# ------------------------------------------------------------------------------
RATE_LIMIT_WINDOW = 60.0  # seconds
RATE_LIMIT_MAX_REQUESTS = 15
_rate_limit_records: Dict[str, List[float]] = {}

def check_rate_limit(client_ip: str) -> None:
    now = time.time()
    timestamps = _rate_limit_records.get(client_ip, [])
    # Keep only timestamps within the sliding window
    timestamps = [t for t in timestamps if now - t < RATE_LIMIT_WINDOW]
    if len(timestamps) >= RATE_LIMIT_MAX_REQUESTS:
        _rate_limit_records[client_ip] = timestamps
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Rate limit exceeded: maximum {RATE_LIMIT_MAX_REQUESTS} requests per minute. Please try again shortly."
        )
    timestamps.append(now)
    _rate_limit_records[client_ip] = timestamps

# ------------------------------------------------------------------------------
# SSRF Protection & Safe Web Scraping
# ------------------------------------------------------------------------------
PRIVATE_IP_RANGES = [
    ipaddress.ip_network("0.0.0.0/8"),
    ipaddress.ip_network("10.0.0.0/8"),
    ipaddress.ip_network("100.64.0.0/10"),
    ipaddress.ip_network("127.0.0.0/8"),
    ipaddress.ip_network("169.254.0.0/16"),
    ipaddress.ip_network("172.16.0.0/12"),
    ipaddress.ip_network("192.0.0.0/24"),
    ipaddress.ip_network("192.0.2.0/24"),
    ipaddress.ip_network("192.88.99.0/24"),
    ipaddress.ip_network("192.168.0.0/16"),
    ipaddress.ip_network("198.18.0.0/15"),
    ipaddress.ip_network("198.51.100.0/24"),
    ipaddress.ip_network("203.0.113.0/24"),
    ipaddress.ip_network("224.0.0.0/4"),
    ipaddress.ip_network("240.0.0.0/4"),
    ipaddress.ip_network("255.255.255.255/32"),
    # IPv6
    ipaddress.ip_network("::/128"),
    ipaddress.ip_network("::1/128"),
    ipaddress.ip_network("fc00::/7"),
    ipaddress.ip_network("fe80::/10"),
]

def is_ip_private_or_restricted(ip_str: str) -> bool:
    try:
        ip = ipaddress.ip_address(ip_str)
        if ip.is_loopback or ip.is_private or ip.is_reserved or ip.is_link_local or ip.is_multicast or ip.is_unspecified:
            return True
        for net in PRIVATE_IP_RANGES:
            if ip in net:
                return True
        return False
    except ValueError:
        return True

async def safe_fetch_url(target_url: str) -> Dict[str, str]:
    import httpx

    parsed = urlparse(target_url)
    if parsed.scheme not in ("http", "https"):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Invalid URL scheme. Only http:// and https:// are supported."
        )
    
    hostname = parsed.hostname
    if not hostname:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Invalid URL: Missing hostname."
        )

    # Disallow literal localhost strings
    if hostname.lower() in ("localhost", "0.0.0.0", "127.0.0.1", "::1"):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Access to localhost / local addresses is strictly forbidden (SSRF Protection)."
        )

    # DNS Resolution check
    try:
        addr_info = socket.getaddrinfo(hostname, None)
        ips = {info[4][0] for info in addr_info}
        for ip in ips:
            if is_ip_private_or_restricted(ip):
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"Target URL resolves to private or restricted network address ({ip}). Request blocked for security."
                )
    except socket.gaierror:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Could not resolve domain name: '{hostname}'. Please check URL spelling or paste the text directly."
        )

    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 TrustNewsBot/1.0"
    }

    try:
        async with httpx.AsyncClient(timeout=10.0, follow_redirects=False) as client:
            resp = await client.get(target_url, headers=headers)
            
            # Handle redirect manually to enforce SSRF check on target location
            if resp.status_code in (301, 302, 303, 307, 308):
                redirect_target = resp.headers.get("location")
                if redirect_target:
                    # Recursive safe fetch for 1 hop
                    return await safe_fetch_url(redirect_target)

            if resp.status_code >= 400:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"The remote server returned HTTP error {resp.status_code}. The page may be paywalled or private. Please paste article text directly."
                )
            
            raw_html = resp.text
    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Failed to connect to article URL: {str(exc)}. Please paste article text directly."
        )

    # Extract title
    title_match = re.search(r"<title[^>]*>(.*?)</title>", raw_html, re.IGNORECASE | re.DOTALL)
    page_title = html.unescape(title_match.group(1).strip()) if title_match else "Extracted Article URL"

    # Remove script, style, SVG, nav, footer tags
    clean_html = re.sub(r"<(script|style|svg|nav|footer|header|aside)[^>]*>.*?</\1>", " ", raw_html, flags=re.IGNORECASE | re.DOTALL)
    # Strip remaining HTML tags
    clean_text = re.sub(r"<[^>]+>", " ", clean_html)
    # Unescape HTML entities & clean whitespace
    clean_text = html.unescape(clean_text)
    clean_text = re.sub(r"\s+", " ", clean_text).strip()

    if len(clean_text) < 50:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="The web page content could not be read (possibly blocked by paywall, CAPTCHA, or JavaScript rendering). Please copy and paste the article text directly."
        )

    # Truncate to maximum 3500 chars to fit context nicely
    extracted_snippet = clean_text[:3500]
    return {
        "title": page_title,
        "content": f"Title: {page_title}\n\nArticle Body Content:\n{extracted_snippet}",
        "url": target_url
    }

# ------------------------------------------------------------------------------
# Source Tier Classification
# ------------------------------------------------------------------------------
OFFICIAL_DOMAINS = [
    ".gov.in", ".gov", ".nic.in", "who.int", "unesco.org", "un.org",
    "isro.gov.in", "rbi.org.in", "eci.gov.in", "mha.gov.in", "mospi.gov.in",
    "mausam.imd.gov.in", "cert-in.org.in", "unep.org", "pib.gov.in",
    "india.gov.in", "nih.gov", "cdc.gov", "nasa.gov", "europa.eu"
]

ACADEMIC_DOMAINS = [
    "pubmed.ncbi.nlm.nih.gov", ".edu", ".ac.in", "sciencedirect.com",
    "nature.com", "thelancet.com", "nejm.org", "arxiv.org", "jstor.org",
    "frontiersin.org", "springer.com", "wiley.com", "oxfordacademic.com"
]

REPUTABLE_REPORTING_DOMAINS = [
    "reuters.com", "apnews.com", "bbc.com", "bbc.co.uk", "thehindu.com",
    "altnews.in", "boomlive.in", "factcheck.org", "snopes.com", "politifact.com",
    "afp.com", "pti.in", "ani.in", "bloomberg.com", "aljazeera.com",
    "thewire.in", "theprint.in", "indianexpress.com", "ndtv.com",
    "hindustantimes.com", "economictimes.indiatimes.com"
]

def classify_domain_tier(url: str) -> str:
    try:
        domain = urlparse(url).netloc.lower()
        if any(domain.endswith(d) or d in domain for d in ACADEMIC_DOMAINS):
            return "Peer-Reviewed / Academic"
        if any(domain.endswith(d) or d in domain for d in OFFICIAL_DOMAINS):
            return "Official Source"
        if any(domain.endswith(d) or d in domain for d in REPUTABLE_REPORTING_DOMAINS):
            return "Reputable Independent Reporting"
        return "General Web Source"
    except Exception:
        return "General Web Source"

def extract_publisher_name(url: str) -> str:
    try:
        domain = urlparse(url).netloc.lower()
        if domain.startswith("www."):
            domain = domain[4:]
        # Mapping well-known domains to friendly names
        mapping = {
            "pib.gov.in": "PIB Fact Check",
            "who.int": "World Health Organization (WHO)",
            "isro.gov.in": "ISRO",
            "mausam.imd.gov.in": "India Meteorological Department (IMD)",
            "eci.gov.in": "Election Commission of India",
            "rbi.org.in": "Reserve Bank of India",
            "pubmed.ncbi.nlm.nih.gov": "PubMed / National Institutes of Health",
            "reuters.com": "Reuters",
            "apnews.com": "Associated Press",
            "bbc.com": "BBC News",
            "thehindu.com": "The Hindu",
            "altnews.in": "Alt News",
            "boomlive.in": "BOOM Live",
            "factcheck.org": "FactCheck.org",
            "snopes.com": "Snopes",
        }
        for d, name in mapping.items():
            if d in domain:
                return name
        return domain.capitalize()
    except Exception:
        return "Web Publisher"

# ------------------------------------------------------------------------------
# Live Web Search Retrieval (Tavily & Brave)
# ------------------------------------------------------------------------------
async def search_live_evidence(query: str, max_results: int = 6) -> List[Dict[str, Any]]:
    import httpx

    tavily_key = os.getenv("TAVILY_API_KEY", "").strip()
    brave_key = os.getenv("BRAVE_SEARCH_API_KEY", "").strip()

    evidence_items = []

    # 1. Try Tavily Search API
    if tavily_key:
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                payload = {
                    "api_key": tavily_key,
                    "query": query,
                    "search_depth": "advanced",
                    "include_answer": False,
                    "include_raw_content": False,
                    "max_results": max_results
                }
                resp = await client.post("https://api.tavily.com/search", json=payload)
                if resp.status_code == 200:
                    data = resp.json()
                    results = data.get("results", [])
                    for item in results:
                        u = item.get("url", "")
                        evidence_items.append({
                            "title": item.get("title", "Search Result"),
                            "url": u,
                            "publisher": extract_publisher_name(u),
                            "tier": classify_domain_tier(u),
                            "publishedDate": item.get("published_date") or "Recently Indexed",
                            "excerpt": item.get("content", "").strip(),
                            "score": item.get("score", 0.0)
                        })
                    if evidence_items:
                        return evidence_items
                else:
                    logger.warning(f"Tavily returned HTTP {resp.status_code} (quota or rate limit). Automatically switching to Brave Search...")
        except Exception as e:
            logger.warning(f"Tavily search error: {e}. Automatically switching to Brave Search...")

    # 2. Fallback to Brave Search API
    if brave_key and not evidence_items:
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                headers = {
                    "Accept": "application/json",
                    "X-Subscription-Token": brave_key
                }
                params = {"q": query, "count": max_results}
                resp = await client.get("https://api.search.brave.com/res/v1/web/search", headers=headers, params=params)
                if resp.status_code == 200:
                    data = resp.json()
                    results = data.get("web", {}).get("results", [])
                    for item in results:
                        u = item.get("url", "")
                        evidence_items.append({
                            "title": item.get("title", "Search Result"),
                            "url": u,
                            "publisher": extract_publisher_name(u),
                            "tier": classify_domain_tier(u),
                            "publishedDate": item.get("page_age") or "Recently Indexed",
                            "excerpt": item.get("description", "").strip(),
                            "score": 0.0
                        })
                    if evidence_items:
                        return evidence_items
        except Exception as e:
            logger.warning(f"Brave search error: {e}")

    return evidence_items

# ------------------------------------------------------------------------------
# AI Provider Callers with Anti-Hallucination JSON Prompting
# ------------------------------------------------------------------------------
SYSTEM_PROMPT = """You are TrustNews AI, an uncompromising evidence intelligence engine and fact-verification cross-examiner.
Your core philosophy: "Don't just trust an AI verdict. Investigate the evidence behind it."

STRICT ANTI-HALLUCINATION RULES:
1. NEVER invent, fabricate, or assume citations, URLs, article titles, publication dates, or direct quotes.
2. If real-time retrieved search evidence is provided in the prompt, you may ONLY cite the exact URLs and publishers listed in that provided evidence list.
3. If no search evidence is provided, or if the provided evidence is inconclusive, ambiguous, or insufficient to prove or disprove the claim beyond reasonable doubt, return verdict "UNVERIFIED" with a clear qualitative explanation.
4. Qualitative confidence only: Describe the grounding quality (e.g. "High confidence: Corroborated by official government notifications and primary meteorology advisories."). NEVER provide a fake calibrated percentage (e.g., do NOT say "94.2% confident").
5. Break down complex assertions into atomic sub-claims.
6. Clearly delineate Supporting Evidence from Contradicting Evidence.

You must respond ONLY with a valid JSON object matching the following structure:
{
  "verdict": "VERIFIED" | "FALSE" | "MISLEADING" | "PARTIALLY TRUE" | "UNVERIFIED",
  "confidence": "Qualitative explanation of confidence and evidential grounding",
  "claim": "Normalized, concise claim statement",
  "summary": "2-3 sentence executive briefing on the findings",
  "reasoning": "Detailed evidential analysis cross-examining the facts",
  "claims": [
    {
      "claim": "Atomic sub-claim 1",
      "status": "VERIFIED" | "FALSE" | "MISLEADING" | "UNVERIFIED",
      "explanation": "Why this specific sub-claim has this status"
    }
  ],
  "supportingEvidence": [
    {
      "title": "Title from provided search evidence",
      "publisher": "Publisher name",
      "url": "Exact URL from provided evidence",
      "tier": "Official Source" | "Peer-Reviewed / Academic" | "Reputable Independent Reporting" | "General Web Source",
      "publishedDate": "Date string or Recently Indexed",
      "retrievedDate": "Today's Date",
      "excerpt": "Specific relevant sentence from evidence",
      "relevance": "Why this confirms the claim"
    }
  ],
  "contradictingEvidence": [
    {
      "title": "Title from provided search evidence",
      "publisher": "Publisher name",
      "url": "Exact URL from provided evidence",
      "tier": "Official Source" | "Peer-Reviewed / Academic" | "Reputable Independent Reporting" | "General Web Source",
      "publishedDate": "Date string or Recently Indexed",
      "retrievedDate": "Today's Date",
      "excerpt": "Specific relevant sentence from evidence",
      "relevance": "Why this refutes or contradicts the claim"
    }
  ],
  "limitations": [
    "Context limitation 1",
    "Context limitation 2"
  ]
}
"""

async def call_gemini(prompt: str, model_name: str = "gemini-flash-lite-latest") -> Dict[str, Any]:
    import httpx
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise ValueError("GEMINI_API_KEY is not configured in backend environment.")

    # Build candidate model list with resilient fallbacks
    clean_model = model_name.strip() if model_name else "gemini-flash-lite-latest"
    if clean_model in ("gemini-2.5-flash", "gemini-1.5-flash", "gemini-pro"):
        clean_model = "gemini-flash-lite-latest"

    candidate_models = [clean_model]
    for fallback in ["gemini-flash-lite-latest", "gemini-3.8-flash"]:
        if fallback not in candidate_models:
            candidate_models.append(fallback)

    payload = {
        "contents": [
            {
                "parts": [
                    {"text": f"{SYSTEM_PROMPT}\n\nTask:\n{prompt}"}
                ]
            }
        ],
        "generationConfig": {
            "temperature": 0.1,
            "responseMimeType": "application/json"
        }
    }

    last_error = ""
    async with httpx.AsyncClient(timeout=45.0) as client:
        for model in candidate_models:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
            try:
                resp = await client.post(url, json=payload)
                if resp.status_code == 200:
                    data = resp.json()
                    raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
                    cleaned = re.sub(r"^```json\s*", "", raw_text.strip())
                    cleaned = re.sub(r"```$", "", cleaned.strip())
                    import json
                    return json.loads(cleaned)
                else:
                    last_error = f"{resp.status_code}: {resp.text[:250]}"
                    logger.warning(f"Gemini model {model} returned {resp.status_code}, trying fallback if available...")
            except Exception as exc:
                last_error = str(exc)
                logger.warning(f"Gemini model {model} exception: {exc}, trying fallback...")

    raise HTTPException(
        status_code=status.HTTP_502_BAD_GATEWAY,
        detail=f"Gemini API generation failed across candidate models: {last_error}"
    )

async def call_groq(prompt: str, model_name: str = "llama-3.3-70b-versatile") -> Dict[str, Any]:
    import httpx
    api_key = os.getenv("GROQ_API_KEY", "").strip()
    if not api_key:
        raise ValueError("GROQ_API_KEY is not configured in backend environment.")

    clean_model = model_name if model_name else "llama-3.3-70b-versatile"
    url = "https://api.groq.com/openai/v1/chat/completions"

    payload = {
        "model": clean_model,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": prompt}
        ],
        "response_format": {"type": "json_object"},
        "temperature": 0.1
    }

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json"
    }

    async with httpx.AsyncClient(timeout=35.0) as client:
        resp = await client.post(url, json=payload, headers=headers)
        if resp.status_code != 200:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Groq AI provider returned error {resp.status_code}: {resp.text[:300]}"
            )
        data = resp.json()
        try:
            import json
            raw_content = data["choices"][0]["message"]["content"]
            return json.loads(raw_content)
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Groq response could not be parsed as structured JSON."
            )

async def call_openai(prompt: str, model_name: str = "gpt-4o-mini") -> Dict[str, Any]:
    import httpx
    api_key = os.getenv("OPENAI_API_KEY", "").strip()
    if not api_key:
        raise ValueError("OPENAI_API_KEY is not configured in backend environment.")

    clean_model = model_name if model_name else "gpt-4o-mini"
    url = "https://api.openai.com/v1/chat/completions"

    payload = {
        "model": clean_model,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": prompt}
        ],
        "response_format": {"type": "json_object"},
        "temperature": 0.1
    }

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json"
    }

    async with httpx.AsyncClient(timeout=35.0) as client:
        resp = await client.post(url, json=payload, headers=headers)
        if resp.status_code != 200:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"OpenAI provider returned error {resp.status_code}: {resp.text[:300]}"
            )
        data = resp.json()
        try:
            import json
            raw_content = data["choices"][0]["message"]["content"]
            return json.loads(raw_content)
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="OpenAI response could not be parsed as structured JSON."
            )

# ------------------------------------------------------------------------------
# Request & Response Models
# ------------------------------------------------------------------------------
class AnalyzeRequest(BaseModel):
    text: str = Field(..., min_length=8, max_length=4000, description="Headline, claim, article text, or article URL")
    inputType: Literal["text", "url"] = Field("text", description="Type of input: text or url")
    provider: Optional[str] = Field("gemini", description="AI Provider: gemini, groq, or openai")
    model: Optional[str] = Field(None, description="Specific model ID override")
    verificationMode: Optional[str] = Field("standard", description="standard or deep")
    sourcePrioritization: Optional[str] = Field("official_first", description="official_first or balanced")
    detailLevel: Optional[str] = Field("comprehensive", description="comprehensive or concise")

# ------------------------------------------------------------------------------
# Endpoints
# ------------------------------------------------------------------------------
@app.get("/api/health")
async def health_check():
    """Returns the operational status of the backend without exposing secret values."""
    # Reload .env dynamically so user edits are instantly reflected without restarting
    load_dotenv(override=True)

    gemini_ready = bool(os.getenv("GEMINI_API_KEY", "").strip())
    groq_ready = bool(os.getenv("GROQ_API_KEY", "").strip())
    openai_ready = bool(os.getenv("OPENAI_API_KEY", "").strip())
    tavily_ready = bool(os.getenv("TAVILY_API_KEY", "").strip())
    brave_ready = bool(os.getenv("BRAVE_SEARCH_API_KEY", "").strip())

    ai_configured = gemini_ready or groq_ready or openai_ready
    search_configured = tavily_ready or brave_ready

    return {
        "ok": True,
        "service": "TrustNews AI Backend",
        "version": "1.0.0",
        "aiConfigured": ai_configured,
        "searchConfigured": search_configured,
        "providers": {
            "gemini": gemini_ready,
            "groq": groq_ready,
            "openai": openai_ready,
        },
        "searchEngines": {
            "tavily": tavily_ready,
            "brave": brave_ready,
        }
    }

@app.post("/api/analyze")
async def analyze_claim(req: AnalyzeRequest, request: Request):
    """
    Analyzes and verifies a news claim or article URL with live search RAG
    and strict anti-hallucination cross-examination.
    """
    load_dotenv(override=True)

    # 1. Rate Limiting Check
    client_ip = request.client.host if request.client else "unknown"
    check_rate_limit(client_ip)

    # 2. Extract content if inputType is URL
    input_text = req.text.strip()
    resolved_source_url = None
    if req.inputType == "url":
        fetched = await safe_fetch_url(input_text)
        resolved_source_url = fetched["url"]
        target_to_verify = fetched["content"]
        user_query_for_search = fetched["title"]
    else:
        target_to_verify = input_text
        # Use first 200 chars or first line as primary search query
        user_query_for_search = input_text.split("\n")[0][:200].strip()

    # 3. Live Search Retrieval (RAG Step)
    max_search_results = 8 if req.verificationMode == "deep" else 5
    search_evidence = await search_live_evidence(user_query_for_search, max_results=max_search_results)

    is_search_active = len(search_evidence) > 0
    source_mode = (
        "Live Web Search + AI Cross-Examination"
        if is_search_active
        else "AI-Only Fallback (No live search configured or no matches returned)"
    )

    # 4. Construct Cross-Examination Prompt
    evidence_block = ""
    if is_search_active:
        evidence_block = "REAL-TIME RETRIEVED WEB EVIDENCE (Use ONLY these URLs and publishers for citations):\n"
        for i, ev in enumerate(search_evidence, 1):
            evidence_block += (
                f"[{i}] Title: {ev['title']}\n"
                f"    Publisher: {ev['publisher']} (Tier: {ev['tier']})\n"
                f"    URL: {ev['url']}\n"
                f"    Published: {ev['publishedDate']}\n"
                f"    Snippet: {ev['excerpt']}\n\n"
            )
    else:
        evidence_block = (
            "NOTICE: Live web search retrieval did not return external articles. "
            "You are in AI-Only Fallback mode. "
            "Strict anti-hallucination rule applies: Do NOT fabricate any URLs, publication dates, or article titles. "
            "Leave 'supportingEvidence' and 'contradictingEvidence' as empty arrays []. "
            "If the claim involves current events, official announcements, or unverifiable claims without live citations, "
            "you MUST output verdict 'UNVERIFIED'. Add a limitation explaining the absence of live retrieval."
        )

    prompt = f"""Target Claim / Content to Investigate:
\"\"\"
{target_to_verify}
\"\"\"

Prioritization Mode: {req.sourcePrioritization}
Detail Level: {req.detailLevel}

{evidence_block}

Perform an evidence-grounded cross-examination. Return your final analysis strictly conforming to the JSON schema."""

    # 5. Route to AI Provider with Automatic Cross-Provider Failover
    provider = (req.provider or "gemini").lower()
    model_override = req.model

    # Build provider sequence (primary requested provider first, then alternatives)
    provider_sequence = [provider]
    for alt in ["gemini", "groq", "openai"]:
        if alt not in provider_sequence:
            provider_sequence.append(alt)

    ai_result: Dict[str, Any] = {}
    actual_provider_used = provider
    actual_model_used = model_override or ("gemini-flash-lite-latest" if provider == "gemini" else "llama-3.3-70b-versatile" if provider == "groq" else "gpt-4o-mini")
    last_error = ""

    for prov in provider_sequence:
        # Check if provider has an API key configured before attempting
        if prov == "gemini" and not os.getenv("GEMINI_API_KEY", "").strip():
            continue
        if prov == "groq" and not os.getenv("GROQ_API_KEY", "").strip():
            continue
        if prov == "openai" and not os.getenv("OPENAI_API_KEY", "").strip():
            continue

        try:
            if prov == "gemini":
                target_model = model_override if (prov == provider and model_override) else "gemini-flash-lite-latest"
                ai_result = await call_gemini(prompt, target_model)
                actual_provider_used = "gemini"
                actual_model_used = target_model
                break
            elif prov == "groq":
                target_model = model_override if (prov == provider and model_override) else "llama-3.3-70b-versatile"
                ai_result = await call_groq(prompt, target_model)
                actual_provider_used = "groq"
                actual_model_used = target_model
                break
            elif prov == "openai":
                target_model = model_override if (prov == provider and model_override) else "gpt-4o-mini"
                ai_result = await call_openai(prompt, target_model)
                actual_provider_used = "openai"
                actual_model_used = target_model
                break
        except Exception as exc:
            last_error = str(exc)
            logger.warning(f"AI provider '{prov}' failed ({exc}). Checking next configured provider...")

    if not ai_result:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"All configured AI providers failed or no valid API key was found in backend/.env. Last error: {last_error}"
        )

    # 6. Format Final Response
    import datetime
    checked_at = datetime.datetime.now(datetime.timezone.utc).isoformat()

    # Clean & enrich response
    final_verdict = ai_result.get("verdict", "UNVERIFIED").upper()
    valid_verdicts = ["VERIFIED", "FALSE", "MISLEADING", "PARTIALLY TRUE", "UNVERIFIED"]
    if final_verdict not in valid_verdicts:
        final_verdict = "UNVERIFIED"

    # Add sourceMode and metadata
    ai_result["verdict"] = final_verdict
    ai_result["sourceMode"] = source_mode
    ai_result["checkedAt"] = checked_at
    ai_result["verifiedUrl"] = resolved_source_url
    ai_result["providerUsed"] = actual_provider_used
    ai_result["modelUsed"] = actual_model_used

    # If failover was triggered from another provider, record in limitations
    if actual_provider_used != provider:
        ai_result["limitations"].append(
            f"Notice: Primary provider ({provider}) encountered rate limits or downtime. Investigation was completed via automatic failover to {actual_provider_used} ({actual_model_used})."
        )

    # Ensure evidence arrays exist
    if not isinstance(ai_result.get("supportingEvidence"), list):
        ai_result["supportingEvidence"] = []
    if not isinstance(ai_result.get("contradictingEvidence"), list):
        ai_result["contradictingEvidence"] = []
    if not isinstance(ai_result.get("limitations"), list):
        ai_result["limitations"] = []
    if not isinstance(ai_result.get("claims"), list):
        ai_result["claims"] = []

    # If no live search was run, add explicit limitation
    if not is_search_active:
        ai_result["limitations"].insert(
            0,
            "Notice: Analyzed in AI-only fallback mode without live web search API grounding. No live citations were linked."
        )

    return ai_result

if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("PORT", "8000"))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)
