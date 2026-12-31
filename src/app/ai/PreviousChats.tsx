'use client';

import React, { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { aiApi } from '@/lib/api';
import { useStore } from '@/lib/store';
import { ConfirmModal } from '@/components/modals/ConfirmModal';
import { useToast } from '@/components/ui';
import type { ChatSummary } from '@/types';
import styles from './ai.module.css';

function formatDay(timestamp: string): string {
  const date = new Date(timestamp);
  const isThisYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString([], { month: 'short', day: 'numeric', ...(isThisYear ? {} : { year: 'numeric' }) });
}

/** Saved chats, by the first question in each. Opening one continues it. */
export function PreviousChats({ onOpened }: { onOpened: () => void }) {
  const { chatId, openChat, deleteChat } = useStore();
  const { showToast } = useToast();
  const [chats, setChats] = useState<ChatSummary[] | null>(null);
  const [hasError, setHasError] = useState(false);
  const [toDelete, setToDelete] = useState<ChatSummary | null>(null);

  useEffect(() => {
    aiApi.listChats().then(setChats, () => setHasError(true));
  }, []);

  const handleOpen = async (id: number) => {
    try {
      if (id !== chatId) await openChat(id);
      onOpened();
    } catch {
      showToast('error', "Couldn't open that chat");
    }
  };

  const handleDelete = async () => {
    if (!toDelete) return;
    const { id } = toDelete;
    setToDelete(null);
    try {
      await deleteChat(id);
      setChats((current) => current?.filter((chat) => chat.id !== id) ?? null);
      showToast('success', 'Chat deleted');
    } catch {
      showToast('error', 'Failed to delete the chat');
    }
  };

  if (hasError) return <p className={styles.chatsNote}>Couldn&apos;t load your chats. Try again in a moment.</p>;
  if (!chats) return <p className={styles.chatsNote}>Loading...</p>;
  if (chats.length === 0) return <p className={styles.chatsNote}>No chats yet. They&apos;re saved here as you talk to the bartender.</p>;

  return (
    <>
      <ul className={styles.chatList}>
        {chats.map((chat) => (
          <li key={chat.id} className={styles.chatItem}>
            <button type="button" className={styles.chatOpen} onClick={() => void handleOpen(chat.id)}>
              <span className={styles.chatQuestion}>{chat.title}</span>
              <span className={styles.chatDay}>
                {formatDay(chat.updatedAt)}
                {chat.id === chatId && ' · Open now'}
              </span>
            </button>
            <button type="button" className={styles.chatDelete} onClick={() => setToDelete(chat)} aria-label={`Delete chat: ${chat.title}`}>
              <Trash2 size={16} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>

      <ConfirmModal
        isOpen={toDelete !== null}
        onClose={() => setToDelete(null)}
        onConfirm={handleDelete}
        title="Delete this chat?"
        message={`"${toDelete?.title ?? ''}" will be gone for good. What I remember about your taste is kept.`}
        confirmText="Delete"
        cancelText="Keep It"
        variant="danger"
      />
    </>
  );
}
