/**
 * FDM Toolkit - SystemMatrix Page
 * 
 * INTEGRATION NOTES:
 * 1. Update imports to match your project structure
 * 2. Ensure registry JSON files are available at /docs/registries/
 * 3. Configure the edge function endpoint if using live data
 */

import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Loader2, Download, ExternalLink, FileSpreadsheet } from 'lucide-react';
import * as XLSX from 'xlsx';
import { toast } from 'sonner';

import { MatrixSidebar } from './components/MatrixSidebar';
import { RelationshipPairsTable } from './components/RelationshipPairsTable';
import { SystemInventoryTable } from './components/SystemInventoryTable';
import { RouteTracer } from './components/RouteTracer';
import { SSOTAnalysis } from './components/SSOTAnalysis';
import { OrphanReport } from './components/OrphanReport';
import { RefreshRegistryButton } from './components/RefreshRegistryButton';
import { DataSourcesIndicator } from './components/DataSourcesIndicator';
import { useMatrixData } from './hooks/useMatrixData';
import { useLiveRegistryData } from './hooks/useLiveRegistryData';
import { buildRelationshipPairs } from './utils/buildRelationshipPairs';
import type { MatrixItem, MatrixFilters, MatrixSummary, ItemType, RelationshipPair } from './types/matrix.types';

const INITIAL_FILTERS: MatrixFilters = {
  search: '',
  types: ['route', 'page', 'hook', 'edge_function', 'rpc', 'table', 'external_api'] as ItemType[],
  statuses: [],
  showOrphaned: false,
  showSSOTIssues: false,
  showHotFiles: false
};

