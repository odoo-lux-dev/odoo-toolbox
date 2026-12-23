const sortKeys = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.keys(value)
      .toSorted()
      .map((key) => [key, sortKeys((value as Record<string, unknown>)[key])]),
  );
};

// Chrome returns stored objects with their keys sorted, whatever order they were written in.
export const sameValue = (a: unknown, b: unknown): boolean =>
  JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b));

export const mergeFields = <T extends object>(base: T, local: T, remote: T): T => {
  const keys = new Set([...Object.keys(local), ...Object.keys(remote)]) as Set<keyof T>;
  return Object.fromEntries(
    [...keys].map((key) => [key, sameValue(local[key], base[key]) ? remote[key] : local[key]]),
  ) as T;
};

const mergeOrder = (primary: string[], secondary: string[]): string[] => {
  const order = [...primary];
  const positionOf = (index: number) => {
    if (index > 0) return order.indexOf(secondary[index - 1]!) + 1;
    const next = secondary.find((key) => order.includes(key));
    return next === undefined ? order.length : order.indexOf(next);
  };
  secondary.forEach((key, index) => {
    if (!order.includes(key)) order.splice(positionOf(index), 0, key);
  });
  return order;
};

/**
 * An item is dropped only when one side removed it and the other left it as it was in `base`.
 * `local` wins when both sides changed a field or moved items, and `remote` for an item `base`
 * does not know.
 */
export const mergeLists = <T extends object>(
  keyOf: (item: T) => string,
  base: T[],
  local: T[],
  remote: T[],
): T[] => {
  const [baseItems, localItems, remoteItems] = [base, local, remote].map(
    (items) => new Map(items.map((item) => [keyOf(item), item])),
  ) as [Map<string, T>, Map<string, T>, Map<string, T>];

  const mergeItem = (key: string): T | undefined => {
    const [known, here, there] = [baseItems.get(key), localItems.get(key), remoteItems.get(key)];
    if (here && there) return known ? mergeFields(known, here, there) : { ...here, ...there };
    const remaining = here ?? there;
    return known && sameValue(remaining, known) ? undefined : remaining;
  };

  const sharedKeys = (items: Map<string, T>) =>
    [...items.keys()].filter((key) => baseItems.has(key) && localItems.has(key));
  const reorderedLocally = !sameValue(sharedKeys(localItems), sharedKeys(baseItems));
  const [localOrder, remoteOrder] = [[...localItems.keys()], [...remoteItems.keys()]];

  return (
    reorderedLocally ? mergeOrder(localOrder, remoteOrder) : mergeOrder(remoteOrder, localOrder)
  )
    .map(mergeItem)
    .filter((item) => item !== undefined);
};
