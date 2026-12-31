import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PERIODIC_SECTIONS } from '@/lib/periodicTable';
import { PeriodicTable } from './PeriodicTable';

const rum = PERIODIC_SECTIONS[0].elements[0];
const agricole = PERIODIC_SECTIONS[0].elements[1];
const cell = (name: string) => screen.getByTitle(name);

describe('PeriodicTable owned ingredients', () => {
  it('shows only what is in the bar until asked for everything', () => {
    localStorage.clear();
    render(<PeriodicTable inventoryItems={[{ name: 'Tanqueray', type: 'Gin', stock_number: 1 }]} />);
    expect(screen.getByTitle(/^Gin/)).toBeInTheDocument();
    expect(screen.queryByTitle(rum.name)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Show all ingredients' }));
    expect(cell(rum.name)).toBeInTheDocument();
  });
});

describe('PeriodicTable selection', () => {
  it('selects an element on click', () => {
    const onElementClick = vi.fn();
    const onClearSelection = vi.fn();
    render(<PeriodicTable onElementClick={onElementClick} onClearSelection={onClearSelection} />);
    fireEvent.click(cell(rum.name));
    expect(onElementClick).toHaveBeenCalledWith(rum);
    expect(onClearSelection).not.toHaveBeenCalled();
  });

  it('clears the selection when the selected element is clicked again', () => {
    const onElementClick = vi.fn();
    const onClearSelection = vi.fn();
    render(
      <PeriodicTable selectedElement={rum} onElementClick={onElementClick} onClearSelection={onClearSelection} />
    );
    expect(cell(rum.name)).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(cell(rum.name));
    expect(onClearSelection).toHaveBeenCalledTimes(1);
    expect(onElementClick).not.toHaveBeenCalled();
  });

  it('switches to another element without clearing', () => {
    const onElementClick = vi.fn();
    const onClearSelection = vi.fn();
    render(
      <PeriodicTable selectedElement={rum} onElementClick={onElementClick} onClearSelection={onClearSelection} />
    );
    fireEvent.click(cell(agricole.name));
    expect(onElementClick).toHaveBeenCalledWith(agricole);
    expect(onClearSelection).not.toHaveBeenCalled();
  });
});
