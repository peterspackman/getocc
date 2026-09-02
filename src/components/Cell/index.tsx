import React from 'react';
import clsx from 'clsx';
import styles from './styles.module.css';

/**
 * Shared chrome for the interactive blocks in the tutorials: a bordered cell
 * with a compact header row, optional footer row, and small buttons. Using it
 * everywhere keeps commands, editors, output excerpts and viewers looking like
 * one system.
 */

type DivProps = React.HTMLAttributes<HTMLDivElement>;

export function Cell({ className, ...rest }: DivProps): React.ReactElement {
  return <div className={clsx(styles.cell, className)} {...rest} />;
}

export function CellHeader({ className, ...rest }: DivProps): React.ReactElement {
  return <div className={clsx(styles.header, className)} {...rest} />;
}

export function CellTitle({
  mono = false,
  className,
  ...rest
}: DivProps & { mono?: boolean }): React.ReactElement {
  return <div className={clsx(styles.title, mono && styles.titleMono, className)} {...rest} />;
}

export function CellActions({ className, ...rest }: DivProps): React.ReactElement {
  return <div className={clsx(styles.actions, className)} {...rest} />;
}

export function CellFooter({ className, ...rest }: DivProps): React.ReactElement {
  return <div className={clsx(styles.footer, className)} {...rest} />;
}

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'ghost' | 'primary' | 'danger';
};

export function CellButton({
  variant = 'ghost',
  className,
  type = 'button',
  ...rest
}: ButtonProps): React.ReactElement {
  return (
    <button type={type} className={clsx(styles.button, styles[variant], className)} {...rest} />
  );
}

/** Dashed placeholder shown where a cell's content will appear once something has run. */
export function CellEmpty({
  height,
  className,
  children,
}: {
  height?: number | string;
  className?: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <div className={clsx(styles.empty, className)} style={height !== undefined ? { height } : undefined}>
      <div>{children}</div>
    </div>
  );
}

/** Small monospace file label. Dashed when the file is expected but does not exist yet. */
export function Chip({
  muted = false,
  onClick,
  title,
  children,
}: {
  muted?: boolean;
  onClick?: () => void;
  title?: string;
  children: React.ReactNode;
}): React.ReactElement {
  const className = clsx(styles.chip, muted && styles.chipMuted, onClick && styles.chipButton);
  if (onClick) {
    return (
      <button type="button" className={className} onClick={onClick} title={title}>
        {children}
      </button>
    );
  }
  return (
    <span className={className} title={title}>
      {children}
    </span>
  );
}
