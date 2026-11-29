// B1: schema rules (no database needed)
const mongoose = require('mongoose')
const RecurringSchedule = require('../models/recurringSchedule')

const base = () => ({
  userId: new mongoose.Types.ObjectId(),
  type: 'revenue',
  description: 'Salary',
  amount: 2500,
  categoryId: new mongoose.Types.ObjectId(),
  frequency: 'monthly',
  startDate: new Date('2026-12-01T00:00:00Z')
})

test('a valid schedule passes and defaults to active', () => {
  const doc = new RecurringSchedule(base())
  expect(doc.validateSync()).toBeUndefined()
  expect(doc.status).toBe('active')
  expect(doc.endDate).toBeNull()
})

test.each([
  ['type', 'income'],
  ['frequency', 'yearly'],
  ['status', 'deleted'],
  ['amount', 0]
])('rejects %s = %p', (field, value) => {
  const err = new RecurringSchedule({ ...base(), [field]: value }).validateSync()
  expect(err.errors[field]).toBeDefined()
})

test('userId is required', () => {
  const { userId, ...rest } = base()
  expect(new RecurringSchedule(rest).validateSync().errors.userId).toBeDefined()
})
