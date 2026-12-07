"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export interface WeightAverageDatum {
  key: string;
  label: string;
  average: number;
  color: string;
}

export interface StatusDistributionDatum {
  key: string;
  label: string;
  count: number;
  color: string;
}

interface AdminDashboardChartsProps {
  weightAverages: WeightAverageDatum[];
  weightSampleCount: number;
  statusDistribution: StatusDistributionDatum[];
}

export function AdminDashboardCharts({
  weightAverages,
  weightSampleCount,
  statusDistribution,
}: AdminDashboardChartsProps) {
  const nonZeroStatuses = statusDistribution.filter((s) => s.count > 0);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* 5대 항목별 평균 가중치 (%) 막대 차트 */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              5대 성향 영역별 평균 가중치 (%)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              가중치 설정 완료 재학생 {weightSampleCount}명의 평균 중요도
              비율(합계 100%)입니다.
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
            단위: %
          </span>
        </div>

        <div className="mt-4 h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={weightAverages}
              margin={{ top: 10, right: 16, left: -12, bottom: 5 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                dataKey="label"
                tick={{ fill: "#334155", fontSize: 12, fontWeight: 600 }}
              />
              <YAxis
                domain={[0, 50]}
                tickFormatter={(v) => `${v}%`}
                tick={{ fill: "#64748b", fontSize: 11 }}
              />
              <Tooltip
                formatter={(value: number) => [`${value}%`, "평균 가중치"]}
                contentStyle={{
                  borderRadius: "12px",
                  borderColor: "#e2e8f0",
                  fontSize: "12px",
                }}
              />
              <Bar dataKey="average" radius={[8, 8, 0, 0]} maxBarSize={52}>
                {weightAverages.map((entry) => (
                  <Cell key={entry.key} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-3 grid grid-cols-5 gap-2 border-t border-slate-100 pt-3 text-center">
          {weightAverages.map((item) => (
            <div key={item.key} className="rounded-xl bg-slate-50 p-2">
              <p className="text-[11px] font-medium text-slate-500">
                {item.label}
              </p>
              <p className="mt-0.5 text-sm font-bold text-slate-900">
                {item.average}%
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 매칭 진행 상태 분포 도넛 차트 */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            재학생 매칭 진행 상태 분포
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            활성 학생 계정의 현재 매칭 단계별 인원 비율입니다.
          </p>
        </div>

        {nonZeroStatuses.length === 0 ? (
          <div className="flex h-72 items-center justify-center text-sm text-slate-400">
            집계할 재학생 데이터가 아직 없습니다.
          </div>
        ) : (
          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={nonZeroStatuses}
                  dataKey="count"
                  nameKey="label"
                  cx="50%"
                  cy="48%"
                  innerRadius={58}
                  outerRadius={92}
                  paddingAngle={3}
                >
                  {nonZeroStatuses.map((entry) => (
                    <Cell key={entry.key} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: number, name: string) => [
                    `${value}명`,
                    name,
                  ]}
                  contentStyle={{
                    borderRadius: "12px",
                    borderColor: "#e2e8f0",
                    fontSize: "12px",
                  }}
                />
                <Legend
                  verticalAlign="bottom"
                  wrapperStyle={{ fontSize: "12px" }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
    </div>
  );
}
