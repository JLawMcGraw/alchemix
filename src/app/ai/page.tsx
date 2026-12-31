'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, History, RotateCcw } from 'lucide-react';
import { useStore } from '@/lib/store';
import { aiApi } from '@/lib/api';
import { useAuthGuard } from '@/hooks/useAuthGuard';
import { RecipeText } from '@/components/RecipeText';
import { RecipeDetailModal } from '@/components/modals';
import { AlcheMixLogo, useToast } from '@/components/ui';
import type { BartenderAction, Recipe } from '@/types';
import { QUICK_PROMPTS, THINKING_PHRASES } from './constants';
import { PreviousChats } from './PreviousChats';
import styles from './ai.module.css';

const MAX_NOTES_LENGTH = 1000;

function formatTime(timestamp: string | undefined): string {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  const time = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const isToday = date.toDateString() === new Date().toDateString();
  return isToday ? time : `${date.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${time}`;
}

function ActionList({ actions = [] }: { actions?: BartenderAction[] }) {
  if (actions.length === 0) return null;
  return (
    <ul className={styles.actions}>
      {actions.map((action, index) => (
        <li key={index}>
          <Check size={14} aria-hidden="true" />
          {action.label}
        </li>
      ))}
    </ul>
  );
}

/** Rotating status line, shown until the first words arrive. */
function ThinkingText() {
  const [phrase, setPhrase] = useState<string>(THINKING_PHRASES[0]);
  useEffect(() => {
    const pick = () => setPhrase(THINKING_PHRASES[Math.floor(Math.random() * THINKING_PHRASES.length)]);
    pick();
    const timer = setInterval(pick, 2500);
    return () => clearInterval(timer);
  }, []);
  return <div className={styles.typingText}>{phrase}...</div>;
}

