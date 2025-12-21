import { Badge } from '@/components/ui/badge';
import { FileJson, Database, CheckCircle, XCircle } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

interface DataSourcesIndicatorProps {
  filesystemDate: string;
  liveDataDate: Date | null;
  liveDataCounts?: { rpcs: number; tables: number; views: number; crons: number; triggers: number };
}

export function DataSourcesIndicator({ filesystemDate, liveDataDate, liveDataCounts }: DataSourcesIndicatorProps) {
  const hasLiveData = liveDataDate !== null;
  return (
    <div className="flex items-center gap-3 text-xs">
      <Tooltip>
        <TooltipTrigger asChild>
          <div className="flex items-center gap-1.5">
            <FileJson className="h-3.5 w-3.5 text-muted-foreground" />
            <Badge variant="outline" className="text-xs font-mono">Files: {new Date(filesystemDate).toLocaleDateString()}</Badge>
            <CheckCircle className="h-3 w-3 text-green-500" />
          </div>
        </TooltipTrigger>
        <TooltipContent><p>Static JSON files from CI/CD</p></TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <div className="flex items-center gap-1.5">
            <Database className="h-3.5 w-3.5 text-muted-foreground" />
            <Badge variant={hasLiveData ? "outline" : "secondary"} className="text-xs font-mono">
              DB: {hasLiveData ? liveDataDate.toLocaleTimeString() : 'Not loaded'}
            </Badge>
            {hasLiveData ? <CheckCircle className="h-3 w-3 text-green-500" /> : <XCircle className="h-3 w-3 text-muted-foreground" />}
          </div>
        </TooltipTrigger>
        <TooltipContent>
          {hasLiveData ? (
            <><p>Live database data</p><ul className="text-muted-foreground mt-1">
              <li>RPCs: {liveDataCounts?.rpcs ?? 0}</li>
              <li>Tables: {liveDataCounts?.tables ?? 0}</li>
              <li>Views: {liveDataCounts?.views ?? 0}</li>
            </ul></>
          ) : <p>Click "Refresh DB" to load live database data</p>}
        </TooltipContent>
      </Tooltip>
    </div>
  );
}
