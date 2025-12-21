import { useState, useCallback, useEffect } from 'react';
import { LocalStorage } from '@/lib/storage';

export interface ColumnConfig {
  id: string;
  label: string;
  defaultVisible: boolean;
  width?: number;
  minWidth?: number;
}

export const MATRIX_COLUMNS: ColumnConfig[] = [
  { id: 'select', label: '', defaultVisible: true, width: 40, minWidth: 40 },
  { id: 'name', label: 'Name', defaultVisible: true, width: 200, minWidth: 120 },
  { id: 'path', label: 'Path', defaultVisible: false, width: 250, minWidth: 100 },
  { id: 'type', label: 'Type', defaultVisible: true, width: 100, minWidth: 80 },
  { id: 'imports', label: 'Imports', defaultVisible: true, width: 80, minWidth: 60 },
  { id: 'importedBy', label: 'Imported By', defaultVisible: true, width: 100, minWidth: 60 },
  { id: 'hooks', label: 'Hooks', defaultVisible: false, width: 80, minWidth: 60 },
  { id: 'rpcs', label: 'RPCs', defaultVisible: true, width: 80, minWidth: 60 },
  { id: 'tables', label: 'Tables', defaultVisible: true, width: 80, minWidth: 60 },
  { id: 'edgeFunctions', label: 'Edge Fns', defaultVisible: false, width: 80, minWidth: 60 },
  { id: 'contexts', label: 'Contexts', defaultVisible: false, width: 80, minWidth: 60 },
  { id: 'components', label: 'Components', defaultVisible: false, width: 80, minWidth: 60 },
  { id: 'status', label: 'Status', defaultVisible: true, width: 100, minWidth: 80 },
  { id: 'actions', label: '', defaultVisible: true, width: 40, minWidth: 40 },
];

const STORAGE_KEY = 'matrix-column-visibility';
const storage = new LocalStorage<string[]>(STORAGE_KEY, MATRIX_COLUMNS.filter(c => c.defaultVisible).map(c => c.id));

export function useColumnPreferences() {
  const [visibleColumns, setVisibleColumns] = useState<Set<string>>(() => new Set(storage.get()));

  useEffect(() => {
    storage.set(Array.from(visibleColumns));
  }, [visibleColumns]);

  const toggleColumn = useCallback((columnId: string) => {
    // Don't allow hiding select, name, or actions
    if (['select', 'name', 'actions'].includes(columnId)) return;
    
    setVisibleColumns(prev => {
      const next = new Set(prev);
      if (next.has(columnId)) {
        next.delete(columnId);
      } else {
        next.add(columnId);
      }
      return next;
    });
  }, []);

  const isVisible = useCallback((columnId: string) => {
    return visibleColumns.has(columnId);
  }, [visibleColumns]);

  const resetToDefault = useCallback(() => {
    const defaultVisible = new Set(MATRIX_COLUMNS.filter(c => c.defaultVisible).map(c => c.id));
    setVisibleColumns(defaultVisible);
  }, []);

  const getVisibleColumnConfigs = useCallback(() => {
    return MATRIX_COLUMNS.filter(col => visibleColumns.has(col.id));
  }, [visibleColumns]);

  return {
    visibleColumns,
    toggleColumn,
    isVisible,
    resetToDefault,
    getVisibleColumnConfigs,
    allColumns: MATRIX_COLUMNS,
  };
}
