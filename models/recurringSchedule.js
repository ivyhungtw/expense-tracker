// Recurring schedule model (ticket B1).
// A schedule describes a repeating expense or revenue. The scheduler (B7)
// will turn each due occurrence into a normal Record.
const mongoose = require('mongoose')
const {
  TYPES,
  FREQUENCIES,
  STATUSES,
  DESCRIPTION_MAX_LENGTH
} = require('../utils/recurrence')

const Schema = mongoose.Schema
const recurringScheduleSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      index: true,
      required: true
    },
    // Same values as Record.type
    type: {
      type: String,
      enum: TYPES,
      required: true
    },
    // Copied into Record.name when a transaction is generated
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: DESCRIPTION_MAX_LENGTH
    },
    amount: {
      type: Number,
      required: true,
      min: 0.01
    },
    // Same category format as Record
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: 'Category',
      required: true
    },
    frequency: {
      type: String,
      enum: FREQUENCIES,
      required: true
    },
    startDate: {
      type: Date,
      required: true
    },
    // Optional and inclusive. null means it runs until cancelled.
    endDate: {
      type: Date,
      default: null
    },
    // null when there are no future occurrences
    nextRunDate: {
      type: Date,
      default: null
    },
    status: {
      type: String,
      enum: STATUSES,
      default: 'active',
      required: true
    },
    lastGeneratedAt: {
      type: Date,
      default: null
    }
  },
  { timestamps: true }
)

// Upcoming list for one user (B4)
recurringScheduleSchema.index({ userId: 1, status: 1, nextRunDate: 1 })
// Due schedules for the scheduler (B7)
recurringScheduleSchema.index({ status: 1, nextRunDate: 1 })

module.exports = mongoose.model('RecurringSchedule', recurringScheduleSchema)
