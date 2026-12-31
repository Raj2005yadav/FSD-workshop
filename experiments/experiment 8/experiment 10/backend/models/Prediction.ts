import mongoose, { type Document, Schema, type Types } from 'mongoose';

export type PredictionOutcome = 'pending' | 'won' | 'lost';

export interface IPrediction extends Document {
  fan: Types.ObjectId;
  match: Types.ObjectId;
  tournament: Types.ObjectId;
  selectedWinner: Types.ObjectId;
  selectedWinnerName: string;
  outcome: PredictionOutcome;
  points: number;
  settledWinner?: Types.ObjectId | null;
  settledAt?: Date | null;
  settlementVersion: number;
  createdAt: Date;
  updatedAt: Date;
}

const predictionSchema = new Schema<IPrediction>(
  {
    fan: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    match: {
      type: Schema.Types.ObjectId,
      ref: 'Match',
      required: true,
    },
    tournament: {
      type: Schema.Types.ObjectId,
      ref: 'Tournament',
      required: true,
    },
    selectedWinner: {
      type: Schema.Types.ObjectId,
      ref: 'Team',
      required: true,
    },
    selectedWinnerName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    outcome: {
      type: String,
      enum: ['pending', 'won', 'lost'],
      default: 'pending',
    },
    points: {
      type: Number,
      default: 0,
      min: 0,
    },
    settledWinner: {
      type: Schema.Types.ObjectId,
      ref: 'Team',
      default: null,
    },
    settledAt: {
      type: Date,
      default: null,
    },
    settlementVersion: {
      type: Number,
      default: 0,
      min: 0,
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

// One prediction per fan per match
predictionSchema.index({ fan: 1, match: 1 }, { unique: true });
predictionSchema.index({ match: 1, outcome: 1 });
predictionSchema.index({ fan: 1, createdAt: -1 });

export const PredictionModel =
  mongoose.models.Prediction || mongoose.model<IPrediction>('Prediction', predictionSchema);
