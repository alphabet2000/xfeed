/* xfeed Desktop Extension Content Script */
(() => {
"use strict";

// --- packages/x-adapter/src/bridge.ts ---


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

// --- packages/x-adapter/src/extractor.ts ---
function getFocalStatusId(loc           = window.location)                {
  const match = loc.pathname.match(/^\/[^/]+\/status\/(\d+)/i);
  return match?.[1] ?? null;
}
function isAuthRoute(loc           = window.location)          {
  const pathname = loc.pathname.toLowerCase();
  return (
    pathname === "/login" ||
    pathname.startsWith("/login/") ||
    pathname.startsWith("/i/flow/login") ||
    pathname.startsWith("/i/flow/signup") ||
    pathname.startsWith("/i/flow/password_reset") ||
    pathname.startsWith("/i/oauth2") ||
    pathname.startsWith("/account/access") ||
    pathname === "/logout"
  );
}
function detectSourceFeed(loc           = window.location)             {
  const pathname = loc.pathname.toLowerCase();
  if (pathname === "/home" || pathname === "/") {
    const selectedTab = document.querySelector             (
      '[role="tablist"] [role="tab"][aria-selected="true"]',
    );
    const label = (selectedTab?.textContent ?? "").trim().toLowerCase();
    if (label.includes("following")) return "following";
    return "for_you";
  }
  if (/^\/[^/]+\/status\/\d+/i.test(pathname)) return "post_detail";
  if (pathname.startsWith("/search") || pathname.startsWith("/hashtag/")) return "search";
  if (pathname.includes("/lists/")) return "list";
  if (/^\/[a-z0-9_]+(\/|$)/i.test(pathname)) return "profile";
  return "other";
}

function extractStatusId(article             )                {
  const timeLink = article.querySelector                   ('a[href*="/status/"] time')?.closest("a");
  const candidateLinks                      = [];
  if (timeLink) candidateLinks.push(timeLink);
  article.querySelectorAll                   ('a[href*="/status/"]').forEach((a) => {
    candidateLinks.push(a);
  });

  for (const link of candidateLinks) {
    const match = link.getAttribute("href")?.match(/\/status\/(\d+)/);
    if (match?.[1]) return match[1];
  }
  return null;
}

function extractAuthor(article             )                                   {
  const userNameBlock = article.querySelector             ('[data-testid="User-Name"]');
  if (userNameBlock) {
    const links = Array.from(userNameBlock.querySelectorAll                   ("a[href^='/']"));
    let handle = "";
    let name = "";
    for (const link of links) {
      const href = link.getAttribute("href") ?? "";
      const text = (link.textContent ?? "").trim();
      if (!handle && /^\/[A-Za-z0-9_]+$/.test(href)) {
        handle = normalizeHandle(href.slice(1));
      }
      if (!name && text && !text.startsWith("@")) {
        name = text;
      }
    }
    if (handle) return { handle, name: name || handle };
  }

  const statusHref = article
    .querySelector                   ('a[href*="/status/"]')
    ?.getAttribute("href");
  const fallbackMatch = statusHref?.match(/^\/([A-Za-z0-9_]+)\/status\//);
  const handle = fallbackMatch?.[1] ? normalizeHandle(fallbackMatch[1]) : "unknown";
  return { handle, name: handle };
}

function detectPromoted(article             )          {
  // Note: X reuses [data-testid="placementTracking"] on regular GIF/video players,
  // so only treat a post as promoted when an explicit Ad / Promoted badge is present.
  const spans = article.querySelectorAll                 ("span");
  for (const span of spans) {
    if (span.closest('[data-testid="tweetText"]')) continue;
    if (span.closest('[data-testid="User-Name"]')) continue;
    const text = (span.textContent ?? "").trim();
    if (text === "Ad" || text === "Promoted" || text.startsWith("Promoted by ")) {
      return true;
    }
  }
  return false;
}

const candidateCache = new WeakMap 
              
                                                                        
 ();
function extractPostCandidate(article             )                       {
  const id = extractStatusId(article);
  const firstTextEl = article.querySelector             ('[data-testid="tweetText"]');
  const firstTextLen = firstTextEl?.textContent?.length ?? 0;
  const pathname = window.location.pathname;

  if (id) {
    const cached = candidateCache.get(article);
    if (
      cached &&
      cached.id === id &&
      cached.textLen === firstTextLen &&
      cached.pathname === pathname
    ) {
      return cached.post;
    }
  }

  const isPromoted = detectPromoted(article);

  // Promoted cards sometimes omit a /status/<id> link; synthesize a stable key from text + author.
  const author = extractAuthor(article);
  const textNodes = Array.from(
    article.querySelectorAll             ('[data-testid="tweetText"]'),
  );
  const mainText = (textNodes[0]?.textContent ?? "").trim();
  const quotedText = textNodes.length > 1 ? (textNodes[1]?.textContent ?? "").trim() : undefined;

  const finalId =
    id ??
    (isPromoted
      ? `ad:${author.handle}:${mainText.slice(0, 32)}`
      : null);
  if (!finalId) return null;

  const socialContext = (
    article.querySelector             ('[data-testid="socialContext"]')?.textContent ?? ""
  ).trim();
  const isRepost = /reposted|retweeted/i.test(socialContext);
  const repostedBy = isRepost
    ? socialContext.replace(/\s*(reposted|retweeted).*$/i, "").trim()
    : undefined;

  const hashtags           = [];
  article.querySelectorAll                   ('a[href^="/hashtag/"]').forEach((a) => {
    const tag = (a.textContent ?? "").replace(/^#/, "").trim();
    if (tag) hashtags.push(tag);
  });

  const links           = [];
  article.querySelectorAll                   ('a[href^="https://"], a[href^="http://"]').forEach((a) => {
    const href = a.href;
    if (href && !href.startsWith("https://x.com/") && !href.startsWith("https://twitter.com/")) {
      links.push(href);
    }
  });

  const hasMedia = Boolean(
    article.querySelector('[data-testid="tweetPhoto"], [data-testid="card.wrapper"], video'),
  );
  const hasVideo = Boolean(article.querySelector('video, [data-testid="videoPlayer"]'));
  const timestamp =
    article.querySelector                 ("time")?.getAttribute("datetime") ?? undefined;

  const post                = {
    id: finalId,
    authorHandle: author.handle,
    authorName: author.name,
    text: mainText,
    isRepost,
    repostedBy,
    isQuote: Boolean(quotedText),
    quotedText,
    isPromoted,
    hasMedia,
    hasVideo,
    links,
    hashtags,
    sourceFeed: detectSourceFeed(),
    timestamp,
  };
  candidateCache.set(article, {
    id: finalId,
    textLen: firstTextLen,
    pathname,
    post,
  });
  return post;
}

// --- packages/x-adapter/src/xFeedback.ts ---
let syntheticMenuActiveUntil = 0;

function sleep(ms        )                {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function findNotInterestedMenuItem()                     {
  const items = document.querySelectorAll             (
    '[role="menu"] [role="menuitem"], #layers [role="menuitem"]',
  );
  for (const item of items) {
    const text = (item.innerText ?? item.textContent ?? "").trim().toLowerCase();
    if (
      text.includes("not interested in this post") ||
      text.includes("not interested in this") ||
      text.includes("show less often") ||
      text === "not interested"
    ) {
      return item;
    }
  }
  return null;
}

/**
 * Programmatically clicks X's native "..." caret menu on the tweet and selects
 * "Not interested in this post" so X's own algorithm receives the exact same signal.
 */
async function triggerNativeNotInterested(article             )                   {
  const caret = article.querySelector             ('[data-testid="caret"]');
  if (!caret) return false;

  // If the article is currently collapsed (display: none), temporarily give it layout invisibly
  // so X's caret click handler and popover positioning work reliably.
  const wasCollapsedAttr = article.getAttribute("data-xfeed-state");
  const hadCollapsedClass = article.classList.contains("xfeed-collapsed-article");
  const prevDisplay = article.style.getPropertyValue("display");
  const prevDisplayPriority = article.style.getPropertyPriority("display");
  const prevVisibility = article.style.visibility;
  const prevPosition = article.style.position;
  const prevPointer = article.style.pointerEvents;
  const needsTempReveal =
    wasCollapsedAttr === "collapsed" || hadCollapsedClass || prevDisplay === "none";

  if (needsTempReveal) {
    article.removeAttribute("data-xfeed-state");
    article.classList.remove("xfeed-collapsed-article");
    article.style.removeProperty("display");
    article.style.visibility = "hidden";
    article.style.position = "relative";
    article.style.pointerEvents = "none";
  }

  try {
    syntheticMenuActiveUntil = Date.now() + 1400;
    caret.click();

    const deadline = Date.now() + 750;
    while (Date.now() < deadline) {
      await sleep(45);
      const menuItem = findNotInterestedMenuItem();
      if (menuItem) {
        syntheticMenuActiveUntil = Date.now() + 600;
        menuItem.click();
        return true;
      }
    }

    // Close the menu cleanly if "Not interested" was not present (e.g., own post)
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }),
    );
    return false;
  } finally {
    if (needsTempReveal && article.isConnected) {
      article.style.visibility = prevVisibility;
      article.style.position = prevPosition;
      article.style.pointerEvents = prevPointer;
      if (wasCollapsedAttr) article.setAttribute("data-xfeed-state", wasCollapsedAttr);
      if (hadCollapsedClass) article.classList.add("xfeed-collapsed-article");
      if (prevDisplay) {
        article.style.setProperty("display", prevDisplay, prevDisplayPriority);
      }
    }
  }
}

function findShowFewerFromAuthorButton(authorHandle        )                     {
  const handleLower = authorHandle.trim().replace(/^@+/, "").toLowerCase();
  const cells = document.querySelectorAll             ('[data-testid="cellInnerDiv"]');
  let fallbackMatch                     = null;

  for (const cell of cells) {
    if (cell.querySelector('article[data-testid="tweet"]')) continue;
    const candidates = cell.querySelectorAll             ('button, [role="button"], a');
    for (const el of candidates) {
      if (el.closest(".xfeed-native-stub")) continue;
      const text = (el.textContent ?? "").trim().toLowerCase();
      if (
        text.includes("show fewer posts from") ||
        text.includes("see fewer posts from") ||
        text.includes("show less from")
      ) {
        if (handleLower && text.includes(`@${handleLower}`)) {
          return el;
        }
        if (!fallbackMatch) fallbackMatch = el;
      }
    }
  }
  return fallbackMatch;
}

/**
 * Programmatically clicks X's native "Not interested in this post" AND then clicks
 * X's follow-up "Show fewer posts from @author" button in the confirmation stub.
 */
async function triggerNativeLessAuthor(
  article             ,
  authorHandle        ,
)                                                                         {
  const notInterestedClicked = await triggerNativeNotInterested(article);
  if (!notInterestedClicked) {
    return { notInterestedClicked: false, lessAuthorClicked: false };
  }

  const deadline = Date.now() + 1000;
  while (Date.now() < deadline) {
    await sleep(60);
    const btn = findShowFewerFromAuthorButton(authorHandle);
    if (btn) {
      syntheticMenuActiveUntil = Date.now() + 600;
      btn.click();
      return { notInterestedClicked: true, lessAuthorClicked: true };
    }
  }

  return { notInterestedClicked: true, lessAuthorClicked: false };
}

function findTweetActionButton(
  article             ,
  testId                   ,
)                     {
  const groups = article.querySelectorAll             ('[role="group"]');
  const scope = groups.length > 0 ? groups[groups.length - 1] : article;

  const byTestId =
    scope.querySelector             (`[data-testid="${testId}"]`) ??
    article.querySelector             (`[data-testid="${testId}"]`);
  if (byTestId) return byTestId;

  // Fallback by aria-label if X ever changes data-testid
  const buttons = scope.querySelectorAll             ('button[aria-label], [role="button"][aria-label]');
  for (const btn of buttons) {
    const label = (btn.getAttribute("aria-label") ?? "").trim().toLowerCase();
    if (testId === "like" && /\blike$/.test(label) && !/\b(unlike|liked)\b/.test(label)) {
      return btn;
    }
    if (testId === "unlike" && /\b(unlike|liked)\b/.test(label)) {
      return btn;
    }
  }
  return null;
}

function dispatchRealisticPress(el             )       {
  const rect = el.getBoundingClientRect();
  const clientX = rect.left + rect.width / 2;
  const clientY = rect.top + rect.height / 2;
  const baseInit                 = {
    bubbles: true,
    cancelable: true,
    composed: true,
    clientX,
    clientY,
    button: 0,
    buttons: 1,
  };
  try {
    if (typeof PointerEvent === "function") {
      el.dispatchEvent(
        new PointerEvent("pointerdown", {
          ...baseInit,
          pointerId: 1,
          pointerType: "mouse",
          isPrimary: true,
        }),
      );
    }
    el.dispatchEvent(new MouseEvent("mousedown", baseInit));
    if (typeof PointerEvent === "function") {
      el.dispatchEvent(
        new PointerEvent("pointerup", {
          ...baseInit,
          buttons: 0,
          pointerId: 1,
          pointerType: "mouse",
          isPrimary: true,
        }),
      );
    }
    el.dispatchEvent(new MouseEvent("mouseup", { ...baseInit, buttons: 0 }));
  } catch {
    // Ignore if browser restricts synthetic PointerEvent
  }
  el.click();
}

/**
 * Programmatically clicks X's native Like button on a tweet when upvoting in xfeed.
 * Runs outside our own click event stack and verifies that X toggled to "unlike" (red heart),
 * falling back to a full pointer/mouse press sequence if React Native Web ignored bare .click().
 */
async function triggerNativeLike(article             )                   {
  try {
    if (findTweetActionButton(article, "unlike")) {
      return true;
    }
    const likeBtn = findTweetActionButton(article, "like");
    if (!likeBtn) return false;

    // Defer out of our button's stopPropagation() click handler so React's root listener processes it cleanly
    await sleep(0);
    if (!article.isConnected) return false;

    const liveLike = findTweetActionButton(article, "like");
    if (!liveLike) return Boolean(findTweetActionButton(article, "unlike"));

    syntheticMenuActiveUntil = Date.now() + 600;
    liveLike.click();

    await sleep(60);
    if (findTweetActionButton(article, "unlike")) {
      return true;
    }

    // Fallback for React Native Web Pressable when bare .click() didn't trigger optimistic Like
    const stillLike = findTweetActionButton(article, "like");
    if (stillLike) {
      syntheticMenuActiveUntil = Date.now() + 600;
      dispatchRealisticPress(stillLike);
      await sleep(60);
    }
    return Boolean(findTweetActionButton(article, "unlike"));
  } catch {
    return false;
  }
}

/**
 * Programmatically clicks X's native Unlike button when undoing an upvote in xfeed.
 */
async function triggerNativeUnlike(article             )                   {
  try {
    if (!findTweetActionButton(article, "unlike")) return false;

    await sleep(0);
    if (!article.isConnected) return false;

    const liveUnlike = findTweetActionButton(article, "unlike");
    if (!liveUnlike) return true;

    syntheticMenuActiveUntil = Date.now() + 600;
    liveUnlike.click();

    await sleep(60);
    if (findTweetActionButton(article, "like")) {
      return true;
    }

    const stillUnlike = findTweetActionButton(article, "unlike");
    if (stillUnlike) {
      syntheticMenuActiveUntil = Date.now() + 600;
      dispatchRealisticPress(stillUnlike);
      await sleep(60);
    }
    return Boolean(findTweetActionButton(article, "like"));
  } catch {
    return false;
  }
}

/**
 * Watches user clicks on X's own native caret menu -> "Not interested"
 * so xfeed's Customization Engine also learns when the user interacts with native X UI.
 */
function installNativeFeedbackObserver(
  onNativeNotInterested                               ,
)             {
  let lastCaretPost                       = null;
  let lastCaretTs = 0;

  const handler = (event            ) => {
    if (Date.now() < syntheticMenuActiveUntil) return;
    const target = event.target                      ;
    if (!target) return;

    const caret = target.closest             ('[data-testid="caret"]');
    if (caret) {
      const article = caret.closest             ('article[data-testid="tweet"]');
      if (article) {
        lastCaretPost = extractPostCandidate(article);
        lastCaretTs = Date.now();
      }
      return;
    }

    const menuItem = target.closest             ('[role="menuitem"]');
    if (menuItem && lastCaretPost && Date.now() - lastCaretTs < 15000) {
      const text = (menuItem.innerText ?? menuItem.textContent ?? "").trim().toLowerCase();
      if (text.includes("not interested")) {
        const post = lastCaretPost;
        lastCaretPost = null;
        onNativeNotInterested(post);
      }
    }
  };

  document.addEventListener("click", handler, true);
  return () => document.removeEventListener("click", handler, true);
}

// --- packages/x-adapter/src/renderer.ts ---
const STYLE_ID = "xfeed-injected-styles";
const PILL_ID = "xfeed-floating-pill";
function injectStyles()       {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    /* Desktop x.com layout cleanup: remove right sidebar & keep a rock-solid consistent frame across all views */
    body.xfeed-hide-sidebar [data-testid="sidebarColumn"] {
      display: none !important;
    }
    @media (min-width: 700px) {
      html:has(body.xfeed-wide-timeline) {
        overflow-y: scroll !important;
        scrollbar-gutter: stable !important;
      }
      /* Lock left nav rail to a fixed viewport offset so switching views (Home, Posts, Messages, Settings) never shifts the frame */
      body.xfeed-wide-timeline header[role="banner"] {
        flex-grow: 0 !important;
        flex-shrink: 0 !important;
        margin-left: clamp(12px, 5vw, 96px) !important;
      }
      body.xfeed-wide-timeline main[role="main"] {
        flex: 1 1 0 !important;
        min-width: 0 !important;
        align-items: flex-start !important;
      }
      body.xfeed-wide-timeline main[role="main"] > div {
        flex: 0 1 auto !important;
        align-items: flex-start !important;
      }
      body.xfeed-wide-timeline:not(.xfeed-two-pane) main[role="main"] > div:has([data-testid="primaryColumn"]) {
        width: 100% !important;
        max-width: 740px !important;
      }
      body.xfeed-wide-timeline:not(.xfeed-two-pane) main[role="main"] > div:has([data-testid="primaryColumn"]) > div {
        width: 100% !important;
        max-width: 100% !important;
        justify-content: flex-start !important;
      }
      body.xfeed-wide-timeline:not(.xfeed-two-pane) [data-testid="primaryColumn"] {
        max-width: 740px !important;
        width: 100% !important;
        flex: 1 1 auto !important;
      }
      body.xfeed-wide-timeline:not(.xfeed-two-pane) [data-testid="primaryColumn"] > div,
      body.xfeed-wide-timeline:not(.xfeed-two-pane) [data-testid="primaryColumn"] > div > div,
      body.xfeed-wide-timeline:not(.xfeed-two-pane) [data-testid="primaryColumn"] section,
      body.xfeed-wide-timeline:not(.xfeed-two-pane) [data-testid="primaryColumn"] [aria-label^="Timeline"] {
        max-width: 100% !important;
        width: 100% !important;
      }
      body.xfeed-wide-timeline:not(.xfeed-two-pane) main[role="main"] .xfeed-widened,
      body.xfeed-wide-timeline:not(.xfeed-two-pane) [data-testid="primaryColumn"] .xfeed-widened {
        max-width: 100% !important;
        width: 100% !important;
      }
      body.xfeed-wide-timeline:not(.xfeed-two-pane) [data-testid="primaryColumn"] article[data-testid="tweet"] {
        max-width: 100% !important;
      }
      /* Keep embedded photos, videos, and link cards at X's native ~520px width so screenshots don't blow up */
      body.xfeed-wide-timeline article[data-testid="tweet"] [data-testid="card.wrapper"],
      body.xfeed-wide-timeline article[data-testid="tweet"] [data-testid="videoPlayer"],
      body.xfeed-wide-timeline article[data-testid="tweet"] div:has([data-testid="tweetPhoto"]):not(:has([role="group"])):not(:has([data-testid="tweetText"])):not(:has([data-testid="User-Name"])),
      body.xfeed-wide-timeline article[data-testid="tweet"] div:has([data-testid="videoPlayer"]):not(:has([role="group"])):not(:has([data-testid="tweetText"])):not(:has([data-testid="User-Name"])) {
        max-width: 520px !important;
      }
    }

    .xfeed-hidden-cell,
    [data-xfeed-state="hidden"],
    body [data-testid="cellInnerDiv"][data-xfeed-state="hidden"] {
      border: none !important;
    }
    .xfeed-hidden-cell > *,
    [data-xfeed-state="hidden"] > *,
    body [data-testid="cellInnerDiv"][data-xfeed-state="hidden"] > *,
    body article[data-testid="tweet"][data-xfeed-state="hidden"] {
      display: none !important;
      height: 0 !important;
      margin: 0 !important;
      padding: 0 !important;
      border: none !important;
      overflow: hidden !important;
    }
    .xfeed-hidden-x-feedback,
    [data-xfeed-native-hidden="1"] {
      border: none !important;
    }
    .xfeed-hidden-x-feedback > *,
    .xfeed-hidden-x-feedback .native-dismissed-banner,
    [data-xfeed-native-hidden="1"] > *,
    [data-xfeed-native-hidden="1"] .native-dismissed-banner {
      display: none !important;
      height: 0 !important;
      margin: 0 !important;
      padding: 0 !important;
      border: none !important;
      overflow: hidden !important;
    }
    .native-dismissed-banner {
      display: none !important;
    }
    .xfeed-native-stub-cell > :not(.xfeed-native-stub) {
      display: none !important;
    }
    .xfeed-collapsed-article,
    article[data-xfeed-state="collapsed"],
    body article[data-testid="tweet"][data-xfeed-state="collapsed"] {
      display: none !important;
      height: 0 !important;
      margin: 0 !important;
      padding: 0 !important;
      overflow: hidden !important;
    }
    .xfeed-collapse-stub {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 8px 14px;
      margin: 4px 10px;
      border-radius: 10px;
      background: rgba(120, 130, 145, 0.12);
      border: 1px solid rgba(120, 130, 145, 0.22);
      color: #8b98a5;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 12px;
      line-height: 1.35;
    }
    .xfeed-stub-body {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
      flex: 1 1 auto;
    }
    .xfeed-stub-reason {
      color: #c5ced6;
      font-weight: 500;
    }
    .xfeed-stub-preview {
      color: #71767b;
      font-size: 11px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .xfeed-stub-actions {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }
    .xfeed-collapse-stub button {
      background: transparent;
      border: 1px solid rgba(120, 130, 145, 0.35);
      color: #1d9bf0;
      border-radius: 999px;
      padding: 2px 9px;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
    }
    .xfeed-btn-keep-bar {
      color: #00ba7c;
      border-color: rgba(0, 186, 124, 0.48);
      background: rgba(0, 186, 124, 0.12);
      font-weight: 600;
    }
    .xfeed-btn-keep-bar:hover {
      background: rgba(0, 186, 124, 0.24);
      border-color: rgba(0, 186, 124, 0.7);
    }

    /* Placed directly under the post's reply/repost/like bar inside the vertical tweet column */
    .xfeed-action-bar {
      display: flex !important;
      flex-direction: row !important;
      align-items: center !important;
      flex-wrap: wrap !important;
      gap: 6px !important;
      width: 100% !important;
      box-sizing: border-box !important;
      padding: 6px 0 4px 0 !important;
      margin-top: 2px !important;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 11px;
      color: #8b98a5;
      opacity: 0.88;
    }
    .xfeed-action-bar.xfeed-action-bar-cell {
      padding: 4px 16px 10px 68px !important;
    }
    @media (max-width: 600px) {
      .xfeed-action-bar {
        flex-wrap: nowrap !important;
        gap: 10px !important;
        padding: 6px 0 4px 0 !important;
      }
      .xfeed-action-bar.xfeed-action-bar-cell {
        padding: 4px 12px 10px 14px !important;
      }
      .xfeed-btn {
        padding: 4px 10px !important;
        font-size: 14px !important;
        line-height: 1.25 !important;
      }
      .xfeed-btn .xfeed-btn-lbl {
        display: none !important;
      }
      .xfeed-btn-keep-bar {
        font-size: 12px !important;
        padding: 4px 9px !important;
      }
      .xfeed-btn-keep-bar .xfeed-btn-lbl-short {
        display: inline !important;
      }
      .xfeed-btn-keep-bar .xfeed-btn-lbl-long {
        display: none !important;
      }
      .xfeed-score-pill {
        max-width: 96px !important;
        min-width: 0 !important;
        flex-shrink: 1 !important;
      }
    }
    .xfeed-action-bar:hover {
      opacity: 1;
    }
    .xfeed-btn {
      background: rgba(120, 130, 145, 0.14);
      border: 1px solid rgba(120, 130, 145, 0.25);
      color: #e7e9ea;
      border-radius: 999px;
      padding: 3px 9px;
      font-size: 11px;
      cursor: pointer;
      line-height: 1.35;
      white-space: nowrap;
      flex-shrink: 0;
      transition: background 120ms ease, border-color 120ms ease, transform 80ms ease;
    }
    .xfeed-btn:active {
      transform: scale(0.94);
    }
    .xfeed-btn:hover {
      background: rgba(29, 155, 240, 0.18);
      border-color: rgba(29, 155, 240, 0.45);
    }
    .xfeed-btn-pos:hover {
      background: rgba(0, 186, 124, 0.18);
      border-color: rgba(0, 186, 124, 0.45);
    }
    .xfeed-btn-neg:hover {
      background: rgba(244, 33, 46, 0.18);
      border-color: rgba(244, 33, 46, 0.45);
    }
    .xfeed-btn-active-pos {
      background: rgba(0, 186, 124, 0.28) !important;
      border-color: #00ba7c !important;
      color: #00e699 !important;
      font-weight: 700 !important;
    }
    .xfeed-btn-active-neg {
      background: rgba(244, 33, 46, 0.28) !important;
      border-color: #f4212e !important;
      color: #ff6b74 !important;
      font-weight: 700 !important;
    }
    .xfeed-btn-active-blue {
      background: rgba(29, 155, 240, 0.28) !important;
      border-color: #1d9bf0 !important;
      color: #70c4ff !important;
      font-weight: 700 !important;
    }
    .xfeed-score-pill {
      margin-left: auto;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 600;
      background: rgba(120, 130, 145, 0.16);
      color: #8b98a5;
      white-space: nowrap;
      max-width: 280px;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .xfeed-score-pill.pos {
      background: rgba(0, 186, 124, 0.18);
      color: #00ba7c;
    }
    .xfeed-score-pill.neg {
      background: rgba(244, 33, 46, 0.18);
      color: #f4212e;
    }
    #${PILL_ID} {
      position: fixed;
      right: 14px;
      bottom: 72px;
      z-index: 99999;
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 7px 12px;
      border-radius: 999px;
      background: rgba(15, 20, 25, 0.94);
      color: #e7e9ea;
      border: 1px solid rgba(255, 255, 255, 0.2);
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.35);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
  `;
  (document.head ?? document.documentElement).appendChild(style);
}

const NATIVE_CONFIRM_PHRASES = [
  "thanks. x will use this to make your timeline better",
  "thanks. x will show fewer posts",
  "thanks. we'll show fewer posts",
  "we'll show fewer posts from",
  "you won't see as many posts",
  "thanks. refreshing this page will update your timeline",
  "post hidden",
];

const NATIVE_SURVEY_PHRASES = [
  "show fewer posts from ",
  "see fewer posts from ",
  "see fewer posts like this",
  "this post isn't relevant",
  "this post is spam",
  "this post is repetitive",
  "i'm not interested in this",
];

function findNativeUndoButton(cell             )                     {
  const candidates = cell.querySelectorAll             ('button, [role="button"]');
  for (const el of candidates) {
    if (el.closest(".xfeed-native-stub")) continue;
    const label = (el.textContent ?? "").trim().toLowerCase();
    if (label === "undo") return el;
  }
  return null;
}

const checkedLayoutEls = new WeakSet             ();
function hideNativeDismissedBanners(
  enabled         ,
  lookupDismissedPost                                                ,
  onNativeUndo                                       ,
)       {
  const cells = document.querySelectorAll             ('[data-testid="cellInnerDiv"]');
  for (const cell of cells) {
    // Only inspect non-tweet cells (X replaces the dismissed tweet with feedback/follow-up rows)
    if (cell.querySelector('article[data-testid="tweet"]')) {
      if (cell.dataset.xfeedNativeHidden === "1") {
        cell.classList.remove("xfeed-hidden-x-feedback");
        cell.removeAttribute("data-xfeed-native-hidden");
      }
      if (cell.classList.contains("xfeed-native-stub-cell")) {
        cell.classList.remove("xfeed-native-stub-cell");
        cell.querySelectorAll(".xfeed-native-stub").forEach((el) => el.remove());
      }
      continue;
    }
    if (!enabled) {
      if (cell.dataset.xfeedNativeHidden === "1") {
        cell.classList.remove("xfeed-hidden-x-feedback");
        cell.removeAttribute("data-xfeed-native-hidden");
      }
      if (cell.classList.contains("xfeed-native-stub-cell")) {
        cell.classList.remove("xfeed-native-stub-cell");
        cell.querySelectorAll(".xfeed-native-stub").forEach((el) => el.remove());
      }
      continue;
    }

    // Collect text from X's native content (excluding our own injected stub)
    let raw = "";
    for (const child of Array.from(cell.children)) {
      if ((child               ).classList?.contains("xfeed-native-stub")) continue;
      raw += ` ${child.textContent ?? ""}`;
    }
    const text = raw.trim().toLowerCase();
    if (!text || text.length > 320) continue;

    // 1. Main X "Thanks. X will use this..." banner -> transform into a clean reversible xfeed stub with Undo
    if (NATIVE_CONFIRM_PHRASES.some((phrase) => text.includes(phrase))) {
      const nativeUndo = findNativeUndoButton(cell);
      if (nativeUndo) {
        if (cell.dataset.xfeedNativeHidden === "1") {
          cell.classList.remove("xfeed-hidden-x-feedback");
          cell.removeAttribute("data-xfeed-native-hidden");
        }
        if (!cell.querySelector(".xfeed-native-stub")) {
          const postId = cell.dataset.xfeedDismissedPostId;
          const dismissedAction = cell.dataset.xfeedDismissedAction;
          const post = postId ? lookupDismissedPost?.(postId) : undefined;

          cell.classList.add("xfeed-native-stub-cell");
          const stub = document.createElement("div");
          stub.className = "xfeed-collapse-stub xfeed-native-stub";

          const body = document.createElement("div");
          body.className = "xfeed-stub-body";

          const label = document.createElement("span");
          label.className = "xfeed-stub-reason";
          if (dismissedAction === "less_author" && post) {
            label.textContent = `Less @${post.authorHandle} · Sent "Show fewer from @${post.authorHandle}" to X`;
          } else if (post) {
            label.textContent = `Downvoted @${post.authorHandle} · Sent "Not interested" to X`;
          } else {
            label.textContent = `Sent "Not interested" to X`;
          }
          body.append(label);

          const previewSource = (post?.text || post?.quotedText || "").replace(/\s+/g, " ").trim();
          if (previewSource) {
            const preview = document.createElement("span");
            preview.className = "xfeed-stub-preview";
            preview.textContent =
              previewSource.length > 110
                ? `"${previewSource.slice(0, 107)}…"`
                : `"${previewSource}"`;
            preview.title = previewSource;
            body.append(preview);
          }

          const actions = document.createElement("span");
          actions.className = "xfeed-stub-actions";

          const undoBtn = document.createElement("button");
          undoBtn.type = "button";
          undoBtn.textContent = "Undo";
          undoBtn.title = "Undo 'Not interested' on X and restore this post";
          undoBtn.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            const liveUndo = findNativeUndoButton(cell);
            cell.classList.remove("xfeed-native-stub-cell");
            stub.remove();
            liveUndo?.click();
            onNativeUndo?.(post ?? null);
          });

          actions.append(undoBtn);
          stub.append(body, actions);
          cell.appendChild(stub);
        }
        continue;
      }

      // Confirmation banner without an Undo button: hide cleanly
      if (cell.dataset.xfeedNativeHidden !== "1") {
        cell.classList.add("xfeed-hidden-x-feedback");
        cell.setAttribute("data-xfeed-native-hidden", "1");
      }
      continue;
    }

    // 2. Follow-up survey rows ("Show fewer posts...", "This post isn't relevant", etc.) -> hide completely
    if (NATIVE_SURVEY_PHRASES.some((phrase) => text.includes(phrase))) {
      if (cell.dataset.xfeedNativeHidden !== "1") {
        cell.classList.add("xfeed-hidden-x-feedback");
        cell.setAttribute("data-xfeed-native-hidden", "1");
      }
    }
  }
}
function applyLayoutOptions(profile               )       {
  if (!document.body) return;
  const active = Boolean(profile.uiOptions.enabled);
  const hideSidebar = active && Boolean(profile.uiOptions.hideRightSidebar);
  const wide = active && Boolean(profile.uiOptions.wideTimeline);
  const pathname = window.location.pathname.toLowerCase();
  const isTwoPane =
    pathname.startsWith("/messages") ||
    pathname.startsWith("/settings") ||
    pathname.startsWith("/i/chat");

  document.body.classList.toggle("xfeed-hide-sidebar", hideSidebar);
  document.body.classList.toggle("xfeed-wide-timeline", wide);
  document.body.classList.toggle("xfeed-two-pane", wide && isTwoPane);

  // Skip expensive desktop column unclamping on mobile viewports (< 700px) or two-pane views
  if (!wide || isTwoPane || window.innerWidth < 700) return;

  // Clear X's obfuscated 600px max-width wrappers around & inside primaryColumn
  const primary = document.querySelector             ('[data-testid="primaryColumn"]');
  if (!primary) return;

  // Walk up inside main > div in case an intermediate flex wrapper has a fixed 600px width/max-width
  // Use .xfeed-widened class (scoped to :not(.xfeed-two-pane)) rather than permanent inline styles
  let parent = primary.parentElement;
  while (
    parent &&
    parent.tagName !== "MAIN" &&
    parent.parentElement?.tagName !== "MAIN" &&
    parent !== document.body
  ) {
    if (!checkedLayoutEls.has(parent)) {
      checkedLayoutEls.add(parent);
      const cs = window.getComputedStyle(parent);
      const mw = parseFloat(cs.maxWidth);
      const w = parseFloat(cs.width);
      if ((Number.isFinite(mw) && mw >= 550 && mw <= 650) || (Number.isFinite(w) && w >= 550 && w <= 650)) {
        parent.classList.add("xfeed-widened");
      }
    }
    parent = parent.parentElement;
  }

  // Unclamp immediate layout wrappers inside primaryColumn (composer, sticky tabs, timeline)
  const descendants = primary.querySelectorAll             ("div");
  let checked = 0;
  for (const el of descendants) {
    if (checkedLayoutEls.has(el) || el.classList.contains("xfeed-widened")) continue;
    if (el.closest('article[data-testid="tweet"]')) continue;
    checkedLayoutEls.add(el);
    checked += 1;
    if (checked > 40) break;
    const mw = parseFloat(window.getComputedStyle(el).maxWidth);
    if (Number.isFinite(mw) && mw >= 550 && mw <= 650) {
      el.classList.add("xfeed-widened");
    }
  }
}
function clearLayoutOptions()       {
  if (!document.body) return;
  document.body.classList.remove("xfeed-hide-sidebar", "xfeed-wide-timeline", "xfeed-two-pane");
}
function hideFloatingPill()       {
  const pill = document.getElementById(PILL_ID);
  if (pill) {
    pill.style.display = "none";
  }
}
function renderFloatingPill(
  stats           ,
  enabled         ,
  onClick            ,
)       {
  let pill = document.getElementById(PILL_ID);
  if (!pill) {
    pill = document.createElement("button");
    pill.id = PILL_ID;
    pill.type = "button";
    pill.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      onClick();
    });
    document.body?.appendChild(pill);
  }
  pill.style.display = "flex";
  const filtered = stats.hidden + stats.collapsed;
  pill.textContent = enabled
    ? `xfeed · ${filtered} filtered`
    : "xfeed · paused";
}
function applyDecisionToArticle(
  article             ,
  post               ,
  decision          ,
  profile               ,
  callbacks                 ,
  userExpanded         ,
  options                       ,
)       {
  const cell = article.closest             ('[data-testid="cellInnerDiv"]') ?? article;

  // Reset previous state cleanly on both cell and article
  cell.classList.remove("xfeed-hidden-cell", "xfeed-boosted");
  cell.removeAttribute("data-xfeed-state");
  article.classList.remove("xfeed-collapsed-article", "xfeed-boosted");
  article.removeAttribute("data-xfeed-state");
  article.style.removeProperty("display");
  cell.querySelectorAll(".xfeed-collapse-stub, .xfeed-action-bar").forEach((el) => el.remove());

  if (!profile.uiOptions.enabled) {
    article.dataset.xfeedExpected = "disabled";
    return;
  }

  if (options?.hideAsThreadCompanion && !userExpanded) {
    cell.classList.add("xfeed-hidden-cell");
    cell.setAttribute("data-xfeed-state", "hidden");
    article.style.setProperty("display", "none", "important");
    article.dataset.xfeedExpected = "thread-hidden";
    return;
  }

  if (decision.action === "hide" && !userExpanded) {
    cell.classList.add("xfeed-hidden-cell");
    cell.setAttribute("data-xfeed-state", "hidden");
    article.style.setProperty("display", "none", "important");
    article.dataset.xfeedExpected = "hide";
    return;
  }

  if (decision.action === "collapse" && !userExpanded) {
    article.classList.add("xfeed-collapsed-article");
    article.setAttribute("data-xfeed-state", "collapsed");
    article.style.setProperty("display", "none", "important");
    article.dataset.xfeedExpected = "collapse";
    const stub = document.createElement("div");
    stub.className = "xfeed-collapse-stub";
    const negativeReasons = [...decision.reasons]
      .filter((r) => r.delta < 0)
      .sort((a, b) => a.delta - b.delta);
    const chosenReasons = (
      negativeReasons.length > 0 ? negativeReasons : decision.reasons
    ).slice(0, 2);
    const uniqueMessages           = [];
    for (const r of chosenReasons) {
      if (r.message && !uniqueMessages.includes(r.message)) {
        uniqueMessages.push(r.message);
      }
    }
    const reasonText =
      uniqueMessages.length > 0
        ? uniqueMessages.join(" · ")
        : `Score ${decision.score.toFixed(1)}`;
    const scoreTag = `${decision.score > 0 ? "+" : ""}${decision.score.toFixed(1)}`;
    const threadPrefix =
      options?.threadCount && options.threadCount > 1
        ? `Filtered thread (${options.threadCount} posts) · `
        : "Filtered ";

    const body = document.createElement("div");
    body.className = "xfeed-stub-body";

    const label = document.createElement("span");
    label.className = "xfeed-stub-reason";
    label.textContent = `${threadPrefix}@${post.authorHandle} (${scoreTag}) · ${reasonText}`;
    body.append(label);

    const previewSource = (post.text || post.quotedText || "").replace(/\s+/g, " ").trim();
    if (previewSource) {
      const preview = document.createElement("span");
      preview.className = "xfeed-stub-preview";
      preview.textContent =
        previewSource.length > 110
          ? `"${previewSource.slice(0, 107)}…"`
          : `"${previewSource}"`;
      preview.title = previewSource;
      body.append(preview);
    }

    const actions = document.createElement("span");
    actions.className = "xfeed-stub-actions";

    const stubActiveAction = options?.activeAction ?? null;
    const canUndoFromStub =
      stubActiveAction === "downvote" ||
      stubActiveAction === "farming" ||
      stubActiveAction === "not_interested" ||
      stubActiveAction === "less_like_this" ||
      stubActiveAction === "seen_story" ||
      stubActiveAction === "less_author" ||
      stubActiveAction === "mute_author";

    const canTellXFromStub =
      Boolean(callbacks.onTellX) &&
      !post.isPromoted &&
      stubActiveAction !== "seen_story" &&
      Boolean(article.querySelector('[data-testid="caret"]'));

    if (canTellXFromStub && callbacks.onTellX) {
      const tellXBtn = document.createElement("button");
      tellXBtn.type = "button";
      const alreadySent = Boolean(options?.sentToX);
      tellXBtn.textContent = alreadySent ? "Sent to X ✓" : "Tell X";
      tellXBtn.disabled = alreadySent;
      tellXBtn.title = alreadySent
        ? "Already sent 'Not interested' to X"
        : "Also send 'Not interested in this post' to X's algorithm";
      if (alreadySent) {
        tellXBtn.style.opacity = "0.7";
        tellXBtn.style.cursor = "default";
      }
      tellXBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (tellXBtn.disabled) return;
        tellXBtn.disabled = true;
        tellXBtn.textContent = "Sending…";
        void callbacks.onTellX?.(post, article).then((ok) => {
          if (ok) {
            tellXBtn.textContent = "Sent to X ✓";
            tellXBtn.style.opacity = "0.7";
          } else {
            tellXBtn.textContent = "Unavailable";
            tellXBtn.style.opacity = "0.6";
          }
        });
      });
      actions.append(tellXBtn);
    }

    if (canUndoFromStub) {
      const undoBtn = document.createElement("button");
      undoBtn.type = "button";
      undoBtn.textContent = "Undo";
      undoBtn.title = "Revert your decision and restore this post";
      undoBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        callbacks.onFeedback(post, "undo", article);
      });
      actions.append(undoBtn);
    }

    const showBtn = document.createElement("button");
    showBtn.type = "button";
    showBtn.textContent = "Show";
    showBtn.title = "Reveal this filtered post to inspect it";
    showBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      callbacks.onExpand(post.id);
      if (!options?.threadCount || options.threadCount <= 1) {
        applyDecisionToArticle(article, post, decision, profile, callbacks, true, options);
      }
    });

    actions.append(showBtn);
    stub.append(body, actions);
    article.parentElement?.insertBefore(stub, article);
    return;
  }

  // Attach compact decoupled feedback bar at the BOTTOM of the tweet cell (never inside horizontal flex <article>)
  article.dataset.xfeedExpected = "show";
  const bar = document.createElement("div");
  bar.className = "xfeed-action-bar";

  const activeAction = options?.activeAction ?? null;
  const isDownvoted =
    activeAction === "downvote" ||
    activeAction === "farming" ||
    activeAction === "not_interested" ||
    activeAction === "less_like_this";
  const isUpvoted =
    activeAction === "upvote" ||
    activeAction === "good_post" ||
    activeAction === "more_like_this";
  const isSnoozed = activeAction === "seen_story";
  const isLessAuthor = activeAction === "less_author" || activeAction === "mute_author";
  const isKept = activeAction === "false_positive";

  const makeBtn = (
    icon        ,
    label        ,
    title        ,
    action                ,
    extraClass         = "",
    reasonTag         ,
    longSuffix         ,
    active          = false,
  ) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `xfeed-btn ${extraClass}`.trim();
    btn.setAttribute("aria-label", longSuffix ? `${label} ${longSuffix}` : label);
    btn.setAttribute("aria-pressed", active ? "true" : "false");
    btn.title = active ? `${title} (click again to undo)` : title;

    const icoSpan = document.createElement("span");
    icoSpan.className = "xfeed-btn-ico";
    icoSpan.textContent = icon;
    btn.append(icoSpan);

    const lblSpan = document.createElement("span");
    lblSpan.className = longSuffix ? "xfeed-btn-lbl xfeed-btn-lbl-short" : "xfeed-btn-lbl";
    lblSpan.textContent = ` ${label}`;
    btn.append(lblSpan);

    if (longSuffix) {
      const longSpan = document.createElement("span");
      longSpan.className = "xfeed-btn-lbl xfeed-btn-lbl-long";
      longSpan.textContent = ` ${longSuffix}`;
      btn.append(longSpan);
    }

    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      callbacks.onFeedback(
        post,
        active ? "undo" : action,
        article,
        active ? undefined : reasonTag,
      );
    });
    return btn;
  };

  if (isKept || (userExpanded && (decision.action === "collapse" || decision.action === "hide"))) {
    bar.append(
      makeBtn(
        isKept ? "✓✓" : "✓",
        isKept ? "Kept" : "Keep",
        isKept
          ? "Marked as Keep (wrong filter)"
          : "Not an upvote — tells xfeed this post should not have been filtered",
        "false_positive",
        isKept ? "xfeed-btn-keep-bar xfeed-btn-active-pos" : "xfeed-btn-keep-bar",
        "wrong_filter",
        isKept ? undefined : "(Wrong filter)",
        isKept,
      ),
    );
  }

  bar.append(
    makeBtn(
      isDownvoted ? "👎✓" : "👎",
      isDownvoted ? "Downvoted" : "Downvote",
      "Downvote this post for long-term taste (farming, tone, off-taste — stays post-level without penalizing this author)",
      "downvote",
      isDownvoted ? "xfeed-btn-neg xfeed-btn-active-neg" : "xfeed-btn-neg",
      undefined,
      undefined,
      isDownvoted,
    ),
    makeBtn(
      isUpvoted ? "👍✓" : "👍",
      isUpvoted ? "Upvoted" : "Upvote",
      "Upvote this post (informative, counterpoint, casual, etc.) and Like it on X",
      "upvote",
      isUpvoted ? "xfeed-btn-pos xfeed-btn-active-pos" : "xfeed-btn-pos",
      undefined,
      undefined,
      isUpvoted,
    ),
    makeBtn(
      isSnoozed ? "🔁✓" : "🔁",
      isSnoozed ? "Snoozed 24h" : "Seen 24h",
      "Already saw this story — snooze similar posts for 24h without affecting your long-term taste model",
      "seen_story",
      isSnoozed ? "xfeed-btn-active-blue" : "",
      undefined,
      undefined,
      isSnoozed,
    ),
    makeBtn(
      isLessAuthor ? "🔇✓" : "🔇",
      isLessAuthor ? "Less @author" : "Less @author",
      "Show less from this author overall",
      "less_author",
      isLessAuthor ? "xfeed-btn-neg xfeed-btn-active-neg" : "xfeed-btn-neg",
      undefined,
      undefined,
      isLessAuthor,
    ),
  );

  if (profile.uiOptions.showScoreBadge) {
    const badge = document.createElement("span");
    const cls = decision.score > 0 ? "pos" : decision.score < 0 ? "neg" : "";
    badge.className = `xfeed-score-pill ${cls}`.trim();
    const sign = decision.score > 0 ? "+" : "";
    const sortedReasons = [...decision.reasons].sort(
      (a, b) => Math.abs(b.delta) - Math.abs(a.delta),
    );
    const topReason = sortedReasons[0]?.message;
    badge.textContent = topReason
      ? `${sign}${decision.score.toFixed(1)} · ${topReason}`
      : `${sign}${decision.score.toFixed(1)}`;
    badge.title =
      sortedReasons.length > 0
        ? `${sign}${decision.score.toFixed(1)} · ${sortedReasons.map((r) => `${r.message} (${r.delta > 0 ? "+" : ""}${r.delta.toFixed(1)})`).join(" | ")}`
        : badge.textContent;
    bar.append(badge);
  }

  // Mount directly UNDER the post's reply/repost/like [role="group"] toolbar so it stays inside
  // X's vertical column & virtualizer height measurement (never to the right of <article>).
  const actionGroups = article.querySelectorAll             ('[role="group"]');
  const bottomGroup = actionGroups.length > 0 ? actionGroups[actionGroups.length - 1] : null;
  if (bottomGroup && bottomGroup.parentElement) {
    bottomGroup.insertAdjacentElement("afterend", bar);
  } else if (cell !== article) {
    bar.classList.add("xfeed-action-bar-cell");
    cell.appendChild(bar);
  } else {
    bar.classList.add("xfeed-action-bar-cell");
    article.insertAdjacentElement("afterend", bar);
  }
}

// --- packages/engine/src/types.ts ---
/** Temporary 24-48h story snooze — never poisons the long-term taste learner. */
                              
             
                 
                
                  
                       
                    
                    
                           
 

                                  
                 
                       
                  
                 
 

                               
                                                                   
                     
                                                                                           
                         
                                                            
                          
                                                          
                                                   
                                                               
                           
 

                                
                     
                       
                        
                       
 

                                      
                  
              
                         
                    
               
                    
 

/**
 * Loop C: Cloud-synced personal model parameters trained from multi-device feedback.
 * Includes both offline sparse token weights and Speed 1 384-dim embedding logistic head (~2.5 KB).
 */
                                     
             
                         
               
                                         
                                             
                               
                    
 

                                
             
                   
                    
                       
                                                                                          
                                        
                                 
                         
                       
                             
                                   
                                                                                              
                              
                                                                                              
                                              
 

                            
              
            
                
                    
                 
                 
                  
          
                                                                           
             
               
                    
                    
                     

                                
             
                 
                       
                         
                     
                     
                           
                    
                       
                         
                   
                                                                                                 
                       
 

                                
                                                                                        
                         
                     
                      
                            
               
 

                           
             
                  
            
          
             
               
           
             
              

                               
                 
                                                                                       
                     
                                                                               
                  
                          
                 
                              
                                                                                      
                      
 

                                                                    

                                 
                   
                
                  
 

                           
                 
                         
                
                            
                         
                      
 

                               
                
                            
                                                                              
 

                                 
                         
                                   
                              
                                  
              
 

/** Synchronous scorer interface for zero-jank in-place feed scoring. */
                             
                      
                                                                
 

/** Asynchronous scorer interface for future LLM, embedding, or remote ML scorers. */

// --- packages/engine/src/learner.ts ---
const LEARNER_DAY_MS = 24 * 60 * 60 * 1000;
const MAX_STORED_FEATURES = 300;
function isPositiveFeedbackAction(action                         )          {
  return (
    action === "upvote" ||
    action === "good_post" ||
    action === "more_like_this" ||
    action === "false_positive"
  );
}
function isNegativeFeedbackAction(action                         )          {
  return (
    action === "downvote" ||
    action === "farming" ||
    action === "not_interested" ||
    action === "less_like_this"
  );
}

/**
 * Collapses the append-only multi-device feedback log to the latest effective event per postId.
 * Posts whose latest action is "undo" are excluded so reverting a click cleanly un-learns it everywhere.
 */
function getEffectiveFeedbackHistory(
  feedbackHistory                 ,
)                  {
  const seen = new Set        ();
  const effective                  = [];
  for (const ev of feedbackHistory) {
    if (seen.has(ev.postId)) continue;
    seen.add(ev.postId);
    if (ev.action === "undo") continue;
    effective.push(ev);
  }
  return effective;
}

/**
 * Extracts normalized sparse features from a post (terms + style signals).
 * Never adds length penalties against short or casual posts.
 */
function extractPostFeatures(
  post                                                         ,
)           {
  const full = `${post.text} ${post.quotedText ?? ""}`.trim();
  const terms = extractTerms(full, post.hashtags);
  const features = new Set        (terms.map((t) => `t:${t}`));

  if (/\b(agree\?|thoughts\?|am i wrong\?|change my mind\??)\s*[👇⬇️🔥👀💯]*$/i.test(post.text)) {
    features.add("cue:reply_bait");
  }
  if (/^(unpopular opinion|hot take|harsh truth|read that again)\s*[:!\-]/i.test(post.text)) {
    features.add("cue:formulaic_opener");
  }
  if (/\b(worth noting|on the other hand|counterpoint|to be fair|actually,|depends on|the flip side)\b/i.test(post.text)) {
    features.add("cue:counterpoint");
  }
  if (/\b(measured|benchmark|postmortem|migrated|debugged|paper|latency|because)\b/i.test(full)) {
    features.add("cue:concrete_detail");
  }
  if (/\b(breaking|gossip|drama|afterparty|unbelievable)\b/i.test(full)) {
    features.add("cue:drama_hype");
  }

  return Array.from(features);
}

/**
 * Conflict-free Loop C learner: deterministically trains compact online logistic-regression
 * weights from the unified multi-device feedback log so Desktop and Android always converge
 * to the exact same learned parameters after syncing.
 */
function trainModelFromFeedback(
  feedbackHistory                 ,
  existingScorerWeights                ,
  now         = Date.now(),
)                     {
  const base = createDefaultLearnedModel(new Date(now).toISOString());
  const scorerWeights = existingScorerWeights ?? base.scorerWeights;

  const effectiveHistory = getEffectiveFeedbackHistory(feedbackHistory);
  const labeled = effectiveHistory
    .filter(
      (ev) =>
        (isPositiveFeedbackAction(ev.action) || isNegativeFeedbackAction(ev.action)) &&
        (Boolean(ev.postSnippet) || (ev.terms && ev.terms.length > 0)),
    )
    .slice(0, 600)
    .reverse(); // Chronological order for stable online updates

  if (labeled.length === 0) {
    return {
      ...base,
      scorerWeights,
    };
  }

  const weights                         = {};
  let bias = 0;
  const lr = 0.45;
  const l2 = 0.02;

  // Build lookup of recently upvoted posts (within 24h) so a repetition downvote on the same story
  // gets heavily down-weighted instead of poisoning long-term taste on a topic the user actually likes.
  const recentUpvotes = labeled.filter((ev) => isPositiveFeedbackAction(ev.action));
  function isLikelyRepetitionDownvote(ev               )          {
    if (!isNegativeFeedbackAction(ev.action)) return false;
    const evTs = Date.parse(ev.createdAt);
    const evTerms = new Set(ev.terms ?? extractTerms(ev.postSnippet ?? ""));
    if (evTerms.size < 2) return false;
    for (const pos of recentUpvotes) {
      const posTs = Date.parse(pos.createdAt);
      if (Number.isFinite(evTs) && Number.isFinite(posTs) && Math.abs(evTs - posTs) > LEARNER_DAY_MS) {
        continue;
      }
      if (ev.embedding && pos.embedding && cosineSimilarity(ev.embedding, pos.embedding) >= 0.80) {
        return true;
      }
      const posTerms = new Set(pos.terms ?? extractTerms(pos.postSnippet ?? ""));
      let shared = 0;
      for (const t of evTerms) if (posTerms.has(t)) shared += 1;
      const union = evTerms.size + posTerms.size - shared;
      if (shared >= 3 || (shared >= 2 && union > 0 && shared / union >= 0.42)) {
        return true;
      }
    }
    return false;
  }

  for (let epoch = 0; epoch < 3; epoch++) {
    for (const ev of labeled) {
      const target = isPositiveFeedbackAction(ev.action) ? 1 : 0;
      // False-positive corrections carry stronger learning weight; duplicate-story downvotes are damped
      const importance =
        ev.action === "false_positive"
          ? 1.5
          : isLikelyRepetitionDownvote(ev)
            ? 0.15
            : 1.0;

      const eventTs = Date.parse(ev.createdAt);
      const ageDays = Number.isFinite(eventTs) ? Math.max(0, (now - eventTs) / LEARNER_DAY_MS) : 0;
      const decay = Math.pow(0.5, ageDays / 30);

      const feats = extractPostFeatures({
        text: ev.postSnippet ?? (ev.terms ?? []).join(" "),
        hashtags: (ev.terms ?? []).filter((t) => t.startsWith("#")),
        quotedText: ev.quotedSnippet,
      });
      if (feats.length === 0) continue;

      let z = bias;
      for (const f of feats) {
        z += weights[f] ?? 0;
      }
      const prob = 1 / (1 + Math.exp(-Math.max(-12, Math.min(12, z))));
      const err = (target - prob) * lr * importance * decay;

      bias = (bias + err * 0.25) * (1 - l2);
      for (const f of feats) {
        const prev = weights[f] ?? 0;
        weights[f] = prev * (1 - l2) + err / Math.sqrt(feats.length);
      }
    }
  }

  // Keep only the strongest non-trivial weights so the synced payload stays tiny (~2-6 KB)
  const prunedEntries = Object.entries(weights)
    .filter(([, w]) => Math.abs(w) >= 0.06)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, MAX_STORED_FEATURES);

  const featureWeights                         = {};
  for (const [k, v] of prunedEntries) {
    featureWeights[k] = Number(Math.max(-4, Math.min(4, v)).toFixed(3));
  }

  const embeddingHead = trainEmbeddingHead(feedbackHistory, { now });

  return {
    version: 1,
    trainedOnCount: labeled.length,
    bias: Number(Math.max(-1.5, Math.min(1.5, bias)).toFixed(3)),
    featureWeights,
    embeddingHead,
    scorerWeights,
    updatedAt: new Date(now).toISOString(),
  };
}

function l2Normalize(vec          )           {
  let normSq = 0;
  for (let i = 0; i < vec.length; i++) normSq += vec[i] * vec[i];
  const norm = Math.sqrt(normSq);
  if (norm === 0) return vec.slice();
  return vec.map((v) => v / norm);
}

/**
 * Speed 1 Online Learner on 384-dim semantic embeddings (e.g. bge-small-en-v1.5).
 * Trains time-decayed L2-regularized logistic regression directly over the synced feedback buffer
 * in <5 ms on CPU, producing a compact ~2.5 KB weight vector with zero catastrophic forgetting.
 */
function trainEmbeddingHead(
  feedbackHistory                 ,
  options                                                                             = {},
)                             {
  const now = options.now ?? Date.now();
  const halfLifeDays = options.halfLifeDays ?? 45;
  const lambda = options.lambda ?? 0.04;
  const modelId = options.modelId ?? "@cf/baai/bge-small-en-v1.5";

  const embedded = getEffectiveFeedbackHistory(feedbackHistory)
    .filter(
      (ev) =>
        (isPositiveFeedbackAction(ev.action) || isNegativeFeedbackAction(ev.action)) &&
        Array.isArray(ev.embedding) &&
        ev.embedding.length > 0,
    )
    .slice(0, 1000)
    .reverse();

  if (embedded.length === 0) return null;

  const dim = embedded[0].embedding .length;
  const dataset = embedded
    .filter((ev) => ev.embedding .length === dim)
    .map((ev) => {
      const eventTs = Date.parse(ev.createdAt);
      const ageDays = Number.isFinite(eventTs) ? Math.max(0, (now - eventTs) / LEARNER_DAY_MS) : 0;
      const decay = Math.pow(0.5, ageDays / halfLifeDays);
      const importance = ev.action === "false_positive" ? 1.8 : 1.0;
      return {
        x: l2Normalize(ev.embedding ),
        y: isPositiveFeedbackAction(ev.action) ? 1 : 0,
        weight: decay * importance,
      };
    });

  if (dataset.length === 0) return null;

  const w = new Float64Array(dim);
  let bias = 0;
  const epochs = 18;
  const lr = 0.8;

  // Full-batch L2-regularized logistic regression (convex, deterministic, converges cleanly in <5ms)
  let totalWeight = 0;
  for (const row of dataset) totalWeight += row.weight;
  if (totalWeight <= 0) return null;

  const gradW = new Float64Array(dim);
  for (let ep = 0; ep < epochs; ep++) {
    gradW.fill(0);
    let gradB = 0;

    for (const row of dataset) {
      let z = bias;
      for (let j = 0; j < dim; j++) z += w[j] * row.x[j];
      const p = 1 / (1 + Math.exp(-Math.max(-16, Math.min(16, z))));
      const diff = (p - row.y) * row.weight;
      gradB += diff;
      for (let j = 0; j < dim; j++) {
        gradW[j] += diff * row.x[j];
      }
    }

    const step = lr / Math.sqrt(1 + ep * 0.2);
    bias -= step * (gradB / totalWeight);
    for (let j = 0; j < dim; j++) {
      w[j] -= step * (gradW[j] / totalWeight + lambda * w[j]);
    }
  }

  return {
    modelId,
    dim,
    trainedOnCount: dataset.length,
    weights: Array.from(w, (v) => Number(v.toFixed(4))),
    bias: Number(Math.max(-3, Math.min(3, bias)).toFixed(4)),
    updatedAt: new Date(now).toISOString(),
  };
}

/**
 * Scores a post's embedding against the cloud-synced 384-dim logistic head (<0.1ms).
 * Returns probability p in (0,1), confidence |2p-1| in [0,1], and score delta in [-4,+4].
 */
function scoreEmbeddingWithHead(
  embedding          ,
  head                                        ,
)                                                             {
  if (!head || head.trainedOnCount === 0 || embedding.length !== head.dim) {
    return null;
  }
  const x = l2Normalize(embedding);
  let z = head.bias;
  for (let i = 0; i < head.dim; i++) {
    z += head.weights[i] * x[i];
  }
  const prob = 1 / (1 + Math.exp(-Math.max(-16, Math.min(16, z))));
  const signed = prob * 2 - 1; // -1 .. +1
  const confidence = Math.abs(signed);
  const delta = Number((signed * 4.0).toFixed(2));
  return {
    prob: Number(prob.toFixed(4)),
    confidence: Number(confidence.toFixed(3)),
    delta,
  };
}

/**
 * Fast local inference (<0.2ms) using cloud-synced LearnedModelParams.
 */
function scoreWithLearnedModel(
  post                                                         ,
  params                    ,
)                                           {
  if (!params || params.trainedOnCount === 0) {
    return { delta: 0, topFeatures: [] };
  }
  const feats = extractPostFeatures(post);
  if (feats.length === 0) return { delta: 0, topFeatures: [] };

  let raw = 0;
  const matched                                          = [];
  for (const f of feats) {
    const w = params.featureWeights[f];
    if (w !== undefined && Math.abs(w) >= 0.08) {
      raw += w;
      matched.push({ feat: f, weight: w });
    }
  }
  if (matched.length === 0) return { delta: 0, topFeatures: [] };

  // Convert linear sum into bounded score delta (precision-first: gentle tie-breaker [-1.5, +2.0]
  // so sparse bag-of-words neither solo-collapses normal posts nor cancels out blatant spam verdicts)
  const scaled = Math.tanh((raw + params.bias * 0.25) * 0.9) * 2.5;
  const delta = Number(Math.max(-1.5, Math.min(2.0, scaled)).toFixed(2));
  if (Math.abs(delta) < 0.35) {
    return { delta: 0, topFeatures: [] };
  }

  matched.sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight));
  const topFeatures = matched
    .slice(0, 3)
    .map((m) => m.feat.replace(/^(t:|cue:)/, ""));

  return { delta, topFeatures };
}
function cosineSimilarity(a           , b           )         {
  if (!a || !b || a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

// --- packages/engine/src/novelty.ts ---
const HOUR_MS = 60 * 60 * 1000;
const SEEN_WINDOW_MS = 24 * HOUR_MS;

function termOverlapStats(
  a          ,
  b          ,
)                                                              {
  if (a.length === 0 || b.length === 0) {
    return { shared: 0, jaccard: 0, matchedTerms: [] };
  }
  const setA = new Set(a);
  const setB = new Set(b);
  const matchedTerms           = [];
  for (const t of setA) {
    if (setB.has(t)) matchedTerms.push(t);
  }
  const shared = matchedTerms.length;
  const union = setA.size + setB.size - shared;
  return { shared, jaccard: union === 0 ? 0 : shared / union, matchedTerms };
}
function createStorySnooze(
  post                                                                ,
  options                                                              = {},
)              {
  const now = options.now ?? Date.now();
  const hours = options.hours ?? 24;
  const terms = extractTerms(`${post.text} ${post.quotedText ?? ""}`, post.hashtags);
  const label =
    terms.slice(0, 3).join(" · ") ||
    post.text.trim().slice(0, 32) ||
    `post #${post.id}`;

  return {
    id: generateId(),
    postId: post.id,
    label,
    terms,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + hours * HOUR_MS).toISOString(),
    sourceClient: options.sourceClient ?? "unknown",
  };
}
function pruneExpiredSnoozes(
  snoozes               ,
  now         = Date.now(),
)                {
  return snoozes.filter((s) => {
    const exp = Date.parse(s.expiresAt);
    return Number.isFinite(exp) && exp > now;
  });
}
function mergeSnoozes(
  local               ,
  remote               ,
  now         = Date.now(),
)                {
  const byKey = new Map                     ();
  for (const s of pruneExpiredSnoozes(remote, now)) {
    byKey.set(s.id, s);
  }
  for (const s of pruneExpiredSnoozes(local, now)) {
    byKey.set(s.id, s);
  }
  return Array.from(byKey.values())
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, 100);
}

/**
 * Layer 2: Checks whether a post matches an active temporary 24h story snooze
 * (either by exact postId, semantic embedding cosine >= 0.78, or strong term overlap).
 */
function matchStorySnooze(
  post                                                                ,
  snoozes               ,
  options                                             = {},
)                     {
  const now = options.now ?? Date.now();
  const active = pruneExpiredSnoozes(snoozes, now);
  if (active.length === 0) return null;

  const postTerms = extractTerms(`${post.text} ${post.quotedText ?? ""}`, post.hashtags);

  for (const snooze of active) {
    if (snooze.postId === post.id) return snooze;

    if (options.postEmbedding && snooze.embedding) {
      const cos = cosineSimilarity(options.postEmbedding, snooze.embedding);
      if (cos >= 0.78) return snooze;
    }

    const { shared, jaccard } = termOverlapStats(postTerms, snooze.terms);
    if (shared >= 3 || (shared >= 2 && jaccard >= 0.25)) {
      return snooze;
    }
  }

  return null;
}

/**
 * Layer 1: Automatic rolling 24-hour story deduplication & topic fatigue.
 * Never alters long-term learned taste weights; grants a novelty exception for genuine counterpoints.
 */
function computeRepetitionPenalty(
  post                                                                ,
  seenStories                    = [],
  options                                                  = {},
)                                            {
  if (seenStories.length === 0) return null;
  const now = options.now ?? Date.now();
  const postTerms = extractTerms(`${post.text} ${post.quotedText ?? ""}`, post.hashtags);
  if (postTerms.length < 2) return null;

  let similarCount = 0;
  let maxShared = 0;
  let maxJaccard = 0;
  const termHits = new Map                ();

  for (const seen of seenStories) {
    if (seen.postId === post.id) continue;
    if (now - seen.seenAt > SEEN_WINDOW_MS) continue;
    const { shared, jaccard, matchedTerms } = termOverlapStats(postTerms, seen.terms);
    if (shared >= 3 || (shared >= 2 && jaccard >= 0.30)) {
      similarCount += 1;
      if (shared > maxShared) maxShared = shared;
      if (jaccard > maxJaccard) maxJaccard = jaccard;
      for (const term of matchedTerms) {
        termHits.set(term, (termHits.get(term) ?? 0) + 1);
      }
    }
  }

  if (similarCount === 0) return null;

  // Novelty exception: if the AI Judge identifies a genuine counterpoint on the same news,
  // let the first counterpoint through without collapsing it.
  if (options.judgeCategory === "counterpoint" && similarCount <= 2) {
    return null;
  }

  const topTopics = Array.from(termHits.entries())
    .sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      const aHash = a[0].startsWith("#") ? 1 : 0;
      const bHash = b[0].startsWith("#") ? 1 : 0;
      if (bHash !== aHash) return bHash - aHash;
      return b[0].length - a[0].length;
    })
    .slice(0, 4)
    .map(([term]) => term);
  const topicSuffix = topTopics.length > 0 ? `: ${topTopics.join(", ")}` : "";

  if (maxShared >= 4 || maxJaccard >= 0.48) {
    return {
      delta: -3.5,
      message: `Already saw this story today${topicSuffix}`,
    };
  }
  if (similarCount >= 3) {
    return {
      delta: -3.0,
      message: `Repeated topic (${similarCount}× today)${topicSuffix}`,
    };
  }
  if (similarCount === 2) {
    return {
      delta: -1.8,
      message: `Repeated topic today${topicSuffix}`,
    };
  }

  return null;
}

