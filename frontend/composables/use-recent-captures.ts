export type Capture = {
  /** Unique, as the same item can be added to more than once. */
  key: string;
  itemId: string;
  name: string;
  text: string;
  /** How many were added to an existing item, or undefined for a new one. */
  added?: number;
  at: number;
};

const KEEP_FOR = 30 * 60 * 1000;

/** What was captured in one go. It outlasts closing the dialog for a scan, but not the evening. */
export function useRecentCaptures() {
  const api = useUserApi();
  const captures = useState<Capture[]>("recent-captures", () => []);

  function dropOld() {
    captures.value = captures.value.filter(capture => Date.now() - capture.at < KEEP_FOR);
  }

  function add(capture: Omit<Capture, "key" | "at">) {
    captures.value = [{ ...capture, key: crypto.randomUUID(), at: Date.now() }, ...captures.value];
  }

  /** Deletes a new item again, or takes away what was added. Resolves to whether it worked. */
  async function undo(capture: Capture) {
    const { itemId, added } = capture;
    const result = await (
      added === undefined
        ? api.items.delete(itemId)
        : api.items.patch(itemId, { id: itemId, quantityDelta: -added } as never)
    ).catch(() => null);
    // Somebody may have deleted it in the meantime.
    const done = !!result && (!result.error || result.status === 404);
    if (done) {
      captures.value = captures.value.filter(other =>
        added === undefined ? other.itemId !== itemId : other.key !== capture.key
      );
    }
    return done;
  }

  return { captures, dropOld, add, undo };
}
