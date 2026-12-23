import { describe, expect, it } from "vitest";

import { createModalLoader } from "./modal-loader";

const createDeferredLoader = () => {
  const requests = new Map<string, PromiseWithResolvers<string>>();
  const loader = createModalLoader((target: string) => {
    const request = Promise.withResolvers<string>();
    requests.set(target, request);
    return request.promise;
  });
  return { loader, requests };
};

describe("createModalLoader", () => {
  it("opens once the data is there", async () => {
    const { loader, requests } = createDeferredLoader();
    const opening = loader.open("a");
    expect(loader.pending()).toBe("a");
    expect(loader.loaded()).toBeNull();

    requests.get("a")!.resolve("data");
    await opening;

    expect(loader.pending()).toBeNull();
    expect(loader.loaded()).toEqual({ target: "a", data: "data" });
  });

  it("opens on the error of a failed request", async () => {
    const { loader, requests } = createDeferredLoader();
    const opening = loader.open("a");
    const error = new Error("no access");

    requests.get("a")!.reject(error);
    await opening;

    expect(loader.loaded()).toEqual({ target: "a", error });
  });

  it("only opens the last request", async () => {
    const { loader, requests } = createDeferredLoader();
    const first = loader.open("a");
    const second = loader.open("b");

    requests.get("b")!.resolve("data b");
    await second;
    requests.get("a")!.resolve("data a");
    await first;

    expect(loader.loaded()).toEqual({ target: "b", data: "data b" });
  });

  it("stays closed when cancelled", async () => {
    const { loader, requests } = createDeferredLoader();
    const opening = loader.open("a");
    loader.cancel();

    requests.get("a")!.resolve("data");
    await opening;

    expect(loader.loaded()).toBeNull();
  });
});
