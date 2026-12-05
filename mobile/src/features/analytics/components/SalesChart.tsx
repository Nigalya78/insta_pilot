import React from "react";
import { View, Text, StyleSheet } from "react-native";
import Svg, { Rect, Line, Text as SvgText } from "react-native-svg";
import { Colors, Spacing, Typography } from "../../../theme";
import { useThemeColors } from "../../../theme/use-theme";
import { SalesSeriesPoint } from "../services/analytics-api";

interface SalesChartProps {
  data: SalesSeriesPoint[];
  metric: "revenue" | "orders";
}

export function SalesChart({ data, metric }: SalesChartProps) {
  const theme = useThemeColors();

  if (!data || data.length === 0) {
    return (
      <View style={styles.emptyBox}>
        <Text style={[styles.emptyText, { color: theme.textMuted }]}>
          No {metric === "revenue" ? "revenue" : "order"} data recorded in this period.
        </Text>
      </View>
    );
  }

  const sliced = data.slice(-10);
  const values = sliced.map((d) => (metric === "revenue" ? d.revenue : d.orders));
  const maxVal = Math.max(...values, 1);

  const chartWidth = 310;
  const chartHeight = 140;
  const paddingBottom = 22;
  const usableHeight = chartHeight - paddingBottom - 10;
  const barSlot = chartWidth / sliced.length;
  const barWidth = Math.min(22, Math.max(8, barSlot * 0.58));

  return (
    <View style={styles.container}>
      <Svg width="100%" height={chartHeight} viewBox={`0 0 ${chartWidth} ${chartHeight}`}>
        <Line
          x1={0}
          y1={chartHeight - paddingBottom}
          x2={chartWidth}
          y2={chartHeight - paddingBottom}
          stroke={theme.border}
          strokeWidth={1}
        />
        {sliced.map((point, idx) => {
          const val = metric === "revenue" ? point.revenue : point.orders;
          const height = Math.max(3, (val / maxVal) * usableHeight);
          const x = idx * barSlot + (barSlot - barWidth) / 2;
          const y = chartHeight - paddingBottom - height;
          const label = point.date.slice(5); // MM-DD

          return (
            <React.Fragment key={point.date}>
              <Rect
                x={x}
                y={y}
                width={barWidth}
                height={height}
                rx={4}
                fill={metric === "revenue" ? Colors.primary[600] : Colors.emerald[500]}
              />
              {(idx === 0 || idx === sliced.length - 1 || sliced.length <= 6) && (
                <SvgText
                  x={x + barWidth / 2}
                  y={chartHeight - 5}
                  fontSize="9"
                  fill={theme.textMuted}
                  textAnchor="middle"
                >
                  {label}
                </SvgText>
              )}
            </React.Fragment>
          );
        })}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    paddingTop: Spacing.xs,
  },
  emptyBox: {
    paddingVertical: Spacing.xl,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: {
    ...Typography.caption,
  },
});
