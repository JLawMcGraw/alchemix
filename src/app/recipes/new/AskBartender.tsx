import { useState } from 'react';
import { Button } from '@/components/ui';
import styles from './new.module.css';

interface AskBartenderProps {
  hasDrink: boolean;
  isAsking: boolean;
  reply: string;
  /** Present while the bartender's last change can be taken back */
  onUndo?: () => void;
  /** Resolves to whether it worked, so a failed request can be sent again */
  onAsk: (request: string, onlyOwnBottles: boolean) => Promise<boolean>;
}

const FIRST_IDEAS = ['Surprise me', 'Something tart with rum', 'A stirred nightcap', 'Whiskey for autumn'];
const NEXT_IDEAS = ['Is this balanced?', 'Give it a twist', 'Give it more depth'];

/** Describe a drink in words, or say what to change about the one being made */
export function AskBartender({ hasDrink, isAsking, reply, onUndo, onAsk }: AskBartenderProps) {
  const [request, setRequest] = useState('');
  const [onlyOwnBottles, setOnlyOwnBottles] = useState(false);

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
          maxLength={500}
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
        ) : (
          !hasDrink && <p className={styles.hint}>Name a flavor, a mood or a spirit, and the bartender invents a drink around it, with any bottle or homemade syrup it needs. Or build it yourself from the table.</p>
        )}
      </div>
    </section>
  );
}
