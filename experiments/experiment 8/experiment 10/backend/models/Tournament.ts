import mongoose, { type Document, Schema, type Types } from 'mongoose';
import type { Sport } from './User';

export type TournamentFormat = 'Knockout' | 'Round-Robin';
export type TournamentStatus = 'upcoming' | 'live' | 'completed';

export interface IByeAssignment {
  team: Types.ObjectId;
  name: string;
  shortName: string;
  seed: number;
  round: string;
  targetMatchCode: string;
}

export interface ITournament extends Document {
  code: string;
  name: string;
  sport: Sport;
  category: 'Sports' | 'Esports';
  format: TournamentFormat;
  registrationStartDate?: Date | null;
  registrationEndDate?: Date | null;
  startDate: Date;
  endDate: Date;
  matchDurationMinutes: number;
  breakMinutes: number;
  venue: string;
  maxTeams: number;
  description: string;
  prizeNote: string;
  rules: string[];
  status: TournamentStatus;
  featured: boolean;
  organiser: Types.ObjectId;
  championTeam?: Types.ObjectId | null;
  bracketGenerated: boolean;
  bracketSize?: number;
  totalRounds?: number;
  byes: IByeAssignment[];
  generatedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const tournamentSchema = new Schema<ITournament>(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    name: {
      type: String,
      required: [true, 'Tournament name is required'],
      trim: true,
      minlength: [3, 'Tournament name must be at least 3 characters'],
      maxlength: [120, 'Tournament name cannot exceed 120 characters'],
    },
    sport: {
      type: String,
      enum: ['Cricket', 'Football', 'Valorant', 'BGMI', 'Badminton', 'Table Tennis'],
      required: true,
    },
    category: {
      type: String,
      enum: ['Sports', 'Esports'],
      required: true,
    },
    format: {
      type: String,
      enum: ['Knockout', 'Round-Robin'],
      default: 'Knockout',
      required: true,
    },
    registrationStartDate: {
      type: Date,
      default: null,
    },
    registrationEndDate: {
      type: Date,
      default: null,
    },
    startDate: {
      type: Date,
      required: [true, 'Start date is required'],
    },
    endDate: {
      type: Date,
      required: [true, 'End date is required'],
    },
    matchDurationMinutes: {
      type: Number,
      default: 60,
      min: [15, 'Match duration must be at least 15 minutes'],
      max: [480, 'Match duration cannot exceed 480 minutes'],
    },
    breakMinutes: {
      type: Number,
      default: 15,
      min: [0, 'Break minutes cannot be negative'],
      max: [240, 'Break minutes cannot exceed 240 minutes'],
    },
    venue: {
      type: String,
      required: [true, 'Venue is required'],
      trim: true,
      maxlength: 120,
    },
    maxTeams: {
      type: Number,
      required: true,
      min: [2, 'At least 2 teams are required'],
      max: [64, 'Maximum 64 teams allowed'],
      default: 8,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    prizeNote: {
      type: String,
      trim: true,
      maxlength: 240,
      default: 'Championship Trophy & Certificates (No Cash Betting)',
    },
    rules: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: ['upcoming', 'live', 'completed'],
      default: 'upcoming',
    },
    featured: {
      type: Boolean,
      default: false,
    },
    organiser: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    championTeam: {
      type: Schema.Types.ObjectId,
      ref: 'Team',
      default: null,
    },
    bracketGenerated: {
      type: Boolean,
      default: false,
    },
    bracketSize: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalRounds: {
      type: Number,
      default: 0,
      min: 0,
    },
    byes: {
      type: [
        new Schema(
          {
            team: { type: Schema.Types.ObjectId, ref: 'Team', required: true },
            name: { type: String, required: true, trim: true },
            shortName: { type: String, required: true, trim: true, uppercase: true },
            seed: { type: Number, required: true, min: 1 },
            round: { type: String, required: true, trim: true },
            targetMatchCode: { type: String, required: true, trim: true, uppercase: true },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    generatedAt: {
      type: Date,
      default: null,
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

tournamentSchema.pre('validate', function () {
  if (this.startDate && this.endDate && this.endDate < this.startDate) {
    this.invalidate('endDate', 'End date must be on or after start date');
  }
  if (
    this.registrationStartDate &&
    this.registrationEndDate &&
    this.registrationEndDate < this.registrationStartDate
  ) {
    this.invalidate(
      'registrationEndDate',
      'Registration closing date must be on or after registration opening date'
    );
  }
});

tournamentSchema.index({ sport: 1, status: 1 });
tournamentSchema.index({ organiser: 1 });
tournamentSchema.index({ startDate: 1 });

export const TournamentModel =
  mongoose.models.Tournament || mongoose.model<ITournament>('Tournament', tournamentSchema);
