'use client';
import { useCallback, useEffect, useState } from 'react';

export const MIN_COLUMN_WIDTH = 60;
export const MAX_COLUMN_WIDTH = 1200;
const STORAGE_PREFIX = 'crm-column-widths:';

/** A dragged width kept within sensible bounds, in whole pixels. */
export function clampColumnWidth(width) {
  const num = Math.round(Number(width) || 0);
  return Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, num));
}

/** Saved widths for one table, or {} when nothing is saved or storage is unavailable. */
export function readColumnWidths(tableKey) {
  if (!tableKey || typeof window === 'undefined') return {};
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_PREFIX + tableKey) || '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed)
        .filter(([, w]) => Number.isFinite(Number(w)))
        .map(([id, w]) => [id, clampColumnWidth(w)]),
    );
  } catch {
    return {};
  }
}

function writeColumnWidths(tableKey, widths) {
  if (!tableKey || typeof window === 'undefined') return;
  try {
    if (Object.keys(widths).length) {
      window.localStorage.setItem(STORAGE_PREFIX + tableKey, JSON.stringify(widths));
    } else {
      window.localStorage.removeItem(STORAGE_PREFIX + tableKey);
    }
  } catch {
    // Storage can be blocked (private window); widths then just last for this visit.
  }
}

/**
 * Column widths the user dragged, remembered per table (per browser).
 * A column with no saved width keeps its natural size.
 */
export function useColumnWidths(tableKey) {
  const [widths, setWidths] = useState({});

  useEffect(() => {
    setWidths(readColumnWidths(tableKey));
  }, [tableKey]);

  const setColumnWidth = useCallback((columnId, width, { save = true } = {}) => {
    setWidths((current) => {
      const next = { ...current, [columnId]: clampColumnWidth(width) };
      if (save) writeColumnWidths(tableKey, next);
      return next;
    });
  }, [tableKey]);

  const resetColumnWidth = useCallback((columnId) => {
    setWidths((current) => {
      if (!(columnId in current)) return current;
      const { [columnId]: _removed, ...next } = current;
      writeColumnWidths(tableKey, next);
      return next;
    });
  }, [tableKey]);

  return { widths, setColumnWidth, resetColumnWidth };
}
