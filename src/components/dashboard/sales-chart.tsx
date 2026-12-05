"use client";

import React, { useState } from "react";

export interface DailySalesPoint {
  date: string;
  revenue: number;
  orders: number;
}

export function SalesPerformanceChart({
  data,
  currency = "INR",
}: {
  data: DailySalesPoint[];
  currency?: string;
}) {
  const [metric, setMetric] = useState<"revenue" | "orders">("revenue");

  const values = data.map((d) => (metric === "revenue" ? d.revenue : d.orders));
  const maxVal = Math.max(...values, 1);

  const width = 560;
  const height = 180;
  const padBottom = 26;
  const usableHeight = height - padBottom - 12;
  const slot = data.length > 0 ? width / data.length : width;
  const barWidth = Math.min(26, Math.max(8, slot * 0.56));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-[var(--ip-text)]">
            Sales Performance
          </h3>
          <p className="text-xs text-[var(--ip-text-secondary)]">
            Daily order activity over the last {data.length || 14} days
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-[var(--ip-border)] bg-[var(--ip-bg-secondary)] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setMetric("revenue")}
            className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
              metric === "revenue"
                ? "bg-[var(--ip-surface)] text-[#833AB4] shadow-2xs"
                : "text-[var(--ip-text-secondary)] hover:text-[var(--ip-text)]"
            }`}
          >
            Revenue ({currency})
          </button>
          <button
            type="button"
            onClick={() => setMetric("orders")}
            className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
              metric === "orders"
                ? "bg-[var(--ip-surface)] text-[#833AB4] shadow-2xs"
                : "text-[var(--ip-text-secondary)] hover:text-[var(--ip-text)]"
            }`}
          >
            Orders
          </button>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="h-44 flex items-center justify-center rounded-lg border border-dashed border-[var(--ip-border)] text-xs text-[var(--ip-text-muted)]">
          No orders recorded in this period yet.
        </div>
      ) : (
        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-44 min-w-[360px]"
            role="img"
            aria-label="Sales performance chart"
          >
            <line
              x1={0}
              y1={height - padBottom}
              x2={width}
              y2={height - padBottom}
              stroke="var(--ip-border)"
              strokeWidth={1}
            />
            {data.map((point, idx) => {
              const v = metric === "revenue" ? point.revenue : point.orders;
              const barH = Math.max(4, (v / maxVal) * usableHeight);
              const x = idx * slot + (slot - barWidth) / 2;
              const y = height - padBottom - barH;
              const showLabel =
                idx === 0 || idx === data.length - 1 || idx % 3 === 0;

              return (
                <g key={point.date}>
                  <rect
                    x={x}
                    y={y}
                    width={barWidth}
                    height={barH}
                    rx={4}
                    fill={metric === "revenue" ? "#833AB4" : "#C13584"}
                    opacity={v === 0 ? 0.2 : 0.9}
                  >
                    <title>
                      {point.date}: {metric === "revenue" ? `₹${point.revenue}` : `${point.orders} orders`}
                    </title>
                  </rect>
                  {showLabel && (
                    <text
                      x={x + barWidth / 2}
                      y={height - 7}
                      textAnchor="middle"
                      fontSize="10"
                      fill="var(--ip-text-muted)"
                    >
                      {point.date.slice(5)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </div>
  );
}
