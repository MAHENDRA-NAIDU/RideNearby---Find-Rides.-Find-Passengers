import mongoose, { Schema, Document, Model, Types } from 'mongoose';

export interface IChatMessage {
  rideId: string;
  senderId: Types.ObjectId;
  senderName: string;
  senderRole: 'PASSENGER' | 'DRIVER';
  text: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IChatMessageDocument extends IChatMessage, Document {}

const ChatMessageSchema: Schema<IChatMessageDocument> = new Schema(
  {
    rideId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    senderId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    senderName: {
      type: String,
      required: true,
      trim: true,
    },
    senderRole: {
      type: String,
      enum: ['PASSENGER', 'DRIVER'],
      required: true,
    },
    text: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 1000,
    },
  },
  { timestamps: true }
);

ChatMessageSchema.index({ rideId: 1, createdAt: 1 });

export const ChatMessage: Model<IChatMessageDocument> = mongoose.model<IChatMessageDocument>(
  'ChatMessage',
  ChatMessageSchema
);
