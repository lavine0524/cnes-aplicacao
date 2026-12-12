import type { FormEvent, ReactNode } from 'react';

interface CrudDialogProps {
  title: string;
  description: string;
  submitLabel: string;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  children: ReactNode;
}

export function CrudDialog({
  title,
  description,
  submitLabel,
  busy,
  error,
  onClose,
  onSubmit,
  children,
}: CrudDialogProps) {
  return (
    <div className="crud-dialog-backdrop">
      <section className="crud-dialog" role="dialog" aria-modal="true" aria-labelledby="crud-dialog-title">
        <header className="crud-dialog__header">
          <div>
            <span className="eyebrow">GERENCIAMENTO CNES</span>
            <h2 id="crud-dialog-title">{title}</h2>
            <p>{description}</p>
          </div>
          <button className="crud-dialog__close" type="button" onClick={onClose} disabled={busy} aria-label="Fechar formulário">×</button>
        </header>
        <form onSubmit={onSubmit}>
          <div className="crud-dialog__body">{children}</div>
          {error ? <p className="crud-feedback crud-feedback--error" role="alert">{error}</p> : null}
          <footer className="crud-dialog__footer">
            <button className="button button--quiet" type="button" onClick={onClose} disabled={busy}>Cancelar</button>
            <button className="button button--primary" type="submit" disabled={busy}>
              {busy ? 'Salvando…' : submitLabel}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
