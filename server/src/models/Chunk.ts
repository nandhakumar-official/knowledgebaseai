import mongoose, { type Document, Schema, type Types } from 'mongoose';

export type ChunkSourceType = 'note' | 'document';

export interface IChunk {
  userId: Types.ObjectId;
  sourceType: ChunkSourceType;
  sourceId: Types.ObjectId;
  sourceTitle: string;
  pageNumber: number | null;
  chunkIndex: number;
  text: string;
  embedding: number[];
  createdAt: Date;
  updatedAt: Date;
}

export interface ChunkDocument extends IChunk, Document {}

const chunkSchema = new Schema<ChunkDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    sourceType: {
      type: String,
      enum: ['note', 'document'],
      required: true,
    },
    sourceId: {
      type: Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    sourceTitle: {
      type: String,
      required: true,
      trim: true,
    },
    pageNumber: {
      type: Number,
      default: null,
    },
    chunkIndex: {
      type: Number,
      required: true,
      min: 0,
    },
    text: {
      type: String,
      required: true,
    },
    embedding: {
      type: [Number],
      required: true,
    },
  },
  {
    timestamps: true,
  },
);

chunkSchema.index({ userId: 1, sourceType: 1, sourceId: 1 });

export const Chunk = mongoose.model<ChunkDocument>('Chunk', chunkSchema);
