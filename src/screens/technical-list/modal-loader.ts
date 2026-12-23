import { batch, createSignal } from "solid-js";

export type LoadedModal<T, D> = { target: T; data: D } | { target: T; error: unknown };

export const createModalLoader = <T, D>(load: (target: T) => Promise<D>) => {
  const [pending, setPending] = createSignal<T | null>(null);
  const [loaded, setLoaded] = createSignal<LoadedModal<T, D> | null>(null);

  return {
    pending,
    loaded,
    open: async (target: T) => {
      setPending(() => target);
      const result = await load(target).then(
        (data) => ({ target, data }),
        (error: unknown) => ({ target, error }),
      );
      if (pending() !== target) return;
      batch(() => {
        setPending(null);
        setLoaded(result);
      });
    },
    cancel: () => setPending(null),
    close: () => setLoaded(null),
  };
};

export type ModalLoader<T, D> = ReturnType<typeof createModalLoader<T, D>>;