// --- packages/engine/src/judge.ts ---
const MECHANICAL_FARMING_PATTERNS                                                          = [
  {
    regex: /\bcomment\s+["']?[a-z0-9_-]+["']?\s+(and\s+)?(i'?ll|we'?ll)\s+(dm|send)\b/i,
    weight: 4.5,
    label: "DM comment funnel",
  },
  {
    regex: /\b(like|follow)\s*,?\s*(and\s+)?(repost|retweet|rt)\b.*\b(win|giveaway|dm|free)\b/i,
    weight: 4.5,
    label: "Engagement giveaway bait",
  },
  {
    regex: /\b(agree\?|thoughts\?|am i wrong\?|change my mind\??|who else\??)\s*[👇⬇️🔥👀💯]*$/i,
    weight: 3.0,
    label: "Reply-bait closer",
  },
  {
    regex: /^(unpopular opinion|hot take|harsh truth|read that again)\s*[:!\-]/i,
    weight: 2.5,
    label: "Formulaic hot-take opener",
  },
  {
    regex: /\b(10|7|5|12)\s+(harsh truths|frameworks|habits|things|secrets)\b.*(thread|🧵|👇)/i,
    weight: 3.5,
    label: "Recycled listicle thread bait",
  },
  {
    regex: /\b(bookmark this|save this for later|you won't believe|stop doing this)\b/i,
    weight: 2.5,
    label: "Clickbait callout",
  },
];

const COUNTERPOINT_PATTERNS           = [
  /\b(worth noting|on the other hand|counterpoint|to be fair|actually,|not quite|depends on|the flip side|devil'?s advocate|however,)\b/i,
  /\b(breaks if|edge case|tradeoff|in practice|that assumes)\b/i,
];

const GENUINE_SUBSTANCE_PATTERNS           = [
  /\b(measured|benchmark|postmortem|migrated|learned|debugged|shipped|paper|latency|memory|because)\b/i,
  /\b\d+(\.\d+)?\s*(ms|x|%|gb|mb|kb|fps|hz)\b/i,
];

function jaccardSimilarity(a             , b             )         {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Loop A: Retrieves the most relevant past feedback examples (Upvoted, Downvoted, and Kept corrections)
 * using cloud embeddings when available, falling back cleanly to lexical similarity.
 */
function retrieveSimilarExamples(
  post                                                                                 ,
  feedbackHistory                 ,
  maxExamples         = 4,
  postEmbedding           ,
)                  {
  const effectiveHistory = getEffectiveFeedbackHistory(feedbackHistory);
  const postTerms = new Set(
    extractTerms(`${post.text} ${post.quotedText ?? ""}`, post.hashtags),
  );
  const postHandle = normalizeHandle(post.authorHandle);

  const scored = effectiveHistory
    .filter(
      (ev) =>
        ev.postId !== post.id &&
        (isPositiveFeedbackAction(ev.action) || isNegativeFeedbackAction(ev.action)) &&
        Boolean(ev.postSnippet),
    )
    .map((ev) => {
      const evTerms = new Set(ev.terms ?? extractTerms(ev.postSnippet ?? ""));
      const lexical = jaccardSimilarity(postTerms, evTerms);
      const semantic =
        postEmbedding && ev.embedding
          ? Math.max(0, cosineSimilarity(postEmbedding, ev.embedding))
          : 0;
      let sim = semantic > 0 ? semantic * 0.75 + lexical * 0.25 : lexical;
      if (normalizeHandle(ev.authorHandle) === postHandle) {
        sim += 0.12;
      }
      if (ev.action === "false_positive") {
        sim += 0.2;
      }
      return { ev, sim };
    })
    .sort((a, b) => b.sim - a.sim);

  const picked                  = [];
  const usedIds = new Set        ();
  for (const item of scored) {
    if (picked.length >= maxExamples) break;
    if (item.sim > 0.05 || picked.length < 2) {
      picked.push(item.ev);
      usedIds.add(item.ev.id);
    }
  }

  const hasPos = picked.some((e) => isPositiveFeedbackAction(e.action));
  const hasNeg = picked.some((e) => isNegativeFeedbackAction(e.action));
  if (!hasPos) {
    const pos = effectiveHistory.find(
      (e) => !usedIds.has(e.id) && isPositiveFeedbackAction(e.action),
    );
    if (pos) picked.push(pos);
  }
  if (!hasNeg) {
    const neg = effectiveHistory.find(
      (e) => !usedIds.has(e.id) && isNegativeFeedbackAction(e.action),
    );
    if (neg) picked.push(neg);
  }

  return picked.slice(0, maxExamples);
}

/**
 * Local deterministic fallback & dev-mode Taste Judge.
 */
function evaluateWithLocalRubric(
  post               ,
  profile               ,
  feedbackHistory                 ,
  nowIso         = new Date().toISOString(),
  postEmbedding           ,
)               {
  const similar = retrieveSimilarExamples(post, feedbackHistory, 4, postEmbedding);
  const fullText = `${post.text}\n${post.quotedText ?? ""}`.trim();

  let farming = 1.5;
  let worthwhile = 5.5;
  let category                = "neutral";
  let reason = "Genuine post";

  for (const pat of MECHANICAL_FARMING_PATTERNS) {
    if (pat.regex.test(post.text)) {
      farming += pat.weight;
      worthwhile -= 1.8;
      category = "farming";
      reason = pat.label;
    }
  }

  const letters = post.text.replace(/[^A-Za-z]/g, "");
  const upperLetters = post.text.replace(/[^A-Z]/g, "");
  if (letters.length >= 20 && upperLetters.length / letters.length > 0.45) {
    farming += 2.0;
    worthwhile -= 1.0;
    if (category === "neutral") {
      category = "rage_bait";
      reason = "ALL-CAPS hype / bait";
    }
  }

  if (post.isPromoted) {
    farming = Math.max(farming, 9.0);
    worthwhile = Math.min(worthwhile, 1.0);
    category = "promo";
    reason = "Promoted ad";
  }

  const hasCounterpoint = COUNTERPOINT_PATTERNS.some((re) => re.test(post.text));
  if (hasCounterpoint && farming < 4.5) {
    worthwhile += 2.6;
    farming = Math.max(0.5, farming - 0.8);
    category = "counterpoint";
    reason = post.isQuote
      ? "Adds counterpoint to quoted post"
      : "Shows another side of the issue";
  }

  const hasSubstance = GENUINE_SUBSTANCE_PATTERNS.some((re) => re.test(fullText));
  if (hasSubstance && farming < 4.5) {
    worthwhile += 2.2;
    farming = Math.max(0.5, farming - 0.8);
    if (category === "neutral") {
      category = "insight";
      reason = "Concrete experience or detail";
    }
  }

  // Genuine casual / human observation stays cleanly visible ("show") without triggering boost highlight
  if (category === "neutral" && farming <= 2.0 && post.text.trim().length > 0) {
    category = "casual";
    worthwhile = Math.min(worthwhile, 4.5);
    reason = "Authentic casual post";
  }

  const postTerms = new Set(extractTerms(fullText, post.hashtags));
  for (const ex of similar) {
    const exTerms = new Set(ex.terms ?? extractTerms(ex.postSnippet ?? ""));
    const lexical = jaccardSimilarity(postTerms, exTerms);
    const semantic =
      postEmbedding && ex.embedding
        ? Math.max(0, cosineSimilarity(postEmbedding, ex.embedding))
        : 0;
    const sim = semantic > 0 ? semantic : lexical;
    if (sim < 0.14) continue;

    if (isNegativeFeedbackAction(ex.action)) {
      farming += 2.8 * Math.min(1, sim * 2.5);
      worthwhile -= 1.8 * Math.min(1, sim * 2.5);
      if (farming >= 5.5) {
        category = category === "farming" ? "farming" : "low_fit";
        reason = "Similar to downvoted posts";
      }
    } else if (ex.action === "false_positive") {
      farming = Math.max(0.5, farming - 3.5 * Math.min(1, sim * 2.5));
      worthwhile += 2.8 * Math.min(1, sim * 2.5);
      reason = "Kept via your past correction";
    } else if (isPositiveFeedbackAction(ex.action)) {
      worthwhile += 2.2 * Math.min(1, sim * 2.5);
      farming = Math.max(0.5, farming - 1.2 * Math.min(1, sim * 2.5));
      if (category === "neutral" || category === "casual") {
        reason = "Matches posts you upvoted";
      }
    }
  }

  for (const ruleText of profile.tasteProfile?.learnedRules ?? []) {
    const lower = ruleText.toLowerCase();
    if (lower.includes("counterpoint") && hasCounterpoint) {
      worthwhile += 0.6;
    }
  }

  const clampedWorthwhile = Number(Math.max(0, Math.min(10, worthwhile)).toFixed(1));
  const clampedFarming = Number(Math.max(0, Math.min(10, farming)).toFixed(1));

  return {
    postId: post.id,
    worthwhile: clampedWorthwhile,
    farming: clampedFarming,
    category,
    reason,
    similarExampleIds: similar.map((e) => e.id),
    source: "local-rubric",
    evaluatedAt: nowIso,
  };
}

/**
 * Loop B local distiller: summarizes recent Upvote, Downvote, and Keep-correction feedback
 * into editable human-readable taste rules.
 */
function distillTasteRulesLocally(
  feedbackHistory                 ,
  existingRules           = [],
)           {
  const rules = new Set        (existingRules);
  const effective = getEffectiveFeedbackHistory(feedbackHistory);
  const negativeEvents = effective.filter((e) => isNegativeFeedbackAction(e.action));
  const positiveEvents = effective.filter((e) => isPositiveFeedbackAction(e.action));
  const corrections = effective.filter((e) => e.action === "false_positive");

  if (negativeEvents.length > 0) {
    if (negativeEvents.some((e) => /\?|agree|thoughts|unpopular opinion|hot take/i.test(e.postSnippet ?? ""))) {
      rules.add("Filter reply-bait and formulaic hot-take posts, even from followed authors.");
    }
    if (negativeEvents.some((e) => /breaking|unbelievable|outrage|drama|gossip/i.test(e.postSnippet ?? ""))) {
      rules.add("Filter manufactured outrage, gossip, and rage-bait posts.");
    }
    if (negativeEvents.some((e) => /giveaway|dm|thread|10\s+/i.test(e.postSnippet ?? ""))) {
      rules.add("Filter DM funnels, giveaways, and recycled listicle threads.");
    }
    if (rules.size === existingRules.length) {
      const topTerms = negativeEvents
        .flatMap((e) => e.terms ?? [])
        .slice(0, 3);
      if (topTerms.length > 0) {
        rules.add(`Downrank off-taste posts similar to downvoted themes (${topTerms.join(", ")}).`);
      }
    }
  }

  if (positiveEvents.length > 0) {
    if (positiveEvents.some((e) => e.reasonTag === "counterpoint" || /worth noting|other side|depends|actually/i.test(e.postSnippet ?? ""))) {
      rules.add("Keep brief replies and quote-posts that offer a genuine counterpoint or the other side of an opinion.");
    }
    if (positiveEvents.some((e) => e.reasonTag === "casual" || /semicolon|dns|funny/i.test(e.postSnippet ?? ""))) {
      rules.add("Keep authentic casual observations and dry humor without requiring links or long explanations.");
    }
    if (positiveEvents.some((e) => e.reasonTag === "insight" || /benchmark|paper|measured|migrated|memory/i.test(e.postSnippet ?? ""))) {
      rules.add("Boost first-hand technical insights, measurements, and primary sources.");
    }
  }

  if (corrections.length > 0) {
    rules.add(`Avoid over-filtering posts similar to ${corrections.length} recent user-restored post(s).`);
  }

  return Array.from(rules).slice(0, 12);
}
function verdictToScoreDelta(verdict              )         {
  // Precision-first scoring: only allow strong negative scores capable of collapsing a post
  // when the judge has very high confidence that the post is blatant farming/spam/rage-bait.
  const isExplicitSpamCategory =
    verdict.category === "farming" ||
    verdict.category === "rage_bait" ||
    verdict.category === "promo";
  if (isExplicitSpamCategory && verdict.farming >= 8.0 && verdict.worthwhile <= 3.0) {
    return Number(Math.max(-5.5, -((verdict.farming - 4.5) * 1.15)).toFixed(2));
  }
  if (verdict.farming >= 8.5 && verdict.worthwhile <= 3.0) {
    return Number(Math.max(-5.5, -((verdict.farming - 5.0) * 1.1)).toFixed(2));
  }
  // Uncertain or mild negative verdicts are gently capped at -1.5 so they never solo-collapse a post
  const net = (verdict.worthwhile - verdict.farming) * 0.55;
  return Number(Math.max(-1.5, Math.min(4.5, net)).toFixed(2));
}
function buildJudgeSystemPrompt(profile               )         {
  const learned =
    profile.tasteProfile.learnedRules.length > 0
      ? `\nDistilled user taste rules:\n${profile.tasteProfile.learnedRules.map((r) => `- ${r}`).join("\n")}`
      : "";
  return `You are a precision-first personal X feed taste judge.
CRITICAL RULE — DEFAULT TO ALLOWING POSTS: A false positive (hiding a post the user wanted to see) is 10x worse than letting a mediocre post through.
- NEVER penalize a post for being short, casual, using stock/market tickers ($SPX, $QQQ, $VIX, $DXY, gold, copper, etc.), or lacking links/explanations.
- When "hasMedia": true, the post has an attached chart, image, or video that you CANNOT see. NEVER mark a short caption with "hasMedia": true as farming, promo, or low_fit just because the text is brief or cryptic.
- Reserve farming >= 8.5 (with worthwhile <= 3) STRICTLY for UNMISTAKABLE engagement farming, DM funnels ("comment X and I'll DM you"), giveaway RT bait, blatant rage-bait, or scam promos.
- When uncertain, keep farming <= 4 and worthwhile >= 5 so the post stays visible.
- Judge each post independently—the same author can post both great posts and posts the user wants filtered.

User's Feed Philosophy:
${profile.tasteProfile.philosophy}${learned}

Return ONLY valid JSON: {"verdicts":[{"postId":"...","worthwhile":0-10,"farming":0-10,"category":"insight|counterpoint|casual|news|farming|rage_bait|promo|low_fit|neutral","reason":"3-8 word explanation"}]}`;
}

// --- packages/engine/src/scorers.ts ---
const EMPTY_RESULT               = { delta: 0, reasons: [] };

const OBVIOUS_FUNNEL_PATTERNS                                          = [
  {
    regex: /\bcomment\s+["']?[a-z0-9_-]+["']?\s+(and\s+)?(i'?ll|we'?ll)\s+(dm|send)\b/i,
    label: "DM comment funnel",
  },
  {
    regex: /\b(like|follow)\s*,?\s*(and\s+)?(repost|retweet|rt)\b.*\b(win|giveaway|wallet|tokens)\b/i,
    label: "Giveaway engagement bait",
  },
];
class ContentFilterScorer                       {
           id = "content-filter";

  score(post               , ctx                )               {
    const filters = ctx.profile.contentFilters;
    const reasons                   = [];
    let delta = 0;
    let hardAction                            ;

    if (filters.hidePromoted && post.isPromoted) {
      delta -= 10;
      hardAction = "hide";
      reasons.push({
        scorerId: this.id,
        delta: -10,
        message: "Promoted post",
      });
    }

    if (filters.hideReposts && post.isRepost) {
      delta -= 4;
      reasons.push({
        scorerId: this.id,
        delta: -4,
        message: "Repost filtered",
      });
    }

    const textWithoutUrls = post.text.replace(/https?:\/\/\S+/g, "").trim();
    if (filters.hideLinksOnly && post.links.length > 0 && textWithoutUrls.length < 12) {
      delta -= 3;
      reasons.push({
        scorerId: this.id,
        delta: -3,
        message: "Link-only post",
      });
    }

    if (
      filters.hideShortPostsBelow > 0 &&
      !post.hasMedia &&
      textWithoutUrls.length > 0 &&
      textWithoutUrls.length < filters.hideShortPostsBelow
    ) {
      delta -= 2.5;
      reasons.push({
        scorerId: this.id,
        delta: -2.5,
        message: `Shorter than ${filters.hideShortPostsBelow} chars`,
      });
    }

    for (const pat of OBVIOUS_FUNNEL_PATTERNS) {
      if (pat.regex.test(post.text)) {
        delta -= 4;
        reasons.push({
          scorerId: this.id,
          delta: -4,
          message: pat.label,
        });
        break;
      }
    }

    if (reasons.length === 0) return EMPTY_RESULT;
    return { delta, reasons, hardAction };
  }
}
class KeywordRuleScorer                       {
           id = "keyword-rules";

  score(post               , ctx                )               {
    const rules = ctx.profile.rules;
    if (rules.length === 0) return EMPTY_RESULT;

    const mult = ctx.profile.learnedModel?.scorerWeights?.keywordRules ?? 1.0;
    const searchable = [
      post.text,
      post.quotedText ?? "",
      post.authorHandle,
      post.authorName,
      post.hashtags.map((h) => `#${h.replace(/^#+/, "")}`).join(" "),
    ]
      .join("\n")
      .toLowerCase();

    let delta = 0;
    const reasons                   = [];

    for (const rule of rules) {
      if (!rule.enabled || !rule.pattern.trim()) continue;

      let matched = false;
      if (rule.isRegex) {
        try {
          const regex = new RegExp(rule.pattern, "i");
          matched = regex.test(searchable);
        } catch {
          matched = false;
        }
      } else {
        matched = searchable.includes(rule.pattern.trim().toLowerCase());
      }

      if (matched) {
        const weighted = Number((rule.weight * mult).toFixed(2));
        delta += weighted;
        const label = rule.label?.trim() || rule.pattern;
        reasons.push({
          scorerId: this.id,
          delta: weighted,
          message:
            rule.weight >= 0
              ? `Boost rule: ${label}`
              : `Filter rule: ${label}`,
        });
      }
    }

    if (reasons.length === 0) return EMPTY_RESULT;
    return { delta, reasons };
  }
}
class AuthorWeightScorer                       {
           id = "author-weights";

  score(post               , ctx                )               {
    const handle = normalizeHandle(post.authorHandle);
    const rawWeight = ctx.profile.authorWeights[handle];
    if (rawWeight === undefined || rawWeight === 0) return EMPTY_RESULT;

    const mult = ctx.profile.learnedModel?.scorerWeights?.authorWeights ?? 1.0;
    const weight = Number((rawWeight * mult).toFixed(2));
    const hardAction = rawWeight <= -10 ? "hide" : undefined;
    return {
      delta: weight,
      hardAction,
      reasons: [
        {
          scorerId: this.id,
          delta: weight,
          message:
            rawWeight <= -10
              ? `Muted author @${handle}`
              : weight < 0
                ? `Less from @${handle} (${weight.toFixed(1)})`
                : `Boosted @${handle} (+${weight.toFixed(1)})`,
        },
      ],
    };
  }
}

function isTrustedAuthor(handle        , ctx                )          {
  const norm = normalizeHandle(handle);
  if (!norm) return false;
  if ((ctx.profile.authorWeights[norm] ?? 0) < 0) return false;
  let positiveOrKept = 0;
  let negative = 0;
  for (const ev of getEffectiveFeedbackHistory(ctx.feedbackHistory)) {
    if (normalizeHandle(ev.authorHandle) !== norm) continue;
    if (isPositiveFeedbackAction(ev.action)) positiveOrKept += 1;
    else if (
      isNegativeFeedbackAction(ev.action) ||
      ev.action === "less_author" ||
      ev.action === "mute_author"
    ) {
      negative += 1;
    }
  }
  return positiveOrKept >= 2 && negative === 0;
}

function isShortMediaCaption(post               )          {
  return Boolean(post.hasMedia && !post.isPromoted && post.text.trim().length < 180);
}
class TasteJudgeScorer                       {
           id = "taste-judge";

  score(post               , ctx                )               {
    if (!ctx.profile.tasteProfile?.aiJudgeEnabled || !ctx.judgeVerdict) {
      return EMPTY_RESULT;
    }
    const verdict = ctx.judgeVerdict;
    if (verdict.source === "story-snooze") {
      return {
        delta: -6,
        hardAction: "collapse",
        reasons: [
          {
            scorerId: this.id,
            delta: -6,
            message: verdict.reason || "Snoozed 24h",
          },
        ],
      };
    }
    const mult = ctx.profile.learnedModel?.scorerWeights?.tasteJudge ?? 1.0;
    let delta = Number((verdictToScoreDelta(verdict) * mult).toFixed(2));
    // Never let a text-only AI judge auto-collapse posts with attached charts/media or from trusted authors
    if (delta < 0) {
      if (isTrustedAuthor(post.authorHandle, ctx)) {
        return EMPTY_RESULT;
      }
      if (isShortMediaCaption(post)) {
        delta = Math.max(-0.5, delta);
        if (Math.abs(delta) < 0.35) return EMPTY_RESULT;
      }
    }
    const labelMap                         = {
      insight: "Insight",
      counterpoint: "Counterpoint",
      casual: "Casual",
      news: "News",
      farming: "Farming",
      rage_bait: "Rage-bait",
      promo: "Promo",
      low_fit: "Low fit",
      neutral: "Judge",
    };
    const prefix = labelMap[verdict.category] ?? "Judge";
    return {
      delta,
      reasons: [
        {
          scorerId: this.id,
          delta,
          message: `${prefix}: ${verdict.reason}`,
        },
      ],
    };
  }
}

/**
 * Loop C: Runs the cloud-synced online model parameters locally in <0.2ms per post.
 */
class LearnedModelScorer                       {
           id = "learned-model";

  score(post               , ctx                )               {
    const params = ctx.profile.learnedModel;
    if (!params || params.trainedOnCount === 0) return EMPTY_RESULT;

    const mult = params.scorerWeights?.learnedModel ?? 1.0;
    const { delta: rawDelta, topFeatures } = scoreWithLearnedModel(post, params);
    let delta = Number((rawDelta * mult).toFixed(2));
    if (delta < 0 && (isTrustedAuthor(post.authorHandle, ctx) || isShortMediaCaption(post))) {
      return EMPTY_RESULT;
    }
    if (Math.abs(delta) < 0.35) return EMPTY_RESULT;

    return {
      delta,
      reasons: [
        {
          scorerId: this.id,
          delta,
          message:
            delta < 0
              ? `Learned taste (${topFeatures.join(", ")})`
              : `Learned match (${topFeatures.join(", ")})`,
        },
      ],
    };
  }
}
class FeedbackMemoryScorer                       {
           id = "feedback-memory";

  score(post               , ctx                )               {
    if (ctx.feedbackHistory.length === 0) return EMPTY_RESULT;

    // Direct post feedback match (most recent event wins for this post)
    for (const event of ctx.feedbackHistory) {
      if (event.postId === post.id) {
        if (event.action === "undo") {
          return EMPTY_RESULT;
        }
        if (event.action === "false_positive") {
          return {
            delta: 0,
            hardAction: "show",
            reasons: [
              {
                scorerId: this.id,
                delta: 0,
                message: "Kept (filter corrected)",
              },
            ],
          };
        }
        if (
          isNegativeFeedbackAction(event.action) ||
          event.action === "less_author" ||
          event.action === "mute_author" ||
          event.action === "seen_story"
        ) {
          const snoozeTopic =
            event.terms && event.terms.length > 0
              ? `: ${event.terms.slice(0, 3).join(", ")}`
              : "";
          const msg =
            event.action === "less_author"
              ? `Less from @${event.authorHandle}`
              : event.action === "mute_author"
                ? `Muted @${event.authorHandle}`
                : event.action === "seen_story"
                  ? `Snoozed 24h${snoozeTopic}`
                  : "Downvoted by you";
          const isReversibleDownvote =
            event.action === "downvote" || event.action === "farming";
          return {
            delta: -10,
            hardAction: isReversibleDownvote ? "collapse_reversible" : "hide",
            reasons: [
              {
                scorerId: this.id,
                delta: -10,
                message: msg,
              },
            ],
          };
        }
        if (isPositiveFeedbackAction(event.action)) {
          return {
            delta: 3,
            reasons: [
              {
                scorerId: this.id,
                delta: 3,
                message: "Upvoted by you",
              },
            ],
          };
        }
      }
    }

    return EMPTY_RESULT;
  }
}

/**
 * Short-term novelty & story deduplication (24h window).
 * Completely separate from long-term taste weights so repeated breaking news never poisons the learner.
 */
class StoryNoveltyScorer                       {
           id = "story-novelty";

  score(post               , ctx                )               {
    const snoozed = matchStorySnooze(post, ctx.profile.storySnoozes ?? [], {
      now: ctx.now,
    });
    if (snoozed) {
      return {
        delta: -6,
        hardAction: "collapse",
        reasons: [
          {
            scorerId: this.id,
            delta: -6,
            message: `Snoozed 24h (${snoozed.label})`,
          },
        ],
      };
    }

    if (ctx.profile.uiOptions.dedupeRepeatedStories && ctx.seenStories?.length) {
      const rep = computeRepetitionPenalty(post, ctx.seenStories, {
        now: ctx.now,
        judgeCategory: ctx.judgeVerdict?.category,
      });
      if (rep) {
        return {
          delta: rep.delta,
          reasons: [
            {
              scorerId: this.id,
              delta: rep.delta,
              message: rep.message,
            },
          ],
        };
      }
    }

    return EMPTY_RESULT;
  }
}
function createDefaultScorers()               {
  return [
    new ContentFilterScorer(),
    new KeywordRuleScorer(),
    new AuthorWeightScorer(),
    new StoryNoveltyScorer(),
    new TasteJudgeScorer(),
    new LearnedModelScorer(),
    new FeedbackMemoryScorer(),
  ];
}

// --- packages/engine/src/pipeline.ts ---
const MAX_FEEDBACK_HISTORY = 2000;

function resolveDecision(
  postId        ,
  totalScore        ,
  reasons                  ,
  hardAction                            ,
  profile               ,
  now        ,
  verdict               ,
)           {
  const rounded = Number(totalScore.toFixed(2));
  let action                 = "show";

  if (!profile.uiOptions.enabled) {
    return { postId, action: "show", score: rounded, reasons, verdict, evaluatedAt: now };
  }

  if (hardAction === "show") {
    action = "show";
  } else if (hardAction === "collapse_reversible") {
    action = "collapse";
  } else if (hardAction === "hide" || hardAction === "collapse") {
    action = profile.uiOptions.displayMode === "hide" ? "hide" : "collapse";
  } else if (hardAction === "boost") {
    action = "boost";
  } else if (rounded <= profile.thresholds.hideBelow) {
    action = profile.uiOptions.displayMode === "hide" ? "hide" : "collapse";
  } else if (rounded <= profile.thresholds.collapseBelow) {
    action = profile.uiOptions.displayMode === "hide" ? "hide" : "collapse";
  } else if (rounded >= profile.thresholds.boostAbove) {
    action = "boost";
  }

  return {
    postId,
    action,
    score: rounded,
    reasons,
    verdict,
    evaluatedAt: now,
  };
}
class CustomizationEngine {
          syncScorers              ;
          asyncScorers                   ;

  constructor(
    syncScorers               = createDefaultScorers(),
    asyncScorers                    = [],
  ) {
    this.syncScorers = [...syncScorers];
    this.asyncScorers = [...asyncScorers];
  }

  registerScorer(scorer            )       {
    this.syncScorers = [
      ...this.syncScorers.filter((s) => s.id !== scorer.id),
      scorer,
    ];
  }

  registerAsyncScorer(scorer                 )       {
    this.asyncScorers = [
      ...this.asyncScorers.filter((s) => s.id !== scorer.id),
      scorer,
    ];
  }

  removeScorer(id        )       {
    this.syncScorers = this.syncScorers.filter((s) => s.id !== id);
    this.asyncScorers = this.asyncScorers.filter((s) => s.id !== id);
  }

  evaluate(
    post               ,
    rawProfile               ,
    feedbackHistory                  = [],
    now         = Date.now(),
    judgeVerdict               ,
    seenStories                    ,
  )           {
    const profile = ensureProfileDefaults(rawProfile);
    const ctx                 = {
      profile,
      feedbackHistory,
      judgeVerdict,
      seenStories,
      now,
    };
    let score = 0;
    const reasons                   = [];
    let hardAction                            ;

    for (const scorer of this.syncScorers) {
      const result = scorer.score(post, ctx);
      score += result.delta;
      if (result.reasons.length > 0) {
        reasons.push(...result.reasons);
      }
      if (result.hardAction === "show") {
        hardAction = "show";
      } else if (result.hardAction === "collapse_reversible" && hardAction !== "show") {
        hardAction = "collapse_reversible";
      } else if (
        result.hardAction === "hide" &&
        hardAction !== "show" &&
        hardAction !== "collapse_reversible"
      ) {
        hardAction = "hide";
      } else if (result.hardAction && !hardAction) {
        hardAction = result.hardAction;
      }
    }

    return resolveDecision(post.id, score, reasons, hardAction, profile, now, judgeVerdict);
  }

  async evaluateAsync(
    post               ,
    rawProfile               ,
    feedbackHistory                  = [],
    now         = Date.now(),
    judgeVerdict               ,
  )                    {
    const profile = ensureProfileDefaults(rawProfile);
    const base = this.evaluate(post, profile, feedbackHistory, now, judgeVerdict);
    if (this.asyncScorers.length === 0) {
      return base;
    }

    const ctx                 = { profile, feedbackHistory, judgeVerdict, now };
    let score = base.score;
    const reasons = [...base.reasons];
    let hardAction                             =
      base.action === "hide" ? "hide" : undefined;

    const settled = await Promise.allSettled(
      this.asyncScorers.map((s) => s.scoreAsync(post, ctx)),
    );

    for (const item of settled) {
      if (item.status !== "fulfilled") continue;
      const result = item.value;
      score += result.delta;
      if (result.reasons.length > 0) {
        reasons.push(...result.reasons);
      }
      if (result.hardAction === "show") {
        hardAction = "show";
      } else if (result.hardAction === "collapse_reversible" && hardAction !== "show") {
        hardAction = "collapse_reversible";
      } else if (
        result.hardAction === "hide" &&
        hardAction !== "show" &&
        hardAction !== "collapse_reversible"
      ) {
        hardAction = "hide";
      } else if (result.hardAction && !hardAction) {
        hardAction = result.hardAction;
      }
    }

    return resolveDecision(post.id, score, reasons, hardAction, profile, now, judgeVerdict);
  }

  applyFeedback(
    rawProfile               ,
    feedbackHistory                 ,
    input               ,
  )   
                           
                         
                                     
    {
    const profile = ensureProfileDefaults(rawProfile);
    const now = input.now ?? Date.now();
    const nowIso = new Date(now).toISOString();
    const handle = normalizeHandle(input.post.authorHandle);
    const terms = extractTerms(
      `${input.post.text} ${input.post.quotedText ?? ""}`,
      input.post.hashtags,
    );

    const event                = {
      id: generateId(),
      postId: input.post.id,
      authorHandle: handle,
      action: input.action,
      reasonTag: input.reasonTag,
      syncedToX: Boolean(input.syncedToX),
      sourceClient: input.sourceClient ?? "unknown",
      createdAt: nowIso,
      postSnippet: input.post.text.slice(0, 220),
      quotedSnippet: input.post.quotedText ? input.post.quotedText.slice(0, 160) : undefined,
      terms,
    };

    const nextWeights = { ...profile.authorWeights };
    const currentWeight = nextWeights[handle] ?? 0;

    let nextSnoozes = pruneExpiredSnoozes(profile.storySnoozes, now);

    switch (input.action) {
      case "seen_story": {
        // Temporary 24h story snooze: NEVER punishes author and NEVER trains long-term taste negatively!
        const snooze = createStorySnooze(input.post, {
          hours: 24,
          sourceClient: input.sourceClient ?? "unknown",
          now,
        });
        nextSnoozes = [snooze, ...nextSnoozes].slice(0, 100);
        break;
      }
      case "downvote":
      case "farming":
        // Strictly post-level! Never punishes the author's other posts.
        break;
      case "upvote":
      case "good_post":
        // Strictly post-level positive example.
        break;
      case "false_positive":
        // Also remove any temporary snooze that matched this exact post if user restored it
        nextSnoozes = nextSnoozes.filter((s) => s.postId !== input.post.id);
        if (currentWeight < 0 && currentWeight > -10) {
          nextWeights[handle] = Number(Math.min(0, currentWeight + 0.6).toFixed(2));
        }
        break;
      case "less_author":
        nextWeights[handle] = Number(Math.max(-10, currentWeight - 5.5).toFixed(2));
        break;
      case "not_interested":
        nextWeights[handle] = Number(Math.max(-10, currentWeight - 1.2).toFixed(2));
        break;
      case "less_like_this":
        nextWeights[handle] = Number(Math.max(-10, currentWeight - 0.8).toFixed(2));
        break;
      case "more_like_this":
        nextWeights[handle] = Number(Math.min(10, currentWeight + 1.0).toFixed(2));
        break;
      case "mute_author":
        nextWeights[handle] = -10;
        break;
      case "boost_author":
        nextWeights[handle] = Number(Math.min(10, Math.max(3, currentWeight + 2.5)).toFixed(2));
        break;
      case "undo": {
        const prev = feedbackHistory.find((ev) => ev.postId === input.post.id);
        // Remove any 24h story snooze created for this post
        nextSnoozes = nextSnoozes.filter((s) => s.postId !== input.post.id);
        const setOrDeleteWeight = (val        ) => {
          const rounded = Number(val.toFixed(2));
          if (Math.abs(rounded) < 0.05) delete nextWeights[handle];
          else nextWeights[handle] = rounded;
        };
        if (prev?.action === "less_author") {
          setOrDeleteWeight(Math.min(0, currentWeight + 5.5));
        } else if (prev?.action === "mute_author") {
          delete nextWeights[handle];
        } else if (prev?.action === "not_interested") {
          setOrDeleteWeight(Math.min(0, currentWeight + 1.2));
        } else if (prev?.action === "less_like_this") {
          setOrDeleteWeight(Math.min(0, currentWeight + 0.8));
        } else if (prev?.action === "more_like_this") {
          setOrDeleteWeight(Math.max(0, currentWeight - 1.0));
        } else if (prev?.action === "boost_author") {
          setOrDeleteWeight(Math.max(0, currentWeight - 2.5));
        }
        break;
      }
    }

    const nextHistory = [event, ...feedbackHistory].slice(0, MAX_FEEDBACK_HISTORY);
    const nextLearnedModel = trainModelFromFeedback(
      nextHistory,
      profile.learnedModel.scorerWeights,
      now,
    );

    const nextProfile                = {
      ...profile,
      revision: profile.revision + 1,
      updatedAt: nowIso,
      authorWeights: nextWeights,
      learnedModel: nextLearnedModel,
      storySnoozes: nextSnoozes,
    };

    return {
      profile: nextProfile,
      event,
      feedbackHistory: nextHistory,
    };
  }
}

// --- packages/engine/src/sync.ts ---
function mergeProfile(
  local               ,
  remote                      ,
)                {
  if (!remote) return local;
  if (remote.revision > local.revision) return remote;
  if (remote.revision < local.revision) return local;
  return Date.parse(remote.updatedAt) > Date.parse(local.updatedAt)
    ? remote
    : local;
}
function mergeFeedback(
  local                 ,
  remote                 ,
  limit         = 2000,
)                  {
  const byId = new Map                       ();
  for (const ev of remote) byId.set(ev.id, ev);
  for (const ev of local) byId.set(ev.id, ev);

  return Array.from(byId.values())
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, limit);
}
class SyncClient {
                   config            ;
                   fetchImpl              ;

  constructor(
    config            ,
    fetchImpl               ,
  ) {
    this.config = config;
    // Wrap native fetch so calling it from SyncClient never loses globalThis receiver ("Illegal invocation" in Chrome Service Workers)
    if (!fetchImpl || fetchImpl === globalThis.fetch) {
      this.fetchImpl = (input, init) => globalThis.fetch(input, init);
    } else {
      this.fetchImpl = fetchImpl;
    }
  }

          get baseUrl()         {
    return this.config.endpointUrl.replace(/\/+$/, "");
  }

          headers()                         {
    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${this.config.apiToken}`,
      "X-XFeed-Device": this.config.deviceId,
    };
  }

  async pullState(since         )                             {
    const query = since ? `?since=${encodeURIComponent(since)}` : "";
    const response = await this.fetchImpl(`${this.baseUrl}/v1/state${query}`, {
      method: "GET",
      headers: this.headers(),
    });
    if (!response.ok) {
      throw new Error(`Sync pull failed (${response.status})`);
    }
    return (await response.json())                     ;
  }

  async pushProfile(profile               )                                                         {
    const response = await this.fetchImpl(`${this.baseUrl}/v1/profile`, {
      method: "PUT",
      headers: this.headers(),
      body: JSON.stringify({ profile }),
    });
    if (!response.ok) {
      throw new Error(`Sync profile push failed (${response.status})`);
    }
    return (await response.json())                                                 ;
  }

  async pushFeedbackBatch(events                 )                                {
    if (events.length === 0) return { inserted: 0 };
    const response = await this.fetchImpl(`${this.baseUrl}/v1/feedback/batch`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({ events }),
    });
    if (!response.ok) {
      throw new Error(`Sync feedback push failed (${response.status})`);
    }
    return (await response.json())                        ;
  }

  async judgePosts(
    posts                 ,
    profile               ,
    feedbackHistory                 ,
  )                          {
    if (posts.length === 0) return [];
    const response = await this.fetchImpl(`${this.baseUrl}/v1/judge`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({
        posts,
        profile,
        feedbackHistory: feedbackHistory.slice(0, 120),
      }),
    });
    if (!response.ok) {
      throw new Error(`Judge request failed (${response.status})`);
    }
    const data = (await response.json())                                 ;
    return Array.isArray(data.verdicts) ? data.verdicts : [];
  }

  async reflectTaste(
    profile               ,
    feedbackHistory                 ,
  )                                                      {
    const response = await this.fetchImpl(`${this.baseUrl}/v1/reflect`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({
        profile,
        feedbackHistory: feedbackHistory.slice(0, 120),
      }),
    });
    if (!response.ok) {
      throw new Error(`Reflect request failed (${response.status})`);
    }
    return (await response.json())                                              ;
  }

  async syncAll(
    localProfile               ,
    localFeedback                 ,
    pendingFeedback                 ,
    lastSyncedAt         ,
  )                         {
    if (!this.config.enabled || !this.config.endpointUrl || !this.config.apiToken) {
      return {
        ok: false,
        profile: localProfile,
        feedbackHistory: localFeedback,
        pushedFeedbackCount: 0,
        pulledFeedbackCount: 0,
        error: "Sync is disabled or missing endpoint/token",
      };
    }

    try {
      let pushedCount = 0;
      if (pendingFeedback.length > 0) {
        const res = await this.pushFeedbackBatch(pendingFeedback);
        pushedCount = res.inserted;
      }

      const remote = await this.pullState(lastSyncedAt);
      const mergedFeedback = mergeFeedback(localFeedback, remote.feedback);
      let mergedProfile = ensureProfileDefaults(mergeProfile(localProfile, remote.profile));

      // Conflict-free multi-device learning: recompute learnedModel from the unified feedback log
      // (or take server-computed learnedModel when full history lives on server)
      const unifiedModel =
        remote.learnedModel &&
        remote.learnedModel.trainedOnCount >= mergedFeedback.length
          ? {
              ...remote.learnedModel,
              scorerWeights: mergedProfile.learnedModel.scorerWeights,
            }
          : trainModelFromFeedback(
              mergedFeedback,
              mergedProfile.learnedModel.scorerWeights,
            );
      const remoteSnoozeIds = new Set(
        (remote.profile?.storySnoozes ?? []).map((s) => s.id),
      );
      const hasNewLocalSnoozes = (localProfile.storySnoozes ?? []).some(
        (s) => !remoteSnoozeIds.has(s.id),
      );
      const mergedSnoozes = mergeSnoozes(
        localProfile.storySnoozes ?? [],
        remote.profile?.storySnoozes ?? [],
      );
      const remoteRev = remote.profile?.revision ?? 0;
      const needsPush =
        !remote.profile || localProfile.revision > remoteRev || hasNewLocalSnoozes;
      const nextRevision =
        hasNewLocalSnoozes && mergedProfile.revision <= remoteRev
          ? remoteRev + 1
          : mergedProfile.revision;
      mergedProfile = {
        ...mergedProfile,
        revision: nextRevision,
        updatedAt:
          nextRevision > mergedProfile.revision
            ? new Date().toISOString()
            : mergedProfile.updatedAt,
        learnedModel: unifiedModel,
        storySnoozes: mergedSnoozes,
      };

      // Push local profile if it is newer than remote, has new snoozes, or remote has no profile yet
      if (needsPush) {
        const pushed = await this.pushProfile(mergedProfile);
        const normalizedPushed = ensureProfileDefaults(pushed.profile);
        mergedProfile = {
          ...normalizedPushed,
          learnedModel: unifiedModel,
          storySnoozes: mergeSnoozes(
            mergedSnoozes,
            normalizedPushed.storySnoozes ?? [],
          ),
        };
      }

      return {
        ok: true,
        profile: mergedProfile,
        feedbackHistory: mergedFeedback,
        pushedFeedbackCount: pushedCount,
        pulledFeedbackCount: remote.feedback.length,
        serverTime: remote.serverTime,
      };
    } catch (error) {
      return {
        ok: false,
        profile: localProfile,
        feedbackHistory: localFeedback,
        pushedFeedbackCount: 0,
        pulledFeedbackCount: 0,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }
}

// --- packages/engine/src/index.ts ---


// --- packages/x-adapter/src/threadGroup.ts ---
/**
 * Pure thread-grouping algorithm: groups visually consecutive timeline tweets
 * that belong to the same X conversation thread (connected via vertical avatar
 * thread lines, explicit "Replying to @prevAuthor" header, or previously observed peer links).
 */
function partitionThreadGroups                           (
  nodes     ,
  knownPeers                           ,
)        {
  if (nodes.length === 0) return [];

  const sorted = [...nodes].sort((a, b) => {
    if (a.containerKey !== b.containerKey) {
      return a.containerKey < b.containerKey ? -1 : 1;
    }
    if (a.visualOrder !== b.visualOrder) {
      return a.visualOrder - b.visualOrder;
    }
    return a.domIndex - b.domIndex;
  });

  const groups        = [];
  let current      = [sorted[0]];

  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const curr = sorted[i];

    const sameContainer = prev.containerKey === curr.containerKey;
    const prevHandle = normalizeHandle(prev.authorHandle);
    const linkedByPeers = Boolean(
      knownPeers?.get(prev.postId)?.has(curr.postId) ||
        knownPeers?.get(curr.postId)?.has(prev.postId),
    );
    const smallGap =
      curr.gapFromPrevPx == null || (curr.gapFromPrevPx >= -8 && curr.gapFromPrevPx <= 24);
    const linkedByReplyHeader =
      smallGap && curr.replyingToHandles.includes(prevHandle);
    const linkedByConnector = prev.connectsDown || curr.connectsUp;

    if (sameContainer && (linkedByConnector || linkedByReplyHeader || linkedByPeers)) {
      current.push(curr);
    } else {
      groups.push(current);
      current = [curr];
    }
  }

  groups.push(current);
  return groups;
}

/**
 * Resolves a thread group as a single feed unit:
 * - If ANY tweet in a multi-post timeline thread is filtered (hide/collapse),
 *   the entire thread is filtered together so no original/reply post is left dangling.
 * - If the user expands the stub (or any post in the group is focal), the whole thread shows.
 */
function resolveThreadGroup   (
  members                           ,
)                           {
  const groupSize = members.length;
  const isExpanded = members.some((m) => m.isFocalPost || m.isUserExpanded);

  if (isExpanded) {
    return {
      isFiltered: false,
      isExpanded: true,
      primaryFiltered: null,
      groupSize,
    };
  }

  const filteredMembers = members.filter(
    (m) => m.decision.action === "hide" || m.decision.action === "collapse",
  );
  if (filteredMembers.length === 0) {
    return {
      isFiltered: false,
      isExpanded: false,
      primaryFiltered: null,
      groupSize,
    };
  }

  // Pick the strongest filtered trigger (prefer hard "hide" over "collapse", then lowest score)
  const primaryFiltered = [...filteredMembers].sort((a, b) => {
    const aHide = a.decision.action === "hide" ? 1 : 0;
    const bHide = b.decision.action === "hide" ? 1 : 0;
    if (bHide !== aHide) return bHide - aHide;
    return a.decision.score - b.decision.score;
  })[0];

  return {
    isFiltered: true,
    isExpanded: false,
    primaryFiltered,
    groupSize,
  };
}

function isVerticalConnectorElement(el             )          {
  if ((el.textContent ?? "").trim().length > 0) return false;
  if (el.querySelector("img, svg, a, button, video")) return false;
  const cs = window.getComputedStyle(el);
  const bg = cs.backgroundColor;
  if (!bg || bg === "transparent" || bg === "rgba(0, 0, 0, 0)") return false;
  const w = parseFloat(cs.width);
  if (!Number.isFinite(w) || w < 1 || w > 4.5) return false;
  // When visible, also verify it has vertical extent (thread bars are taller than wide)
  const rect = el.getBoundingClientRect();
  if (rect.width > 0 || rect.height > 0) {
    return rect.width >= 1 && rect.width <= 4.5 && rect.height >= 6;
  }
  const h = parseFloat(cs.height);
  return !Number.isFinite(h) || h >= 4 || cs.flexGrow === "1";
}

function containsVerticalConnector(root             )          {
  if (isVerticalConnectorElement(root)) return true;
  const descendants = root.querySelectorAll             ("div");
  for (const child of descendants) {
    if (isVerticalConnectorElement(child)) return true;
  }
  return false;
}

/**
 * Detects whether an X timeline tweet has a vertical thread connector line
 * above or below its avatar column. Caches results on dataset keyed by postId
 * so collapsing/hiding the article never loses its thread connectivity metadata.
 */
function detectDomThreadConnectors(
  article             ,
  post               ,
)                                                                              {
  // Reuse cached connector metadata whenever this article still represents the same postId
  // (avoids repeated getComputedStyle / getBoundingClientRect forced reflows on every scroll mutation)
  if (article.dataset.xfeedConnPostId === post.id) {
    const cachedReply = article.dataset.xfeedReplyingTo ?? "";
    return {
      connectsUp: article.dataset.xfeedConnUp === "1",
      connectsDown: article.dataset.xfeedConnDown === "1",
      replyingToHandles: cachedReply ? cachedReply.split(",").filter(Boolean) : [],
    };
  }

  let connectsUp = false;
  let connectsDown = false;

  const avatar = article.querySelector             ('[data-testid="Tweet-User-Avatar"]');
  if (avatar) {
    // Walk up at most 3 levels to find the narrow avatar column containing sibling connector bars
    let branch              = avatar;
    let column                     = avatar.parentElement;
    for (let depth = 0; depth < 3 && column && column !== article; depth++) {
      if (
        column.querySelector('[data-testid="tweetText"]') ||
        column.querySelector('[data-testid="User-Name"]')
      ) {
        break;
      }
      const children = Array.from(column.children).filter(
        (c)                   => c instanceof HTMLElement,
      );
      if (children.length > 1) {
        const branchIdx = children.indexOf(branch);
        if (branchIdx !== -1) {
          for (let i = 0; i < branchIdx; i++) {
            if (containsVerticalConnector(children[i])) {
              connectsUp = true;
            }
          }
          for (let i = branchIdx + 1; i < children.length; i++) {
            if (containsVerticalConnector(children[i])) {
              connectsDown = true;
            }
          }
        }
      }
      branch = column;
      column = column.parentElement;
    }
  }

  // Fallback: detect explicit "Replying to @handle" header above tweet text
  const replyingToHandles           = [];
  const textEls = article.querySelectorAll             ("div");
  for (const el of textEls) {
    if (el.closest('[data-testid="tweetText"]')) continue;
    if (el.closest('[data-testid="User-Name"]')) continue;
    const raw = (el.textContent ?? "").trim();
    if (raw.length > 120 || !/^Replying to\b/i.test(raw)) continue;
    const links = el.querySelectorAll                   ('a[href^="/"]');
    for (const a of links) {
      const handle = normalizeHandle((a.getAttribute("href") ?? "").replace(/^\/+/, "").split("/")[0] ?? "");
      if (handle && !replyingToHandles.includes(handle)) {
        replyingToHandles.push(handle);
      }
    }
    break;
  }

  article.dataset.xfeedConnPostId = post.id;
  article.dataset.xfeedConnUp = connectsUp ? "1" : "0";
  article.dataset.xfeedConnDown = connectsDown ? "1" : "0";
  article.dataset.xfeedReplyingTo = replyingToHandles.join(",");

  return { connectsUp, connectsDown, replyingToHandles };
}

/**
 * Extracts a stable visual vertical ordering coordinate for a virtualized X cellInnerDiv.
 */
function getCellVisualY(cell             )         {
  const transform = cell.style.transform || "";
  const match = transform.match(/translate(?:Y|3d)\((?:[^,]+,\s*)?(-?\d+(?:\.\d+)?)px/);
  if (match?.[1]) {
    const val = parseFloat(match[1]);
    if (Number.isFinite(val)) return val;
  }
  const rect = cell.getBoundingClientRect();
  return rect.top + window.scrollY;
}

const THREAD_FOOTER_PHRASES = [
  "show this thread",
  "show more replies",
  "show probable spam",
];
function isThreadFooterCell(cell             )          {
  if (cell.querySelector('article[data-testid="tweet"]')) return false;
  const text = (cell.textContent ?? "").trim().toLowerCase();
  return (
    text.length > 0 &&
    text.length <= 80 &&
    THREAD_FOOTER_PHRASES.some((p) => text.includes(p))
  );
}

// --- packages/x-adapter/src/controller.ts ---
class XFeedController {
                   bridge            ;
                   engine                     ;
          profile                = createDefaultProfile();
          feedbackHistory                  = [];
          observer                          = null;
          cleanupNativeObserver                      = null;
          scanTimer                                       = null;
          judgeTimer                                       = null;
          persistSeenTimer                                       = null;
          pendingJudgePosts = new Map                                                       ();
          verdictCache = new Map                      ();
          decisionCache = new Map                                                     ();
          judgedPostIds = new Set        ();
          userExpandedPostIds = new Set        ();
          sentToXPostIds = new Set        ();
          dismissedPostsById = new Map                       ();
          threadPeersByPostId = new Map                     ();
          lastTasteKey         = "";
          lastHudKey         = "";
          isApplyingDom          = false;
          evaluatedPostActions = new Map                                                ();
          seenStories = new Map                         ();
          lastPathname         = "";
          cleanupPopstate                      = null;
          cleanupLifecycle                      = null;

  constructor(
    bridge            ,
    engine                      = new CustomizationEngine(),
  ) {
    this.bridge = bridge;
    this.engine = engine;
  }

  getEngine()                      {
    return this.engine;
  }

  getState()               {
    return {
      profile: this.profile,
      feedbackHistory: this.feedbackHistory,
    };
  }

          loadSeenStories()       {
    try {
      const raw = window.localStorage?.getItem("xfeed_seen_stories_v1");
      if (!raw) return;
      const arr = JSON.parse(raw)                     ;
      const cutoff = Date.now() - 24 * 60 * 60 * 1000;
      for (const item of arr) {
        if (item?.postId && item.seenAt > cutoff && Array.isArray(item.terms)) {
          this.seenStories.set(item.postId, item);
        }
      }
    } catch {
      // Ignore storage errors
    }
  }

          schedulePersistSeenStories()       {
    if (this.persistSeenTimer !== null) return;
    this.persistSeenTimer = setTimeout(() => {
      this.persistSeenTimer = null;
      this.persistSeenStories();
    }, 5000);
  }

          persistSeenStories()       {
    if (this.persistSeenTimer !== null) {
      clearTimeout(this.persistSeenTimer);
      this.persistSeenTimer = null;
    }
    try {
      const cutoff = Date.now() - 24 * 60 * 60 * 1000;
      const fresh = Array.from(this.seenStories.values())
        .filter((s) => s.seenAt > cutoff)
        .sort((a, b) => a.seenAt - b.seenAt)
        .slice(-300);
      this.seenStories.clear();
      for (const s of fresh) this.seenStories.set(s.postId, s);
      window.localStorage?.setItem("xfeed_seen_stories_v1", JSON.stringify(fresh));
    } catch {
      // Ignore storage errors
    }
  }

          computeTasteKey(profile               )         {
    return `${profile.tasteProfile.aiJudgeEnabled}|${profile.tasteProfile.philosophy}|${profile.tasteProfile.learnedRules.join("\n")}`;
  }

  async start()                {
    injectStyles();
    this.loadSeenStories();
    const state = await this.bridge.loadState();
    this.profile = ensureProfileDefaults(state.profile);
    this.lastTasteKey = this.computeTasteKey(this.profile);
    this.feedbackHistory = state.feedbackHistory;

    this.bridge.onStateUpdated?.((nextState) => {
      const incoming = ensureProfileDefaults(nextState.profile);
      const isStale =
        incoming.revision < this.profile.revision ||
        (incoming.revision === this.profile.revision &&
          Date.parse(incoming.updatedAt) < Date.parse(this.profile.updatedAt));
      if (isStale) {
        this.profile = {
          ...this.profile,
          storySnoozes: mergeSnoozes(
            this.profile.storySnoozes ?? [],
            incoming.storySnoozes ?? [],
          ),
        };
        this.feedbackHistory = mergeFeedback(
          this.feedbackHistory,
          nextState.feedbackHistory,
        );
      } else {
        const isExplicitReset =
          nextState.feedbackHistory.length === 0 &&
          incoming.revision > this.profile.revision &&
          Object.keys(incoming.authorWeights).length === 0 &&
          (incoming.storySnoozes?.length ?? 0) === 0;
        this.profile = incoming;
        this.feedbackHistory = isExplicitReset
          ? []
          : mergeFeedback(this.feedbackHistory, nextState.feedbackHistory);
      }
      const nextTasteKey = this.computeTasteKey(this.profile);
      if (nextTasteKey !== this.lastTasteKey) {
        this.lastTasteKey = nextTasteKey;
        this.verdictCache.clear();
        this.judgedPostIds.clear();
      }
      this.reprocessAll(true);
    });

    this.cleanupNativeObserver = installNativeFeedbackObserver((post) => {
      if (!this.profile.uiOptions.observeNativeXFeedback) return;
      void this.handleFeedback(post, "downvote", null, true, "native_x");
    });

    this.observer = new MutationObserver((records) => {
      if (this.isApplyingDom || document.hidden) return;
      if (window.location.pathname !== this.lastPathname) {
        this.scheduleScan();
        return;
      }
      // Ignore pure text ticks (video timers, live engagement counters) and our own injected UI
      for (const rec of records) {
        for (const node of rec.addedNodes) {
          if (node.nodeType !== 1) continue;
          const el = node               ;
          if (
            el.id === "xfeed-floating-pill" ||
            el.classList?.contains("xfeed-action-bar") ||
            el.classList?.contains("xfeed-collapse-stub") ||
            el.closest?.('[data-testid="app-text-transition-container"]')
          ) {
            continue;
          }
          this.scheduleScan();
          return;
        }
        for (const node of rec.removedNodes) {
          if (node.nodeType !== 1) continue;
          const el = node               ;
          if (
            el.classList?.contains("xfeed-action-bar") ||
            el.classList?.contains("xfeed-collapse-stub") ||
            el.closest?.('[data-testid="app-text-transition-container"]')
          ) {
            continue;
          }
          this.scheduleScan();
          return;
        }
      }
    });
    if (document.body) {
      this.observer.observe(document.body, { childList: true, subtree: true });
    }

    const onRouteChange = () => {
      this.reprocessAll(true);
    };
    window.addEventListener("popstate", onRouteChange);
    this.cleanupPopstate = () => window.removeEventListener("popstate", onRouteChange);

    const onVisibilityOrHide = () => {
      if (document.hidden) {
        if (this.scanTimer !== null) {
          clearTimeout(this.scanTimer);
          this.scanTimer = null;
        }
        if (this.judgeTimer !== null) {
          clearTimeout(this.judgeTimer);
          this.judgeTimer = null;
        }
        this.persistSeenStories();
      } else {
        this.scheduleScan();
      }
    };
    const onPageHide = () => {
      this.persistSeenStories();
    };
    document.addEventListener("visibilitychange", onVisibilityOrHide);
    window.addEventListener("pagehide", onPageHide);
    this.cleanupLifecycle = () => {
      document.removeEventListener("visibilitychange", onVisibilityOrHide);
      window.removeEventListener("pagehide", onPageHide);
    };

    this.reprocessAll(true);
  }

  stop()       {
    this.observer?.disconnect();
    this.observer = null;
    this.cleanupNativeObserver?.();
    this.cleanupNativeObserver = null;
    this.cleanupPopstate?.();
    this.cleanupPopstate = null;
    this.cleanupLifecycle?.();
    this.cleanupLifecycle = null;
    if (this.scanTimer !== null) {
      clearTimeout(this.scanTimer);
      this.scanTimer = null;
    }
    if (this.judgeTimer !== null) {
      clearTimeout(this.judgeTimer);
      this.judgeTimer = null;
    }
    this.persistSeenStories();
  }

          scheduleScan()       {
    if (document.hidden || this.scanTimer !== null) return;
    this.scanTimer = setTimeout(() => {
      this.scanTimer = null;
      if (!document.hidden) {
        this.reprocessAll(false);
      }
    }, 220);
  }

          scheduleJudgeFlush()       {
    if (document.hidden || !this.bridge.judgePosts || !this.profile.tasteProfile.aiJudgeEnabled) return;
    if (this.judgeTimer !== null) return;
    this.judgeTimer = setTimeout(() => {
      this.judgeTimer = null;
      void this.flushJudgeQueue();
    }, 750);
  }

          async flushJudgeQueue()                {
    if (document.hidden || !this.bridge.judgePosts || this.pendingJudgePosts.size === 0) return;

    // Only judge posts still attached to the live DOM (skip posts the user already flick-scrolled past)
    const batch                  = [];
    for (const [id, entry] of this.pendingJudgePosts.entries()) {
      this.pendingJudgePosts.delete(id);
      if (!entry.article.isConnected) {
        this.judgedPostIds.delete(id);
        continue;
      }
      batch.push(entry.post);
      if (batch.length >= 12) break;
    }
    if (batch.length === 0) return;

    try {
      const verdicts = await this.bridge.judgePosts(
        batch,
        this.profile,
        this.feedbackHistory,
      );
      if (verdicts.length === 0) return;
      for (const verdict of verdicts) {
        this.verdictCache.set(verdict.postId, verdict);
      }
      this.reprocessAll(true);
    } catch {
      // Non-fatal: Stage 1 sync decisions remain active
    }

    if (this.pendingJudgePosts.size > 0 && !document.hidden) {
      this.scheduleJudgeFlush();
    }
  }

          computeStats()            {
    let hidden = 0;
    let collapsed = 0;
    let boosted = 0;
    for (const action of this.evaluatedPostActions.values()) {
      if (action === "hide") hidden += 1;
      else if (action === "collapse") collapsed += 1;
      else if (action === "boost") boosted += 1;
    }
    return {
      seen: this.evaluatedPostActions.size,
      hidden,
      collapsed,
      boosted,
    };
  }

          updateHud()       {
    const stats = this.computeStats();
    const enabled = this.profile.uiOptions.enabled;
    const hudKey = `${enabled ? 1 : 0}:${stats.seen}:${stats.hidden}:${stats.collapsed}:${stats.boosted}`;
    if (hudKey === this.lastHudKey) return;
    this.lastHudKey = hudKey;
    renderFloatingPill(stats, enabled, () => {
      if (this.bridge.openTuningPanel) {
        this.bridge.openTuningPanel();
      } else {
        void this.toggleEnabled();
      }
    });
    this.bridge.reportStats?.(stats);
  }

          async toggleEnabled()                {
    const updated                = {
      ...this.profile,
      revision: this.profile.revision + 1,
      updatedAt: new Date().toISOString(),
      uiOptions: {
        ...this.profile.uiOptions,
        enabled: !this.profile.uiOptions.enabled,
      },
    };
    this.profile = updated;
    await this.bridge.saveProfile(updated);
    this.reprocessAll(true);
  }

          async handleFeedback(
    post               ,
    action                ,
    article                    ,
    alreadySyncedToX          = false,
    reasonTag         ,
  )                {
    let syncedToX = alreadySyncedToX;
    if (
      !alreadySyncedToX &&
      (action === "downvote" ||
        action === "farming" ||
        action === "not_interested" ||
        action === "less_author") &&
      article &&
      this.profile.uiOptions.forwardNotInterestedToX
    ) {
      const cell = article.closest             ('[data-testid="cellInnerDiv"]') ?? article;
      cell.dataset.xfeedDismissedPostId = post.id;
      cell.dataset.xfeedDismissedAction = action;
      this.dismissedPostsById.set(post.id, post);

      if (action === "less_author") {
        const res = await triggerNativeLessAuthor(article, post.authorHandle);
        syncedToX = res.notInterestedClicked;
      } else {
        syncedToX = await triggerNativeNotInterested(article);
      }

      if (syncedToX) {
        this.sentToXPostIds.add(post.id);
        setTimeout(() => this.syncNativeBanners(), 150);
        setTimeout(() => this.syncNativeBanners(), 550);
      }
    } else if (
      !alreadySyncedToX &&
      (action === "upvote" || action === "good_post" || action === "more_like_this") &&
      article &&
      this.profile.uiOptions.forwardNotInterestedToX
    ) {
      syncedToX = await triggerNativeLike(article);
    } else if (
      !alreadySyncedToX &&
      action === "undo" &&
      article &&
      this.profile.uiOptions.forwardNotInterestedToX
    ) {
      const prev = this.feedbackHistory.find((ev) => ev.postId === post.id);
      if (
        prev &&
        (prev.action === "upvote" ||
          prev.action === "good_post" ||
          prev.action === "more_like_this")
      ) {
        await triggerNativeUnlike(article);
      }
    }

    if (
      action === "downvote" ||
      action === "farming" ||
      action === "not_interested" ||
      action === "seen_story" ||
      action === "less_author" ||
      action === "mute_author"
    ) {
      // If the user previously clicked "Show" on this post (or its thread), un-expand all posts in the thread
      this.userExpandedPostIds.delete(post.id);
      const peers = this.threadPeersByPostId.get(post.id);
      if (peers) {
        for (const peerId of peers) {
          this.userExpandedPostIds.delete(peerId);
        }
      }
    }

    const result = this.engine.applyFeedback(this.profile, this.feedbackHistory, {
      post,
      action,
      reasonTag,
      syncedToX,
      sourceClient: this.bridge.clientKind,
    });
    this.profile = result.profile;
    this.feedbackHistory = result.feedbackHistory;
    // Update DOM immediately (0ms feedback) before persisting & syncing in background
    this.reprocessAll(true);

    await this.bridge.recordFeedback(
      result.event,
      result.profile,
      result.feedbackHistory,
    );
    this.reprocessAll(true);
  }

          syncNativeBanners()       {
    const prevApplying = this.isApplyingDom;
    this.isApplyingDom = true;
    try {
      hideNativeDismissedBanners(
        this.profile.uiOptions.enabled,
        (postId) => this.dismissedPostsById.get(postId),
        (post) => {
          if (post) {
            this.sentToXPostIds.delete(post.id);
            void this.handleFeedback(post, "undo", null, true);
          }
          // Re-scan right after X restores the tweet DOM node
          setTimeout(() => this.reprocessAll(true), 180);
          setTimeout(() => this.reprocessAll(true), 550);
        },
      );
    } finally {
      if (!prevApplying) {
        this.observer?.takeRecords();
        this.isApplyingDom = false;
      }
    }
  }

          async handleTellX(
    post               ,
    article             ,
  )                   {
    const cell = article.closest             ('[data-testid="cellInnerDiv"]') ?? article;
    cell.dataset.xfeedDismissedPostId = post.id;
    this.dismissedPostsById.set(post.id, post);

    const ok = await triggerNativeNotInterested(article);
    if (!ok) return false;

    this.sentToXPostIds.add(post.id);
    // Transform X's "Thanks. X will use this..." banner into our reversible stub & hide survey rows
    setTimeout(() => this.syncNativeBanners(), 180);
    setTimeout(() => this.syncNativeBanners(), 600);

    // If the post was auto-filtered (not yet explicitly downvoted), record it as synced downvote too
    const latest = this.feedbackHistory.find((ev) => ev.postId === post.id);
    if (
      !latest ||
      latest.action === "undo" ||
      (!latest.syncedToX && latest.action !== "downvote" && latest.action !== "less_author")
    ) {
      await this.handleFeedback(post, "downvote", article, true, "tell_x");
    }
    return true;
  }

  reprocessAll(force         )       {
    if (document.hidden && !force) return;
    this.isApplyingDom = true;
    try {
      this.reprocessAllInner(force);
    } finally {
      this.observer?.takeRecords();
      this.isApplyingDom = false;
    }
  }

          reprocessAllInner(force         )       {
    const currentPath = window.location.pathname;
    if (currentPath !== this.lastPathname) {
      this.lastPathname = currentPath;
      force = true;
    }
    // Never touch DOM, layout, or overlay pills on X sign-in / auth flows
    if (isAuthRoute()) {
      clearLayoutOptions();
      hideFloatingPill();
      return;
    }
    injectStyles();
    applyLayoutOptions(this.profile);
    this.syncNativeBanners();
    if (force) {
      this.evaluatedPostActions.clear();
      this.decisionCache.clear();
    }
    const rev = this.profile.revision;
    const revKey = String(rev);
    const focalStatusId = getFocalStatusId();
    const articles = Array.from(
      document.querySelectorAll             ('article[data-testid="tweet"]'),
    );

    // Assign stable IDs to parent containers so we only group cells inside the same timeline list
    const containerIds = new WeakMap                     ();
    let containerSeq = 0;
    const getContainerKey = (cell             )         => {
      const parent = cell.parentElement;
      if (!parent) return "root";
      let id = containerIds.get(parent);
      if (!id) {
        id = `c${++containerSeq}`;
        containerIds.set(parent, id);
      }
      return id;
    };

                             
                           
                        
                          
                     
                           
                           
                          
                       
                          
                            
                                  
                                   
     

    const rawNodes                  = [];
    for (let idx = 0; idx < articles.length; idx++) {
      const article = articles[idx];
      const post = extractPostCandidate(article);
      if (!post) continue;
      const cell = article.closest             ('[data-testid="cellInnerDiv"]') ?? article;
      const conn = focalStatusId
        ? { connectsUp: false, connectsDown: false, replyingToHandles: [] }
        : detectDomThreadConnectors(article, post);
      rawNodes.push({
        article,
        cell,
        post,
        postId: post.id,
        authorHandle: post.authorHandle,
        containerKey: getContainerKey(cell),
        visualOrder: getCellVisualY(cell),
        domIndex: idx,
        connectsUp: conn.connectsUp,
        connectsDown: conn.connectsDown,
        replyingToHandles: conn.replyingToHandles,
        gapFromPrevPx: null,
      });
    }

    // Sort visually and only measure pixel gaps when a tweet needs the reply-header fallback
    rawNodes.sort((a, b) => {
      if (a.containerKey !== b.containerKey) return a.containerKey < b.containerKey ? -1 : 1;
      if (a.visualOrder !== b.visualOrder) return a.visualOrder - b.visualOrder;
      return a.domIndex - b.domIndex;
    });
    for (let i = 1; i < rawNodes.length; i++) {
      const prev = rawNodes[i - 1];
      const curr = rawNodes[i];
      if (
        prev.containerKey === curr.containerKey &&
        !prev.connectsDown &&
        !curr.connectsUp &&
        curr.replyingToHandles.length > 0
      ) {
        const prevRect = prev.cell.getBoundingClientRect();
        const currRect = curr.cell.getBoundingClientRect();
        if (prevRect.bottom > 0 && currRect.top > 0) {
          curr.gapFromPrevPx = currRect.top - prevRect.bottom;
        }
      }
    }

    const groups = focalStatusId
      ? rawNodes.map((n) => [n])
      : partitionThreadGroups(rawNodes, this.threadPeersByPostId);

    // Record discovered multi-post thread peer links in memory so hiding/collapsing never breaks grouping
    for (const group of groups) {
      if (group.length < 2) continue;
      const ids = group.map((n) => n.postId);
      for (const id of ids) {
        let set = this.threadPeersByPostId.get(id);
        if (!set) {
          set = new Set        ();
          this.threadPeersByPostId.set(id, set);
        }
        for (const other of ids) {
          if (other !== id) set.add(other);
        }
      }
    }

    // Track most recent feedback action per postId so clicked buttons stay visually highlighted
    const latestActionByPostId = new Map                        ();
    for (const ev of this.feedbackHistory) {
      if (!latestActionByPostId.has(ev.postId)) {
        latestActionByPostId.set(ev.postId, ev.action);
      }
    }

    // Track filtered thread spans per container so middle "..." connectors and "Show this thread" footers also hide
    const filteredThreadSpans         
                             
                   
                   
                                
       = [];

    for (let gIdx = 0; gIdx < groups.length; gIdx++) {
      const group = groups[gIdx];
      const evaluated = group.map((node) => {
        const verdict = this.verdictCache.get(node.postId);
        const isFocalPost = Boolean(focalStatusId && node.postId === focalStatusId);
        const ownSeen = this.seenStories.get(node.postId);
        const evalKey = `${revKey}:${node.postId}:${verdict ? "j" : "s"}`;
        let decision = this.decisionCache.get(evalKey);
        if (!decision) {
          const earlierSeen =
            focalStatusId || node.post.sourceFeed === "post_detail"
              ? []
              : Array.from(this.seenStories.values()).filter(
                  (s) => s.postId !== node.postId && (!ownSeen || s.seenAt < ownSeen.seenAt),
                );
          decision = this.engine.evaluate(
            node.post,
            this.profile,
            this.feedbackHistory,
            Date.now(),
            verdict,
            earlierSeen,
          );
          if (this.decisionCache.size > 400) {
            this.decisionCache.clear();
          }
          this.decisionCache.set(evalKey, decision);
        }
        return {
          item: node,
          postId: node.postId,
          verdict,
          ownSeen,
          decision,
          isFocalPost,
          isUserExpanded: this.userExpandedPostIds.has(node.postId),
        };
      });

      const groupRes = resolveThreadGroup(evaluated);
      const groupPostIds = group.map((n) => n.postId);
      const groupStamp =
        group.length > 1
          ? `g:${groupPostIds.join(",")}:${groupRes.isFiltered ? `f(${groupRes.primaryFiltered?.postId})` : groupRes.isExpanded ? "e" : "o"}`
          : "g1";

      if (group.length > 1 && groupRes.isFiltered && this.profile.uiOptions.enabled) {
        const parentEl = group[0].cell.parentElement;
        if (parentEl) {
          const nextGroup = groups[gIdx + 1];
          const nextTweetY =
            nextGroup && nextGroup[0].cell.parentElement === parentEl
              ? nextGroup[0].visualOrder
              : null;
          filteredThreadSpans.push({
            container: parentEl,
            minY: group[0].visualOrder,
            maxY: group[group.length - 1].visualOrder,
            nextTweetY,
          });
        }
      }

      for (const member of evaluated) {
        const { item, decision, verdict, ownSeen, isFocalPost } = member;
        const { article, cell, post } = item;
        const isCompanionHidden = Boolean(
          group.length > 1 &&
            groupRes.isFiltered &&
            groupRes.primaryFiltered &&
            groupRes.primaryFiltered.postId !== post.id,
        );
        const effectiveExpanded = groupRes.isExpanded;
        const effectiveAction = isFocalPost
          ? "show"
          : isCompanionHidden
            ? "hide"
            : decision.action;
        this.evaluatedPostActions.set(post.id, effectiveAction);

        const latestAction = latestActionByPostId.get(post.id) ?? null;
        const activeAction = latestAction === "undo" ? null : latestAction;
        const sentToX = this.sentToXPostIds.has(post.id);
        const renderStamp = `${revKey}:${post.id}:${verdict ? "j" : "s"}:${effectiveExpanded ? "e" : "n"}:${activeAction ?? ""}:${sentToX ? "x" : ""}:${groupStamp}`;
        const expected = article.dataset.xfeedExpected;
        const domIntact =
          article.dataset.xfeedRev === renderStamp &&
          ((expected === "disabled" && !this.profile.uiOptions.enabled) ||
            ((expected === "hide" || expected === "thread-hidden") &&
              cell.dataset.xfeedState === "hidden") ||
            (expected === "collapse" &&
              article.dataset.xfeedState === "collapsed" &&
              Boolean(cell.querySelector(".xfeed-collapse-stub"))) ||
            (expected === "show" &&
              cell.dataset.xfeedState !== "hidden" &&
              article.dataset.xfeedState !== "collapsed" &&
              Boolean(cell.querySelector(".xfeed-action-bar"))));

        // Remember visible posts in the rolling 24h buffer so later duplicate headlines auto-collapse
        if (
          !focalStatusId &&
          !ownSeen &&
          !post.isPromoted &&
          !groupRes.isFiltered &&
          (decision.action === "show" || decision.action === "boost")
        ) {
          const terms = extractTerms(`${post.text} ${post.quotedText ?? ""}`, post.hashtags);
          if (terms.length >= 2) {
            this.seenStories.set(post.id, {
              postId: post.id,
              authorHandle: post.authorHandle,
              terms,
              seenAt: Date.now() + this.seenStories.size,
            });
            this.schedulePersistSeenStories();
          }
        }

        if (force || !domIntact) {
          article.dataset.xfeedRev = renderStamp;
          article.dataset.xfeedPostId = post.id;

          applyDecisionToArticle(
            article,
            post,
            decision,
            this.profile,
            {
              onFeedback: (p, act, art, tag) => {
                void this.handleFeedback(p, act, art, false, tag);
              },
              onExpand: (expandedId) => {
                if (groupPostIds.length > 1) {
                  for (const gid of groupPostIds) {
                    this.userExpandedPostIds.add(gid);
                  }
                  this.reprocessAll(true);
                } else {
                  this.userExpandedPostIds.add(expandedId);
                }
              },
              onTellX: (p, art) => this.handleTellX(p, art),
            },
            effectiveExpanded,
            {
              threadCount: group.length > 1 ? group.length : undefined,
              hideAsThreadCompanion: isCompanionHidden,
              activeAction,
              sentToX,
            },
          );
        }

        // Queue for Loop A AI Judge only if enabled, not yet judged, and not already filtered
        if (
          this.profile.uiOptions.enabled &&
          this.profile.tasteProfile.aiJudgeEnabled &&
          this.bridge.judgePosts &&
          !post.isPromoted &&
          !groupRes.isFiltered &&
          decision.action !== "hide" &&
          decision.action !== "collapse" &&
          !verdict &&
          !this.judgedPostIds.has(post.id)
        ) {
          this.judgedPostIds.add(post.id);
          this.pendingJudgePosts.set(post.id, { post, article });
        }
      }
    }

    // Hide dangling non-tweet thread connectors ("...") and "Show this thread" footers for filtered threads
    const auxCells = document.querySelectorAll             (
      '[data-testid="cellInnerDiv"][data-xfeed-thread-aux="1"]',
    );
    for (const aux of auxCells) {
      aux.classList.remove("xfeed-hidden-cell");
      aux.removeAttribute("data-xfeed-state");
      aux.removeAttribute("data-xfeed-thread-aux");
    }
    if (filteredThreadSpans.length > 0 && this.profile.uiOptions.enabled) {
      const seenContainers = new Set(filteredThreadSpans.map((s) => s.container));
      for (const container of seenContainers) {
        const spans = filteredThreadSpans.filter((s) => s.container === container);
        const cells = Array.from(
          container.querySelectorAll             (':scope > [data-testid="cellInnerDiv"]'),
        );
        for (const cell of cells) {
          if (cell.querySelector('article[data-testid="tweet"]')) continue;
          const y = getCellVisualY(cell);
          const inFilteredSpan = spans.some((span) => {
            if (y > span.minY && y < span.maxY) return true;
            if (
              isThreadFooterCell(cell) &&
              y > span.maxY &&
              (span.nextTweetY === null ? y - span.maxY <= 400 : y < span.nextTweetY)
            ) {
              return true;
            }
            return false;
          });
          if (inFilteredSpan) {
            cell.classList.add("xfeed-hidden-cell");
            cell.setAttribute("data-xfeed-state", "hidden");
            cell.setAttribute("data-xfeed-thread-aux", "1");
          }
        }
      }
    }

    if (this.pendingJudgePosts.size > 0) {
      this.scheduleJudgeFlush();
    }

    this.updateHud();
  }
}

// --- packages/x-adapter/src/index.ts ---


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

// --- apps/extension/src/content.ts ---
function triggerBackgroundSync()       {
  try {
    Promise.resolve(chrome.runtime.sendMessage({ type: "XFEED_SYNC_NOW" })).catch(() => {
      // Ignore when service worker is reloading or tab hasn't been refreshed yet
    });
  } catch {
    // Ignore when extension context is invalidated
  }
}

const extensionBridge             = {
  clientKind: "extension",

  async loadState()                        {
    const store = await loadExtensionStore();
    return {
      profile: store.profile,
      feedbackHistory: store.feedbackHistory,
    };
  },

  async saveProfile(profile               )                {
    await saveExtensionProfile(profile);
    triggerBackgroundSync();
  },

  async recordFeedback(
    event               ,
    updatedProfile               ,
    updatedHistory                 ,
  )                {
    await saveExtensionFeedback(event, updatedProfile, updatedHistory);
    triggerBackgroundSync();
  },

  async judgePosts(
    posts                 ,
    profile               ,
    feedbackHistory                 ,
  )                          {
    try {
      const resp = (await chrome.runtime.sendMessage({
        type: "XFEED_JUDGE_POSTS",
        posts,
        profile,
        feedbackHistory: feedbackHistory.slice(0, 120),
      }))                                             ;
      return Array.isArray(resp?.verdicts) ? resp.verdicts : [];
    } catch {
      return [];
    }
  },

  onStateUpdated(listener                               )       {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== "local") return;
      if (changes["xfeed_profile"] || changes["xfeed_feedback_history"]) {
        void loadExtensionStore().then((store) => {
          listener({
            profile: store.profile,
            feedbackHistory: store.feedbackHistory,
          });
        });
      }
    });
  },
};

const controller = new XFeedController(extensionBridge);
void controller.start();

})();
