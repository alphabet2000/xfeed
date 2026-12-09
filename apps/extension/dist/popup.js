/* xfeed Desktop Extension Popup */
(() => {
"use strict";

// --- packages/engine/src/defaults.ts ---
const STOPWORDS = new Set([
  "the", "and", "for", "that", "this", "with", "from", "your", "have", "just",
  "about", "into", "what", "when", "where", "which", "their", "there", "they",
  "them", "then", "than", "been", "being", "were", "will", "would", "could",
  "should", "more", "most", "some", "such", "only", "also", "very", "here",
  "http", "https", "tco", "com", "www", "you", "are", "not", "but", "all",
  "can", "out", "one", "get", "like", "know", "really", "think", "going"
]);
const DEFAULT_FEED_PHILOSOPHY =
  "Keep genuine human posts—whether informative, casual/funny, or a brief reply showing the other side of an opinion. Filter out engagement farming, reply-bait, rage-bait, DM funnels, and off-taste noise—even from authors I otherwise like.";
function normalizeHandle(raw        )         {
  return raw.trim().replace(/^@+/, "").toLowerCase();
}
function generateId()         {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
function extractTerms(text        , hashtags           = [])           {
  const found = new Set        ();
  for (const tag of hashtags) {
    const clean = tag.trim().replace(/^#+/, "").toLowerCase();
    if (clean.length >= 2) {
      found.add(`#${clean}`);
    }
  }
  const cleaned = text
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[^a-z0-9_#\s]/g, " ");
  for (const token of cleaned.split(/\s+/)) {
    if (token.length >= 4 && !STOPWORDS.has(token) && !/^\d+$/.test(token)) {
      found.add(token);
      if (found.size >= 14) break;
    }
  }
  return Array.from(found);
}
function createDefaultTasteProfile()               {
  return {
    philosophy: DEFAULT_FEED_PHILOSOPHY,
    learnedRules: [],
    aiJudgeEnabled: true,
    reflectCadence: "weekly",
  };
}
function createDefaultLearnedModel(
  nowIso         = new Date().toISOString(),
)                     {
  return {
    version: 1,
    trainedOnCount: 0,
    bias: 0,
    featureWeights: {},
    scorerWeights: {
      tasteJudge: 1.0,
      learnedModel: 1.0,
      authorWeights: 1.0,
      keywordRules: 1.0,
    },
    updatedAt: nowIso,
  };
}
function ensureProfileDefaults(partial                                )                {
  const base = createDefaultProfile();
  if (!partial) return base;
  return {
    ...base,
    ...partial,
    contentFilters: {
      ...base.contentFilters,
      ...(partial.contentFilters ?? {}),
    },
    thresholds: {
      ...base.thresholds,
      ...(partial.thresholds ?? {}),
    },
    uiOptions: {
      ...base.uiOptions,
      ...(partial.uiOptions ?? {}),
    },
    tasteProfile: {
      ...base.tasteProfile,
      ...(partial.tasteProfile ?? {}),
      learnedRules: Array.isArray(partial.tasteProfile?.learnedRules)
        ? partial.tasteProfile.learnedRules
        : base.tasteProfile.learnedRules,
    },
    learnedModel: {
      ...base.learnedModel,
      ...(partial.learnedModel ?? {}),
      featureWeights: {
        ...(partial.learnedModel?.featureWeights ?? {}),
      },
      embeddingHead: partial.learnedModel?.embeddingHead ?? null,
      scorerWeights: {
        ...base.learnedModel.scorerWeights,
        ...(partial.learnedModel?.scorerWeights ?? {}),
      },
    },
    storySnoozes: Array.isArray(partial.storySnoozes) ? partial.storySnoozes : [],
  };
}
function createDefaultProfile(nowIso         = new Date().toISOString())                {
  return {
    version: 1,
    revision: 1,
    updatedAt: nowIso,
    rules: [],
    authorWeights: {},
    contentFilters: {
      hidePromoted: true,
      hideReposts: false,
      hideLinksOnly: false,
      hideShortPostsBelow: 0,
    },
    thresholds: {
      hideBelow: -6,
      collapseBelow: -3.5,
      boostAbove: 2.5,
    },
    uiOptions: {
      enabled: true,
      displayMode: "collapse",
      showScoreBadge: true,
      forwardNotInterestedToX: true,
      observeNativeXFeedback: true,
      hideRightSidebar: true,
      wideTimeline: true,
      dedupeRepeatedStories: false,
    },
    tasteProfile: createDefaultTasteProfile(),
    learnedModel: createDefaultLearnedModel(nowIso),
    storySnoozes: [],
    customScorerConfig: {},
  };
}
function createDefaultSyncConfig()             {
  return {
    endpointUrl: "",
    apiToken: "",
    enabled: false,
    deviceId: generateId(),
  };
}

// --- apps/extension/src/storage.ts ---
const STORAGE_KEYS = {
  profile: "xfeed_profile",
  feedbackHistory: "xfeed_feedback_history",
  pendingFeedback: "xfeed_pending_feedback",
  syncConfig: "xfeed_sync_config",
  lastSyncedAt: "xfeed_last_synced_at",
  lastSyncStatus: "xfeed_last_sync_status",
}         ;
async function loadExtensionStore()                                  {
  const raw = await chrome.storage.local.get(Object.values(STORAGE_KEYS));
  const profile = (raw[STORAGE_KEYS.profile]                             ) ?? createDefaultProfile();
  const feedbackHistory = (raw[STORAGE_KEYS.feedbackHistory]                               ) ?? [];
  const pendingFeedback = (raw[STORAGE_KEYS.pendingFeedback]                               ) ?? [];
  const syncConfig =
    (raw[STORAGE_KEYS.syncConfig]                          ) ?? createDefaultSyncConfig();
  const lastSyncedAt = raw[STORAGE_KEYS.lastSyncedAt]                      ;
  const lastSyncStatus = raw[STORAGE_KEYS.lastSyncStatus]                      ;

  if (!raw[STORAGE_KEYS.profile] || !raw[STORAGE_KEYS.syncConfig]) {
    await chrome.storage.local.set({
      [STORAGE_KEYS.profile]: profile,
      [STORAGE_KEYS.syncConfig]: syncConfig,
    });
  }

  return {
    profile,
    feedbackHistory,
    pendingFeedback,
    syncConfig,
    lastSyncedAt,
    lastSyncStatus,
  };
}
async function saveExtensionProfile(profile               )                {
  await chrome.storage.local.set({ [STORAGE_KEYS.profile]: profile });
}
async function saveExtensionFeedback(
  event               ,
  profile               ,
  feedbackHistory                 ,
)                {
  const raw = await chrome.storage.local.get([STORAGE_KEYS.pendingFeedback]);
  const existingPending = (raw[STORAGE_KEYS.pendingFeedback]                               ) ?? [];
  await chrome.storage.local.set({
    [STORAGE_KEYS.profile]: profile,
    [STORAGE_KEYS.feedbackHistory]: feedbackHistory,
    [STORAGE_KEYS.pendingFeedback]: [...existingPending, event].slice(-500),
  });
}
async function saveExtensionSyncConfig(syncConfig            )                {
  await chrome.storage.local.set({ [STORAGE_KEYS.syncConfig]: syncConfig });
}
async function saveSyncOutcome(patch   
                          
                                    
                                    
                        
                         
 )                {
  const items                          = {
    [STORAGE_KEYS.lastSyncStatus]: patch.lastSyncStatus,
  };
  if (patch.profile) items[STORAGE_KEYS.profile] = patch.profile;
  if (patch.feedbackHistory) items[STORAGE_KEYS.feedbackHistory] = patch.feedbackHistory;
  if (patch.pendingFeedback) items[STORAGE_KEYS.pendingFeedback] = patch.pendingFeedback;
  if (patch.lastSyncedAt) items[STORAGE_KEYS.lastSyncedAt] = patch.lastSyncedAt;
  await chrome.storage.local.set(items);
}

// --- apps/extension/src/popup/popup.ts ---
let currentProfile               ;
let currentFeedback                  = [];
let currentSync            ;

function byId                       (id        )    {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el     ;
}

async function commitProfile(mutator                                     )                {
  const next = mutator(currentProfile);
  currentProfile = {
    ...next,
    revision: currentProfile.revision + 1,
    updatedAt: new Date().toISOString(),
  };
  await saveExtensionProfile(currentProfile);
  renderAll();
  void chrome.runtime.sendMessage({ type: "XFEED_SYNC_NOW" });
}

function renderRules()       {
  const list = byId                  ("rules-list");
  list.innerHTML = "";
  if (currentProfile.rules.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = "No keyword rules yet.";
    list.appendChild(empty);
    return;
  }

  for (const rule of currentProfile.rules) {
    const li = document.createElement("li");
    const left = document.createElement("span");
    const cls = rule.weight >= 0 ? "badge-pos" : "badge-neg";
    const sign = rule.weight >= 0 ? "+" : "";
    left.innerHTML = `${rule.isRegex ? "/" : ""}${escapeHtml(rule.pattern)}${rule.isRegex ? "/" : ""} <span class="${cls}">(${sign}${rule.weight})</span>`;

    const del = document.createElement("button");
    del.type = "button";
    del.className = "danger";
    del.textContent = "×";
    del.addEventListener("click", () => {
      void commitProfile((p) => ({
        ...p,
        rules: p.rules.filter((r) => r.id !== rule.id),
      }));
    });

    li.append(left, del);
    list.appendChild(li);
  }
}

function renderAuthors()       {
  const list = byId                  ("authors-list");
  list.innerHTML = "";
  const entries = Object.entries(currentProfile.authorWeights).sort(
    (a, b) => a[1] - b[1],
  );
  if (entries.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = "No author adjustments yet.";
    list.appendChild(empty);
    return;
  }

  for (const [handle, weight] of entries.slice(0, 15)) {
    const li = document.createElement("li");
    const left = document.createElement("span");
    const cls = weight >= 0 ? "badge-pos" : "badge-neg";
    const sign = weight >= 0 ? "+" : "";
    const tag = weight <= -10 ? "MUTED" : `${sign}${weight.toFixed(1)}`;
    left.innerHTML = `@${escapeHtml(handle)} <span class="${cls}">${tag}</span>`;

    const reset = document.createElement("button");
    reset.type = "button";
    reset.className = "danger";
    reset.textContent = "Reset";
    reset.addEventListener("click", () => {
      void commitProfile((p) => {
        const nextWeights = { ...p.authorWeights };
        delete nextWeights[handle];
        return { ...p, authorWeights: nextWeights };
      });
    });

    li.append(left, reset);
    list.appendChild(li);
  }
}

function renderFeedback()       {
  const list = byId                  ("feedback-list");
  list.innerHTML = "";
  if (currentFeedback.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = "No feedback recorded yet.";
    list.appendChild(empty);
    return;
  }

  for (const ev of currentFeedback.slice(0, 8)) {
    const li = document.createElement("li");
    const xTag = ev.syncedToX ? " · synced to X" : "";
    li.textContent = `@${ev.authorHandle} — ${ev.action} (${ev.sourceClient}${xTag})`;
    list.appendChild(li);
  }
}

function renderLearnedRules()       {
  const list = byId                  ("learned-rules-list");
  list.innerHTML = "";
  const rules = currentProfile.tasteProfile.learnedRules;
  if (rules.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = "Click Reflect / Learn Now after rating a few posts.";
    list.appendChild(empty);
    return;
  }
  rules.forEach((ruleText, idx) => {
    const li = document.createElement("li");
    const span = document.createElement("span");
    span.textContent = ruleText;
    const del = document.createElement("button");
    del.type = "button";
    del.className = "danger";
    del.textContent = "×";
    del.addEventListener("click", () => {
      void commitProfile((p) => ({
        ...p,
        tasteProfile: {
          ...p.tasteProfile,
          learnedRules: p.tasteProfile.learnedRules.filter((_, i) => i !== idx),
        },
      }));
    });
    li.append(span, del);
    list.appendChild(li);
  });
}

function renderAll()       {
  currentProfile = ensureProfileDefaults(currentProfile);
  byId                  ("opt-enabled").checked = currentProfile.uiOptions.enabled;
  byId                   ("opt-display-mode").value = currentProfile.uiOptions.displayMode;
  byId                  ("opt-hide-promoted").checked = currentProfile.contentFilters.hidePromoted;
  byId                  ("opt-hide-reposts").checked = currentProfile.contentFilters.hideReposts;
  byId                  ("opt-forward-x").checked = currentProfile.uiOptions.forwardNotInterestedToX;
  byId                  ("opt-score-badge").checked = currentProfile.uiOptions.showScoreBadge;
  byId                  ("opt-hide-sidebar").checked = currentProfile.uiOptions.hideRightSidebar;
  byId                  ("opt-wide-timeline").checked = currentProfile.uiOptions.wideTimeline;
  byId                  ("opt-dedupe-stories").checked = currentProfile.uiOptions.dedupeRepeatedStories;
  byId                  ("opt-ai-judge").checked = currentProfile.tasteProfile.aiJudgeEnabled;
  byId                     ("taste-philosophy").value = currentProfile.tasteProfile.philosophy;

  byId                  ("sync-url").value = currentSync.endpointUrl;
  byId                  ("sync-token").value = currentSync.apiToken;
  byId                  ("sync-enabled").checked = currentSync.enabled;

  renderLearnedRules();
  renderRules();
  renderAuthors();
  renderFeedback();
}

function escapeHtml(text        )         {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

async function initPopup()                {
  const store = await loadExtensionStore();
  currentProfile = store.profile;
  currentFeedback = store.feedbackHistory;
  currentSync = store.syncConfig;
  renderAll();

  const statusEl = byId                ("sync-status");
  if (store.lastSyncStatus) {
    statusEl.textContent = store.lastSyncedAt
      ? `${store.lastSyncStatus} · ${new Date(store.lastSyncedAt).toLocaleTimeString()}`
      : store.lastSyncStatus;
  }

  byId                  ("opt-enabled").addEventListener("change", (e) => {
    const checked = (e.target                    ).checked;
    void commitProfile((p) => ({
      ...p,
      uiOptions: { ...p.uiOptions, enabled: checked },
    }));
  });

  byId                   ("opt-display-mode").addEventListener("change", (e) => {
    const mode = (e.target                     ).value                       ;
    void commitProfile((p) => ({
      ...p,
      uiOptions: { ...p.uiOptions, displayMode: mode },
    }));
  });

  byId                  ("opt-hide-promoted").addEventListener("change", (e) => {
    const checked = (e.target                    ).checked;
    void commitProfile((p) => ({
      ...p,
      contentFilters: { ...p.contentFilters, hidePromoted: checked },
    }));
  });

  byId                  ("opt-hide-reposts").addEventListener("change", (e) => {
    const checked = (e.target                    ).checked;
    void commitProfile((p) => ({
      ...p,
      contentFilters: { ...p.contentFilters, hideReposts: checked },
    }));
  });

  byId                  ("opt-forward-x").addEventListener("change", (e) => {
    const checked = (e.target                    ).checked;
    void commitProfile((p) => ({
      ...p,
      uiOptions: { ...p.uiOptions, forwardNotInterestedToX: checked },
    }));
  });

  byId                  ("opt-score-badge").addEventListener("change", (e) => {
    const checked = (e.target                    ).checked;
    void commitProfile((p) => ({
      ...p,
      uiOptions: { ...p.uiOptions, showScoreBadge: checked },
    }));
  });

  byId                  ("opt-hide-sidebar").addEventListener("change", (e) => {
    const checked = (e.target                    ).checked;
    void commitProfile((p) => ({
      ...p,
      uiOptions: { ...p.uiOptions, hideRightSidebar: checked },
    }));
  });

  byId                  ("opt-wide-timeline").addEventListener("change", (e) => {
    const checked = (e.target                    ).checked;
    void commitProfile((p) => ({
      ...p,
      uiOptions: { ...p.uiOptions, wideTimeline: checked },
    }));
  });

  byId                  ("opt-dedupe-stories").addEventListener("change", (e) => {
    const checked = (e.target                    ).checked;
    void commitProfile((p) => ({
      ...p,
      uiOptions: { ...p.uiOptions, dedupeRepeatedStories: checked },
    }));
  });

  byId                  ("opt-ai-judge").addEventListener("change", (e) => {
    const checked = (e.target                    ).checked;
    void commitProfile((p) => ({
      ...p,
      tasteProfile: { ...p.tasteProfile, aiJudgeEnabled: checked },
    }));
  });

  byId                   ("btn-save-philosophy").addEventListener("click", () => {
    const text = byId                     ("taste-philosophy").value.trim();
    if (!text) return;
    void commitProfile((p) => ({
      ...p,
      tasteProfile: { ...p.tasteProfile, philosophy: text },
    }));
  });

  byId                   ("btn-reflect-now").addEventListener("click", async () => {
    const resp = (await chrome.runtime.sendMessage({
      type: "XFEED_REFLECT_TASTE",
    }))                                           ;
    if (Array.isArray(resp?.learnedRules)) {
      await commitProfile((p) => ({
        ...p,
        tasteProfile: { ...p.tasteProfile, learnedRules: resp.learnedRules  },
      }));
    }
  });

  byId                 ("rule-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const patternInput = byId                  ("rule-pattern");
    const weightSelect = byId                   ("rule-weight");
    const regexCheck = byId                  ("rule-regex");
    const pattern = patternInput.value.trim();
    if (!pattern) return;

    const weight = Number(weightSelect.value);
    const isRegex = regexCheck.checked;
    patternInput.value = "";
    regexCheck.checked = false;

    void commitProfile((p) => ({
      ...p,
      rules: [
        {
          id: generateId(),
          pattern,
          isRegex,
          weight,
          enabled: true,
        },
        ...p.rules,
      ],
    }));
  });

  byId                   ("btn-save-sync").addEventListener("click", async () => {
    currentSync = {
      ...currentSync,
      endpointUrl: byId                  ("sync-url").value.trim(),
      apiToken: byId                  ("sync-token").value.trim(),
      enabled: byId                  ("sync-enabled").checked,
    };
    await saveExtensionSyncConfig(currentSync);
    statusEl.textContent = "Sync settings saved.";
  });

  byId                   ("btn-sync-now").addEventListener("click", async () => {
    currentSync = {
      ...currentSync,
      endpointUrl: byId                  ("sync-url").value.trim(),
      apiToken: byId                  ("sync-token").value.trim(),
      enabled: byId                  ("sync-enabled").checked,
    };
    await saveExtensionSyncConfig(currentSync);
    statusEl.textContent = "Syncing...";
    const response = (await chrome.runtime.sendMessage({
      type: "XFEED_SYNC_NOW",
    }))                                                 ;
    statusEl.textContent = response?.status ?? "Done";
    const refreshed = await loadExtensionStore();
    currentProfile = refreshed.profile;
    currentFeedback = refreshed.feedbackHistory;
    renderAll();
  });
}

void initPopup();

})();
