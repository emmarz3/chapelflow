import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

const pendingAnimationFrames = new Map<number, number>();

if (typeof window !== "undefined" && typeof window.requestAnimationFrame !== "function") {
  window.requestAnimationFrame = (callback) => {
    const frameId = window.setTimeout(() => {
      pendingAnimationFrames.delete(frameId);
      callback(window.performance.now());
    }, 16);
    pendingAnimationFrames.set(frameId, frameId);
    return frameId;
  };
  window.cancelAnimationFrame = (frameId) => {
    window.clearTimeout(frameId);
    pendingAnimationFrames.delete(frameId);
  };
}

afterEach(() => {
  cleanup();
  for (const timer of pendingAnimationFrames.values()) window.clearTimeout(timer);
  pendingAnimationFrames.clear();
});

function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => {
      values.delete(key);
    },
    setItem: (key, value) => {
      values.set(key, String(value));
    },
  };
}

if (typeof window !== "undefined") {
  if (typeof window.matchMedia !== "function")
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: (media: string): MediaQueryList => ({
        matches: false,
        media,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }),
    });
  if (typeof window.localStorage?.clear !== "function")
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: memoryStorage(),
    });
  if (typeof window.sessionStorage?.clear !== "function")
    Object.defineProperty(window, "sessionStorage", {
      configurable: true,
      value: memoryStorage(),
    });
}
