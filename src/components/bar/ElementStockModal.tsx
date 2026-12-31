'use client';

import { Plus } from 'lucide-react';
import { Button, StockStepper } from '@/components/ui';
import { Modal } from '@/components/ui/Modal';
import type { PeriodicElement } from '@/lib/periodicTable';
import type { InventoryItem } from '@/types';
import styles from './bar-modals.module.css';

interface ElementStockModalProps {
  /** The element whose + was pressed; null keeps the modal closed */
  element: PeriodicElement | null;
  /** The user's items that match the element */
  items: InventoryItem[];
  onClose: () => void;
  onAdjustStock: (item: InventoryItem, delta: number) => void;
  onAddDifferent: (element: PeriodicElement) => void;
}

/** Lists what the user already has of an ingredient, so adding more doesn't make a duplicate */
export function ElementStockModal({ element, items, onClose, onAdjustStock, onAddDifferent }: ElementStockModalProps) {
  if (!element) return null;

  return (
    <Modal isOpen onClose={onClose} title={`${element.name} in your bar`}>
      <ul className={styles.list}>
        {items.map((item) => (
          <li key={item.id} className={styles.row}>
            <span className={styles.itemName}>{item.name}</span>
            <StockStepper
              name={item.name}
              count={item.stock_number ?? 0}
              onAdjust={(delta) => onAdjustStock(item, delta)}
            />
          </li>
        ))}
      </ul>
      <div className={styles.actions}>
        <Button variant="outline" size="md" onClick={() => onAddDifferent(element)}>
          <Plus size={16} />
          Add another kind
        </Button>
        <Button variant="primary" size="md" onClick={onClose}>
          Done
        </Button>
      </div>
    </Modal>
  );
}
