import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const openChat = vi.fn();
const deleteChat = vi.fn();
const showToast = vi.fn();
const listChats = vi.fn();
vi.mock('@/lib/store', () => ({ useStore: () => ({ chatId: 2, openChat, deleteChat }) }));
vi.mock('@/lib/api', () => ({ aiApi: { listChats: () => listChats() } }));
vi.mock('@/components/ui', () => ({ useToast: () => ({ showToast }) }));

import { PreviousChats } from './PreviousChats';

const chats = [
  { id: 2, title: 'Something with gin?', updatedAt: '2026-12-31T01:00:00Z' },
  { id: 1, title: 'What is falernum?', updatedAt: '2026-12-20T01:00:00Z' },
];

describe('PreviousChats', () => {
  const onOpened = vi.fn();
  beforeEach(() => {
    vi.clearAllMocks();
    listChats.mockResolvedValue(chats);
    openChat.mockResolvedValue(undefined);
    deleteChat.mockResolvedValue(undefined);
  });

  it('opens the chat you pick', async () => {
    render(<PreviousChats onOpened={onOpened} />);
    fireEvent.click(await screen.findByText('What is falernum?'));
    await waitFor(() => expect(onOpened).toHaveBeenCalled());
    expect(openChat).toHaveBeenCalledWith(1);
    expect(screen.getByText(/Open now/)).toBeInTheDocument();
  });

  it('stays on the list when a chat cannot be opened', async () => {
    openChat.mockRejectedValue(new Error('gone'));
    render(<PreviousChats onOpened={onOpened} />);
    fireEvent.click(await screen.findByText('What is falernum?'));
    await waitFor(() => expect(showToast).toHaveBeenCalledWith('error', "Couldn't open that chat"));
    expect(onOpened).not.toHaveBeenCalled();
  });

  it('asks before deleting', async () => {
    render(<PreviousChats onOpened={onOpened} />);
    fireEvent.click(await screen.findByLabelText('Delete chat: What is falernum?'));
    expect(deleteChat).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.queryByText('What is falernum?')).not.toBeInTheDocument());
    expect(deleteChat).toHaveBeenCalledWith(1);
    expect(screen.getByText('Something with gin?')).toBeInTheDocument();
  });

  it('says when there are none, or when they fail to load', async () => {
    listChats.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('offline'));
    const { unmount } = render(<PreviousChats onOpened={onOpened} />);
    expect(await screen.findByText(/No chats yet/)).toBeInTheDocument();
    unmount();
    render(<PreviousChats onOpened={onOpened} />);
    expect(await screen.findByText(/Couldn't load your chats/)).toBeInTheDocument();
  });
});
