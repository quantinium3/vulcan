import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import { formatClock, type RangeId } from "@/lib/metrics";

export type MetricSeries = {
  key: string;
  label: string;
  color: string;
  dashed?: boolean;
};

type Props = {
  title: string;
  value: string;
  detail?: string;
  series: MetricSeries[];
  data: Record<string, number>[];
  range: RangeId;
  format: (value: number) => string;
  axisFormat?: (value: number) => string;
  domainMax?: number;
  pending?: boolean;
  empty?: string;
};

function config(series: MetricSeries[]): ChartConfig {
  return Object.fromEntries(
    series.map((item) => [item.key, { label: item.label, color: item.color }]),
  );
}

export function MetricChart({
  title,
  value,
  detail,
  series,
  data,
  range,
  format,
  axisFormat,
  domainMax,
  pending = false,
  empty = "No samples yet",
}: Props) {
  const heading = (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
        {title}
      </span>
      {detail && <span className="text-muted-foreground truncate text-xs">{detail}</span>}
    </div>
  );

  if (pending) {
    return (
      <div className="flex flex-col gap-2">
        {heading}
        <Skeleton className="h-7 w-24" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {heading}
      <span className="text-2xl leading-7 tabular-nums">{value}</span>

      {data.length === 0 ? (
        <div className="text-muted-foreground flex h-40 items-center justify-center text-xs">
          {empty}
        </div>
      ) : (
        <ChartContainer config={config(series)} className="h-40 w-full">
          <AreaChart data={data} margin={{ left: 0, right: 12, top: 14, bottom: 0 }}>
            <defs>
              {series.map((item) => (
                <linearGradient
                  key={item.key}
                  id={`fill-${item.key}`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="0%" stopColor={`var(--color-${item.key})`} stopOpacity={0.24} />
                  <stop offset="100%" stopColor={`var(--color-${item.key})`} stopOpacity={0.02} />
                </linearGradient>
              ))}
            </defs>

            <CartesianGrid vertical={false} stroke="var(--border)" />

            <XAxis
              dataKey="ts"
              type="number"
              scale="time"
              domain={["dataMin", "dataMax"]}
              tickFormatter={(ts: number) => formatClock(ts, range)}
              tickLine={false}
              axisLine={false}
              minTickGap={40}
              tickMargin={8}
              className="text-xs"
            />

            <YAxis
              width={44}
              domain={[0, domainMax ?? "auto"]}
              tickFormatter={axisFormat ?? format}
              tickLine={false}
              axisLine={false}
              tickCount={4}
              tickMargin={4}
              className="text-xs"
            />

            <ChartTooltip
              content={
                <ChartTooltipContent
                  labelFormatter={(_, payload) => {
                    const ts = payload?.[0]?.payload?.ts as number | undefined;
                    return ts == null ? "" : formatClock(ts, range);
                  }}
                  formatter={(item, name) => {
                    const label = series.find((entry) => entry.key === name)?.label ?? name;
                    return (
                      <span className="flex w-full justify-between gap-4">
                        <span className="text-muted-foreground">{label}</span>
                        <span className="tabular-nums">{format(Number(item))}</span>
                      </span>
                    );
                  }}
                />
              }
            />

            {series.map((item) => (
              <Area
                key={item.key}
                dataKey={item.key}
                type="monotone"
                stroke={`var(--color-${item.key})`}
                strokeWidth={2}
                strokeDasharray={item.dashed ? "5 4" : undefined}
                fill={`url(#fill-${item.key})`}
                dot={false}
                activeDot={{ r: 4 }}
                isAnimationActive={false}
              />
            ))}

            {series.length > 1 && <ChartLegend content={<ChartLegendContent />} />}
          </AreaChart>
        </ChartContainer>
      )}
    </div>
  );
}
