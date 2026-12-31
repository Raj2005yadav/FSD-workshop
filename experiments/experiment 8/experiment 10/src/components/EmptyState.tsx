import React from 'react';
import { Inbox } from 'lucide-react';

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  actionLabel,
  onAction,
  icon,
}) => {
  return (
    <div className="bg-white border border-dashed border-[#CBD5E1] rounded-lg px-6 py-12 text-center flex flex-col items-center justify-center gap-3">
      <div className="w-10 h-10 rounded-full bg-[#EDF2F7] text-[#486581] flex items-center justify-center">
        {icon ?? <Inbox className="w-5 h-5" />}
      </div>
      <div className="max-w-md space-y-1">
        <h3 className="text-base font-semibold text-[#24313D]">{title}</h3>
        <p className="text-sm text-[#667085]">{description}</p>
      </div>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-2 px-4 py-2 text-sm font-medium bg-[#243B53] text-white rounded-md hover:bg-[#1C2F43] transition-colors whitespace-nowrap"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
};
