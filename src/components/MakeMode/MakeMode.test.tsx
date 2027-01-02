import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ getBottles: vi.fn(), markMade: vi.fn() }));
const showToast = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api', async (original) => {
  const actual = await original<typeof import('@/lib/api')>();
  return { ...actual, recipeApi: { ...actual.recipeApi, ...api } };
});
vi.mock('@/components/ui', () => ({ useToast: () => ({ showToast }) }));

const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

import { useStore } from '@/lib/store';
import { MakeMode } from './MakeMode';

const RECIPE = {
  id: 4, name: 'Daiquiri', ingredients: ['2 oz blended aged rum', '1 oz fresh lime juice'], instructions: 'Shake with ice. Strain into a coupe.',
};

beforeEach(() => {
  vi.clearAllMocks();
  api.getBottles.mockResolvedValue([
    { ingredient: RECIPE.ingredients[0], status: 'have', bottles: [{ name: 'El Dorado 8', isCloseMatch: true, note: 'Toffee and oak' }, { name: 'Hampden Pagos', isCloseMatch: false }] },
    { ingredient: RECIPE.ingredients[1], status: 'have', bottles: [{ name: 'Lime / Lime Juice', isCloseMatch: true }] },
  ]);
  api.markMade.mockResolvedValue({ times_made: 1, last_made_at: '2026-12-31' });
});

describe('MakeMode', () => {
  it('scales the amounts', () => {
    render(<MakeMode recipe={RECIPE} onClose={vi.fn()} />);
    fireEvent.click(screen.getByLabelText('Make more'));
    expect(screen.getByText('× 2')).toBeInTheDocument();
    expect(within(screen.getAllByRole('list')[0]).getByText('4')).toBeInTheDocument();
  });

  it('says what the bottles taste like, where there is a choice', async () => {
    render(<MakeMode recipe={RECIPE} onClose={vi.fn()} />);
    const picker = await screen.findByLabelText(/^Bottle for/);
    expect(screen.getAllByText('Toffee and oak')[0]).toBeVisible();
    expect(screen.queryByRole('button', { name: /^Hampden Pagos/ })).toBeNull();
    fireEvent.click(picker);
    expect(screen.getByRole('button', { name: /^El Dorado 8.*Toffee and oak/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('logs the drink with the bottle, rating and note', async () => {
    const onClose = vi.fn();
    render(<MakeMode recipe={RECIPE} onClose={onClose} />);

    fireEvent.click(await screen.findByLabelText('Bottle for oz blended aged rum: El Dorado 8'));
    fireEvent.click(screen.getByRole('button', { name: /^Hampden Pagos/ }));
    expect(screen.getByLabelText('Bottle for oz blended aged rum: Hampden Pagos')).toHaveFocus();
    fireEvent.click(screen.getByText('Loved it'));
    fireEvent.change(screen.getByLabelText('Notes'), { target: { value: 'Less lime' } });
    fireEvent.click(screen.getByText('I made it'));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    // The lime is not worth naming
    expect(showToast).toHaveBeenCalledWith('success', expect.any(String), undefined);
    expect(api.markMade).toHaveBeenCalledWith(4, { rating: 3, note: 'Less lime', bottles: ['Hampden Pagos'] });
  });

  it('shows what to make ahead, and offers a new version of an own drink once it is rated', async () => {
    useStore.setState({ collections: [{ id: 7, name: 'My Creations' }] });
    const own = { ...RECIPE, collection_id: 7, instructions: `Make ahead:\nHoney syrup: Stir honey and water.\n\nMethod:\n${RECIPE.instructions}` };
    render(<MakeMode recipe={own} onClose={vi.fn()} />);
    expect(screen.getByRole('region', { name: 'Make ahead' })).toHaveTextContent('Honey syrupStir honey and water.');
    expect(screen.getByText('Shake with ice.')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Good'));
    fireEvent.click(screen.getByText('I made it'));
    await waitFor(() => expect(showToast).toHaveBeenCalled());
    showToast.mock.calls[0][2].actions[0].onClick();
    expect(push).toHaveBeenCalledWith('/recipes/new?version=4');
  });

  it('handles Escape and Tab itself when the focus has left it', () => {
    const [onClose, onKeyUnderneath] = [vi.fn(), vi.fn()];
    document.addEventListener('keydown', onKeyUnderneath);
    render(<MakeMode recipe={RECIPE} onClose={onClose} />);
    (document.activeElement as HTMLElement).blur();

    fireEvent.keyDown(document.body, { key: 'Tab' });
    expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement);
    fireEvent.keyDown(document.body, { key: 'Escape' });

    document.removeEventListener('keydown', onKeyUnderneath);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onKeyUnderneath).not.toHaveBeenCalled();
  });

  it('drops the bottles once the ingredients change, until the new ones arrive', async () => {
    const { rerender } = render(<MakeMode recipe={RECIPE} onClose={vi.fn()} />);
    await screen.findByLabelText(/^Bottle for/);
    api.getBottles.mockReturnValue(new Promise(() => undefined));
    rerender(<MakeMode recipe={{ ...RECIPE, ingredients: [RECIPE.ingredients[1]] }} onClose={vi.fn()} />);
    expect(screen.queryByLabelText(/^Bottle for/)).toBeNull();
    expect(api.getBottles).toHaveBeenCalledTimes(2);
  });

  it('keeps the notes when saving fails', async () => {
    api.markMade.mockRejectedValue(new Error('offline'));
    const onClose = vi.fn();
    render(<MakeMode recipe={RECIPE} onClose={onClose} />);
    fireEvent.change(screen.getByLabelText('Notes'), { target: { value: 'Less lime' } });
    fireEvent.click(screen.getByText('I made it'));

    await waitFor(() => expect(showToast).toHaveBeenCalledWith('error', expect.any(String)));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Notes')).toHaveValue('Less lime');
  });
});
