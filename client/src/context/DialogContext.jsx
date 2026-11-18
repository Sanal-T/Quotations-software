import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import {
  Copy,
  Trash2,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  Info,
  Lock,
  Unlock,
  HelpCircle,
  X
} from 'lucide-react';

const DialogContext = createContext(null);

let globalDialogApi = {
  confirm: (opts) => {
    console.warn('DialogProvider not mounted yet');
    return Promise.resolve(false);
  },
  alert: (opts) => {
    console.warn('DialogProvider not mounted yet');
    return Promise.resolve();
  },
  prompt: (opts, defaultVal) => {
    console.warn('DialogProvider not mounted yet');
    return Promise.resolve(null);
  }
};

export const systemConfirm = (opts) => globalDialogApi.confirm(opts);
export const systemAlert = (opts) => globalDialogApi.alert(opts);
export const systemPrompt = (opts, defaultVal) => globalDialogApi.prompt(opts, defaultVal);

export function DialogProvider({ children }) {
  const [dialogState, setDialogState] = useState(null);
  const [inputValue, setInputValue] = useState('');
  const inputRef = useRef(null);

  const closeDialog = useCallback(() => {
    setDialogState(null);
    setInputValue('');
  }, []);

  const confirm = useCallback((options) => {
    return new Promise((resolve) => {
      let title = 'Please Confirm';
      let message = '';
      let tip = '';
      let type = 'primary';
      let icon = 'help';
      let confirmText = 'Confirm';
      let cancelText = 'Cancel';

      if (typeof options === 'string') {
        let text = options;
        if (text.includes('Tip:')) {
          const parts = text.split(/Tip:\s*/i);
          text = parts[0].trim();
          tip = (parts[1] || '').trim();
        }

        const paragraphs = text.split('\n\n').filter(Boolean);
        if (paragraphs.length > 1) {
          title = paragraphs[0].trim();
          message = paragraphs.slice(1).join('\n\n').trim();
        } else if (text.endsWith('?')) {
          title = text;
          message = '';
        } else {
          message = text;
        }

        const lower = (title + ' ' + message).toLowerCase();
        if (lower.includes('duplicate') || lower.includes('clone')) {
          type = 'primary';
          icon = 'copy';
          confirmText = 'Duplicate Estimate';
        } else if (lower.includes('delete') || lower.includes('remove') || lower.includes('reset')) {
          type = 'danger';
          icon = 'trash';
          confirmText = 'Yes, Delete';
        } else if (lower.includes('lock')) {
          type = 'warning';
          icon = 'lock';
          confirmText = 'Yes, Lock';
        } else if (lower.includes('unlock')) {
          type = 'primary';
          icon = 'unlock';
          confirmText = 'Unlock';
        }
      } else if (options && typeof options === 'object') {
        title = options.title || title;
        message = options.message || '';
        tip = options.tip || '';
        type = options.type || (options.danger ? 'danger' : 'primary');
        icon = options.icon || (type === 'danger' ? 'trash' : type === 'warning' ? 'warning' : 'help');
        confirmText = options.confirmText || (type === 'danger' ? 'Yes, Delete' : 'Confirm');
        cancelText = options.cancelText || 'Cancel';
      }

      setDialogState({
        mode: 'confirm',
        title,
        message,
        tip,
        type,
        icon,
        confirmText,
        cancelText,
        onConfirm: () => {
          closeDialog();
          resolve(true);
        },
        onCancel: () => {
          closeDialog();
          resolve(false);
        }
      });
    });
  }, [closeDialog]);

  const alert = useCallback((options) => {
    return new Promise((resolve) => {
      let title = 'Notice';
      let message = '';
      let type = 'info';
      let icon = 'info';
      let confirmText = 'OK';

      if (typeof options === 'string') {
        message = options;
        const lower = options.toLowerCase();
        if (lower.includes('error') || lower.includes('failed')) {
          type = 'danger';
          icon = 'alert';
          title = 'Error';
        } else if (lower.includes('success') || lower.includes('successfully')) {
          type = 'success';
          icon = 'success';
          title = 'Success';
        } else if (lower.includes('lock') || lower.includes('warning') || lower.includes('caution')) {
          type = 'warning';
          icon = 'warning';
          title = 'Attention Required';
        }
      } else if (options && typeof options === 'object') {
        title = options.title || title;
        message = options.message || '';
        type = options.type || 'info';
        icon = options.icon || (type === 'danger' ? 'alert' : type === 'success' ? 'success' : type === 'warning' ? 'warning' : 'info');
        confirmText = options.confirmText || 'OK';
      }

      setDialogState({
        mode: 'alert',
        title,
        message,
        type,
        icon,
        confirmText,
        onConfirm: () => {
          closeDialog();
          resolve();
        }
      });
    });
  }, [closeDialog]);

  const prompt = useCallback((options, defaultVal = '') => {
    return new Promise((resolve) => {
      let title = 'Input Required';
      let message = '';
      let placeholder = 'Enter value...';
      let defaultValue = defaultVal || '';
      let optionsList = null;
      let confirmText = 'Save';
      let cancelText = 'Cancel';

      if (typeof options === 'string') {
        title = options;
        defaultValue = defaultVal || '';
      } else if (options && typeof options === 'object') {
        title = options.title || title;
        message = options.message || '';
        placeholder = options.placeholder || placeholder;
        defaultValue = options.defaultValue || defaultVal || '';
        optionsList = options.options || null;
        confirmText = options.confirmText || 'Save';
        cancelText = options.cancelText || 'Cancel';
      }

      setInputValue(defaultValue);

      setDialogState({
        mode: 'prompt',
        title,
        message,
        placeholder,
        optionsList,
        confirmText,
        cancelText,
        onConfirm: (val) => {
          closeDialog();
          resolve(val);
        },
        onCancel: () => {
          closeDialog();
          resolve(null);
        }
      });
    });
  }, [closeDialog]);

  useEffect(() => {
    globalDialogApi.confirm = confirm;
    globalDialogApi.alert = alert;
    globalDialogApi.prompt = prompt;
  }, [confirm, alert, prompt]);

  // Handle keyboard Escape and Enter
  useEffect(() => {
    if (!dialogState) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (dialogState.mode === 'alert') {
          dialogState.onConfirm?.();
        } else {
          dialogState.onCancel?.();
        }
      } else if (e.key === 'Enter' && dialogState.mode !== 'prompt') {
        e.preventDefault();
        dialogState.onConfirm?.();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [dialogState]);

  // Focus input for prompt
  useEffect(() => {
    if (dialogState?.mode === 'prompt') {
      setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 50);
    }
  }, [dialogState]);

  const renderIcon = () => {
    const iconName = dialogState?.icon;
    const type = dialogState?.type;

    if (iconName === 'copy') {
      return (
        <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-700/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 shadow-sm shadow-amber-500/10">
          <Copy className="w-6 h-6 stroke-[2.2]" />
        </div>
      );
    }
    if (iconName === 'trash' || type === 'danger') {
      return (
        <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 shadow-sm shadow-rose-500/10">
          <Trash2 className="w-6 h-6 stroke-[2.2]" />
        </div>
      );
    }
    if (iconName === 'lock') {
      return (
        <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 shadow-sm shadow-amber-500/10">
          <Lock className="w-6 h-6 stroke-[2.2]" />
        </div>
      );
    }
    if (iconName === 'unlock') {
      return (
        <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-700/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 shadow-sm shadow-amber-500/10">
          <Unlock className="w-6 h-6 stroke-[2.2]" />
        </div>
      );
    }
    if (iconName === 'success' || type === 'success') {
      return (
        <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 shadow-sm shadow-amber-500/10">
          <CheckCircle2 className="w-6 h-6 stroke-[2.2]" />
        </div>
      );
    }
    if (iconName === 'warning' || type === 'warning') {
      return (
        <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 shadow-sm shadow-amber-500/10">
          <AlertTriangle className="w-6 h-6 stroke-[2.2]" />
        </div>
      );
    }
    return (
      <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 shadow-sm shadow-blue-500/10">
        <Info className="w-6 h-6 stroke-[2.2]" />
      </div>
    );
  };

  const getConfirmButtonClasses = () => {
    const type = dialogState?.type;
    if (type === 'danger') {
      return 'bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-700 hover:to-rose-800 text-white shadow-rose-600/25';
    }
    if (type === 'warning') {
      return 'bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white shadow-amber-500/25';
    }
    return 'bg-gradient-to-r from-teal-600 to-teal-700 hover:from-teal-700 hover:to-teal-800 text-white shadow-amber-600/25';
  };

  return (
    <DialogContext.Provider value={{ confirm, alert, prompt }}>
      {children}

      {/* In-System Dialogue Box Modal */}
      {dialogState && (
        <div
          className="fixed inset-0 z-[99999] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 transition-opacity animate-fadeIn"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              if (dialogState.mode === 'alert') dialogState.onConfirm?.();
              else dialogState.onCancel?.();
            }
          }}
        >
          <div
            className="bg-white dark:bg-[#161b22] border border-slate-200 dark:border-[#30363d] rounded-3xl shadow-2xl max-w-lg w-full p-6 sm:p-7 text-left relative transform transition-all animate-scaleUp overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Close Button */}
            <button
              type="button"
              onClick={() => {
                if (dialogState.mode === 'alert') dialogState.onConfirm?.();
                else dialogState.onCancel?.();
              }}
              className="absolute top-5 right-5 p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              title="Close (Esc)"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Header with Icon & Title */}
            <div className="flex items-start gap-4">
              {renderIcon()}
              <div className="flex-1 pr-6">
                <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight leading-snug">
                  {dialogState.title}
                </h3>
                {dialogState.message && (
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                    {dialogState.message}
                  </p>
                )}
              </div>
            </div>

            {/* Optional Tip Callout Box (as shown in user's duplicate quotation prompt) */}
            {dialogState.tip && (
              <div className="mt-4 p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/50 text-amber-900 dark:text-amber-200 text-xs flex items-start gap-2.5 shadow-sm">
                <span className="text-base select-none shrink-0 leading-none mt-0.5">💡</span>
                <div className="leading-relaxed">
                  <span className="font-extrabold uppercase tracking-wider text-[10px] text-amber-700 dark:text-amber-400 block mb-0.5">
                    Helpful Tip
                  </span>
                  <span className="font-medium text-slate-700 dark:text-amber-200/90">
                    {dialogState.tip}
                  </span>
                </div>
              </div>
            )}

            {/* Prompt Input Mode */}
            {dialogState.mode === 'prompt' && (
              <div className="mt-4 space-y-3">
                {dialogState.optionsList && dialogState.optionsList.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {dialogState.optionsList.map((opt) => {
                      const val = typeof opt === 'string' ? opt : opt.value;
                      const lbl = typeof opt === 'string' ? opt : opt.label;
                      const isSel = inputValue === val;
                      return (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setInputValue(val)}
                          className={`p-3 rounded-2xl border text-xs font-bold text-center transition cursor-pointer ${
                            isSel
                              ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-500 text-amber-700 dark:text-amber-300 ring-2 ring-amber-500/20'
                              : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-amber-300'
                          }`}
                        >
                          {lbl}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      dialogState.onConfirm?.(inputValue);
                    }}
                  >
                    <input
                      ref={inputRef}
                      type="text"
                      value={inputValue}
                      onChange={(e) => setInputValue(e.target.value)}
                      placeholder={dialogState.placeholder}
                      className="w-full px-4 py-3 rounded-2xl border border-slate-300 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-amber-500 focus:bg-white dark:focus:bg-slate-900 transition shadow-inner"
                    />
                  </form>
                )}
              </div>
            )}

            {/* Footer Buttons */}
            <div className="mt-6 flex items-center justify-end gap-3 pt-2">
              {dialogState.mode !== 'alert' && (
                <button
                  type="button"
                  onClick={dialogState.onCancel}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-xs uppercase tracking-wider transition active:scale-95 cursor-pointer"
                >
                  {dialogState.cancelText || 'Cancel'}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (dialogState.mode === 'prompt') {
                    dialogState.onConfirm?.(inputValue);
                  } else {
                    dialogState.onConfirm?.();
                  }
                }}
                className={`px-5 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider shadow-md transition active:scale-95 cursor-pointer ${getConfirmButtonClasses()}`}
              >
                {dialogState.confirmText || 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </DialogContext.Provider>
  );
}

export function useDialog() {
  const context = useContext(DialogContext);
  if (!context) {
    return {
      confirm: systemConfirm,
      alert: systemAlert,
      prompt: systemPrompt
    };
  }
  return context;
}