export default function AIPage() {
  const { isValidating, isAuthenticated } = useAuthGuard();
  const {
    chatHistory,
    streamingMessage,
    streamingActions,
    loadChat,
    sendMessageStream,
    newChat,
    recipes,
    collections,
    favorites,
    inventoryPagination,
    shoppingListStats,
    addFavorite,
    removeFavorite,
    fetchRecipes,
    fetchCollections,
    fetchFavorites,
    fetchItems,
    fetchShoppingList,
    fetchShoppingListItems,
  } = useStore();
  const { showToast } = useToast();
  const [input, setInput] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);
  const [showChats, setShowChats] = useState(false);
  const [notes, setNotes] = useState('');
  const [savedNotes, setSavedNotes] = useState('');
  const messagesRef = useRef<HTMLDivElement>(null);

  const loading = streamingMessage !== null;

  const loadChatAndNotes = useCallback(async () => {
    const tasteNotes = await loadChat();
    setNotes(tasteNotes);
    setSavedNotes(tasteNotes);
  }, [loadChat]);

  useEffect(() => {
    if (!isAuthenticated || isValidating) return;
    fetchRecipes().catch(console.error);
    fetchCollections().catch(console.error);
    fetchFavorites().catch(console.error);
    fetchItems(1, 50, 'all').catch(console.error);
    fetchShoppingList().catch(console.error);
    loadChatAndNotes().catch(() => setErrorMessage("Couldn't load your last chat. Refresh to try again."));
  }, [isAuthenticated, isValidating, fetchRecipes, fetchCollections, fetchFavorites, fetchItems, fetchShoppingList, loadChatAndNotes]);

  useEffect(() => {
    // Scroll only the conversation, not the whole page
    messagesRef.current?.scrollTo({ top: messagesRef.current.scrollHeight });
  }, [chatHistory, streamingMessage, streamingActions, showChats]);

  if (isValidating || !isAuthenticated) {
    return null;
  }

  /** Bring the rest of the app up to date with what the bartender just did. */
  const refreshAfter = (actions: BartenderAction[]) => {
    const types = new Set(actions.map((action) => action.type));
    if (types.has('shopping_list')) fetchShoppingListItems().catch(console.error);
    if (types.has('recipe_saved') || types.has('recipe_made')) fetchRecipes().catch(console.error);
    if (types.has('recipe_saved')) fetchShoppingList().catch(console.error);
    if (types.has('taste_notes')) loadChatAndNotes().catch(console.error);
  };

  const send = async (message: string) => {
    if (loading) return;
    setShowChats(false);
    setErrorMessage(null);
    try {
      refreshAfter(await sendMessageStream(message));
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to send message.');
      setInput((current) => current || message); // so it can be sent again
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const message = input.trim();
    if (!message || loading) return;
    setInput('');
    void send(message);
  };

  const handleNewChat = () => {
    newChat();
    setShowChats(false);
    setErrorMessage(null);
  };

  const handleSaveNotes = async () => {
    try {
      const tasteNotes = await aiApi.saveTasteNotes(notes);
      setNotes(tasteNotes);
      setSavedNotes(tasteNotes);
      showToast('success', 'Notes saved');
    } catch {
      showToast('error', 'Failed to save notes');
    }
  };

  const favoriteFor = (recipe: Recipe) => favorites.find((favorite) => favorite.recipe_id === recipe.id);

  const handleToggleFavorite = async (recipe: Recipe) => {
    try {
      const favorite = favoriteFor(recipe);
      if (favorite?.id) await removeFavorite(favorite.id);
      else await addFavorite(recipe.name, recipe.id);
    } catch {
      showToast('error', 'Failed to update favorites');
    }
  };

  const quickPrompts = QUICK_PROMPTS.map((prompt) => (
    <button key={prompt} type="button" onClick={() => void send(prompt)} className={styles.promptBtn} disabled={loading}>
      {prompt}
    </button>
  ));

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        <div className={styles.mainGrid}>
          {/* Left Sidebar */}
          <div className={styles.sidebar}>
            <div className={styles.contextCard}>
              <div className={styles.contextLabel}>Your Bar</div>
              <div className={styles.contextStats}>
                <div className={styles.contextRow}>
                  <span className={styles.contextKey}>Bottles</span>
                  <span className={styles.contextValue}>{inventoryPagination?.total ?? 0}</span>
                </div>
                <div className={styles.contextRow}>
                  <span className={styles.contextKey}>Recipes</span>
                  <span className={styles.contextValue}>{recipes.length}</span>
                </div>
                <div className={styles.contextRow}>
                  <span className={styles.contextKey}>Craftable</span>
                  <span className={styles.contextValueGreen}>{shoppingListStats?.craftable ?? 0}</span>
                </div>
              </div>
            </div>

            <div className={styles.promptsCard}>
              <div className={styles.promptsLabel}>Quick Prompts</div>
              <div className={styles.promptsList}>{quickPrompts}</div>
            </div>

            <div className={styles.notesCard}>
              <label className={styles.notesLabel} htmlFor="taste-notes">What I Remember</label>
              <textarea
                id="taste-notes"
                className={styles.notesInput}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                maxLength={MAX_NOTES_LENGTH}
                rows={4}
                placeholder="Tell the bartender what you like or avoid, or write it here."
              />
              {notes !== savedNotes && (
                <button type="button" className={styles.notesSave} onClick={handleSaveNotes}>
                  Save
                </button>
              )}
            </div>
          </div>

          {/* Main Chat Area */}
          <div className={styles.chatArea}>
            <div className={styles.chatHeader}>
              <div className={styles.chatHeaderLeft}>
                <div className={styles.statusDotLarge} />
                <span className={styles.chatTitle}>Bartender</span>
              </div>
              <div className={styles.chatHeaderRight}>
                <button
                  type="button"
                  className={styles.newChatBtn}
                  onClick={() => setShowChats((current) => !current)}
                  aria-expanded={showChats}
                  disabled={loading}
                >
                  <History size={14} aria-hidden="true" />
                  <span>
                    {showChats ? 'Back' : 'Previous'}
                    <span className={styles.wideOnly}>{showChats ? ' to Chat' : ' Chats'}</span>
                  </span>
                </button>
                {chatHistory.length > 0 && (
                  <button type="button" className={styles.newChatBtn} onClick={handleNewChat} disabled={loading}>
                    <RotateCcw size={14} aria-hidden="true" />
                    <span>
                      New<span className={styles.wideOnly}> Chat</span>
                    </span>
                  </button>
                )}
              </div>
            </div>

            <div className={styles.messages} ref={messagesRef}>
              {showChats ? (
                <PreviousChats
                  onOpened={() => {
                    setShowChats(false);
                    setErrorMessage(null);
                  }}
                />
              ) : chatHistory.length === 0 && !loading ? (
                <div className={styles.emptyState}>
                  <div className={styles.emptyLogo}>
                    <AlcheMixLogo size="lg" showText={false} />
                  </div>
                  <h3 className={styles.emptyTitle}>Ask the Bartender</h3>
                  <p className={styles.emptyText}>
                    I know every bottle and recipe you have. Ask what to make, how to make it, or have me save a recipe
                    or add to your shopping list.
                  </p>
                  <div className={styles.emptyPrompts}>{quickPrompts}</div>
                </div>
              ) : (
                <>
                  {chatHistory.map((message, index) => (
                    <div key={index} className={message.role === 'user' ? styles.messageUser : styles.messageAi}>
                      <div className={styles.messageText}>
                        {message.role === 'user' ? (
                          message.content
                        ) : (
                          <RecipeText text={message.content} recipes={recipes} collections={collections} onRecipeClick={setSelectedRecipe} />
                        )}
                      </div>
                      <ActionList actions={message.actions} />
                      <div className={styles.messageTime}>{formatTime(message.timestamp)}</div>
                    </div>
                  ))}

                  {loading && (
                    <div className={styles.messageAi} aria-live="polite">
                      {streamingMessage ? (
                        <div className={styles.messageText}>
                          <RecipeText text={streamingMessage} recipes={recipes} collections={collections} onRecipeClick={setSelectedRecipe} />
                        </div>
                      ) : (
                        <ThinkingText />
                      )}
                      <ActionList actions={streamingActions} />
                    </div>
                  )}
                </>
              )}
            </div>

            {errorMessage && (
              <div className={styles.errorMessage} role="alert">
                {errorMessage}
              </div>
            )}

            <form onSubmit={handleSubmit} className={styles.inputForm}>
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about cocktails, ingredients, or recipes..."
                aria-label="Message the bartender"
                maxLength={2000}
                className={styles.input}
              />
              <button type="submit" disabled={!input.trim() || loading} className={styles.sendBtn}>
                Send
              </button>
            </form>
          </div>
        </div>
      </div>

      {selectedRecipe && (
        <RecipeDetailModal
          recipe={selectedRecipe}
          isOpen
          onClose={() => setSelectedRecipe(null)}
          isFavorited={Boolean(favoriteFor(selectedRecipe))}
          onToggleFavorite={() => handleToggleFavorite(selectedRecipe)}
        />
      )}
    </div>
  );
}
