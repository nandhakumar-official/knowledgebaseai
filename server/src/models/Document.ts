import mongoose, { type Document, Schema, type Types } from 'mongoose';

export interface IDocumentPage {
  pageNumber: number;
  text: string;
}

export interface IKnowledgeDocument {
  userId: Types.ObjectId;
  title: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  pageCount: number;
  pages: IDocumentPage[];
  createdAt: Date;
  updatedAt: Date;
}

export interface KnowledgeDocumentModel extends IKnowledgeDocument, Document {}

const documentPageSchema = new Schema<IDocumentPage>(
  {
    pageNumber: { type: Number, required: true, min: 1 },
    text: { type: String, default: '' },
  },
  { _id: false },
);

const knowledgeDocumentSchema = new Schema<KnowledgeDocumentModel>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 200,
    },
    filename: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },
    mimeType: {
      type: String,
      required: true,
      default: 'application/pdf',
    },
    sizeBytes: {
      type: Number,
      required: true,
      min: 1,
    },
    pageCount: {
      type: Number,
      required: true,
      min: 1,
    },
    pages: {
      type: [documentPageSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  },
);

knowledgeDocumentSchema.index({ userId: 1, updatedAt: -1 });

export const KnowledgeDocument = mongoose.model<KnowledgeDocumentModel>(
  'Document',
  knowledgeDocumentSchema,
);
