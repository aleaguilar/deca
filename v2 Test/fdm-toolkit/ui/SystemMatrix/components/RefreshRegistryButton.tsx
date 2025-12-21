import { Button } from '@/components/ui/button';
import { RefreshCw, Database, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface RefreshRegistryButtonProps {
  onRefresh: () => Promise<void>;
  isRefreshing: boolean;
  lastRefreshed: Date | null;
  className?: string;
}

export function RefreshRegistryButton({
  onRefresh,
  isRefreshing,
  lastRefreshed,
  className
}: RefreshRegistryButtonProps) {
  const formatLastRefreshed = () => {
    if (!lastRefreshed) return 'Never';
    const now = new Date();
    const diffMs = now.getTime() - lastRefreshed.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    return lastRefreshed.toLocaleDateString();
  };

  return (
    <div className={cn("flex items-center gap-2", className)}>
      <Button variant="outline" size="sm" onClick={onRefresh} disabled={isRefreshing} className="gap-2">
        {isRefreshing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Database className="h-4 w-4" />}
        {isRefreshing ? 'Loading...' : 'Refresh DB'}
      </Button>
      {lastRefreshed && <span className="text-xs text-muted-foreground">DB: {formatLastRefreshed()}</span>}
    </div>
  );
}
