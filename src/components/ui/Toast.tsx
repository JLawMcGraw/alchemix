'use client';

import { createContext, useContext, useState, useCallback } from 'react';
import { CheckCircle, AlertCircle, Info, X } from 'lucide-react';
import styles from './Toast.module.css';

type ToastType = 'success' | 'error' | 'info';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastOptions {
  /** Buttons such as "Undo". Using one closes the toast. */
  actions?: ToastAction[];
  /** How long the toast stays, in milliseconds (default: 4000) */
  duration?: number;
}

interface Toast {
  id: string;
  type: ToastType;
  message: string;
  actions: ToastAction[];
}

interface ToastContextType {
  showToast: (type: ToastType, message: string, options?: ToastOptions) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const showToast = useCallback((type: ToastType, message: string, options: ToastOptions = {}) => {
    const id = Math.random().toString(36).substring(2, 9);
    const newToast: Toast = { id, type, message, actions: options.actions ?? [] };

    setToasts((prev) => [...prev, newToast]);

    setTimeout(() => {
      setToasts((prev) => prev.filter((toast) => toast.id !== id));
    }, options.duration ?? 4000);
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className={styles.toastContainer}>
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onClose={() => removeToast(toast.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastItem({ toast, onClose }: { toast: Toast; onClose: () => void }) {
  const icons = {
    success: <CheckCircle size={20} />,
    error: <AlertCircle size={20} />,
    info: <Info size={20} />,
  };

  return (
    <div
      className={`${styles.toast} ${styles[toast.type]}`}
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      <div className={styles.toastIcon} aria-hidden="true">{icons[toast.type]}</div>
      <div className={styles.toastMessage}>{toast.message}</div>
      {toast.actions.map((action) => (
        <button
          key={action.label}
          type="button"
          className={styles.toastAction}
          onClick={() => {
            action.onClick();
            onClose();
          }}
        >
          {action.label}
        </button>
      ))}
      <button
        className={styles.toastClose}
        onClick={onClose}
        aria-label="Close notification"
      >
        <X size={18} aria-hidden="true" />
      </button>
    </div>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return context;
}
