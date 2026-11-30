import React from 'react';

export const RetroWindow: React.FC<{
  title: string;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, rightSlot, children }) => (
  <div className="retro-window">
    <header className="retro-titlebar">
      <span>{title}</span>
      {rightSlot && <div>{rightSlot}</div>}
    </header>
    {children}
  </div>
);

export const RetroPanel: React.FC<{
  title?: string;
  children: React.ReactNode;
  className?: string;
}> = ({ title, children, className = '' }) => (
  <section className={`retro-panel ${className}`.trim()}>
    {title && <h2 className="retro-panel-title">{title}</h2>}
    {children}
  </section>
);

export interface TabItem {
  id: string;
  label: string;
  shortcut?: string;
}

export const RetroTabs: React.FC<{
  tabs: TabItem[];
  activeId: string;
  onSelect: (id: string) => void;
}> = ({ tabs, activeId, onSelect }) => (
  <nav className="retro-tabs" role="tablist">
    {tabs.map((tab) => (
      <button
        key={tab.id}
        role="tab"
        type="button"
        aria-selected={tab.id === activeId}
        className={`retro-tab ${tab.id === activeId ? 'active' : ''}`}
        onClick={() => onSelect(tab.id)}
      >
        {tab.shortcut ? `[${tab.shortcut}] ` : ''}
        {tab.label}
      </button>
    ))}
  </nav>
);

export const RetroButton: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }
> = ({ active = false, className = '', children, ...rest }) => (
  <button
    type="button"
    className={`retro-btn ${active ? 'active' : ''} ${className}`.trim()}
    {...rest}
  >
    {children}
  </button>
);

export const RetroProgress: React.FC<{
  value: number;
  max?: number;
  dangerThreshold?: number;
}> = ({ value, max = 100, dangerThreshold = 85 }) => {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  const isDanger = pct >= dangerThreshold;
  return (
    <div className="retro-progress" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div
        className={`retro-progress-fill ${isDanger ? 'danger' : ''}`}
        style={{ width: `${pct.toFixed(1)}%` }}
      />
    </div>
  );
};

export const RetroTable: React.FC<{
  headers: string[];
  rows: React.ReactNode[][];
  emptyText?: string;
}> = ({ headers, rows, emptyText = '-' }) => (
  <table className="retro-table">
    <thead>
      <tr>
        {headers.map((h, i) => (
          <th key={i}>{h}</th>
        ))}
      </tr>
    </thead>
    <tbody>
      {rows.length === 0 ? (
        <tr>
          <td colSpan={headers.length} className="retro-muted">
            {emptyText}
          </td>
        </tr>
      ) : (
        rows.map((cells, rIdx) => (
          <tr key={rIdx}>
            {cells.map((cell, cIdx) => (
              <td key={cIdx}>{cell}</td>
            ))}
          </tr>
        ))
      )}
    </tbody>
  </table>
);

export const RetroStatusBar: React.FC<{
  left: React.ReactNode;
  right?: React.ReactNode;
}> = ({ left, right }) => (
  <footer className="retro-statusbar">
    <span>{left}</span>
    {right && <span>{right}</span>}
  </footer>
);
