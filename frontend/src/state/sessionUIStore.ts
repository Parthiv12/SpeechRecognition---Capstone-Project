// Authored by Angelo
import type { UIState } from "../navigation/types";

/**
 * In memory cache keyed by sessionId to store UI state for SessionDetailsScreen
 * This resets on app restart
 */
const cache: Record<string, UIState> = {};

export function loadSessionUI(sessionId: string): UIState {
  const ui = cache[sessionId];
  if (!ui) return { expandedById: {}, showTextById: {} };

  // Return a copy to prevent accidental mutations to the cache
  return {
    expandedById: { ...ui.expandedById },
    showTextById: { ...ui.showTextById },
  };
}

export function saveSessionUI(sessionId: string, ui: UIState) {
  // Save copies to avoid sharing object refernces with React state
  cache[sessionId] = {
    expandedById: { ...ui.expandedById },
    showTextById: { ...ui.showTextById },
  };
}

// Cleanup to drop state after session is deleted (when implemented)
export function clearSessionUI(sessionId: string) {
  delete cache[sessionId];
}
