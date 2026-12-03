import { useEffect, useState } from 'react';

export interface MediaEnvironmentState {
  isMobileViewport: boolean;
  reducedMotion: boolean;
  saveData: boolean;
  slowConnection: boolean;
  tabVisible: boolean;
}

export type VideoLifecycleTier = 'dormant' | 'warm' | 'active';

interface NetworkInformationLike {
  saveData?: boolean;
  effectiveType?: string;
}

type EnvSubscriber = (state: MediaEnvironmentState) => void;

function readEnvironment(): MediaEnvironmentState {
  if (typeof window === 'undefined') {
    return {
      isMobileViewport: false,
      reducedMotion: false,
      saveData: false,
      slowConnection: false,
      tabVisible: true,
    };
  }
  const navConn = (
    navigator as Navigator & { connection?: NetworkInformationLike }
  ).connection;
  return {
    isMobileViewport: window.matchMedia?.('(max-width: 767px)').matches ?? false,
    reducedMotion:
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
    saveData: Boolean(navConn?.saveData),
    slowConnection:
      navConn?.effectiveType === '2g' || navConn?.effectiveType === 'slow-2g',
    tabVisible:
      typeof document !== 'undefined'
        ? document.visibilityState === 'visible'
        : true,
  };
}

let cachedEnv: MediaEnvironmentState = readEnvironment();
const envSubscribers = new Set<EnvSubscriber>();
let envListenersAttached = false;

let motionMq: MediaQueryList | null = null;
let mobileMq: MediaQueryList | null = null;
let connTarget: (EventTarget & NetworkInformationLike) | null = null;

function notifyEnv() {
  const next = readEnvironment();
  if (
    next.isMobileViewport === cachedEnv.isMobileViewport &&
    next.reducedMotion === cachedEnv.reducedMotion &&
    next.saveData === cachedEnv.saveData &&
    next.slowConnection === cachedEnv.slowConnection &&
    next.tabVisible === cachedEnv.tabVisible
  ) {
    return;
  }
  cachedEnv = next;
  envSubscribers.forEach((cb) => cb(cachedEnv));
}

function attachGlobalEnvListeners() {
  if (envListenersAttached || typeof window === 'undefined') return;
  envListenersAttached = true;

  motionMq = window.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null;
  mobileMq = window.matchMedia?.('(max-width: 767px)') ?? null;
  connTarget =
    (
      navigator as Navigator & {
        connection?: EventTarget & NetworkInformationLike;
      }
    ).connection ?? null;

  motionMq?.addEventListener?.('change', notifyEnv);
  mobileMq?.addEventListener?.('change', notifyEnv);
  connTarget?.addEventListener?.('change', notifyEnv);
  document.addEventListener('visibilitychange', notifyEnv);
}

function detachGlobalEnvListenersIfUnused() {
  if (
    !envListenersAttached ||
    envSubscribers.size > 0 ||
    typeof window === 'undefined'
  ) {
    return;
  }
  envListenersAttached = false;
  motionMq?.removeEventListener?.('change', notifyEnv);
  mobileMq?.removeEventListener?.('change', notifyEnv);
  connTarget?.removeEventListener?.('change', notifyEnv);
  document.removeEventListener('visibilitychange', notifyEnv);
  motionMq = null;
  mobileMq = null;
  connTarget = null;
}

export function useMediaEnvironment(): MediaEnvironmentState {
  const [env, setEnv] = useState<MediaEnvironmentState>(() => readEnvironment());

  useEffect(() => {
    attachGlobalEnvListeners();
    setEnv(readEnvironment());
    envSubscribers.add(setEnv);
    return () => {
      envSubscribers.delete(setEnv);
      detachGlobalEnvListenersIfUnused();
    };
  }, []);

  return env;
}

/* ==========================================================================
 * Centralized Single-Playback Video Coordinator
 * - Uses 2 shared singleton IntersectionObservers for ALL sections (warm + active)
 * - Guarantees at most ONE background <video> plays at any instant
 * - Only notifies React subscribers when quantized tier changes ('dormant'|'warm'|'active')
 * ========================================================================== */

