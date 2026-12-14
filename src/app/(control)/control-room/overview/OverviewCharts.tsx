'use client';

import * as React from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Label, Pie, PieChart, XAxis, YAxis } from 'recharts';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart';
import { Icon } from '@/components/ui/Icon';

export type Breakdown = { key: string; value: number }[];
export type DashboardAnalytics = {
  activity: { date: string; members: number; properties: number; enquiries: number }[];
  accountTypes: Breakdown;
  credentialStatuses: Breakdown;
  propertyStatuses: Breakdown;
  enquiryStatuses: Breakdown;
};

const formatDay = (value: string) =>
  new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

const total = (data: Breakdown) => data.reduce((sum, item) => sum + item.value, 0);

/* ── Platform activity (interactive area chart) ─────────────────────────── */

const activityConfig = {
  members: { label: 'New members', color: 'var(--chart-1)' },
  properties: { label: 'New listings', color: 'var(--chart-2)' },
  enquiries: { label: 'Enquiries', color: 'var(--chart-3)' },
} satisfies ChartConfig;

const RANGES = { '90d': ['Last 3 months', 90], '30d': ['Last 30 days', 30], '7d': ['Last 7 days', 7] } as const;
type Range = keyof typeof RANGES;

export function ActivityAreaChart({ activity }: { activity: DashboardAnalytics['activity'] }) {
  const [range, setRange] = React.useState<Range>('90d');
  const data = activity.slice(-RANGES[range][1]);
  const totals = data.reduce(
    (acc, day) => ({
      members: acc.members + day.members,
      properties: acc.properties + day.properties,
      enquiries: acc.enquiries + day.enquiries,
    }),
    { members: 0, properties: 0, enquiries: 0 },
  );

  return (
    <Card className="h-full rounded-xl pt-0">
      <CardHeader className="flex-col items-stretch gap-4 border-b border-line py-5 sm:flex-row sm:items-center">
        <div className="grid flex-1 gap-1">
          <p className="eyebrow">Platform activity</p>
          <CardTitle>Sign-ups, listings &amp; enquiries</CardTitle>
          <CardDescription>New records created per day — {RANGES[range][0].toLowerCase()}</CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-5">
          {(Object.keys(activityConfig) as (keyof typeof activityConfig)[]).map((key) => (
            <div key={key} className="text-right">
              <p className="text-xs text-muted">{activityConfig[key].label}</p>
              <p className="font-display text-xl font-semibold tabular-nums">{totals[key].toLocaleString()}</p>
            </div>
          ))}
          <select
            className="input h-9 w-[160px] py-1"
            aria-label="Select time range"
            value={range}
            onChange={(event) => setRange(event.target.value as Range)}
          >
            {(Object.keys(RANGES) as Range[]).map((key) => (
              <option key={key} value={key}>
                {RANGES[key][0]}
              </option>
            ))}
          </select>
        </div>
      </CardHeader>
      <CardContent className="px-2 pt-4 sm:px-6 sm:pt-6">
        <ChartContainer config={activityConfig} className="aspect-auto h-[260px] w-full">
          <AreaChart data={data}>
            <defs>
              {(Object.keys(activityConfig) as string[]).map((key) => (
                <linearGradient key={key} id={`fill-${key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={`var(--color-${key})`} stopOpacity={0.6} />
                  <stop offset="95%" stopColor={`var(--color-${key})`} stopOpacity={0.05} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="date"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              minTickGap={32}
              tickFormatter={formatDay}
            />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={32} />
            <ChartTooltip
              cursor={false}
              content={<ChartTooltipContent labelFormatter={(value) => formatDay(String(value))} indicator="dot" />}
            />
            <Area dataKey="enquiries" type="monotone" fill="url(#fill-enquiries)" stroke="var(--color-enquiries)" />
            <Area dataKey="properties" type="monotone" fill="url(#fill-properties)" stroke="var(--color-properties)" />
            <Area dataKey="members" type="monotone" fill="url(#fill-members)" stroke="var(--color-members)" />
            <ChartLegend content={<ChartLegendContent />} />
          </AreaChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}

/* ── Donut with centre text ─────────────────────────────────────────────── */

function DonutChart({
  data,
  config,
  centerValue,
  centerLabel,
}: {
  data: Breakdown;
  config: ChartConfig;
  centerValue: string;
  centerLabel: string;
}) {
  const empty = total(data) === 0;
  const slices = empty
    ? [{ key: 'empty', value: 1, fill: 'var(--line)' }]
    : data.filter((item) => item.value > 0).map((item) => ({ ...item, fill: `var(--color-${item.key})` }));

  return (
    <ChartContainer config={config} className="mx-auto aspect-square max-h-[230px]">
      <PieChart>
        {!empty && <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel nameKey="key" />} />}
        <Pie data={slices} dataKey="value" nameKey="key" innerRadius={62} strokeWidth={4} isAnimationActive={!empty}>
          {slices.map((slice) => (
            <Cell key={slice.key} fill={slice.fill} />
          ))}
          <Label
            content={({ viewBox }) => {
              if (viewBox && 'cx' in viewBox && 'cy' in viewBox) {
                return (
                  <text x={viewBox.cx} y={viewBox.cy} textAnchor="middle" dominantBaseline="middle">
                    <tspan x={viewBox.cx} y={viewBox.cy} className="fill-ink font-display text-3xl font-semibold">
                      {centerValue}
                    </tspan>
                    <tspan x={viewBox.cx} y={(viewBox.cy || 0) + 24} className="fill-muted text-xs">
                      {centerLabel}
                    </tspan>
                  </text>
                );
              }
              return null;
            }}
          />
        </Pie>
      </PieChart>
    </ChartContainer>
  );
}

function BreakdownList({ data, config }: { data: Breakdown; config: ChartConfig }) {
  return (
    <ul className="w-full space-y-2 text-sm">
      {data.map((item) => (
        <li key={item.key} className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-muted">
            <span className="h-2 w-2 shrink-0 rounded-[2px]" style={{ background: config[item.key]?.color }} />
            {config[item.key]?.label ?? item.key}
          </span>
          <span className="font-medium tabular-nums">{item.value.toLocaleString()}</span>
        </li>
      ))}
    </ul>
  );
}

const credentialConfig = {
  value: { label: 'Members' },
  verified: { label: 'Verified', color: 'var(--chart-2)' },
  pending: { label: 'Pending review', color: '#f2b544' },
  rejected: { label: 'Rejected', color: 'var(--danger)' },
} satisfies ChartConfig;

export function VerificationDonutChart({ data, onReview }: { data: Breakdown; onReview: () => void }) {
  const count = total(data);
  const verified = data.find((item) => item.key === 'verified')?.value ?? 0;
  const pending = data.find((item) => item.key === 'pending')?.value ?? 0;
  const rate = count ? Math.round((verified / count) * 100) : 0;

  return (
    <Card className="flex flex-col rounded-xl">
      <CardHeader className="flex-col items-start gap-1">
        <p className="eyebrow">Verification queue</p>
        <CardTitle>Member credentials</CardTitle>
        <CardDescription>Registered professionals and buyers by status</CardDescription>
      </CardHeader>
      <CardContent className="flex-1 pb-0">
        <DonutChart data={data} config={credentialConfig} centerValue={`${rate}%`} centerLabel="Verified" />
        <div className="mt-4">
          <BreakdownList data={data} config={credentialConfig} />
        </div>
      </CardContent>
      <CardFooter className="mt-5 justify-between gap-3 border-t border-line pt-4">
        <span className="badge badge-warn">{pending} awaiting review</span>
        <button className="btn btn-dark btn-sm" onClick={onReview}>
          Review <Icon name="arrow-right" />
        </button>
      </CardFooter>
    </Card>
  );
}

const accountTypeConfig = {
  value: { label: 'Members' },
  broker: { label: 'Brokers', color: 'var(--chart-1)' },
  agency: { label: 'Agencies', color: 'var(--chart-3)' },
  agency_manager: { label: 'Agency Managers', color: 'var(--chart-5)' },
  agency_viewer: { label: 'Agency Viewers', color: '#f2b544' },
  developer: { label: 'Developers', color: 'var(--chart-4)' },
  buyer: { label: 'Buyers', color: 'var(--chart-2)' },
} satisfies ChartConfig;

export function AccountTypeDonutChart({ data }: { data: Breakdown }) {
  const count = total(data);
  const professionals = data.filter((item) => item.key !== 'buyer').reduce((sum, item) => sum + item.value, 0);

  return (
    <Card className="flex flex-col rounded-xl">
      <CardHeader className="flex-col items-start gap-1">
        <p className="eyebrow">Membership mix</p>
        <CardTitle>Members by account type</CardTitle>
        <CardDescription>Excludes Control Room staff accounts</CardDescription>
      </CardHeader>
      <CardContent className="flex-1 pb-0">
        <DonutChart data={data} config={accountTypeConfig} centerValue={count.toLocaleString()} centerLabel="Members" />
        <div className="mt-4">
          <BreakdownList data={data} config={accountTypeConfig} />
        </div>
      </CardContent>
      <CardFooter className="mt-5 border-t border-line pt-4 text-sm text-muted">
        {count ? Math.round((professionals / count) * 100) : 0}% are professionals (broker, agency, agency team, developer)
      </CardFooter>
    </Card>
  );
}

/* ── Horizontal bar breakdowns ──────────────────────────────────────────── */

/** `fill` lets the chart grow into the tile height (bento rows can be taller than the bars need). */
function HorizontalBarChart({ data, config, fill = false }: { data: Breakdown; config: ChartConfig; fill?: boolean }) {
  const rows = data.map((item) => ({ ...item, label: String(config[item.key]?.label ?? item.key) }));
  const minHeight = Math.max(160, rows.length * 38);
  return (
    <ChartContainer
      config={config}
      className={fill ? 'aspect-auto min-h-0 w-full flex-1' : 'aspect-auto w-full'}
      style={fill ? { minHeight } : { height: minHeight }}
    >
      <BarChart data={rows} layout="vertical" margin={{ left: 0, right: 24 }}>
        <CartesianGrid horizontal={false} />
        <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} />
        <YAxis dataKey="label" type="category" tickLine={false} axisLine={false} width={96} />
        <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel nameKey="key" />} />
        <Bar dataKey="value" radius={4} barSize={20}>
          {rows.map((row) => (
            <Cell key={row.key} fill={`var(--color-${row.key})`} />
          ))}
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}

const propertyStatusConfig = {
  value: { label: 'Listings' },
  published: { label: 'Published', color: 'var(--chart-2)' },
  pending: { label: 'Pending', color: '#f2b544' },
  draft: { label: 'Draft', color: 'var(--chart-5)' },
  unpublished: { label: 'Unpublished', color: 'var(--chart-4)' },
  sold: { label: 'Sold', color: 'var(--chart-1)' },
  rented: { label: 'Rented', color: 'var(--chart-3)' },
  archived: { label: 'Archived', color: 'var(--line)' },
} satisfies ChartConfig;

export function PropertyStatusChart({ data, onManage }: { data: Breakdown; onManage: () => void }) {
  const count = total(data);
  const value = (key: string) => data.find((item) => item.key === key)?.value ?? 0;
  const publishedRate = count ? Math.round((value('published') / count) * 100) : 0;
  const attention = value('draft') + value('pending');
  return (
    <Card className="flex flex-col rounded-xl">
      <CardHeader>
        <div className="grid gap-1">
          <p className="eyebrow">Property operations</p>
          <CardTitle>Listings by status</CardTitle>
          <CardDescription>{count.toLocaleString()} listings in total</CardDescription>
        </div>
        <button className="btn btn-outline btn-sm" onClick={onManage}>
          Manage <Icon name="arrow-right" />
        </button>
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col">
        <HorizontalBarChart data={data} config={propertyStatusConfig} fill />
      </CardContent>
      <CardFooter className="mt-2 grid grid-cols-2 gap-3 border-t border-line pt-4">
        <div>
          <p className="text-xs text-muted">Live on the portal</p>
          <p className="mt-1 font-display text-xl font-semibold tabular-nums">{publishedRate}%</p>
        </div>
        <div>
          <p className="text-xs text-muted">Draft or pending</p>
          <p className="mt-1 font-display text-xl font-semibold tabular-nums">
            {attention.toLocaleString()}
            <span className="ml-1 text-xs font-normal text-muted">need attention</span>
          </p>
        </div>
      </CardFooter>
    </Card>
  );
}

const enquiryStatusConfig = {
  value: { label: 'Enquiries' },
  new: { label: 'New', color: 'var(--chart-3)' },
  in_progress: { label: 'In progress', color: '#f2b544' },
  replied: { label: 'Replied', color: 'var(--chart-2)' },
  closed: { label: 'Closed', color: 'var(--chart-5)' },
} satisfies ChartConfig;

export function EnquiryPipelineChart({ data }: { data: Breakdown }) {
  const count = total(data);
  const open = data.filter((item) => item.key === 'new' || item.key === 'in_progress').reduce((s, i) => s + i.value, 0);
  return (
    <Card className="flex flex-col rounded-xl">
      <CardHeader>
        <div className="grid gap-1">
          <p className="eyebrow">Lead handling</p>
          <CardTitle>Enquiry pipeline</CardTitle>
          <CardDescription>
            {open.toLocaleString()} open of {count.toLocaleString()} enquiries
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col">
        <HorizontalBarChart data={data} config={enquiryStatusConfig} fill />
      </CardContent>
    </Card>
  );
}
