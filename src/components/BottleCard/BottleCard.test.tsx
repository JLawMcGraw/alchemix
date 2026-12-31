import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { BottleCard } from './BottleCard';
import type { InventoryItem } from '@/types';

describe('BottleCard', () => {
  const mockItem: InventoryItem = {
    id: 1,
    name: 'Buffalo Trace',
    type: 'Bourbon',
    category: 'spirit',
    abv: '45%',
    distillery_location: 'Kentucky, USA',
    stock_number: 2,
    user_id: 1,
    created_at: '2024-01-01T00:00:00.000Z',
  };

  const mockOnClick = vi.fn();
  const mockOnSelect = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('rendering', () => {
    it('should render item name with stock count', () => {
      render(<BottleCard item={mockItem} />);
      expect(screen.getByText('Buffalo Trace (2)')).toBeInTheDocument();
    });

    it('should render item type', () => {
      render(<BottleCard item={mockItem} />);
      expect(screen.getByText('Bourbon')).toBeInTheDocument();
    });

    it('should render ABV', () => {
      render(<BottleCard item={mockItem} />);
      expect(screen.getByText('45%')).toBeInTheDocument();
    });

    it('should render distillery location', () => {
      render(<BottleCard item={mockItem} />);
      expect(screen.getByText('Kentucky, USA')).toBeInTheDocument();
    });

    it('should render location in header', () => {
      render(<BottleCard item={mockItem} />);
      expect(screen.getByText('Kentucky, USA')).toBeInTheDocument();
    });

    it('should render bottle image when image_path is set', () => {
      const itemWithImage = { ...mockItem, image_path: 'uploads/bottles/user_1/item_1.jpg' };
      render(<BottleCard item={itemWithImage} />);
      const img = screen.getByRole('img');
      expect(img).toBeInTheDocument();
      expect(img).toHaveAttribute('src', '/uploads/bottles/user_1/item_1.jpg');
    });

    it('should not render bottle image when image_path is not set', () => {
      render(<BottleCard item={mockItem} />);
      expect(screen.queryByRole('img')).not.toBeInTheDocument();
    });

    it('should not render type if not provided', () => {
      const itemWithoutType = { ...mockItem, type: undefined };
      render(<BottleCard item={itemWithoutType} />);
      expect(screen.queryByText('Type:')).not.toBeInTheDocument();
    });

    it('should not render ABV if not provided', () => {
      const itemWithoutAbv = { ...mockItem, abv: undefined };
      render(<BottleCard item={itemWithoutAbv} />);
      expect(screen.queryByText('ABV:')).not.toBeInTheDocument();
    });

    it('should not render location if not provided', () => {
      const itemWithoutLocation = { ...mockItem, distillery_location: undefined };
      render(<BottleCard item={itemWithoutLocation} />);
      expect(screen.queryByText('Kentucky, USA')).not.toBeInTheDocument();
    });
  });

  describe('stock status', () => {
    it('should show stock count of 0 for out-of-stock items', () => {
      const outOfStockItem = { ...mockItem, stock_number: 0 };
      render(<BottleCard item={outOfStockItem} />);
      expect(screen.getByText('Buffalo Trace (0)')).toBeInTheDocument();
    });

    it('should handle undefined stock_number as 0', () => {
      const itemWithoutStock = { ...mockItem, stock_number: undefined };
      render(<BottleCard item={itemWithoutStock} />);
      expect(screen.getByText('Buffalo Trace (0)')).toBeInTheDocument();
    });
  });

  describe('selection', () => {
    it('should render checkbox unchecked by default', () => {
      render(<BottleCard item={mockItem} onSelect={mockOnSelect} />);
      const checkbox = screen.getByRole('checkbox');
      expect(checkbox).toHaveAttribute('aria-checked', 'false');
    });

    it('should render checkbox checked when isSelected is true', () => {
      render(<BottleCard item={mockItem} isSelected={true} onSelect={mockOnSelect} />);
      const checkbox = screen.getByRole('checkbox');
      expect(checkbox).toHaveAttribute('aria-checked', 'true');
    });

    it('should call onSelect when checkbox is clicked', () => {
      render(<BottleCard item={mockItem} onSelect={mockOnSelect} />);
      const checkbox = screen.getByRole('checkbox');
      fireEvent.click(checkbox);
      expect(mockOnSelect).toHaveBeenCalledWith(1);
    });

    it('should call onSelect on Enter key press on checkbox', () => {
      render(<BottleCard item={mockItem} onSelect={mockOnSelect} />);
      const checkbox = screen.getByRole('checkbox');
      fireEvent.keyDown(checkbox, { key: 'Enter' });
      expect(mockOnSelect).toHaveBeenCalledWith(1);
    });

    it('should call onSelect on Space key press on checkbox', () => {
      render(<BottleCard item={mockItem} onSelect={mockOnSelect} />);
      const checkbox = screen.getByRole('checkbox');
      fireEvent.keyDown(checkbox, { key: ' ' });
      expect(mockOnSelect).toHaveBeenCalledWith(1);
    });

    it('should not propagate click event from checkbox to card', () => {
      render(<BottleCard item={mockItem} onClick={mockOnClick} onSelect={mockOnSelect} />);
      const checkbox = screen.getByRole('checkbox');
      fireEvent.click(checkbox);
      expect(mockOnSelect).toHaveBeenCalled();
      expect(mockOnClick).not.toHaveBeenCalled();
    });
  });

  describe('stock and remove buttons', () => {
    it('adjusts stock without opening the item', () => {
      const onAdjustStock = vi.fn();
      render(<BottleCard item={mockItem} onClick={mockOnClick} onAdjustStock={onAdjustStock} />);
      const add = screen.getByRole('button', { name: 'Add one Buffalo Trace to stock' });
      fireEvent.keyDown(add, { key: 'Enter' });
      fireEvent.click(add);
      expect(onAdjustStock).toHaveBeenCalledWith(mockItem, 1);
      expect(mockOnClick).not.toHaveBeenCalled();
    });

    it('reads "Out" at zero, with only + available', () => {
      render(<BottleCard item={{ ...mockItem, stock_number: 0 }} onAdjustStock={vi.fn()} />);
      expect(screen.getByText('Out')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^Take one/ })).toBeDisabled();
      expect(screen.getByRole('button', { name: /^Add one/ })).toBeEnabled();
    });

    it('removes without opening the item', () => {
      const onDelete = vi.fn();
      render(<BottleCard item={mockItem} onClick={mockOnClick} onDelete={onDelete} />);
      fireEvent.click(screen.getByRole('button', { name: 'Remove Buffalo Trace from your bar' }));
      expect(onDelete).toHaveBeenCalledWith(mockItem);
      expect(mockOnClick).not.toHaveBeenCalled();
    });

    it('has no checkbox unless selecting', () => {
      render(<BottleCard item={mockItem} />);
      expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    });
  });

  describe('click handling', () => {
    it('should call onClick when card is clicked', () => {
      render(<BottleCard item={mockItem} onClick={mockOnClick} />);
      const card = screen.getByRole('button');
      fireEvent.click(card);
      expect(mockOnClick).toHaveBeenCalledWith(mockItem);
    });

    it('should call onClick on Enter key press on card', () => {
      render(<BottleCard item={mockItem} onClick={mockOnClick} />);
      const card = screen.getByRole('button');
      fireEvent.keyDown(card, { key: 'Enter' });
      expect(mockOnClick).toHaveBeenCalledWith(mockItem);
    });

    it('should call onClick on Space key press on card', () => {
      render(<BottleCard item={mockItem} onClick={mockOnClick} />);
      const card = screen.getByRole('button');
      fireEvent.keyDown(card, { key: ' ' });
      expect(mockOnClick).toHaveBeenCalledWith(mockItem);
    });
  });

  describe('accessibility', () => {
    it('should have accessible label with item details', () => {
      render(<BottleCard item={mockItem} />);
      const card = screen.getByRole('button');
      expect(card).toHaveAttribute('aria-label', 'Buffalo Trace, Bourbon, 2 in stock');
    });

    it('should have accessible label without type if not provided', () => {
      const itemWithoutType = { ...mockItem, type: undefined };
      render(<BottleCard item={itemWithoutType} />);
      const card = screen.getByRole('button');
      expect(card).toHaveAttribute('aria-label', 'Buffalo Trace, 2 in stock');
    });

    it('should be keyboard navigable', () => {
      render(<BottleCard item={mockItem} />);
      const card = screen.getByRole('button');
      expect(card).toHaveAttribute('tabIndex', '0');
    });
  });

  describe('ABV formatting', () => {
    it('should strip duplicate percentage signs from ABV', () => {
      const itemWithPercentInAbv = { ...mockItem, abv: '45%%' };
      render(<BottleCard item={itemWithPercentInAbv} />);
      expect(screen.getByText('45%')).toBeInTheDocument();
    });

    it('should add percentage sign if not present', () => {
      const itemWithNumericAbv = { ...mockItem, abv: '40' };
      render(<BottleCard item={itemWithNumericAbv} />);
      expect(screen.getByText('40%')).toBeInTheDocument();
    });
  });
});