interface SectionSlot {
  id: string;
  element: HTMLElement;
  isNear: boolean;
  ratio: number;
  eligible: boolean;
  tier: VideoLifecycleTier;
  onTierChange: (tier: VideoLifecycleTier) => void;
}

const slotsByElement = new Map<Element, SectionSlot>();
const slotsById = new Map<string, SectionSlot>();

let warmObserver: IntersectionObserver | null = null;
let activeObserver: IntersectionObserver | null = null;
let activeSlotId: string | null = null;

function ensureObservers() {
  if (typeof IntersectionObserver === 'undefined') return;

  if (!warmObserver) {
    warmObserver = new IntersectionObserver(
      (entries) => {
        let dirty = false;
        for (const entry of entries) {
          const slot = slotsByElement.get(entry.target);
          if (!slot) continue;
          if (slot.isNear !== entry.isIntersecting) {
            slot.isNear = entry.isIntersecting;
            dirty = true;
          }
        }
        if (dirty) recomputePlaybackCoordinator();
      },
      { rootMargin: '160px 0px', threshold: 0 }
    );
  }

  if (!activeObserver) {
    activeObserver = new IntersectionObserver(
      (entries) => {
        let dirty = false;
        for (const entry of entries) {
          const slot = slotsByElement.get(entry.target);
          if (!slot) continue;
          const nextRatio = entry.isIntersecting ? entry.intersectionRatio : 0;
          if (Math.abs(nextRatio - slot.ratio) > 0.04 || (nextRatio === 0 && slot.ratio !== 0)) {
            slot.ratio = nextRatio;
            dirty = true;
          }
        }
        if (dirty) recomputePlaybackCoordinator();
      },
      { threshold: [0, 0.2, 0.45, 0.7] }
    );
  }
}

function teardownObserversIfEmpty() {
  if (slotsById.size > 0) return;
  warmObserver?.disconnect();
  activeObserver?.disconnect();
  warmObserver = null;
  activeObserver = null;
  activeSlotId = null;
}

function recomputePlaybackCoordinator() {
  let bestId: string | null = null;
  let bestRatio = 0.12;

  for (const slot of slotsById.values()) {
    if (!slot.eligible) continue;
    if (slot.ratio > bestRatio) {
      bestRatio = slot.ratio;
      bestId = slot.id;
    }
  }

  activeSlotId = bestId;

  for (const slot of slotsById.values()) {
    let nextTier: VideoLifecycleTier = 'dormant';
    if (slot.eligible) {
      if (slot.id === activeSlotId) {
        nextTier = 'active';
      } else if (slot.isNear) {
        nextTier = 'warm';
      }
    }

    if (slot.tier !== nextTier) {
      slot.tier = nextTier;
      slot.onTierChange(nextTier);
    }
  }
}

export function registerSectionVideoSlot(
  id: string,
  element: HTMLElement,
  eligible: boolean,
  onTierChange: (tier: VideoLifecycleTier) => void
): { updateEligibility: (nextEligible: boolean) => void; unregister: () => void } {
  ensureObservers();

  const slot: SectionSlot = {
    id,
    element,
    isNear: false,
    ratio: 0,
    eligible,
    tier: 'dormant',
    onTierChange,
  };

  slotsById.set(id, slot);
  slotsByElement.set(element, slot);

  if (warmObserver && activeObserver) {
    warmObserver.observe(element);
    activeObserver.observe(element);
  } else if (eligible) {
    slot.isNear = true;
    slot.ratio = 1;
    recomputePlaybackCoordinator();
  }

  return {
    updateEligibility: (nextEligible: boolean) => {
      if (slot.eligible === nextEligible) return;
      slot.eligible = nextEligible;
      recomputePlaybackCoordinator();
    },
    unregister: () => {
      warmObserver?.unobserve(element);
      activeObserver?.unobserve(element);
      slotsByElement.delete(element);
      slotsById.delete(id);
      if (activeSlotId === id) {
        activeSlotId = null;
      }
      recomputePlaybackCoordinator();
      teardownObserversIfEmpty();
    },
  };
}
