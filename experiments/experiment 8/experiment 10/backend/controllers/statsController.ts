import type { Request, Response } from 'express';
import { getStatsSummary } from '../services/statsService';
import { asyncHandler } from '../utils/asyncHandler';

export const getTournamentStats = asyncHandler(async (_req: Request, res: Response) => {
  const stats = await getStatsSummary(12);
  res.status(200).json({
    success: true,
    stats,
  });
});
