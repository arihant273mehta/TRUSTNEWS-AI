# TrustNews AI — Live Deployment Links

> **"Don't just trust an AI verdict. Investigate the evidence behind it."**

---

## Live Application

| Service | Live URL | Description |
| :--- | :--- | :--- |
| **Live Web App (Frontend)** | **[https://trustnews-ai-web.onrender.com](https://trustnews-ai-web.onrender.com)** | Main interactive Evidence Intelligence Dashboard |
| **Backend API Health** | **[https://trustnews-ai.onrender.com/api/health](https://trustnews-ai.onrender.com/api/health)** | Live FastAPI status endpoint |
| **GitHub Repository** | **[https://github.com/abhishek081017-gif/trustnews-ai](https://github.com/abhishek081017-gif/trustnews-ai)** | Complete source code (`frontend/`, `backend/`, docs) |

---

## Quick Guide for Reviewers

1. Open **[https://trustnews-ai-web.onrender.com](https://trustnews-ai-web.onrender.com)**.
2. **Wait ~30–50 seconds on the first load** if the free-tier Render backend is waking up from sleep. Once awake, the sidebar status indicator will show **`Backend: Online`** (green dot).
3. To test right away:
   - Click **News Analyzer** in the left sidebar.
   - Click any sample test claim chip (for example, **ISRO Chandrayaan-3 Landing** or **School Closure Rumor**), or paste your own headline / article text / URL.
   - Click **Analyze Claim** to view the verdict, qualitative confidence explanation, atomic claim breakdown, and live supporting vs. contradicting evidence links.
   - You can also click **Load Demo Investigation** on the **Overview** page for an instant report preview.
