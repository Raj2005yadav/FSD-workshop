import mongoose, { type Document, Schema, type Types } from 'mongoose';
import type { Sport } from './User';

export type BracketRound =
  | 'Round of 32'
  | 'Round of 16'
  | 'Quarterfinal'
  | 'Semifinal'
  | 'Final'
  | 'Group Stage'
  | string;
export type MatchStatus = 'upcoming' | 'live' | 'completed' | 'walkover';

export interface IMatchSide {
  team: Types.ObjectId | null;
  name: string;
  shortName: string;
  score: number;
  subScore?: string;
}

export interface IMatch extends Document {
  code: string;
  tournament: Types.ObjectId;
  sport: Sport;
  round: BracketRound;
  roundNumber: number;
  bracketSlot: number;
  nextMatch?: Types.ObjectId | null;
  nextMatchSide?: 'teamA' | 'teamB' | null;
  teamA: IMatchSide;
  teamB: IMatchSide;
  scheduledStart: Date;
  durationMinutes: number;
  venue: string;
  status: MatchStatus;
  winner: Types.ObjectId | null;
  periodLabel?: string;
  scoreSummary?: string;
  scorer?: Types.ObjectId | null;
  confirmedBy?: Types.ObjectId | null;
  confirmedAt?: Date | null;
  resultVersion: number;
  correctionReason?: string;
  predictionPoints: number;
  createdAt: Date;
  updatedAt: Date;
}

const matchSideSchema = new Schema<IMatchSide>(
  {
    team: { type: Schema.Types.ObjectId, ref: 'Team', default: null },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    shortName: { type: String, required: true, trim: true, uppercase: true, maxlength: 4 },
    score: { type: Number, default: 0, min: 0 },
    subScore: { type: String, trim: true, default: '', maxlength: 40 },
  },
  { _id: false }
);

const matchSchema = new Schema<IMatch>(
  {
    code: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    tournament: {
      type: Schema.Types.ObjectId,
      ref: 'Tournament',
      required: true,
    },
    sport: {
      type: String,
      enum: ['Cricket', 'Football', 'Valorant', 'BGMI', 'Badminton', 'Table Tennis'],
      required: true,
    },
    round: {
      type: String,
      required: true,
      trim: true,
      maxlength: 40,
    },
    roundNumber: {
      type: Number,
      default: 1,
      min: 1,
    },
    bracketSlot: {
      type: Number,
      required: true,
      min: 1,
    },
    nextMatch: {
      type: Schema.Types.ObjectId,
      ref: 'Match',
      default: null,
    },
    nextMatchSide: {
      type: String,
      enum: ['teamA', 'teamB', null],
      default: null,
    },
    teamA: {
      type: matchSideSchema,
      required: true,
    },
    teamB: {
      type: matchSideSchema,
      required: true,
    },
    scheduledStart: {
      type: Date,
      required: true,
    },
    durationMinutes: {
      type: Number,
      default: 60,
      min: [15, 'Match duration must be at least 15 minutes'],
      max: [480, 'Match duration cannot exceed 480 minutes'],
    },
    venue: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    status: {
      type: String,
      enum: ['upcoming', 'live', 'completed', 'walkover'],
      default: 'upcoming',
    },
    winner: {
      type: Schema.Types.ObjectId,
      ref: 'Team',
      default: null,
    },
    periodLabel: {
      type: String,
      trim: true,
      default: '',
      maxlength: 60,
    },
    scoreSummary: {
      type: String,
      trim: true,
      default: '',
      maxlength: 200,
    },
    scorer: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    confirmedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    confirmedAt: {
      type: Date,
      default: null,
    },
    resultVersion: {
      type: Number,
      default: 0,
      min: 0,
    },
    correctionReason: {
      type: String,
      trim: true,
      default: '',
      maxlength: 240,
    },
    predictionPoints: {
      type: Number,
      default: 20,
      min: 0,
      max: 200,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret: Record<string, unknown>) => {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

matchSchema.pre('validate', function () {
  if (
    this.teamA?.team &&
    this.teamB?.team &&
    String(this.teamA.team) === String(this.teamB.team)
  ) {
    this.invalidate('teamB', 'A team cannot be scheduled to play against itself.');
  }
});

matchSchema.index({ tournament: 1, code: 1 }, { unique: true });
matchSchema.index({ tournament: 1, roundNumber: 1, bracketSlot: 1 });
matchSchema.index({ status: 1, scheduledStart: 1 });
matchSchema.index({ 'teamA.team': 1, scheduledStart: 1 });
matchSchema.index({ 'teamB.team': 1, scheduledStart: 1 });

export const MatchModel =
  mongoose.models.Match || mongoose.model<IMatch>('Match', matchSchema);
