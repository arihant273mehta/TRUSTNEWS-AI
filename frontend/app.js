/**
 * TrustNews AI — Evidence Intelligence Platform
 * Master Frontend Controller & SPA Runtime
 *
 * Architecture:
 * - StorageService: LocalStorage sandbox management
 * - SecurityUtils: Strict HTML escaping & URL sanitization (XSS defense)
 * - ApiClient: Backend connectivity with AbortController cancellation
 * - DirectoryData: 15+ curated official and accredited portals
 * - AppController: SPA view switching, KPI computation, evidence rendering, demo loader
 */

(function () {
  'use strict';

  // ---------------------------------------------------------------------------
  // 1. Security Utilities (Strict XSS & Protocol Defense)
  // ---------------------------------------------------------------------------
  const SecurityUtils = {
    escapeHtml(str) {
      if (str === null || str === undefined) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    },

    sanitizeUrl(urlStr) {
      if (!urlStr || typeof urlStr !== 'string') return '#';
      const trimmed = urlStr.trim();
      try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
          return trimmed;
        }
      } catch (e) {
        // invalid URL format
      }
      return '#';
    }
  };

  // ---------------------------------------------------------------------------
  // 2. Storage Service (LocalStorage Sandbox Adapter)
  // ---------------------------------------------------------------------------
  const STORAGE_KEYS = {
    SETTINGS: 'trustnews_settings_v1',
    HISTORY: 'trustnews_history_v1',
    ACTIVE_REPORT: 'trustnews_active_report_v1'
  };

  const DEFAULT_SETTINGS = {
    backendUrl: 'https://trustnews-ai.onrender.com',
    provider: 'gemini',
    model: 'gemini-3.8-flash',
    verificationMode: 'standard',
    sourcePrioritization: 'official_first',
    detailLevel: 'comprehensive',
    theme: 'dark'
  };

  const StorageService = {
    getSettings() {
      try {
        const saved = localStorage.getItem(STORAGE_KEYS.SETTINGS);
        return saved ? { ...DEFAULT_SETTINGS, ...JSON.parse(saved) } : { ...DEFAULT_SETTINGS };
      } catch (e) {
        return { ...DEFAULT_SETTINGS };
      }
    },

    saveSettings(settings) {
      try {
        localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
        return true;
      } catch (e) {
        console.error('Failed to save settings:', e);
        return false;
      }
    },

    getHistory() {
      try {
        const saved = localStorage.getItem(STORAGE_KEYS.HISTORY);
        return saved ? JSON.parse(saved) : [];
      } catch (e) {
        return [];
      }
    },

    saveHistory(history) {
      try {
        localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(history));
        return true;
      } catch (e) {
        console.error('Failed to save history:', e);
        return false;
      }
    },

    addInvestigation(report) {
      const history = this.getHistory();
      // Ensure unique ID
      const newEntry = {
        ...report,
        id: report.id || 'inv_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7)
      };
      // Prepend to top
      history.unshift(newEntry);
      // Cap at 100 stored investigations
      if (history.length > 100) history.pop();
      this.saveHistory(history);
      this.setActiveReport(newEntry);
      return newEntry;
    },

    deleteInvestigation(id) {
      let history = this.getHistory();
      history = history.filter(item => item.id !== id);
      this.saveHistory(history);
      return history;
    },

    clearHistory() {
      try {
        localStorage.removeItem(STORAGE_KEYS.HISTORY);
        return true;
      } catch (e) {
        return false;
      }
    },

    getActiveReport() {
      try {
        const saved = localStorage.getItem(STORAGE_KEYS.ACTIVE_REPORT);
        return saved ? JSON.parse(saved) : null;
      } catch (e) {
        return null;
      }
    },

    setActiveReport(report) {
      try {
        localStorage.setItem(STORAGE_KEYS.ACTIVE_REPORT, JSON.stringify(report));
      } catch (e) {
        console.error('Failed to set active report:', e);
      }
    }
  };

  // ---------------------------------------------------------------------------
  // 3. Reliable Sources Directory Data (15+ Official & Accredited Portals)
  // ---------------------------------------------------------------------------
  const RELIABLE_SOURCES = [
    {
      id: 'who-main',
      name: 'World Health Organization (WHO)',
      category: 'Health',
      tier: 'Official Source',
      description: 'The specialized United Nations agency for international public health, issuing global directives, outbreak assessments, and disease epidemiology.',
      purpose: 'Global health guidelines, disease statistics, epidemic declarations, and vaccine safety.',
      url: 'https://www.who.int/'
    },
    {
      id: 'who-india',
      name: 'WHO India Alerts & Clarifications',
      category: 'Health',
      tier: 'Official Source',
      description: 'Dedicated fact-checking and public health clarification portal maintained by the WHO India country office.',
      purpose: 'Clarifying viral health rumors, fake pandemic circulars, and treatment misinformation circulating in India.',
      url: 'https://www.who.int/india/footer/help/alerts-and-clarifications'
    },
    {
      id: 'pubmed',
      name: 'PubMed / NLM',
      category: 'Health',
      tier: 'Peer-Reviewed / Academic',
      description: 'Maintained by the National Center for Biotechnology Information (NCBI) at the US National Library of Medicine with over 36 million citations.',
      purpose: 'Clinical trial verification, pharmaceutical efficacy, pharmacology, and peer-reviewed biomedical literature.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/'
    },
    {
      id: 'imd',
      name: 'India Meteorological Department (IMD)',
      category: 'Weather & Climate',
      tier: 'Official Source',
      description: 'The principal government agency responsible for meteorological observations, weather forecasting, and seismology in India.',
      purpose: 'Cyclone landfall warnings, monsoon track forecasts, heatwave advisories, and weather records.',
      url: 'https://mausam.imd.gov.in/'
    },
    {
      id: 'pib-factcheck',
      name: 'PIB Fact Check',
      category: 'Indian Government Claims',
      tier: 'Official Source',
      description: 'The dedicated fact-checking unit of the Press Information Bureau under the Ministry of Information & Broadcasting, Government of India.',
      purpose: 'Debunking fake government circulars, fake recruitment scams, doctored cabinet notifications, and viral government rumors.',
      url: 'https://www.pib.gov.in/FAQ_fact.aspx?lang=1&reg=48'
    },
    {
      id: 'india-gov',
      name: 'National Portal of India',
      category: 'Indian Government Claims',
      tier: 'Official Source',
      description: 'The primary single-window digital access point to information and services provided by all Indian central and state government entities.',
      purpose: 'Verifying official gazette notifications, ministry allocations, citizen welfare schemes, and policy whitepapers.',
      url: 'https://www.india.gov.in/'
    },
    {
      id: 'eci',
      name: 'Election Commission of India (ECI)',
      category: 'Elections',
      tier: 'Official Source',
      description: 'The autonomous constitutional authority responsible for administering election processes in India at national and state levels.',
      purpose: 'Verifying polling schedules, Model Code of Conduct orders, EVM/VVPAT protocols, and voting eligibility rules.',
      url: 'https://www.eci.gov.in/'
    },
    {
      id: 'unesco',
      name: 'UNESCO',
      category: 'Scientific Research & Education',
      tier: 'Official Source',
      description: 'United Nations Educational, Scientific and Cultural Organization fostering international peace through education and science.',
      purpose: 'Verifying world heritage statuses, global educational benchmarks, open science recommendations, and cultural claims.',
      url: 'https://www.unesco.org/'
    },
    {
      id: 'mospi',
      name: 'MoSPI (Ministry of Statistics)',
      category: 'Indian Statistics',
      tier: 'Official Source',
      description: 'The Ministry of Statistics and Programme Implementation is the apex agency for national statistical measurement in India.',
      purpose: 'Verifying GDP growth rates, Consumer Price Index (CPI) inflation, Annual Survey of Industries, and national census data.',
      url: 'https://mospi.gov.in/'
    },
    {
      id: 'mha',
      name: 'Ministry of Home Affairs (MHA)',
      category: 'Internal Security',
      tier: 'Official Source',
      description: 'Oversees internal security, border management, center-state relations, and the administration of Union Territories.',
      purpose: 'Verifying nationwide curfew notices, internal security advisories, disaster response orders, and visa regulations.',
      url: 'https://www.mha.gov.in/'
    },
    {
      id: 'isro',
      name: 'Indian Space Research Organisation (ISRO)',
      category: 'Space & Astronomy',
      tier: 'Official Source',
      description: 'The national space agency of India, operating missions like Chandrayaan, Aditya-L1, Gaganyaan, and the NavIC constellation.',
      purpose: 'Verifying orbital launch schedules, lunar/solar mission telemetry, space debris alerts, and satellite imagery.',
      url: 'https://www.isro.gov.in/'
    },
    {
      id: 'rbi',
      name: 'Reserve Bank of India (RBI)',
      category: 'Finance & Economics',
      tier: 'Official Source',
      description: 'India\'s central banking institution which controls the monetary policy of the Indian rupee and regulates the banking system.',
      purpose: 'Verifying currency demonetization rumors, repo rate updates, banking holiday schedules, and digital rupee regulations.',
      url: 'https://www.rbi.org.in/'
    },
    {
      id: 'cert-in',
      name: 'CERT-In (Indian Cyber Response Team)',
      category: 'Technology & Cyber',
      tier: 'Official Source',
      description: 'National nodal agency for responding to computer security incidents, operating under the Ministry of Electronics and IT.',
      purpose: 'Verifying viral cybersecurity warnings, zero-day malware alerts, national cyber drills, and critical vulnerability advisories.',
      url: 'https://www.cert-in.org.in/'
    },
    {
      id: 'unep',
      name: 'UN Environment Programme (UNEP)',
      category: 'Environment',
      tier: 'Official Source',
      description: 'The global authority that sets the environmental agenda, promotes coherent implementation of environmental dimensions of sustainable development.',
      purpose: 'Verifying carbon emission treaties, global biodiversity assessments, ozone layer monitoring, and climate summits.',
      url: 'https://www.unep.org/'
    },
    {
      id: 'reuters-factcheck',
      name: 'Reuters Fact Check',
      category: 'Fact Check',
      tier: 'Reputable Independent Reporting',
      description: 'Independent news verification unit of Reuters, certified by the International Fact-Checking Network (IFCN).',
      purpose: 'Cross-examining international viral claims, deepfakes, altered images, and manipulated social media videos.',
      url: 'https://www.reuters.com/fact-check/'
    }
  ];

  // ---------------------------------------------------------------------------
  // 4. Sample Test Claims & Demo Investigation
  // ---------------------------------------------------------------------------
  const SAMPLE_CLAIMS = {
    schools: "India has announced that all schools will remain closed for the next 30 days due to emergency weather conditions.",
    garlic: "Drinking boiled garlic water with lemon cures 100% of viral infections and respiratory illnesses within 12 hours.",
    chandrayaan: "ISRO's Chandrayaan-3 mission successfully executed a soft landing near the lunar south pole on August 23, 2023."
  };

  const DEMO_INVESTIGATION = {
    id: 'demo_chandrayaan_landing',
    verdict: 'VERIFIED',
    confidence: 'High confidence: Corroborated by primary telemetry, official press communiques from ISRO, and global space agencies.',
    claim: 'ISRO\'s Chandrayaan-3 mission successfully executed a soft landing near the lunar south pole on August 23, 2023.',
    summary: 'The claim is completely authentic. ISRO\'s Vikram lander with the Pragyan rover achieved a historic touchdown on the Moon at 18:04 IST on August 23, 2023, making India the first country to land near the lunar south polar region.',
    reasoning: 'Live broadcast telemetry from ISRO Telemetry, Tracking and Command Network (ISTRAC) in Bengaluru, confirmed by NASA Deep Space Network and ESA tracking stations, recorded the successful descent and terminal touchdown. Official statements from ISRO and the Department of Space confirm the mission parameters were fully achieved.',
    claims: [
      {
        claim: 'Chandrayaan-3 touched down near the lunar south pole.',
        status: 'VERIFIED',
        explanation: 'Coordinates recorded touchdown at 69.37° S, 32.35° E (named Shiv Shakti Point).'
      },
      {
        claim: 'The landing occurred on August 23, 2023.',
        status: 'VERIFIED',
        explanation: 'Official timeline records soft landing initiation at 17:44 IST and touchdown confirmation at 18:04 IST on August 23, 2023.'
      }
    ],
    supportingEvidence: [
      {
        title: 'Chandrayaan-3: India\'s historic lunar touchdown details',
        publisher: 'ISRO',
        url: 'https://www.isro.gov.in/',
        tier: 'Official Source',
        publishedDate: '2023-08-23',
        retrievedDate: '2023-08-23',
        excerpt: 'ISRO has successfully landed the Vikram Lander of Chandrayaan-3 on the lunar surface on August 23, 2023 at 18:04 IST.',
        relevance: 'Primary authoritative communique confirming landing date, time, and coordinates.'
      },
      {
        title: 'India becomes fourth nation to touch the Moon in south pole first',
        publisher: 'Reuters',
        url: 'https://www.reuters.com/fact-check/',
        tier: 'Reputable Independent Reporting',
        publishedDate: '2023-08-23',
        retrievedDate: '2023-08-23',
        excerpt: 'India made history on Wednesday as its Chandrayaan-3 spacecraft touched down on the rugged, unexplored south pole of the moon.',
        relevance: 'Global news agency cross-verification corroborating successful lunar landing.'
      }
    ],
    contradictingEvidence: [],
    limitations: [
      'Telemetry data is from historical mission records; no subsequent anomalies were reported by ISRO mission control.'
    ],
    sourceMode: 'Live Web Search + AI Cross-Examination',
    checkedAt: new Date().toISOString(),
    providerUsed: 'gemini',
    modelUsed: 'gemini-2.5-flash'
  };

  // ---------------------------------------------------------------------------
  // 5. Toast Notification Manager
  // ---------------------------------------------------------------------------
  function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    let iconSvg = '';
    if (type === 'success') {
      iconSvg = '<svg width="18" height="18" fill="none" stroke="#10b981" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>';
    } else if (type === 'error') {
      iconSvg = '<svg width="18" height="18" fill="none" stroke="#f43f5e" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>';
    } else {
      iconSvg = '<svg width="18" height="18" fill="none" stroke="#06b6d4" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>';
    }

    toast.innerHTML = `${iconSvg}<span>${SecurityUtils.escapeHtml(message)}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(30px)';
      toast.style.transition = 'all 0.3s ease';
      setTimeout(() => toast.remove(), 300);
    }, 4000);
  }

  // ---------------------------------------------------------------------------
  // 6. Application Controller & State
  // ---------------------------------------------------------------------------
  class AppController {
    constructor() {
      this.currentView = 'overview';
      this.activeInputType = 'text';
      this.abortController = null;
      this.activeReport = null;
      this.sourcesFilterCategory = 'All';
      this.sourcesSearchQuery = '';

      this.init();
    }

    init() {
      // 1. Initialize Theme
      this.initTheme();

      // 2. Setup Navigation
      this.initNavigation();

      // 3. Setup Analyzer Inputs & Sample Chips
      this.initAnalyzerControls();

      // 4. Setup Settings Controls
      this.initSettingsControls();

      // 5. Setup Directory View
      this.renderSourcesDirectory();

      // 6. Load Saved Active Report (if any) or Demo
      const savedReport = StorageService.getActiveReport();
      if (savedReport) {
        this.activeReport = savedReport;
        this.renderReport(savedReport);
        this.renderEvidenceExplorer(savedReport);
      }

      // 7. Update KPIs & Recent Investigations
      this.refreshDashboardKPIs();
      this.renderOverviewRecentList();

      // 8. Test Backend Status in Background
      this.checkBackendHealth();
    }

    // --- Theme Management ---
    initTheme() {
      const settings = StorageService.getSettings();
      this.setTheme(settings.theme || 'dark');

      const themeToggleBtn = document.getElementById('themeToggleBtn');
      if (themeToggleBtn) {
        themeToggleBtn.addEventListener('click', () => {
          const current = document.documentElement.getAttribute('data-theme') || 'dark';
          const next = current === 'dark' ? 'light' : 'dark';
          this.setTheme(next);
        });
      }

      const btnDark = document.getElementById('btnThemeDark');
      const btnLight = document.getElementById('btnThemeLight');
      if (btnDark) btnDark.addEventListener('click', () => this.setTheme('dark'));
      if (btnLight) btnLight.addEventListener('click', () => this.setTheme('light'));
    }

    setTheme(theme) {
      document.documentElement.setAttribute('data-theme', theme);
      const sunIcon = document.getElementById('themeIconSun');
      const moonIcon = document.getElementById('themeIconMoon');
      if (sunIcon && moonIcon) {
        if (theme === 'light') {
          sunIcon.style.display = 'block';
          moonIcon.style.display = 'none';
        } else {
          sunIcon.style.display = 'none';
          moonIcon.style.display = 'block';
        }
      }
      const settings = StorageService.getSettings();
      settings.theme = theme;
      StorageService.saveSettings(settings);
    }

    // --- Navigation & View Switching ---
    initNavigation() {
      const navButtons = document.querySelectorAll('.nav-btn');
      navButtons.forEach(btn => {
        btn.addEventListener('click', () => {
          const targetView = btn.getAttribute('data-view');
          this.switchView(targetView);
        });
      });

      // Mobile Menu Drawer Toggle
      const mobileMenuBtn = document.getElementById('mobileMenuBtn');
      const sidebar = document.getElementById('sidebar');
      if (mobileMenuBtn && sidebar) {
        mobileMenuBtn.addEventListener('click', () => {
          sidebar.classList.toggle('open');
        });
      }

      // Topbar Quick "New Analysis"
      const topbarNewBtn = document.getElementById('topbarNewAnalysisBtn');
      if (topbarNewBtn) {
        topbarNewBtn.addEventListener('click', () => {
          this.switchView('analyzer');
          const txt = document.getElementById('analyzerText');
          if (txt) txt.focus();
        });
      }

      // Overview Quick buttons
      const btnQuickAnalyze = document.getElementById('btnQuickAnalyze');
      const quickClaimInput = document.getElementById('quickClaimInput');
      const btnQuickInsertExample = document.getElementById('btnQuickInsertExample');

      if (btnQuickInsertExample && quickClaimInput) {
        btnQuickInsertExample.addEventListener('click', () => {
          quickClaimInput.value = SAMPLE_CLAIMS.schools;
        });
      }

      if (btnQuickAnalyze && quickClaimInput) {
        btnQuickAnalyze.addEventListener('click', () => {
          const val = quickClaimInput.value.trim();
          if (!val) {
            showToast('Please enter a claim to investigate', 'error');
            return;
          }
          this.switchView('analyzer');
          const analyzerText = document.getElementById('analyzerText');
          if (analyzerText) {
            analyzerText.value = val;
            this.updateCharCounter(val.length);
          }
          this.runAnalysis();
        });
      }

      // Overview View All History Button
      const btnViewAllHistory = document.getElementById('btnViewAllHistory');
      if (btnViewAllHistory) {
        btnViewAllHistory.addEventListener('click', () => this.switchView('history'));
      }

      // Load Demo Investigation Button
      const btnLoadDemo = document.getElementById('btnLoadDemoInvestigation');
      if (btnLoadDemo) {
        btnLoadDemo.addEventListener('click', () => {
          this.loadDemoReport();
        });
      }
    }

    switchView(viewName) {
      this.currentView = viewName;

      // Update Nav buttons
      document.querySelectorAll('.nav-btn').forEach(btn => {
        if (btn.getAttribute('data-view') === viewName) {
          btn.classList.add('active');
        } else {
          btn.classList.remove('active');
        }
      });

      // Update View Panels
      document.querySelectorAll('.view-panel').forEach(panel => {
        panel.classList.remove('active');
      });
      const activePanel = document.getElementById(`view-${viewName}`);
      if (activePanel) {
        activePanel.classList.add('active');
      }

      // Update Page Title
      const pageTitle = document.getElementById('pageTitle');
      if (pageTitle) {
        const titles = {
          overview: 'Overview Dashboard',
          analyzer: 'News Claim Analyzer',
          explorer: 'Evidence Explorer Matrix',
          sources: 'Reliable Sources & Fact-Checking Directory',
          history: 'Investigation History',
          settings: 'Platform Settings & Connectivity',
          about: 'Methodology & Anti-Hallucination Framework'
        };
        pageTitle.textContent = titles[viewName] || 'Overview Dashboard';
      }

      // Close mobile drawer if open
      const sidebar = document.getElementById('sidebar');
      if (sidebar && sidebar.classList.contains('open')) {
        sidebar.classList.remove('open');
      }

      // Trigger view-specific re-renders
      if (viewName === 'overview') {
        this.refreshDashboardKPIs();
        this.renderOverviewRecentList();
      } else if (viewName === 'history') {
        this.renderHistoryList();
      } else if (viewName === 'explorer') {
        this.renderEvidenceExplorer(this.activeReport);
      }
    }

    // --- News Analyzer Controls & Sample Chips ---
    initAnalyzerControls() {
      // Tab switching
      const tabText = document.getElementById('tabText');
      const tabUrl = document.getElementById('tabUrl');
      const textGroup = document.getElementById('analyzerTextInputGroup');
      const urlGroup = document.getElementById('analyzerUrlInputGroup');

      if (tabText && tabUrl && textGroup && urlGroup) {
        tabText.addEventListener('click', () => {
          tabText.classList.add('active');
          tabUrl.classList.remove('active');
          textGroup.style.display = 'block';
          urlGroup.style.display = 'none';
          this.activeInputType = 'text';
        });

        tabUrl.addEventListener('click', () => {
          tabUrl.classList.add('active');
          tabText.classList.remove('active');
          textGroup.style.display = 'none';
          urlGroup.style.display = 'block';
          this.activeInputType = 'url';
        });
      }

      // Text input character counter
      const analyzerText = document.getElementById('analyzerText');
      if (analyzerText) {
        analyzerText.addEventListener('input', (e) => {
          this.updateCharCounter(e.target.value.length);
        });
      }

      // Sample claim chips
      const sampleChips = document.querySelectorAll('.chip-btn[data-sample]');
      sampleChips.forEach(chip => {
        chip.addEventListener('click', () => {
          const sampleKey = chip.getAttribute('data-sample');
          const sampleContent = SAMPLE_CLAIMS[sampleKey];
          if (sampleContent && analyzerText) {
            // Switch to text tab if on URL
            if (tabText) tabText.click();
            analyzerText.value = sampleContent;
            this.updateCharCounter(sampleContent.length);
            showToast('Loaded sample test claim', 'info');
          }
        });
      });

      // Clear input button
      const btnClearInput = document.getElementById('btnClearInput');
      if (btnClearInput) {
        btnClearInput.addEventListener('click', () => {
          if (analyzerText) analyzerText.value = '';
          const urlInput = document.getElementById('analyzerUrl');
          if (urlInput) urlInput.value = '';
          this.updateCharCounter(0);
        });
      }

      // Analyze Claim button
      const btnRun = document.getElementById('btnRunAnalysis');
      if (btnRun) {
        btnRun.addEventListener('click', () => this.runAnalysis());
      }

      // Cancel button
      const btnCancel = document.getElementById('btnCancelRequest');
      if (btnCancel) {
        btnCancel.addEventListener('click', () => this.cancelAnalysis());
      }

      // Report action buttons
      const btnOpenInExplorer = document.getElementById('btnOpenInExplorer');
      if (btnOpenInExplorer) {
        btnOpenInExplorer.addEventListener('click', () => {
          this.switchView('explorer');
        });
      }

      const btnCopyReportText = document.getElementById('btnCopyReportText');
      if (btnCopyReportText) {
        btnCopyReportText.addEventListener('click', () => this.copyReportToClipboard());
      }

      const btnExportReportJson = document.getElementById('btnExportReportJson');
      if (btnExportReportJson) {
        btnExportReportJson.addEventListener('click', () => this.exportActiveReportJson());
      }

      const btnExplorerExportJson = document.getElementById('btnExplorerExportJson');
      if (btnExplorerExportJson) {
        btnExplorerExportJson.addEventListener('click', () => this.exportActiveReportJson());
      }
    }

    updateCharCounter(count) {
      const counter = document.getElementById('charCounter');
      if (!counter) return;
      counter.textContent = `${count.toLocaleString()} / 4,000 characters`;
      counter.classList.remove('warning', 'error');
      if (count > 3800) {
        counter.classList.add('error');
      } else if (count > 3200) {
        counter.classList.add('warning');
      }
    }

    // --- Execution Pipeline (API Call + RAG Verification) ---
    async runAnalysis() {
      const isUrl = this.activeInputType === 'url';
      let payloadText = '';

      if (isUrl) {
        const urlInput = document.getElementById('analyzerUrl');
        payloadText = urlInput ? urlInput.value.trim() : '';
        if (!payloadText) {
          showToast('Please enter an article URL', 'error');
          return;
        }
        if (!payloadText.startsWith('http://') && !payloadText.startsWith('https://')) {
          showToast('Invalid URL: Must start with http:// or https://', 'error');
          return;
        }
      } else {
        const textInput = document.getElementById('analyzerText');
        payloadText = textInput ? textInput.value.trim() : '';
        if (payloadText.length < 8) {
          showToast('Claim text must be at least 8 characters long', 'error');
          return;
        }
        if (payloadText.length > 4000) {
          showToast('Claim exceeds maximum length of 4,000 characters', 'error');
          return;
        }
      }

      const settings = StorageService.getSettings();
      const backendUrl = settings.backendUrl.replace(/\/+$/, '');

      // Set Loading State
      this.setLoadingState(true);

      // Create AbortController
      this.abortController = new AbortController();

      // Stage tracking simulation
      const stageTimer1 = setTimeout(() => {
        this.updateLoadingStage('Retrieving Live Web Evidence...', 'Querying Tavily and Brave search APIs');
      }, 1200);

      const stageTimer2 = setTimeout(() => {
        this.updateLoadingStage('Cross-Examining Evidence...', 'Analyzing source tiers and partitioning supporting/contradicting proof');
      }, 2800);

      try {
        const requestBody = {
          text: payloadText,
          inputType: isUrl ? 'url' : 'text',
          provider: settings.provider,
          model: settings.model || null,
          verificationMode: settings.verificationMode,
          sourcePrioritization: settings.sourcePrioritization,
          detailLevel: settings.detailLevel
        };

        const response = await fetch(`${backendUrl}/api/analyze`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(requestBody),
          signal: this.abortController.signal
        });

        clearTimeout(stageTimer1);
        clearTimeout(stageTimer2);

        if (!response.ok) {
          let errDetail = `Server error HTTP ${response.status}`;
          try {
            const errData = await response.json();
            if (errData && errData.detail) {
              errDetail = errData.detail;
            }
          } catch (e) {
            // non-json response
          }
          throw new Error(errDetail);
        }

        const report = await response.json();

        // Save to History & Active Report
        const savedEntry = StorageService.addInvestigation(report);
        this.activeReport = savedEntry;

        // Render Report
        this.renderReport(savedEntry);
        this.renderEvidenceExplorer(savedEntry);
        this.refreshDashboardKPIs();
        this.renderOverviewRecentList();

        showToast('Investigation completed successfully', 'success');
      } catch (err) {
        clearTimeout(stageTimer1);
        clearTimeout(stageTimer2);

        if (err.name === 'AbortError') {
          showToast('Verification request cancelled', 'info');
        } else {
          console.error('Analysis error:', err);
          showToast(`Analysis failed: ${err.message}`, 'error');
        }
      } finally {
        this.setLoadingState(false);
        this.abortController = null;
      }
    }

    cancelAnalysis() {
      if (this.abortController) {
        this.abortController.abort();
      }
    }

    setLoadingState(isLoading) {
      const loadingBox = document.getElementById('analysisLoadingBox');
      const btnRun = document.getElementById('btnRunAnalysis');
      const btnCancel = document.getElementById('btnCancelRequest');
      const reportOutput = document.getElementById('reportOutput');

      if (isLoading) {
        if (loadingBox) loadingBox.style.display = 'block';
        if (btnRun) btnRun.disabled = true;
        if (btnCancel) btnCancel.style.display = 'inline-flex';
        if (reportOutput) reportOutput.style.display = 'none';
        this.updateLoadingStage('Initiating Verification Pipeline...', 'Connecting to backend analysis engine');
      } else {
        if (loadingBox) loadingBox.style.display = 'none';
        if (btnRun) btnRun.disabled = false;
        if (btnCancel) btnCancel.style.display = 'none';
      }
    }

    updateLoadingStage(title, sub) {
      const titleEl = document.getElementById('loadingStageTitle');
      const subEl = document.getElementById('loadingStageSub');
      if (titleEl) titleEl.textContent = title;
      if (subEl) subEl.textContent = sub;
    }

    // --- Report Rendering ---
    renderReport(report) {
      if (!report) return;

      const reportOutput = document.getElementById('reportOutput');
      if (!reportOutput) return;

      const verdictBanner = document.getElementById('verdictBanner');
      const verdictTitle = document.getElementById('verdictTitle');
      const verdictIcon = document.getElementById('verdictIcon');
      const sourceModePill = document.getElementById('sourceModePill');
      const verdictClaimText = document.getElementById('verdictClaimText');
      const verdictConfidenceText = document.getElementById('verdictConfidenceText');
      const reportSummary = document.getElementById('reportSummary');
      const reportReasoning = document.getElementById('reportReasoning');
      const reportAtomicClaims = document.getElementById('reportAtomicClaims');
      const supportingEvidenceList = document.getElementById('supportingEvidenceList');
      const contradictingEvidenceList = document.getElementById('contradictingEvidenceList');
      const supportingCountBadge = document.getElementById('supportingCountBadge');
      const contradictingCountBadge = document.getElementById('contradictingCountBadge');
      const reportLimitations = document.getElementById('reportLimitations');

      // Normalize verdict class
      const v = (report.verdict || 'UNVERIFIED').toUpperCase();
      const verdictClasses = ['VERIFIED', 'FALSE', 'MISLEADING', 'PARTIALLY_TRUE', 'PARTIALLY', 'UNVERIFIED'];
      verdictClasses.forEach(c => verdictBanner.classList.remove(`verdict-${c}`));
      const cleanClass = v.replace(/\s+/g, '_');
      verdictBanner.classList.add(`verdict-${cleanClass}`);

      // Set icons & title
      const iconMap = {
        'VERIFIED': '✅',
        'FALSE': '❌',
        'MISLEADING': '⚠️',
        'PARTIALLY TRUE': '⚖️',
        'PARTIALLY': '⚖️',
        'UNVERIFIED': '🔍'
      };
      if (verdictIcon) verdictIcon.textContent = iconMap[v] || '🛡️';
      if (verdictTitle) verdictTitle.textContent = v;
      if (sourceModePill) sourceModePill.textContent = report.sourceMode || 'Evidence Grounded';
      if (verdictClaimText) verdictClaimText.textContent = report.claim || '';
      if (verdictConfidenceText) verdictConfidenceText.textContent = report.confidence || 'Qualitative assessment not provided.';
      if (reportSummary) reportSummary.textContent = report.summary || 'No summary available.';
      if (reportReasoning) reportReasoning.textContent = report.reasoning || 'No detailed reasoning provided.';

      // Render Atomic Claims
      if (reportAtomicClaims) {
        reportAtomicClaims.innerHTML = '';
        const claims = Array.isArray(report.claims) ? report.claims : [];
        if (claims.length === 0) {
          reportAtomicClaims.innerHTML = '<p style="font-size: 0.82rem; color: var(--text-muted);">No atomic sub-claims specified.</p>';
        } else {
          claims.forEach(c => {
            const card = document.createElement('div');
            card.className = 'atomic-claim-card';
            const statusClass = (c.status || 'UNVERIFIED').toUpperCase();
            card.innerHTML = `
              <div class="atomic-claim-header">
                <span class="atomic-claim-title">${SecurityUtils.escapeHtml(c.claim || '')}</span>
                <span class="badge-status ${SecurityUtils.escapeHtml(statusClass)}">${SecurityUtils.escapeHtml(statusClass)}</span>
              </div>
              <div class="atomic-claim-desc">${SecurityUtils.escapeHtml(c.explanation || '')}</div>
            `;
            reportAtomicClaims.appendChild(card);
          });
        }
      }

      // Render Supporting Evidence
      const sup = Array.isArray(report.supportingEvidence) ? report.supportingEvidence : [];
      if (supportingCountBadge) supportingCountBadge.textContent = `${sup.length} found`;
      if (supportingEvidenceList) {
        supportingEvidenceList.innerHTML = '';
        if (sup.length === 0) {
          supportingEvidenceList.innerHTML = '<p style="font-size: 0.82rem; color: var(--text-muted); padding: 0.5rem;">No directly supporting evidence retrieved.</p>';
        } else {
          sup.forEach(item => {
            supportingEvidenceList.appendChild(this.createEvidenceCard(item));
          });
        }
      }

      // Render Contradicting Evidence
      const contra = Array.isArray(report.contradictingEvidence) ? report.contradictingEvidence : [];
      if (contradictingCountBadge) contradictingCountBadge.textContent = `${contra.length} found`;
      if (contradictingEvidenceList) {
        contradictingEvidenceList.innerHTML = '';
        if (contra.length === 0) {
          contradictingEvidenceList.innerHTML = '<p style="font-size: 0.82rem; color: var(--text-muted); padding: 0.5rem;">No directly contradicting evidence retrieved.</p>';
        } else {
          contra.forEach(item => {
            contradictingEvidenceList.appendChild(this.createEvidenceCard(item));
          });
        }
      }

      // Render Limitations
      if (reportLimitations) {
        reportLimitations.innerHTML = '';
        const lims = Array.isArray(report.limitations) ? report.limitations : [];
        if (lims.length === 0) {
          reportLimitations.innerHTML = '<li class="limitation-item" style="color: var(--text-muted);">No specific contextual caveats recorded.</li>';
        } else {
          lims.forEach(lim => {
            const li = document.createElement('li');
            li.className = 'limitation-item';
            li.innerHTML = `
              <svg fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
              <span>${SecurityUtils.escapeHtml(lim)}</span>
            `;
            reportLimitations.appendChild(li);
          });
        }
      }

      reportOutput.style.display = 'block';
    }

    createEvidenceCard(item) {
      const card = document.createElement('div');
      card.className = 'evidence-card';

      // Tier styling
      const tier = item.tier || 'General Web Source';
      let tierClass = 'tier-general';
      if (tier.includes('Official')) tierClass = 'tier-official';
      else if (tier.includes('Academic') || tier.includes('Peer-Reviewed')) tierClass = 'tier-academic';
      else if (tier.includes('Reputable')) tierClass = 'tier-reputable';

      const safeUrl = SecurityUtils.sanitizeUrl(item.url);
      const isRealLink = safeUrl !== '#';

      card.innerHTML = `
        <div class="evidence-card-header">
          <span class="evidence-publisher">${SecurityUtils.escapeHtml(item.publisher || 'Web Publisher')}</span>
          <span class="tier-pill ${tierClass}">${SecurityUtils.escapeHtml(tier)}</span>
        </div>
        <div class="evidence-title">${SecurityUtils.escapeHtml(item.title || 'Source Article')}</div>
        <div class="evidence-dates">Published: ${SecurityUtils.escapeHtml(item.publishedDate || 'N/A')} | Retrieved: ${SecurityUtils.escapeHtml(item.retrievedDate || 'Today')}</div>
        ${item.excerpt ? `<div class="evidence-excerpt">"${SecurityUtils.escapeHtml(item.excerpt)}"</div>` : ''}
        ${item.relevance ? `<div class="evidence-relevance"><strong>Relevance:</strong> ${SecurityUtils.escapeHtml(item.relevance)}</div>` : ''}
        ${isRealLink ? `
          <a href="${SecurityUtils.escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" class="evidence-link-btn">
            <span>Inspect Original Source</span>
            <svg width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"/></svg>
          </a>
        ` : ''}
      `;
      return card;
    }

    loadDemoReport() {
      this.activeReport = DEMO_INVESTIGATION;
      StorageService.setActiveReport(DEMO_INVESTIGATION);
      StorageService.addInvestigation(DEMO_INVESTIGATION);

      this.switchView('analyzer');
      this.renderReport(DEMO_INVESTIGATION);
      this.renderEvidenceExplorer(DEMO_INVESTIGATION);
      this.refreshDashboardKPIs();
      this.renderOverviewRecentList();

      showToast('Loaded Demo Investigation (Chandrayaan-3 Landing)', 'info');
    }

    // --- Evidence Explorer Matrix ---
    renderEvidenceExplorer(report) {
      const container = document.getElementById('explorerContent');
      const subtitle = document.getElementById('explorerClaimSubtitle');
      if (!container) return;

      if (!report) {
        subtitle.textContent = 'No investigation active. Run an analysis or load a demo to explore evidence.';
        container.innerHTML = `
          <div class="empty-state">
            <svg fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/></svg>
            <h3>No Evidence Loaded</h3>
            <p>Initiate a new analysis in the News Analyzer or load the demo investigation to cross-examine evidence here.</p>
            <button class="btn btn-secondary" onclick="window.__trustNewsApp.loadDemoReport()">Load Demo Investigation</button>
          </div>
        `;
        return;
      }

      subtitle.textContent = `Claim: "${report.claim}"`;

      const sup = Array.isArray(report.supportingEvidence) ? report.supportingEvidence : [];
      const contra = Array.isArray(report.contradictingEvidence) ? report.contradictingEvidence : [];

      container.innerHTML = `
        <div style="margin-bottom: 1.25rem; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0.5rem; background: var(--bg-surface); padding: 0.85rem 1rem; border-radius: var(--radius-md); border: 1px solid var(--border-subtle);">
          <div>
            <span style="font-size: 0.78rem; color: var(--text-muted); text-transform: uppercase;">Verdict:</span>
            <strong style="color: var(--cyan); margin-left: 0.4rem; font-family: var(--font-mono);">${SecurityUtils.escapeHtml(report.verdict || 'UNVERIFIED')}</strong>
          </div>
          <div style="font-size: 0.78rem; color: var(--text-muted);">
            Total Retrieved Evidence Items: <strong style="color: var(--text-primary);">${sup.length + contra.length}</strong>
          </div>
        </div>

        <div class="evidence-split-grid">
          <div class="evidence-column">
            <div class="evidence-column-header">
              <span class="evidence-column-title supporting">
                <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>
                Supporting Proof (${sup.length})
              </span>
            </div>
            <div style="display: flex; flex-direction: column; gap: 0.75rem;">
              ${sup.length === 0 ? '<p style="font-size: 0.82rem; color: var(--text-muted); padding: 0.5rem;">No supporting evidence citations.</p>' : ''}
              ${sup.map(item => this.createEvidenceCardHtml(item)).join('')}
            </div>
          </div>

          <div class="evidence-column">
            <div class="evidence-column-header">
              <span class="evidence-column-title contradicting">
                <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
                Contradicting Proof (${contra.length})
              </span>
            </div>
            <div style="display: flex; flex-direction: column; gap: 0.75rem;">
              ${contra.length === 0 ? '<p style="font-size: 0.82rem; color: var(--text-muted); padding: 0.5rem;">No contradicting evidence citations.</p>' : ''}
              ${contra.map(item => this.createEvidenceCardHtml(item)).join('')}
            </div>
          </div>
        </div>
      `;
    }

    createEvidenceCardHtml(item) {
      const tier = item.tier || 'General Web Source';
      let tierClass = 'tier-general';
      if (tier.includes('Official')) tierClass = 'tier-official';
      else if (tier.includes('Academic') || tier.includes('Peer-Reviewed')) tierClass = 'tier-academic';
      else if (tier.includes('Reputable')) tierClass = 'tier-reputable';

      const safeUrl = SecurityUtils.sanitizeUrl(item.url);
      const isRealLink = safeUrl !== '#';

      return `
        <div class="evidence-card">
          <div class="evidence-card-header">
            <span class="evidence-publisher">${SecurityUtils.escapeHtml(item.publisher || 'Web Publisher')}</span>
            <span class="tier-pill ${tierClass}">${SecurityUtils.escapeHtml(tier)}</span>
          </div>
          <div class="evidence-title">${SecurityUtils.escapeHtml(item.title || 'Source Document')}</div>
          <div class="evidence-dates">Published: ${SecurityUtils.escapeHtml(item.publishedDate || 'N/A')} | Retrieved: ${SecurityUtils.escapeHtml(item.retrievedDate || 'Today')}</div>
          ${item.excerpt ? `<div class="evidence-excerpt">"${SecurityUtils.escapeHtml(item.excerpt)}"</div>` : ''}
          ${item.relevance ? `<div class="evidence-relevance"><strong>Relevance:</strong> ${SecurityUtils.escapeHtml(item.relevance)}</div>` : ''}
          ${isRealLink ? `
            <a href="${SecurityUtils.escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" class="evidence-link-btn">
              <span>Launch Source Document</span>
              <svg width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"/></svg>
            </a>
          ` : ''}
        </div>
      `;
    }

    // --- Reliable Sources Directory ---
    renderSourcesDirectory() {
      const chipsContainer = document.getElementById('sourcesCategoryChips');
      const grid = document.getElementById('sourcesGridContainer');
      const searchInput = document.getElementById('sourcesSearchInput');

      if (!chipsContainer || !grid) return;

      // Extract unique categories
      const categories = ['All', ...new Set(RELIABLE_SOURCES.map(s => s.category))];

      // Render filter chips
      chipsContainer.innerHTML = '';
      categories.forEach(cat => {
        const chip = document.createElement('button');
        chip.className = `filter-chip ${cat === this.sourcesFilterCategory ? 'active' : ''}`;
        chip.textContent = cat;
        chip.addEventListener('click', () => {
          this.sourcesFilterCategory = cat;
          document.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
          chip.classList.add('active');
          this.filterSourcesGrid();
        });
        chipsContainer.appendChild(chip);
      });

      // Search input listener
      if (searchInput) {
        searchInput.addEventListener('input', (e) => {
          this.sourcesSearchQuery = e.target.value.toLowerCase().trim();
          this.filterSourcesGrid();
        });
      }

      this.filterSourcesGrid();
    }

    filterSourcesGrid() {
      const grid = document.getElementById('sourcesGridContainer');
      if (!grid) return;

      const filtered = RELIABLE_SOURCES.filter(s => {
        const matchesCategory = this.sourcesFilterCategory === 'All' || s.category === this.sourcesFilterCategory;
        const matchesSearch = !this.sourcesSearchQuery ||
          s.name.toLowerCase().includes(this.sourcesSearchQuery) ||
          s.description.toLowerCase().includes(this.sourcesSearchQuery) ||
          s.purpose.toLowerCase().includes(this.sourcesSearchQuery) ||
          s.category.toLowerCase().includes(this.sourcesSearchQuery);
        return matchesCategory && matchesSearch;
      });

      if (filtered.length === 0) {
        grid.innerHTML = `
          <div class="empty-state" style="grid-column: 1 / -1;">
            <svg fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16"/></svg>
            <h3>No portals match your search</h3>
            <p>Try resetting the category filter or searching for another keyword.</p>
          </div>
        `;
        return;
      }

      grid.innerHTML = filtered.map(item => {
        let tierClass = 'tier-general';
        if (item.tier.includes('Official')) tierClass = 'tier-official';
        else if (item.tier.includes('Academic') || item.tier.includes('Peer-Reviewed')) tierClass = 'tier-academic';
        else if (item.tier.includes('Reputable')) tierClass = 'tier-reputable';

        const safeUrl = SecurityUtils.sanitizeUrl(item.url);

        return `
          <div class="source-card">
            <div>
              <div class="source-card-top">
                <span class="source-category">${SecurityUtils.escapeHtml(item.category)}</span>
                <span class="tier-pill ${tierClass}">${SecurityUtils.escapeHtml(item.tier)}</span>
              </div>
              <h4 class="source-name" style="margin: 0.35rem 0 0.5rem 0;">${SecurityUtils.escapeHtml(item.name)}</h4>
              <p class="source-desc">${SecurityUtils.escapeHtml(item.description)}</p>
            </div>

            <div>
              <div class="source-purpose" style="margin-bottom: 0.85rem;">
                <strong>When to use:</strong> ${SecurityUtils.escapeHtml(item.purpose)}
              </div>
              <a href="${SecurityUtils.escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" class="source-portal-btn">
                <span>Launch Official Portal</span>
                <svg width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"/></svg>
              </a>
            </div>
          </div>
        `;
      }).join('');
    }

    // --- Dashboard KPI Calculations & Overview List ---
    refreshDashboardKPIs() {
      const history = StorageService.getHistory();
      const total = history.length;
      let verified = 0;
      let falseClaims = 0;
      let misleading = 0;
      let unverified = 0;

      history.forEach(item => {
        const v = (item.verdict || '').toUpperCase();
        if (v === 'VERIFIED') verified++;
        else if (v === 'FALSE') falseClaims++;
        else if (v === 'MISLEADING' || v === 'PARTIALLY TRUE' || v === 'PARTIALLY') misleading++;
        else unverified++;
      });

      const setEl = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = val.toLocaleString();
      };

      setEl('kpiTotal', total);
      setEl('kpiVerified', verified);
      setEl('kpiFalse', falseClaims);
      setEl('kpiMisleading', misleading);
      setEl('kpiUnverified', unverified);
    }

    renderOverviewRecentList() {
      const container = document.getElementById('overviewRecentList');
      if (!container) return;

      const history = StorageService.getHistory();
      const recent = history.slice(0, 4);

      if (recent.length === 0) {
        container.innerHTML = `
          <div class="empty-state">
            <svg fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
            <h3>No investigations recorded yet</h3>
            <p>Your cross-examined claims will appear here. Run an analysis or click "Load Demo Investigation" to preview.</p>
          </div>
        `;
        return;
      }

      container.innerHTML = recent.map(item => this.createHistoryCardHtml(item)).join('');
      this.bindHistoryItemActions(container);
    }

    // --- History View ---
    renderHistoryList() {
      const container = document.getElementById('historyListContainer');
      const searchInput = document.getElementById('historySearchInput');
      const verdictFilter = document.getElementById('historyVerdictFilter');

      if (!container) return;

      const history = StorageService.getHistory();
      const query = searchInput ? searchInput.value.toLowerCase().trim() : '';
      const selectedVerdict = verdictFilter ? verdictFilter.value : 'ALL';

      const filtered = history.filter(item => {
        const matchesQuery = !query ||
          (item.claim && item.claim.toLowerCase().includes(query)) ||
          (item.summary && item.summary.toLowerCase().includes(query));
        const v = (item.verdict || '').toUpperCase();
        const matchesVerdict = selectedVerdict === 'ALL' ||
          (selectedVerdict === 'PARTIALLY TRUE' && (v === 'PARTIALLY TRUE' || v === 'PARTIALLY')) ||
          v === selectedVerdict;
        return matchesQuery && matchesVerdict;
      });

      if (filtered.length === 0) {
        container.innerHTML = `
          <div class="empty-state">
            <svg fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
            <h3>No matching investigations</h3>
            <p>Try clearing your filter or investigating a new claim.</p>
          </div>
        `;
        return;
      }

      container.innerHTML = filtered.map(item => this.createHistoryCardHtml(item)).join('');
      this.bindHistoryItemActions(container);
    }

    createHistoryCardHtml(item) {
      const v = (item.verdict || 'UNVERIFIED').toUpperCase();
      let statusClass = 'UNVERIFIED';
      if (v === 'VERIFIED') statusClass = 'VERIFIED';
      else if (v === 'FALSE') statusClass = 'FALSE';
      else if (v === 'MISLEADING') statusClass = 'MISLEADING';

      const dateStr = item.checkedAt ? new Date(item.checkedAt).toLocaleString() : 'Recent';

      return `
        <div class="history-card" data-id="${SecurityUtils.escapeHtml(item.id)}">
          <div class="history-left">
            <div class="history-meta">
              <span class="badge-status ${statusClass}">${SecurityUtils.escapeHtml(v)}</span>
              <span class="history-date">${SecurityUtils.escapeHtml(dateStr)}</span>
            </div>
            <div class="history-claim-text">${SecurityUtils.escapeHtml(item.claim || 'Untitled Claim')}</div>
          </div>
          <div class="history-actions">
            <button class="btn btn-secondary btn-view-report" data-id="${SecurityUtils.escapeHtml(item.id)}" style="padding: 0.4rem 0.8rem; font-size: 0.78rem;">
              View Report
            </button>
            <button class="btn btn-danger btn-delete-item" data-id="${SecurityUtils.escapeHtml(item.id)}" style="padding: 0.4rem 0.7rem; font-size: 0.78rem;" title="Delete Entry">
              <svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
            </button>
          </div>
        </div>
      `;
    }

    bindHistoryItemActions(container) {
      container.querySelectorAll('.btn-view-report').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-id');
          const history = StorageService.getHistory();
          const found = history.find(item => item.id === id);
          if (found) {
            this.activeReport = found;
            StorageService.setActiveReport(found);
            this.switchView('analyzer');
            this.renderReport(found);
            this.renderEvidenceExplorer(found);
          }
        });
      });

      container.querySelectorAll('.btn-delete-item').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-id');
          StorageService.deleteInvestigation(id);
          this.refreshDashboardKPIs();
          this.renderOverviewRecentList();
          this.renderHistoryList();
          showToast('Investigation removed from local history', 'info');
        });
      });
    }

    // --- Settings Management & Backend Test ---
    initSettingsControls() {
      const settings = StorageService.getSettings();

      const inputBackendUrl = document.getElementById('settingBackendUrl');
      const selectAiProvider = document.getElementById('settingAiProvider');
      const inputModelId = document.getElementById('settingModelId');
      const selectVerificationMode = document.getElementById('settingVerificationMode');
      const selectSourcePrioritization = document.getElementById('settingSourcePrioritization');
      const selectDetailLevel = document.getElementById('settingDetailLevel');

      if (inputBackendUrl) inputBackendUrl.value = settings.backendUrl;
      if (selectAiProvider) selectAiProvider.value = settings.provider;
      if (inputModelId) inputModelId.value = settings.model;
      if (selectVerificationMode) selectVerificationMode.value = settings.verificationMode;
      if (selectSourcePrioritization) selectSourcePrioritization.value = settings.sourcePrioritization;
      if (selectDetailLevel) selectDetailLevel.value = settings.detailLevel;

      // Save Settings
      const btnSave = document.getElementById('btnSaveSettings');
      if (btnSave) {
        btnSave.addEventListener('click', () => {
          const updated = {
            backendUrl: (inputBackendUrl ? inputBackendUrl.value.trim() : DEFAULT_SETTINGS.backendUrl) || DEFAULT_SETTINGS.backendUrl,
            provider: selectAiProvider ? selectAiProvider.value : 'gemini',
            model: inputModelId ? inputModelId.value.trim() : '',
            verificationMode: selectVerificationMode ? selectVerificationMode.value : 'standard',
            sourcePrioritization: selectSourcePrioritization ? selectSourcePrioritization.value : 'official_first',
            detailLevel: selectDetailLevel ? selectDetailLevel.value : 'comprehensive',
            theme: document.documentElement.getAttribute('data-theme') || 'dark'
          };
          StorageService.saveSettings(updated);
          showToast('Settings saved successfully', 'success');
          this.checkBackendHealth();
        });
      }

      // Reset Defaults
      const btnReset = document.getElementById('btnResetSettings');
      if (btnReset) {
        btnReset.addEventListener('click', () => {
          StorageService.saveSettings(DEFAULT_SETTINGS);
          if (inputBackendUrl) inputBackendUrl.value = DEFAULT_SETTINGS.backendUrl;
          if (selectAiProvider) selectAiProvider.value = DEFAULT_SETTINGS.provider;
          if (inputModelId) inputModelId.value = DEFAULT_SETTINGS.model;
          if (selectVerificationMode) selectVerificationMode.value = DEFAULT_SETTINGS.verificationMode;
          if (selectSourcePrioritization) selectSourcePrioritization.value = DEFAULT_SETTINGS.sourcePrioritization;
          if (selectDetailLevel) selectDetailLevel.value = DEFAULT_SETTINGS.detailLevel;
          showToast('Reset to default settings', 'info');
          this.checkBackendHealth();
        });
      }

      // Test Connection Button
      const btnTest = document.getElementById('btnTestBackendConnection');
      if (btnTest) {
        btnTest.addEventListener('click', () => {
          this.checkBackendHealth(true);
        });
      }

      // History Search & Filter listeners
      const historySearch = document.getElementById('historySearchInput');
      const historyFilter = document.getElementById('historyVerdictFilter');
      if (historySearch) historySearch.addEventListener('input', () => this.renderHistoryList());
      if (historyFilter) historyFilter.addEventListener('change', () => this.renderHistoryList());

      // Export All History JSON
      const btnExportAll = document.getElementById('btnExportAllHistory');
      if (btnExportAll) {
        btnExportAll.addEventListener('click', () => this.exportAllHistoryJson());
      }

      // Clear All History
      const btnClearAll = document.getElementById('btnClearAllHistory');
      if (btnClearAll) {
        btnClearAll.addEventListener('click', () => {
          if (confirm('Are you sure you want to clear your local investigation history? This cannot be undone.')) {
            StorageService.clearHistory();
            this.refreshDashboardKPIs();
            this.renderOverviewRecentList();
            this.renderHistoryList();
            showToast('Investigation history cleared', 'info');
          }
        });
      }
    }

    async checkBackendHealth(showFeedback = false) {
      const settings = StorageService.getSettings();
      const backendUrl = settings.backendUrl.replace(/\/+$/, '');

      const statusDot = document.getElementById('backendStatusDot');
      const statusText = document.getElementById('backendStatusText');
      const pBackendDot = document.getElementById('pipelineBackendDot');
      const pBackendStatus = document.getElementById('pipelineBackendStatus');
      const pAiDot = document.getElementById('pipelineAiDot');
      const pAiStatus = document.getElementById('pipelineAiStatus');
      const pSearchDot = document.getElementById('pipelineSearchDot');
      const pSearchStatus = document.getElementById('pipelineSearchStatus');

      if (statusText) statusText.textContent = 'Connecting...';
      if (pBackendStatus) pBackendStatus.textContent = 'Pinging...';

      try {
        const res = await fetch(`${backendUrl}/api/health`, {
          method: 'GET',
          headers: { 'Accept': 'application/json' }
        });

        if (res.ok) {
          const data = await res.json();
          if (statusDot) {
            statusDot.className = 'status-dot online';
          }
          if (statusText) statusText.textContent = 'Backend: Online';

          if (pBackendDot) pBackendDot.className = 'status-dot online';
          if (pBackendStatus) pBackendStatus.textContent = 'Connected (v' + (data.version || '1.0') + ')';

          // AI status
          if (data.aiConfigured) {
            if (pAiDot) pAiDot.className = 'status-dot online';
            if (pAiStatus) pAiStatus.textContent = `Configured (${settings.provider})`;
          } else {
            if (pAiDot) pAiDot.className = 'status-dot offline';
            if (pAiStatus) pAiStatus.textContent = 'Key Missing in .env';
          }

          // Search status
          if (data.searchConfigured) {
            if (pSearchDot) pSearchDot.className = 'status-dot online';
            if (pSearchStatus) pSearchStatus.textContent = 'Active (Tavily/Brave)';
          } else {
            if (pSearchDot) pSearchDot.className = 'status-dot offline';
            if (pSearchStatus) pSearchStatus.textContent = 'AI-Only Fallback';
          }

          if (showFeedback) {
            showToast(`Backend connection verified (${data.service})`, 'success');
          }
        } else {
          throw new Error(`HTTP ${res.status}`);
        }
      } catch (err) {
        if (statusDot) statusDot.className = 'status-dot offline';
        if (statusText) statusText.textContent = 'Backend: Disconnected';

        if (pBackendDot) pBackendDot.className = 'status-dot offline';
        if (pBackendStatus) pBackendStatus.textContent = 'Offline';

        if (pAiDot) pAiDot.className = 'status-dot offline';
        if (pAiStatus) pAiStatus.textContent = 'Unavailable';

        if (pSearchDot) pSearchDot.className = 'status-dot offline';
        if (pSearchStatus) pSearchStatus.textContent = 'Unavailable';

        if (showFeedback) {
          showToast(`Cannot reach backend at ${backendUrl}. Ensure uvicorn is running.`, 'error');
        }
      }
    }

    // --- Export & Copy Helpers ---
    copyReportToClipboard() {
      if (!this.activeReport) {
        showToast('No active report to copy', 'error');
        return;
      }
      const r = this.activeReport;
      const text = [
        `================================================================================`,
        `TRUSTNEWS AI — EVIDENCE VERIFICATION REPORT`,
        `================================================================================`,
        `CLAIM: ${r.claim}`,
        `VERDICT: ${r.verdict}`,
        `CONFIDENCE: ${r.confidence}`,
        `SOURCE MODE: ${r.sourceMode || 'N/A'}`,
        `DATE CHECKED: ${r.checkedAt || new Date().toISOString()}`,
        ``,
        `EXECUTIVE SUMMARY:`,
        `${r.summary}`,
        ``,
        `EVIDENCE REASONING:`,
        `${r.reasoning}`,
        ``,
        `ATOMIC CLAIMS:`,
        ...(Array.isArray(r.claims) ? r.claims.map(c => ` - [${c.status}] ${c.claim}: ${c.explanation}`) : []),
        ``,
        `SUPPORTING EVIDENCE (${(r.supportingEvidence || []).length}):`,
        ...(Array.isArray(r.supportingEvidence) ? r.supportingEvidence.map(e => ` - [${e.publisher}] ${e.title} (${e.url})`) : []),
        ``,
        `CONTRADICTING EVIDENCE (${(r.contradictingEvidence || []).length}):`,
        ...(Array.isArray(r.contradictingEvidence) ? r.contradictingEvidence.map(e => ` - [${e.publisher}] ${e.title} (${e.url})`) : []),
        ``,
        `LIMITATIONS:`,
        ...(Array.isArray(r.limitations) ? r.limitations.map(l => ` - ${l}`) : []),
        `================================================================================`
      ].join('\n');

      navigator.clipboard.writeText(text).then(() => {
        showToast('Report copied to clipboard', 'success');
      }).catch(err => {
        showToast('Failed to copy text', 'error');
      });
    }

    exportActiveReportJson() {
      if (!this.activeReport) {
        showToast('No active report to export', 'error');
        return;
      }
      const jsonStr = JSON.stringify(this.activeReport, null, 2);
      this.downloadBlob(jsonStr, `trustnews-report-${Date.now()}.json`, 'application/json');
      showToast('Exported report JSON file', 'success');
    }

    exportAllHistoryJson() {
      const history = StorageService.getHistory();
      if (history.length === 0) {
        showToast('History is empty', 'error');
        return;
      }
      const jsonStr = JSON.stringify(history, null, 2);
      this.downloadBlob(jsonStr, `trustnews-history-${Date.now()}.json`, 'application/json');
      showToast('Exported full history JSON file', 'success');
    }

    downloadBlob(content, filename, contentType) {
      const blob = new Blob([content], { type: contentType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }
  }

  // Initialize and mount to window for debug / demo access
  document.addEventListener('DOMContentLoaded', () => {
    window.__trustNewsApp = new AppController();
  });

})();
