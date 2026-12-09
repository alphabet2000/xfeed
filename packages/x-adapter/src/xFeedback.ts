import { extractPostCandidate } from "./extractor.ts";
import type { PostCandidate } from "../../engine/src/types.ts";

let syntheticMenuActiveUntil = 0;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function findNotInterestedMenuItem(): HTMLElement | null {
  const items = document.querySelectorAll<HTMLElement>(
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
export async function triggerNativeNotInterested(article: HTMLElement): Promise<boolean> {
  const caret = article.querySelector<HTMLElement>('[data-testid="caret"]');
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

function findShowFewerFromAuthorButton(authorHandle: string): HTMLElement | null {
  const handleLower = authorHandle.trim().replace(/^@+/, "").toLowerCase();
  const cells = document.querySelectorAll<HTMLElement>('[data-testid="cellInnerDiv"]');
  let fallbackMatch: HTMLElement | null = null;

  for (const cell of cells) {
    if (cell.querySelector('article[data-testid="tweet"]')) continue;
    const candidates = cell.querySelectorAll<HTMLElement>('button, [role="button"], a');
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
export async function triggerNativeLessAuthor(
  article: HTMLElement,
  authorHandle: string,
): Promise<{ notInterestedClicked: boolean; lessAuthorClicked: boolean }> {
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

/**
 * Programmatically clicks X's native Like button on a tweet when upvoting in xfeed.
 * No-ops safely (returning true) if the post is already liked on X.
 */
export function triggerNativeLike(article: HTMLElement): boolean {
  if (article.querySelector<HTMLElement>('[data-testid="unlike"]')) {
    return true;
  }
  const likeBtn = article.querySelector<HTMLElement>('[data-testid="like"]');
  if (!likeBtn) return false;
  syntheticMenuActiveUntil = Date.now() + 400;
  likeBtn.click();
  return true;
}

/**
 * Programmatically clicks X's native Unlike button when undoing an upvote in xfeed.
 */
export function triggerNativeUnlike(article: HTMLElement): boolean {
  const unlikeBtn = article.querySelector<HTMLElement>('[data-testid="unlike"]');
  if (!unlikeBtn) return false;
  syntheticMenuActiveUntil = Date.now() + 400;
  unlikeBtn.click();
  return true;
}

/**
 * Watches user clicks on X's own native caret menu -> "Not interested"
 * so xfeed's Customization Engine also learns when the user interacts with native X UI.
 */
export function installNativeFeedbackObserver(
  onNativeNotInterested: (post: PostCandidate) => void,
): () => void {
  let lastCaretPost: PostCandidate | null = null;
  let lastCaretTs = 0;

  const handler = (event: MouseEvent) => {
    if (Date.now() < syntheticMenuActiveUntil) return;
    const target = event.target as HTMLElement | null;
    if (!target) return;

    const caret = target.closest<HTMLElement>('[data-testid="caret"]');
    if (caret) {
      const article = caret.closest<HTMLElement>('article[data-testid="tweet"]');
      if (article) {
        lastCaretPost = extractPostCandidate(article);
        lastCaretTs = Date.now();
      }
      return;
    }

    const menuItem = target.closest<HTMLElement>('[role="menuitem"]');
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
