import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

// Cleanup after each test
afterEach(() => {
  cleanup();
});

// Mock window.matchMedia
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});

// Mock IntersectionObserver: everything is on screen
global.IntersectionObserver = class IntersectionObserver {
  constructor(private callback: (entries: { isIntersecting: boolean }[]) => void) {}
  disconnect() {}
  observe() {
    this.callback([{ isIntersecting: true }]);
  }
  takeRecords() {
    return [];
  }
  unobserve() {}
} as any;
