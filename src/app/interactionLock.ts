import { useSyncExternalStore } from "react";

let activeInteractions = 0;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function beginInteraction(): () => void {
  activeInteractions += 1;
  emit();
  let ended = false;
  return () => {
    if (ended) {
      return;
    }
    ended = true;
    activeInteractions = Math.max(0, activeInteractions - 1);
    emit();
  };
}

export function getInteractionCount(): number {
  return activeInteractions;
}

export function subscribeInteraction(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useInteractionCount(): number {
  return useSyncExternalStore(
    subscribeInteraction,
    getInteractionCount,
    getInteractionCount,
  );
}
