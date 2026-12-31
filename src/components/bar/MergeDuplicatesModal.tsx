'use client';

import { useState } from 'react';
import { Button } from '@/components/ui';
import { Modal } from '@/components/ui/Modal';
import type { DuplicateGroup } from '@/lib/inventoryDuplicates';
import type { InventoryItem } from '@/types';
import styles from './bar-modals.module.css';

interface MergeDuplicatesModalProps {
  isOpen: boolean;
  onClose: () => void;
  groups: DuplicateGroup[];
  onMerge: (keep: InventoryItem, remove: InventoryItem[]) => Promise<void>;
  /** The user says these are different things */
  onKeepSeparate: (group: DuplicateGroup) => void;
}

const stock = (item: InventoryItem): number => item.stock_number ?? 0;

export function MergeDuplicatesModal({ isOpen, onClose, groups, onMerge, onKeepSeparate }: MergeDuplicatesModalProps) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Possible duplicates">
      {groups.length === 0 ? (
        <p className={styles.text}>No duplicates left to review.</p>
      ) : (
        <>
          <p className={styles.text}>Merging adds the stock together and keeps one entry. It can&apos;t be undone.</p>
          {groups.map((group) => (
            <DuplicateRow key={group.key} group={group} onMerge={onMerge} onKeepSeparate={onKeepSeparate} />
          ))}
        </>
      )}
      <div className={styles.actions}>
        <Button variant="outline" size="md" onClick={onClose}>
          Done
        </Button>
      </div>
    </Modal>
  );
}

function DuplicateRow({
  group,
  onMerge,
  onKeepSeparate,
}: Pick<MergeDuplicatesModalProps, 'onMerge' | 'onKeepSeparate'> & { group: DuplicateGroup }) {
  const [chosenId, setChosenId] = useState<number | null>(null);
  const [isMerging, setIsMerging] = useState(false);

  const keep = group.kind === 'same-name' ? group.items[0] : group.bottles.find((item) => item.id === chosenId);
  const remove = group.kind === 'same-name' ? group.items.slice(1) : [group.generic];
  const total = keep ? stock(keep) + remove.reduce((sum, item) => sum + stock(item), 0) : 0;

  const handleMerge = async () => {
    if (!keep) return;
    setIsMerging(true);
    try {
      await onMerge(keep, remove);
    } finally {
      setIsMerging(false);
    }
  };

  return (
    <div className={styles.group}>
      {group.kind === 'same-name' ? (
        <p className={styles.itemName}>
          {group.items[0].name}: {group.items.length} entries ({group.items.map(stock).join(' + ')} in stock)
        </p>
      ) : (
        <fieldset className={styles.choices}>
          <legend className={styles.itemName}>
            Is &ldquo;{group.generic.name}&rdquo; ({stock(group.generic)} in stock) one of these?
          </legend>
          {group.bottles.map((item) => (
            <label key={item.id} className={styles.choice}>
              <input
                type="radio"
                name={`merge-${group.key}`}
                checked={chosenId === item.id}
                onChange={() => setChosenId(item.id)}
              />
              {item.name} ({stock(item)} in stock)
            </label>
          ))}
        </fieldset>
      )}
      <div className={styles.groupActions}>
        <Button variant="ghost" size="sm" onClick={() => onKeepSeparate(group)} disabled={isMerging}>
          Keep separate
        </Button>
        <Button variant="primary" size="sm" onClick={handleMerge} disabled={!keep || isMerging}>
          {keep ? `Merge (${total} in stock)` : 'Merge'}
        </Button>
      </div>
    </div>
  );
}
