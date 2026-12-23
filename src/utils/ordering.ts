interface Sequenced {
  sequence: number;
}

/** Keeps the last entry of each key, at the place of the first one when sequences are equal. */
export const bySequence =
  <T extends Sequenced>(keyOf: (item: T) => string) =>
  (items: T[]): T[] =>
    [...new Map(items.map((item) => [keyOf(item), item])).values()].toSorted(
      (a, b) => a.sequence - b.sequence,
    );

export const resequence = <T extends Sequenced>(items: T[]): T[] =>
  items.map((item, index) => ({ ...item, sequence: index }));
