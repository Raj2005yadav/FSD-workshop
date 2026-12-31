import React from 'react';
import type { MatchStatus, PredictionOutcome, TeamStatus, TournamentStatus } from '../types';

type BadgeVariant =
  | MatchStatus
  | TournamentStatus
  | TeamStatus
  | PredictionOutcome
  | 'locked'
  | 'open';

interface StatusBadgeProps {
  status: BadgeVariant;
  label?: string;
  className?: string;
}

const STYLE_MAP: Record<BadgeVariant, { classes: string; defaultLabel: string }> = {
  live: {
    classes: 'bg-[#FCEEEE] text-[#A63232] border-[#EBC8C8]',
    defaultLabel: 'Live',
  },
  upcoming: {
    classes: 'bg-[#FEF7E6] text-[#92600A] border-[#EBD59E]',
    defaultLabel: 'Upcoming',
  },
  completed: {
    classes: 'bg-[#EDF5F2] text-[#295E4B] border-[#BDD7CD]',
    defaultLabel: 'Completed',
  },
  walkover: {
    classes: 'bg-[#F1F5F9] text-[#4B5563] border-[#CBD5E1]',
    defaultLabel: 'Walkover',
  },
  approved: {
    classes: 'bg-[#EDF5F2] text-[#295E4B] border-[#BDD7CD]',
    defaultLabel: 'Approved',
  },
  pending: {
    classes: 'bg-[#FEF7E6] text-[#92600A] border-[#EBD59E]',
    defaultLabel: 'Pending',
  },
  rejected: {
    classes: 'bg-[#FCEEEE] text-[#A63232] border-[#EBC8C8]',
    defaultLabel: 'Rejected',
  },
  withdrawn: {
    classes: 'bg-[#F1F5F9] text-[#4B5563] border-[#CBD5E1]',
    defaultLabel: 'Withdrawn',
  },
  won: {
    classes: 'bg-[#EDF5F2] text-[#295E4B] border-[#BDD7CD]',
    defaultLabel: 'Won',
  },
  lost: {
    classes: 'bg-[#FCEEEE] text-[#A63232] border-[#EBC8C8]',
    defaultLabel: 'Missed',
  },
  locked: {
    classes: 'bg-[#F1F5F9] text-[#4B5563] border-[#CBD5E1]',
    defaultLabel: 'Locked',
  },
  open: {
    classes: 'bg-[#EDF2F7] text-[#243B53] border-[#CBD5E1]',
    defaultLabel: 'Open',
  },
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  label,
  className = '',
}) => {
  const cfg = STYLE_MAP[status];
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded border whitespace-nowrap shrink-0 ${cfg.classes} ${className}`}
    >
      {label ?? cfg.defaultLabel}
    </span>
  );
};
