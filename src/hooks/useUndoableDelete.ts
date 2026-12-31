import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/ui';
import { inventoryApi } from '@/lib/api';
import { useStore } from '@/lib/store';
import type { InventoryItem } from '@/types';

const UNDO_MS = 6000;

/**
 * Remove an item with an Undo toast instead of a confirmation.
 *
 * The item is hidden at once but only deleted when the toast has gone, so Undo
 * brings back exactly the same item, photo included. Leaving the page deletes
 * right away.
 *
 * @returns pendingIds - items to hide; removeItem - start removing an item
 */
export function useUndoableDelete(): {
  pendingIds: ReadonlySet<number>;
  removeItem: (item: InventoryItem) => void;
} {
  const deleteItem = useStore((state) => state.deleteItem);
  const { showToast } = useToast();
  const [pendingIds, setPendingIds] = useState<ReadonlySet<number>>(new Set());
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const unhide = useCallback((id: number) => {
    setPendingIds((prev) => new Set([...prev].filter((pendingId) => pendingId !== id)));
  }, []);

  const removeItem = useCallback((item: InventoryItem) => {
    if (timers.current.has(item.id)) return;
    setPendingIds((prev) => new Set(prev).add(item.id));

    // A little longer than the toast, so Undo always works while it is visible
    timers.current.set(item.id, setTimeout(() => {
      timers.current.delete(item.id);
      deleteItem(item.id)
        .catch(() => showToast('error', `Couldn't remove ${item.name}`))
        .finally(() => unhide(item.id));
    }, UNDO_MS + 500));

    showToast('success', `${item.name} removed`, {
      duration: UNDO_MS,
      actions: [{
        label: 'Undo',
        onClick: () => {
          clearTimeout(timers.current.get(item.id));
          timers.current.delete(item.id);
          unhide(item.id);
        },
      }],
    });
  }, [deleteItem, showToast, unhide]);

  useEffect(() => {
    const pending = timers.current;
    const takePending = (): number[] => {
      const ids = [...pending.keys()];
      pending.forEach((timer) => clearTimeout(timer));
      pending.clear();
      return ids;
    };
    const handlePageHide = () => {
      const ids = takePending();
      if (ids.length > 0) inventoryApi.deleteOnPageExit(ids);
    };

    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      takePending().forEach((id) => void deleteItem(id).catch(() => undefined));
    };
  }, [deleteItem]);

  return { pendingIds, removeItem };
}
