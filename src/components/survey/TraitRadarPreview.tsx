"use client";

import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { TRAIT_METADATA, TRAIT_ORDER } from "@/lib/constants/domain";
import type { TraitScores, TraitWeights } from "@/types/domain";

interface TraitRadarPreviewProps {
  rawScores: TraitScores;
  weights: TraitWeights;
}

export function TraitRadarPreview({
  rawScores,
  weights,
}: TraitRadarPreviewProps) {
  const chartData = TRAIT_ORDER.map((category) => {
    const meta = TRAIT_METADATA[category];
    return {
      trait: meta.label,
      score: rawScores[category],
      weight: weights[meta.weightColumn],
    };
  });

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="mb-3">
        <h3 className="text-base font-bold text-slate-900">
          내 5대 생활 성향 미리보기
        </h3>
        <p className="mt-0.5 text-xs text-slate-500">
          설문 응답 기반 원점수(0~100점)입니다. 소음 점수는 소음 민감도와 실내
          통화 빈도의 평균으로 계산됩니다.
        </p>
      </div>

      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart cx="50%" cy="50%" outerRadius="74%" data={chartData}>
            <PolarGrid stroke="#e2e8f0" />
            <PolarAngleAxis
              dataKey="trait"
              tick={{ fill: "#334155", fontSize: 12, fontWeight: 600 }}
            />
            <PolarRadiusAxis
              angle={90}
              domain={[0, 100]}
              tick={{ fill: "#94a3b8", fontSize: 10 }}
              tickCount={5}
            />
            <Radar
              name="설문 원점수"
              dataKey="score"
              stroke="#e11d48"
              fill="#e11d48"
              fillOpacity={0.25}
              strokeWidth={2}
            />
            <Tooltip
              formatter={(value: number) => [`${value}점`, "설문 원점수"]}
              contentStyle={{
                borderRadius: "12px",
                borderColor: "#e2e8f0",
                fontSize: "12px",
              }}
            />
          </RadarChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-3 grid grid-cols-5 gap-1.5 border-t border-slate-100 pt-3 text-center">
        {chartData.map((item) => (
          <div
            key={item.trait}
            className="rounded-lg bg-slate-50 px-1.5 py-2"
          >
            <p className="text-[11px] font-semibold text-slate-600">
              {item.trait}
            </p>
            <p className="mt-0.5 text-sm font-bold text-slate-900">
              {item.score}
            </p>
            <p className="text-[11px] font-medium text-rose-600">
              {item.weight}%
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
