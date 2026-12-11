// Lightweight singleton tracker connecting Axios interceptors,
// route suspense/transitions, and inline section loaders without circular deps.

class LoadingTracker {
  constructor() {
    this.activeRequests = 0;
    this.inlineLoaders = 0;
    this.routeLoading = 0;
    this.listeners = new Set();
  }

  getSnapshot() {
    return {
      activeRequests: this.activeRequests,
      inlineLoaders: this.inlineLoaders,
      routeLoading: this.routeLoading,
    };
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify() {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
  }

  startRequest() {
    this.activeRequests += 1;
    this.notify();
  }

  endRequest() {
    this.activeRequests = Math.max(0, this.activeRequests - 1);
    this.notify();
  }

  startInline() {
    this.inlineLoaders += 1;
    this.notify();
  }

  endInline() {
    this.inlineLoaders = Math.max(0, this.inlineLoaders - 1);
    this.notify();
  }

  startRoute() {
    this.routeLoading += 1;
    this.notify();
  }

  endRoute() {
    this.routeLoading = Math.max(0, this.routeLoading - 1);
    this.notify();
  }

  reset() {
    this.activeRequests = 0;
    this.inlineLoaders = 0;
    this.routeLoading = 0;
    this.notify();
  }
}

export const loadingTracker = new LoadingTracker();
