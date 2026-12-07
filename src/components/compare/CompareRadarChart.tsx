"use client";

import {
  Legend,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import type { TraitCompatibilityDetail } from "@/lib/domain/scoring";

interface CompareRadarChartProps {
  myName: string;
  targetName: string;
  details: TraitCompatibilityDetail[];
}

export function CompareRadarChart({
  myName,
  targetName,
  details,
}: CompareRadarChartProps) {
  const chartData = details.map((item) => ({
    trait: item.label,
    myScore: item.myScore,
    targetScore: item.targetScore,
    weight: item.weight,
  }));

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="mb-3">
        <h2 className="text-base font-bold text-slate-900">
          5대 성향 오각형 레이더 비교
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          나({myName})와 {targetName}님의 5대 생활 습관 최종 점수를 겹쳐서
          비교합니다.
        </p>
      </div>

      <div className="h-80 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart cx="50%" cy="50%" outerRadius="74%" data={chartData}>
            <PolarGrid stroke="#e2e8f0" />
            <PolarAngleAxis
              dataKey="trait"
              tick={{ fill: "#1e293b", fontSize: 12, fontWeight: 700 }}
            />
            <PolarRadiusAxis
              angle={90}
              domain={[0, 100]}
              tick={{ fill: "#94a3b8", fontSize: 10 }}
              tickCount={5}
            />
            <Radar
              name={`나 (${myName})`}
              dataKey="myScore"
              stroke="#e11d48"
              fill="#e11d48"
              fillOpacity={0.22}
              strokeWidth={2.2}
            />
            <Radar
              name={`상대 (${targetName})`}
              dataKey="targetScore"
              stroke="#2563eb"
              fill="#2563eb"
              fillOpacity={0.18}
              strokeWidth={2.2}
            />
            <Legend
              wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }}
            />
            <Tooltip
              formatter={(value: number, name: string) => [`${value}점`, name]}
              contentStyle={{
                borderRadius: "12px",
                borderColor: "#e2e8f0",
                fontSize: "12px",
              }}
            />
          </RadarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
