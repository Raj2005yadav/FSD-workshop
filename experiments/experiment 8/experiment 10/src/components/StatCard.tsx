import React from 'react';

interface StatCardProps {
  label: string;
  value: string | number;
  helper?: string;
  accent?: 'navy' | 'slate' | 'green' | 'neutral';
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  helper,
  accent = 'neutral',
}) => {
  const valueColor =
    accent === 'navy'
      ? 'text-[#243B53]'
      : accent === 'slate'
        ? 'text-[#486581]'
        : accent === 'green'
          ? 'text-[#295E4B]'
          : 'text-[#24313D]';

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 flex flex-col justify-between gap-1.5">
      <span className="text-xs font-medium text-[#667085]">{label}</span>
      <div className={`text-2xl font-semibold tracking-tight tabular-nums ${valueColor}`}>
        {value}
      </div>
      {helper && <span className="text-xs text-[#7B8794]">{helper}</span>}
    </div>
  );
};
