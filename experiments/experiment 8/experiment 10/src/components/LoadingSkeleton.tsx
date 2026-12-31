import React from 'react';

export const CardSkeletonGrid: React.FC<{ count?: number }> = ({ count = 3 }) => (
  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5" aria-busy="true">
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4 animate-pulse"
      >
        <div className="flex items-center justify-between">
          <div className="h-4 w-24 bg-[#EDF2F7] rounded" />
          <div className="h-5 w-16 bg-[#EDF2F7] rounded" />
        </div>
        <div className="space-y-2">
          <div className="h-5 w-3/4 bg-[#EDF2F7] rounded" />
          <div className="h-3.5 w-1/2 bg-[#F1F5F9] rounded" />
        </div>
        <div className="pt-3 border-t border-[#EDF2F7] flex justify-between">
          <div className="h-4 w-28 bg-[#F1F5F9] rounded" />
          <div className="h-4 w-16 bg-[#EDF2F7] rounded" />
        </div>
      </div>
    ))}
  </div>
);

export const TableSkeleton: React.FC<{ rows?: number }> = ({ rows = 5 }) => (
  <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden animate-pulse" aria-busy="true">
    <div className="h-11 bg-[#F7F9FC] border-b border-[#E2E8F0]" />
    <div className="divide-y divide-[#EDF2F7]">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-12 px-4 flex items-center justify-between gap-4">
          <div className="h-3.5 w-1/4 bg-[#EDF2F7] rounded" />
          <div className="h-3.5 w-1/6 bg-[#F1F5F9] rounded" />
          <div className="h-3.5 w-1/5 bg-[#EDF2F7] rounded" />
          <div className="h-3.5 w-12 bg-[#F1F5F9] rounded" />
        </div>
      ))}
    </div>
  </div>
);