export default function SystemMatrix() {
  const { loadMatrixData, isLoading, error } = useMatrixData();
  const { liveData, isRefreshing, lastRefreshed, refreshFromDatabase } = useLiveRegistryData();
  const [data, setData] = useState<MatrixSummary | null>(null);
  const [filters, setFilters] = useState<MatrixFilters>(INITIAL_FILTERS);
  const [activeView, setActiveView] = useState('inventory');
  const [selectedItem, setSelectedItem] = useState<MatrixItem | null>(null);
  const [relationshipPairs, setRelationshipPairs] = useState<RelationshipPair[]>([]);

  // Auto-refresh live registry on mount
  useEffect(() => {
    refreshFromDatabase();
  }, []);

  // Load FDM/API/Routes data and build relationship pairs when liveData changes
  useEffect(() => {
    const loadRegistryData = async () => {
      try {
        const [fdmResponse, apiResponse, routesResponse] = await Promise.all([
          fetch('/docs/registries/FILE_DEPENDENCY_MATRIX.json'),
          fetch('/docs/registries/EXTERNAL_API_TREE.json'),
          fetch('/docs/registries/ROUTES.json'),
        ]);

        let fdmData = null;
        let apiData = null;
        let routesData = null;

        if (fdmResponse.ok) {
          fdmData = await fdmResponse.json();
        }
        if (apiResponse.ok) {
          apiData = await apiResponse.json();
        }
        if (routesResponse.ok) {
          routesData = await routesResponse.json();
        }

        // Build relationship pairs with all data sources
        const pairs = buildRelationshipPairs(fdmData, apiData, liveData, routesData);
        setRelationshipPairs(pairs);
      } catch (err) {
        console.warn('Failed to load registry data:', err);
        // Still try to build pairs with live data only
        if (liveData) {
          const pairs = buildRelationshipPairs(null, null, liveData, null);
          setRelationshipPairs(pairs);
        }
      }
    };

    loadRegistryData();
  }, [liveData]);

  // Load data with optional live data
  const reloadData = useCallback((useLiveData = false) => {
    try {
      const matrixData = loadMatrixData(useLiveData ? liveData : null);
      setData(matrixData);
    } catch (err) {
      console.error('Failed to load matrix data:', err);
      toast.error('Failed to load matrix data');
    }
  }, [loadMatrixData, liveData]);

  // Initial load
  useEffect(() => {
    reloadData(false);
  }, []);

  // Reload when live data changes
  useEffect(() => {
    if (liveData) {
      reloadData(true);
      toast.success(`Loaded ${liveData.counts.rpc_functions} RPCs, ${liveData.counts.tables} tables, ${liveData.counts.views} views, ${liveData.counts.cron_jobs} crons, ${liveData.counts.triggers} triggers`);
    }
  }, [liveData]);

  const handleRefreshFromDB = async () => {
    await refreshFromDatabase();
  };

  const handleExport = () => {
    if (!data) return;
    
    const exportData = {
      exported_at: new Date().toISOString(),
      summary: data.counts,
      ssot_issues: data.ssotIssues,
      orphaned_items: data.items.filter(i => i.status === 'orphan').map(i => i.path),
      hot_files: data.items.filter(i => i.status === 'hot').map(i => i.path)
    };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `system-matrix-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Matrix exported');
  };

  const handleExportPairs = () => {
    if (relationshipPairs.length === 0) {
      toast.error('No relationship data to export');
      return;
    }

    const data = relationshipPairs.map((pair) => ({
      'Element Type': pair.elementType,
      'Element Name': pair.elementName,
      'Element Path': pair.elementPath,
      'Relationship': pair.relationshipType,
      'Target Type': pair.targetType,
      'Target Name': pair.targetName,
      'Target Path': pair.targetPath,
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    worksheet['!cols'] = [
      { wch: 15 },
      { wch: 30 },
      { wch: 60 },
      { wch: 15 },
      { wch: 15 },
      { wch: 30 },
      { wch: 60 },
    ];

    // Count by type for summary
    const typeCounts: Record<string, number> = {};
    relationshipPairs.forEach((pair) => {
      typeCounts[pair.elementType] = (typeCounts[pair.elementType] || 0) + 1;
    });

    const summaryData = [
      ['Relationship Pairs Export'],
      ['Generated:', new Date().toISOString()],
      [''],
      ['Element Type', 'Count'],
      ...Object.entries(typeCounts).map(([type, count]) => [type, count]),
      [''],
      ['Total Pairs', relationshipPairs.length],
    ];
    const summarySheet = XLSX.utils.aoa_to_sheet(summaryData);
    summarySheet['!cols'] = [{ wch: 25 }, { wch: 30 }];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, summarySheet, 'Summary');
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Relationships');

    const timestamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(workbook, `relationship-pairs_${timestamp}.xlsx`);
    toast.success(`Exported ${relationshipPairs.length} relationship pairs`);
  };

  if (isLoading || !data) {
    return (
      <div className="flex items-center justify-center h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <p className="text-destructive mb-4">{error}</p>
          <Button onClick={() => reloadData(false)}>Retry</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100vh-4rem)]">
      {/* Sidebar */}
      <MatrixSidebar
        counts={data.counts}
        filters={filters}
        onFiltersChange={setFilters}
        activeView={activeView}
        onViewChange={setActiveView}
      />

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h1 className="text-xl font-semibold">System Traceability Matrix</h1>
              <DataSourcesIndicator 
                filesystemDate={data.lastUpdated}
                liveDataDate={lastRefreshed}
                liveDataCounts={liveData ? {
                  rpcs: liveData.counts.rpc_functions,
                  tables: liveData.counts.tables,
                  views: liveData.counts.views,
                  crons: liveData.counts.cron_jobs,
                  triggers: liveData.counts.triggers
                } : undefined}
              />
            </div>
            <div className="flex items-center gap-3">
              {data.counts.orphaned > 0 && (
                <Badge variant="destructive">
                  {data.counts.orphaned} Orphaned
                </Badge>
              )}
              {data.counts.ssotIssues > 0 && (
                <Badge className="bg-yellow-500/10 text-yellow-600 border-yellow-500/20">
                  {data.counts.ssotIssues} SSOT Issues
                </Badge>
              )}
              <Badge variant="secondary">
                {relationshipPairs.length} pairs
              </Badge>
              <RefreshRegistryButton 
                onRefresh={handleRefreshFromDB}
                isRefreshing={isRefreshing}
                lastRefreshed={lastRefreshed}
              />
              <Button variant="outline" size="sm" onClick={handleExportPairs}>
                <FileSpreadsheet className="h-4 w-4 mr-2" />
                Export XLSX
              </Button>
              <Button variant="outline" size="sm" onClick={handleExport}>
                <Download className="h-4 w-4 mr-2" />
                Export JSON
              </Button>
              <Button variant="outline" size="sm" asChild>
                <a
                  href="https://github.com/YOUR_ORG/YOUR_REPO/blob/main/docs/Protocol/FILE_DEPENDENCY_MATRIX.md"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLink className="h-4 w-4 mr-2" />
                  View FDM
                </a>
              </Button>
            </div>
          </div>
        </div>

        {/* Dynamic Content */}
        <div className="flex-1 overflow-hidden">
          {activeView === 'inventory' && (
            <SystemInventoryTable items={data.items} />
          )}
          {activeView === 'matrix' && (
            <RelationshipPairsTable pairs={relationshipPairs} />
          )}
          {activeView === 'route-trace' && (
            <RouteTracer traces={data.routeTraces} />
          )}
          {activeView === 'ssot' && (
            <SSOTAnalysis issues={data.ssotIssues} />
          )}
          {activeView === 'orphans' && (
            <OrphanReport items={data.items} />
          )}
        </div>
      </div>
    </div>
  );
}
