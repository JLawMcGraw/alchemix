import { useEffect, useState } from 'react';
import { Button } from '@/components/ui';
import styles from './new.module.css';

interface AskBartenderProps {
  hasDrink: boolean;
  /** What the user thought of the last version, to start the request from */
  tastingNote?: string;
  isAsking: boolean;
  reply: string;
  /** Present while the bartender's last change can be taken back */
  onUndo?: () => void;
  /** Resolves to whether it worked, so a failed request can be sent again */
  onAsk: (request: string, onlyOwnBottles: boolean) => Promise<boolean>;
}

const MAX_REQUEST = 500;
const FIRST_IDEAS = ['Surprise me', 'Something tart with rum', 'A stirred nightcap', 'Whiskey for autumn'];
const NEXT_IDEAS = ['Is this balanced?', 'Give it a twist', 'Give it more depth'];

/** Describe a drink in words, or say what to change about the one being made */
export function AskBartender({ hasDrink, tastingNote, isAsking, reply, onUndo, onAsk }: AskBartenderProps) {
  const [request, setRequest] = useState('');
  const [onlyOwnBottles, setOnlyOwnBottles] = useState(false);

  useEffect(() => {
    if (tastingNote) setRequest(tastingNote.slice(0, MAX_REQUEST));
  }, [tastingNote]);

  const ask = async (text: string) => {
    if (!text.trim() || isAsking) return;
    if (await onAsk(text.trim(), onlyOwnBottles)) setRequest('');
  };

  return (
    <section className={styles.ask} aria-label="Ask the bartender">
      <form
        className={styles.askForm}
        onSubmit={(event) => {
          event.preventDefault();
          ask(request);
        }}
      >
        <input
          type="text"
          maxLength={MAX_REQUEST}
          value={request}
          aria-label="What would you like?"
          placeholder={hasDrink ? 'What should change? Less sweet, more smoke…' : 'What are you in the mood for?'}
          onChange={(event) => setRequest(event.target.value)}
        />
        <Button type="submit" loading={isAsking} disabled={!request.trim()}>
          {hasDrink ? 'Ask' : 'Create'}
        </Button>
      </form>
      <div className={styles.results}>
        {(hasDrink ? NEXT_IDEAS : FIRST_IDEAS).map((idea) => (
          <button key={idea} type="button" disabled={isAsking} onClick={() => ask(idea)}>{idea}</button>
        ))}
        <label className={styles.ownBottles}>
          <input type="checkbox" checked={onlyOwnBottles} onChange={(event) => setOnlyOwnBottles(event.target.checked)} />
          Only my bottles
        </label>
      </div>
      <div aria-live="polite">
        {isAsking ? (
          <p className={styles.hint}>The bartender is thinking…</p>
        ) : reply ? (
          <p className={styles.reply}>
            {reply}{' '}
            {onUndo && <button type="button" className={styles.textButton} onClick={onUndo}>Undo</button>}
          </p>
        ) : tastingNote ? (
          <p className={styles.hint}>This is what you wrote after tasting it. Ask, and the bartender changes the drink to match, or change it yourself below.</p>
        ) : (
          !hasDrink && <p className={styles.hint}>Name a flavor, a mood or a spirit, and the bartender invents a drink around it, with any bottle or homemade syrup it needs. Or build it yourself from the table.</p>
        )}
      </div>
    </section>
  );
}
