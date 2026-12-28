import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { buildTopCounts, type CountDatum } from './topCounts';

const countFormatter = new Intl.NumberFormat('es-VE');
const percentFormatter = new Intl.NumberFormat('es-VE', {
  style: 'percent',
  maximumFractionDigits: 1,
});

interface TopCountsCardProps {
  title: string;
  data: readonly CountDatum[];
  otherLabel: string;
  singular: string;
  plural: string;
  tone: 'primary' | 'secondary';
  limit?: number;
}

export function TopCountsCard({
  title,
  data,
  otherLabel,
  singular,
  plural,
  tone,
  limit = 5,
}: TopCountsCardProps) {
  if (data.length === 0) {
    return (
      <Card>
        <CardHeader className="mb-0 pb-0 text-center">
          <CardTitle className="text-sm font-semibold">{title}</CardTitle>
        </CardHeader>
        <CardContent className="pt-4">
          <p className="py-8 text-center text-muted-foreground">Sin datos</p>
        </CardContent>
      </Card>
    );
  }

  const summary = buildTopCounts(data, limit, otherLabel);
  const categoryLabel = summary.categoryCount === 1 ? singular : plural;
  const shownShare = summary.total > 0 ? summary.shownTotal / summary.total : 0;
  const requestCount = `${countFormatter.format(summary.total)} ${
    summary.total === 1 ? 'solicitud' : 'solicitudes'
  }`;
  const description =
    summary.otherCategoryCount > 0
      ? `${summary.shownCategoryCount} de ${summary.categoryCount} ${categoryLabel}: ${percentFormatter.format(
          shownShare,
        )} de ${requestCount}.`
      : `${summary.categoryCount} ${categoryLabel} · ${requestCount}.`;
  const fillClass = tone === 'primary' ? 'bg-primary' : 'bg-secondary';

  return (
    <Card>
      <CardHeader className="mb-0 pb-0 text-center">
        <CardTitle className="text-sm font-semibold">{title}</CardTitle>
        <CardDescription className="mt-1 text-xs">{description}</CardDescription>
      </CardHeader>
      <CardContent className="pt-4">
        <ol className="space-y-2.5">
          {summary.rows.map((row, index) => {
            const label = row.isOther
              ? `${row.name} (${countFormatter.format(summary.otherCategoryCount)})`
              : row.name;

            return (
              <li
                key={row.isOther ? 'other' : `${row.name}-${index}`}
                className={cn(row.isOther && 'border-t border-border pt-3')}
              >
                <div className="flex items-baseline justify-between gap-3">
                  <span
                    className={cn(
                      'min-w-0 text-sm',
                      row.isOther ? 'text-muted-foreground' : 'truncate text-foreground',
                    )}
                    title={label}
                  >
                    {label}
                  </span>
                  <span className="shrink-0 text-sm tabular-nums text-foreground">
                    <span className="font-semibold">{countFormatter.format(row.count)}</span>
                    <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                      {percentFormatter.format(row.share)}
                    </span>
                  </span>
                </div>
                <div
                  className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted"
                  aria-hidden="true"
                >
                  <div
                    className={cn(
                      'h-full rounded-full',
                      row.isOther ? 'bg-muted-foreground/40' : fillClass,
                    )}
                    style={{ width: `${row.count > 0 ? Math.max(row.share * 100, 1.5) : 0}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ol>
      </CardContent>
    </Card>
  );
}
