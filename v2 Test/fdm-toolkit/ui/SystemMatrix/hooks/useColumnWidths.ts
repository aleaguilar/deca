import { useState, useCallback, useEffect, useRef } from 'react';
import { LocalStorage } from '@/lib/storage';
import { MATRIX_COLUMNS } from './useColumnPreferences';

const STORAGE_KEY = 'matrix-column-widths';

type ColumnWidths = Record<string, number>;

const getDefaultWidths = (): ColumnWidths => {
  const widths: ColumnWidths = {};
  MATRIX_COLUMNS.forEach(col => {
    widths[col.id] = col.width || 100;
  });
  return widths;
};

const storage = new LocalStorage<ColumnWidths>(STORAGE_KEY, getDefaultWidths());

export function useColumnWidths() {
  const [widths, setWidths] = useState<ColumnWidths>(() => storage.get());
  const resizingRef = useRef<{ columnId: string; startX: number; startWidth: number } | null>(null);

  useEffect(() => {
    storage.set(widths);
  }, [widths]);

  const getWidth = useCallback((columnId: string): number => {
    return widths[columnId] || MATRIX_COLUMNS.find(c => c.id === columnId)?.width || 100;
  }, [widths]);

  const setWidth = useCallback((columnId: string, width: number) => {
    const col = MATRIX_COLUMNS.find(c => c.id === columnId);
    const minWidth = col?.minWidth || 50;
    const clampedWidth = Math.max(minWidth, width);
    
    setWidths(prev => ({
      ...prev,
      [columnId]: clampedWidth,
    }));
  }, []);

  const startResize = useCallback((columnId: string, startX: number) => {
    resizingRef.current = {
      columnId,
      startX,
      startWidth: widths[columnId] || MATRIX_COLUMNS.find(c => c.id === columnId)?.width || 100,
    };
  }, [widths]);

  const handleResize = useCallback((currentX: number) => {
    if (!resizingRef.current) return;
    
    const { columnId, startX, startWidth } = resizingRef.current;
    const diff = currentX - startX;
    const newWidth = startWidth + diff;
    setWidth(columnId, newWidth);
  }, [setWidth]);

  const endResize = useCallback(() => {
    resizingRef.current = null;
  }, []);

  const resetToDefault = useCallback(() => {
    setWidths(getDefaultWidths());
  }, []);

  const autoFitColumn = useCallback((columnId: string, contentWidths: number[]) => {
    if (contentWidths.length === 0) return;
    const maxContentWidth = Math.max(...contentWidths);
    const padding = 24; // Account for cell padding
    setWidth(columnId, maxContentWidth + padding);
  }, [setWidth]);

  return {
    widths,
    getWidth,
    setWidth,
    startResize,
    handleResize,
    endResize,
    resetToDefault,
    autoFitColumn,
    isResizing: resizingRef.current !== null,
    resizingColumn: resizingRef.current?.columnId ?? null,
  };
}
