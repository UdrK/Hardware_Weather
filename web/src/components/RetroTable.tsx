import React from 'react';

export interface RetroTableProps {
  headers: string[];
  rows: React.ReactNode[][];
  emptyText?: string;
}

export const RetroTable: React.FC<RetroTableProps> = ({ headers, rows, emptyText }) => {
  return (
    <div className="hw-table-wrap">
      <table className="hw-table">
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr className="hw-table-empty-row">
              <td colSpan={headers.length} className="hw-muted">
                {emptyText ?? 'NO DATA'}
              </td>
            </tr>
          ) : (
            rows.map((row, idx) => (
              <tr key={idx}>
                {row.map((cell, cidx) => (
                  <td key={cidx}>{cell}</td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
};
