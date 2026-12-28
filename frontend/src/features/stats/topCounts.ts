export interface CountDatum {
  name: string;
  count: number;
}

export interface RankedCountDatum extends CountDatum {
  share: number;
  isOther: boolean;
}

export interface TopCountsSummary {
  rows: RankedCountDatum[];
  total: number;
  categoryCount: number;
  shownCategoryCount: number;
  otherCategoryCount: number;
  shownTotal: number;
  otherTotal: number;
}

function withShare(item: CountDatum, total: number, isOther = false): RankedCountDatum {
  return {
    ...item,
    share: total > 0 ? item.count / total : 0,
    isOther,
  };
}

export function buildTopCounts(data: readonly CountDatum[], limit: number, otherLabel: string): TopCountsSummary {
  const sorted = [...data].sort((a, b) => b.count - a.count);
  const total = sorted.reduce((sum, item) => sum + item.count, 0);
  const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.floor(limit)) : sorted.length;

  if (sorted.length <= safeLimit) {
    return {
      rows: sorted.map((item) => withShare(item, total)),
      total,
      categoryCount: sorted.length,
      shownCategoryCount: sorted.length,
      otherCategoryCount: 0,
      shownTotal: total,
      otherTotal: 0,
    };
  }

  const top = sorted.slice(0, safeLimit);
  const rest = sorted.slice(safeLimit);
  const shownTotal = top.reduce((sum, item) => sum + item.count, 0);
  const otherTotal = rest.reduce((sum, item) => sum + item.count, 0);

  return {
    rows: [
      ...top.map((item) => withShare(item, total)),
      withShare({ name: otherLabel, count: otherTotal }, total, true),
    ],
    total,
    categoryCount: sorted.length,
    shownCategoryCount: top.length,
    otherCategoryCount: rest.length,
    shownTotal,
    otherTotal,
  };
}
