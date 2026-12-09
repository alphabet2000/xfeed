/* xfeed Desktop Extension Background Sync Worker */
(() => {
"use strict";

// --- packages/engine/src/types.ts ---
/** Temporary 24-48h story snooze — never poisons the long-term taste learner. */
                              
             
                 
                
                  
                       
                    
                    
                           
 

                                  
                 
                       
                  
                 
 

                               
                                                                   
                     
                                                                                           
                         
                                                            
                          
                                                          
                                                   
                                                               
                           
 

                                
                     
                       
                        
                       
 

                                      
                  
              
                         
                    
               
                    
 

/**
 * Loop C: Cloud-synced personal model parameters trained from multi-device feedback.
 * Includes both offline sparse token weights and Speed 1 384-dim embedding logistic head (~2.5 KB).
 */
                                     
             
                         
               
                                         
                                             
                               
                    
 

                                
             
                   
                    
                       
                                                                                          
                                        
                                 
                         
                       
                             
                                   
                                                                                              
                              
                                                                                              
                                              
 

                            
              
            
                
                    
                 
                 
                  
          
                                                                           
             
               
                    
                    
                     

                                
             
                 
                       
                         
                     
                     
                           
                    
                       
                         
                   
                                                                                                 
                       
 

                                
                                                                                        
                         
                     
                      
                            
               
 

                           
             
                  
            
          
             
               
           
             
              

                               
                 
                                                                                       
                     
                                                                               
                  
                          
                 
                              
                                                                                      
                      
 

                                                                    

                                 
                   
                
                  
 

                           
                 
                         
                
                            
                         
                      
 

                               
                
                            
                                                                              
 

                                 
                         
                                   
                              
                                  
              
 

/** Synchronous scorer interface for zero-jank in-place feed scoring. */
                             
                      
                                                                
 

/** Asynchronous scorer interface for future LLM, embedding, or remote ML scorers. */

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

// --- apps/extension/src/background.ts ---
const SYNC_ALARM_NAME = "xfeed_periodic_sync";
let syncInFlight = false;
let syncQueued = false;

async function runExtensionSync()                                           {
  if (syncInFlight) {
    syncQueued = true;
    return { ok: true, status: "Sync queued" };
  }
  syncInFlight = true;
  let lastResult                                  = { ok: false, status: "Sync not configured" };
  try {
    do {
      syncQueued = false;
      const store = await loadExtensionStore();
      if (!store.syncConfig.enabled || !store.syncConfig.endpointUrl || !store.syncConfig.apiToken) {
        lastResult = { ok: false, status: "Sync not configured" };
        break;
      }

      const pushedIds = new Set(store.pendingFeedback.map((e) => e.id));
      const client = new SyncClient(store.syncConfig);
      const result = await client.syncAll(
        store.profile,
        store.feedbackHistory,
        store.pendingFeedback,
        store.lastSyncedAt,
      );

      if (result.ok) {
        // Re-read storage so any user clicks made while sync was in flight are NEVER overwritten!
        const latestStore = await loadExtensionStore();
        const mergedProfileBase = ensureProfileDefaults(
          mergeProfile(latestStore.profile, result.profile),
        );
        const finalProfile                = {
          ...mergedProfileBase,
          learnedModel: result.profile.learnedModel,
          storySnoozes: mergeSnoozes(
            latestStore.profile.storySnoozes ?? [],
            result.profile.storySnoozes ?? [],
          ),
        };
        const finalHistory = mergeFeedback(
          latestStore.feedbackHistory,
          result.feedbackHistory,
        );
        const remainingPending = latestStore.pendingFeedback.filter(
          (ev) => !pushedIds.has(ev.id),
        );
        if (
          remainingPending.length > 0 ||
          latestStore.profile.revision > store.profile.revision
        ) {
          syncQueued = true;
        }

        const status = `Synced (${result.pushedFeedbackCount}↑ / ${result.pulledFeedbackCount}↓)`;
        await saveSyncOutcome({
          profile: finalProfile,
          feedbackHistory: finalHistory,
          pendingFeedback: remainingPending,
          lastSyncedAt: result.serverTime ?? new Date().toISOString(),
          lastSyncStatus: status,
        });
        lastResult = { ok: true, status };
      } else {
        const errStatus = `Sync error: ${result.error ?? "Unknown error"}`;
        await saveSyncOutcome({ lastSyncStatus: errStatus });
        lastResult = { ok: false, status: errStatus };
        break;
      }
    } while (syncQueued);
    return lastResult;
  } finally {
    syncInFlight = false;
  }
}

async function runJudgeBatch(
  posts                 ,
  profileInput               ,
  feedbackHistory                 ,
) {
  const store = await loadExtensionStore();
  const profile = ensureProfileDefaults(profileInput ?? store.profile);
  const history = feedbackHistory ?? store.feedbackHistory;

  if (store.syncConfig.enabled && store.syncConfig.endpointUrl && store.syncConfig.apiToken) {
    try {
      const client = new SyncClient(store.syncConfig);
      const verdicts = await client.judgePosts(posts, profile, history);
      return { verdicts };
    } catch {
      // Fall through to local rubric fallback
    }
  }
  return {
    verdicts: posts.map((p) => evaluateWithLocalRubric(p, profile, history)),
  };
}

async function runReflectTaste() {
  const store = await loadExtensionStore();
  const profile = ensureProfileDefaults(store.profile);
  if (store.syncConfig.enabled && store.syncConfig.endpointUrl && store.syncConfig.apiToken) {
    try {
      const client = new SyncClient(store.syncConfig);
      return await client.reflectTaste(profile, store.feedbackHistory);
    } catch {
      // Fall through to local distiller
    }
  }
  return {
    learnedRules: distillTasteRulesLocally(
      store.feedbackHistory,
      profile.tasteProfile.learnedRules,
    ),
    source: "local-distiller",
  };
}

chrome.alarms.create(SYNC_ALARM_NAME, { periodInMinutes: 5 });

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === SYNC_ALARM_NAME) {
    void runExtensionSync();
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const msg = message     
                  
                            
                            
                                      
          ;

  if (msg?.type === "XFEED_SYNC_NOW") {
    void runExtensionSync().then((res) => sendResponse(res));
    return true;
  }
  if (msg?.type === "XFEED_JUDGE_POSTS") {
    void runJudgeBatch(
      msg.posts ?? [],
      msg.profile                 ,
      msg.feedbackHistory ?? [],
    ).then((res) => sendResponse(res));
    return true;
  }
  if (msg?.type === "XFEED_REFLECT_TASTE") {
    void runReflectTaste().then((res) => sendResponse(res));
    return true;
  }
  return false;
});

})();
