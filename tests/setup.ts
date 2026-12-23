import { beforeEach } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";

let lastLock: Promise<unknown> = Promise.resolve();

// happy-dom has no Web Locks.
Object.defineProperty(navigator, "locks", {
  value: {
    request: (_name: string, callback: () => unknown) => {
      const result = lastLock.then(callback);
      lastLock = result.catch(() => undefined);
      return result;
    },
  },
});

beforeEach(() => fakeBrowser.reset());
