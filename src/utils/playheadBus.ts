type PlayheadListener = (timeSec: number) => void;

class PlayheadBus {
  private current = 0;
  private listeners = new Set<PlayheadListener>();

  get(): number {
    return this.current;
  }

  emit(timeSec: number): void {
    this.current = timeSec;
    this.listeners.forEach((fn) => fn(timeSec));
  }

  subscribe(fn: PlayheadListener): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
}

export const playheadBus = new PlayheadBus();
