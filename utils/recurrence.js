// Date and validation helpers for recurring schedules (tickets B1, B2, B3, B5).
// Every date is treated as a calendar day stored at 00:00 UTC, the same way
// the existing Record dates are read back with moment.utc().
const moment = require('moment')
const mongoose = require('mongoose')

const TYPES = ['expense', 'revenue']
const FREQUENCIES = ['daily', 'weekly', 'monthly']
const STATUSES = ['active', 'paused', 'cancelled']
const DESCRIPTION_MAX_LENGTH = 50
const AMOUNT_MAX = 1000000000

// Turn 'YYYY-MM-DD', a Date or a moment into a UTC day, or null if invalid.
function toUtcDay(value) {
  if (value === undefined || value === null || value === '') return null
  let day
  if (typeof value === 'string') {
    day = moment.utc(value, 'YYYY-MM-DD', true)
  } else if (value instanceof Date || moment.isMoment(value)) {
    day = moment.utc(value)
  } else {
    return null
  }
  return day.isValid() ? day.startOf('day') : null
}

function today() {
  return moment.utc().startOf('day')
}

// The nth occurrence (n = 0 is the start date).
// Monthly schedules are always counted from the start date, so a schedule
// that starts on the 31st runs on the last day of shorter months and goes
// back to the 31st afterwards (Jan 31, Feb 28/29, Mar 31, Apr 30, ...).
function occurrenceAt(startDate, frequency, n) {
  const start = toUtcDay(startDate)
  if (!start || !FREQUENCIES.includes(frequency) || n < 0) return null
  switch (frequency) {
    case 'daily':
      return start.clone().add(n, 'days')
    case 'weekly':
      return start.clone().add(n * 7, 'days')
    case 'monthly':
      return start.clone().add(n, 'months')
  }
}

// First occurrence on or after `fromDate`, or null when the schedule has
// ended (the end date is inclusive).
function nextRunDate({ startDate, endDate, frequency }, fromDate) {
  const start = toUtcDay(startDate)
  const end = toUtcDay(endDate)
  const from = toUtcDay(fromDate) || start
  if (!start || !FREQUENCIES.includes(frequency)) return null

  let next
  if (!from.isAfter(start)) {
    next = start.clone()
  } else if (frequency === 'monthly') {
    // Estimate, then step forward until we are on or after `from`.
    let n = Math.max(0, from.diff(start, 'months') - 1)
    next = occurrenceAt(start, frequency, n)
    while (next.isBefore(from)) {
      n += 1
      next = occurrenceAt(start, frequency, n)
    }
  } else {
    const step = frequency === 'daily' ? 1 : 7
    const n = Math.ceil(from.diff(start, 'days') / step)
    next = occurrenceAt(start, frequency, n)
  }

  if (end && next.isAfter(end)) return null
  return next
}

// The day from which the next occurrence is searched: today, but never an
// occurrence that has already been generated.
function nextSearchStart(lastGeneratedAt, now = today()) {
  const last = toUtcDay(lastGeneratedAt)
  const from = toUtcDay(now)
  if (last && !last.isBefore(from)) return last.clone().add(1, 'day')
  return from
}

const EDITABLE_FIELDS = [
  'type',
  'description',
  'amount',
  'categoryId',
  'frequency',
  'startDate',
  'endDate'
]

// Server-side validation (NFR03). With `partial`, missing fields are left
// alone so the edit API can accept only the fields that changed.
// Returns { errors: { field: message }, values: { field: cleanValue } }.
function validateScheduleInput(input = {}, { partial = false } = {}) {
  const errors = {}
  const values = {}
  const has = field =>
    input[field] !== undefined && input[field] !== null && input[field] !== ''
  const required = field => !partial || input[field] !== undefined

  if (has('type')) {
    if (TYPES.includes(input.type)) values.type = input.type
    else errors.type = 'Type must be expense or revenue.'
  } else if (required('type')) {
    errors.type = 'Choose expense or revenue.'
  }

  if (has('description')) {
    const description = String(input.description).trim()
    if (!description) errors.description = 'Enter a description.'
    else if (description.length > DESCRIPTION_MAX_LENGTH)
      errors.description = `Description must be ${DESCRIPTION_MAX_LENGTH} characters or fewer.`
    else values.description = description
  } else if (required('description')) {
    errors.description = 'Enter a description.'
  }

  if (has('amount')) {
    const amount = Number(input.amount)
    if (!Number.isFinite(amount) || typeof input.amount === 'boolean')
      errors.amount = 'Amount must be a number.'
    else if (amount <= 0) errors.amount = 'Amount must be more than 0.'
    else if (amount > AMOUNT_MAX) errors.amount = 'Amount is too large.'
    else if (Math.round(amount * 100) !== amount * 100)
      errors.amount = 'Amount can have at most 2 decimal places.'
    else values.amount = amount
  } else if (required('amount')) {
    errors.amount = 'Enter an amount.'
  }

  if (has('categoryId')) {
    if (mongoose.Types.ObjectId.isValid(String(input.categoryId)))
      values.categoryId = String(input.categoryId)
    else errors.categoryId = 'Choose a valid category.'
  } else if (required('categoryId')) {
    errors.categoryId = 'Choose a category.'
  }

  if (has('frequency')) {
    if (FREQUENCIES.includes(input.frequency))
      values.frequency = input.frequency
    else errors.frequency = 'Frequency must be daily, weekly or monthly.'
  } else if (required('frequency')) {
    errors.frequency = 'Choose how often it repeats.'
  }

  if (has('startDate')) {
    const start = toUtcDay(input.startDate)
    if (start) values.startDate = start.toDate()
    else errors.startDate = 'Start date must be a valid date (YYYY-MM-DD).'
  } else if (required('startDate')) {
    errors.startDate = 'Enter a start date.'
  }

  if (has('endDate')) {
    const end = toUtcDay(input.endDate)
    if (end) values.endDate = end.toDate()
    else errors.endDate = 'End date must be a valid date (YYYY-MM-DD).'
  } else if (input.endDate === '' || input.endDate === null) {
    // An empty end date clears it: the schedule runs until cancelled.
    values.endDate = null
  }

  return { errors, values }
}

// Checks the start and end dates together, once the final values are known.
function validateDateRange(startDate, endDate) {
  const start = toUtcDay(startDate)
  const end = toUtcDay(endDate)
  if (start && end && end.isBefore(start)) {
    return { endDate: 'End date must be on or after the start date.' }
  }
  return {}
}

module.exports = {
  TYPES,
  FREQUENCIES,
  STATUSES,
  EDITABLE_FIELDS,
  DESCRIPTION_MAX_LENGTH,
  toUtcDay,
  today,
  occurrenceAt,
  nextRunDate,
  nextSearchStart,
  validateScheduleInput,
  validateDateRange
}
