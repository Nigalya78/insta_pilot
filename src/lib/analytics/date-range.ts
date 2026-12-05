export type AnalyticsPeriod = "today" | "7d" | "30d" | "month" | "custom";

export function resolveAnalyticsDateRange(
  period: string,
  fromParam?: string | null,
  toParam?: string | null
): { startDate: Date; endDate: Date; period: AnalyticsPeriod } {
  const now = new Date();
  const endDate = toParam ? new Date(toParam) : now;
  const safeEnd = Number.isNaN(endDate.getTime()) ? now : endDate;

  let startDate: Date;
  let normalizedPeriod: AnalyticsPeriod = "30d";

  switch (period) {
    case "today": {
      normalizedPeriod = "today";
      startDate = new Date(safeEnd);
      startDate.setHours(0, 0, 0, 0);
      break;
    }
    case "7d": {
      normalizedPeriod = "7d";
      startDate = new Date(safeEnd.getTime() - 6 * 24 * 60 * 60 * 1000);
      startDate.setHours(0, 0, 0, 0);
      break;
    }
    case "month": {
      normalizedPeriod = "month";
      startDate = new Date(safeEnd.getFullYear(), safeEnd.getMonth(), 1, 0, 0, 0, 0);
      break;
    }
    case "custom": {
      normalizedPeriod = "custom";
      const parsedFrom = fromParam ? new Date(fromParam) : null;
      startDate =
        parsedFrom && !Number.isNaN(parsedFrom.getTime())
          ? parsedFrom
          : new Date(safeEnd.getTime() - 29 * 24 * 60 * 60 * 1000);
      break;
    }
    case "30d":
    default: {
      normalizedPeriod = "30d";
      startDate = new Date(safeEnd.getTime() - 29 * 24 * 60 * 60 * 1000);
      startDate.setHours(0, 0, 0, 0);
      break;
    }
  }

  return { startDate, endDate: safeEnd, period: normalizedPeriod };
}
