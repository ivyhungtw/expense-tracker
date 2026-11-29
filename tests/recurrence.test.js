// B3: next run date calculation
const {
  occurrenceAt,
  nextRunDate,
  nextSearchStart,
  validateScheduleInput,
  validateDateRange
} = require('../utils/recurrence')

const day = m => (m ? m.format('YYYY-MM-DD') : null)

describe('occurrenceAt', () => {
  test('daily, weekly and monthly steps', () => {
    expect(day(occurrenceAt('2026-01-10', 'daily', 3))).toBe('2026-01-13')
    expect(day(occurrenceAt('2026-01-10', 'weekly', 2))).toBe('2026-01-24')
    expect(day(occurrenceAt('2026-01-10', 'monthly', 2))).toBe('2026-03-10')
  })

  test('monthly from the 31st uses the last day of shorter months, then goes back to the 31st', () => {
    const dates = [0, 1, 2, 3, 4].map(n => day(occurrenceAt('2026-01-31', 'monthly', n)))
    expect(dates).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31'])
  })

  test('monthly from the 30th and 29th in a non-leap year', () => {
    expect(day(occurrenceAt('2026-01-30', 'monthly', 1))).toBe('2026-02-28')
    expect(day(occurrenceAt('2026-01-30', 'monthly', 2))).toBe('2026-03-30')
    expect(day(occurrenceAt('2026-01-29', 'monthly', 1))).toBe('2026-02-28')
    expect(day(occurrenceAt('2026-01-29', 'monthly', 2))).toBe('2026-03-29')
  })

  test('leap years: Feb 29 exists in 2028 but not 2027', () => {
    expect(day(occurrenceAt('2028-01-31', 'monthly', 1))).toBe('2028-02-29')
    expect(day(occurrenceAt('2028-01-29', 'monthly', 1))).toBe('2028-02-29')
    expect(day(occurrenceAt('2027-01-31', 'monthly', 1))).toBe('2027-02-28')
  })

  test('a schedule starting on Feb 29 runs on Feb 28 in non-leap years', () => {
    expect(day(occurrenceAt('2028-02-29', 'monthly', 12))).toBe('2029-02-28')
    expect(day(occurrenceAt('2028-02-29', 'monthly', 1))).toBe('2028-03-29')
  })

  test('daily schedules cross month and year ends', () => {
    expect(day(occurrenceAt('2026-12-31', 'daily', 1))).toBe('2027-01-01')
    expect(day(occurrenceAt('2028-02-28', 'daily', 1))).toBe('2028-02-29')
  })

  test('invalid input returns null', () => {
    expect(occurrenceAt('not-a-date', 'daily', 1)).toBeNull()
    expect(occurrenceAt('2026-01-01', 'yearly', 1)).toBeNull()
    expect(occurrenceAt('2026-01-01', 'daily', -1)).toBeNull()
  })
})

describe('nextRunDate', () => {
  test('is the start date when the start is today or later', () => {
    const s = { startDate: '2026-12-05', frequency: 'weekly' }
    expect(day(nextRunDate(s, '2026-11-29'))).toBe('2026-12-05')
    expect(day(nextRunDate(s, '2026-12-05'))).toBe('2026-12-05')
  })

  test('daily: the search day itself', () => {
    expect(day(nextRunDate({ startDate: '2026-01-01', frequency: 'daily' }, '2026-11-29'))).toBe('2026-11-29')
  })

  test('weekly: the next matching weekday', () => {
    // 2026-11-02 is a Monday; 2026-11-29 is a Sunday
    const s = { startDate: '2026-11-02', frequency: 'weekly' }
    expect(day(nextRunDate(s, '2026-11-29'))).toBe('2026-11-30')
    expect(day(nextRunDate(s, '2026-11-30'))).toBe('2026-11-30')
  })

  test('monthly: anchored to the start day, with month-end rule', () => {
    const s = { startDate: '2026-01-31', frequency: 'monthly' }
    expect(day(nextRunDate(s, '2026-02-01'))).toBe('2026-02-28')
    expect(day(nextRunDate(s, '2026-03-01'))).toBe('2026-03-31')
    expect(day(nextRunDate(s, '2026-04-01'))).toBe('2026-04-30')
    expect(day(nextRunDate({ startDate: '2026-01-15', frequency: 'monthly' }, '2026-11-29'))).toBe('2026-12-15')
  })

  test('end date is inclusive and returns null after it', () => {
    const s = { startDate: '2026-11-01', endDate: '2026-11-30', frequency: 'daily' }
    expect(day(nextRunDate(s, '2026-11-30'))).toBe('2026-11-30')
    expect(nextRunDate(s, '2026-12-01')).toBeNull()
    expect(nextRunDate({ startDate: '2026-01-31', endDate: '2026-02-27', frequency: 'monthly' }, '2026-02-01')).toBeNull()
  })
})

describe('nextSearchStart', () => {
  test('is today when nothing has been generated yet', () => {
    expect(day(nextSearchStart(null, '2026-11-29'))).toBe('2026-11-29')
  })
  test('skips a date that was already generated', () => {
    expect(day(nextSearchStart('2026-11-29', '2026-11-29'))).toBe('2026-11-30')
    expect(day(nextSearchStart('2026-11-20', '2026-11-29'))).toBe('2026-11-29')
  })
})

describe('validateScheduleInput', () => {
  const valid = {
    type: 'expense',
    description: ' Rent ',
    amount: '950.50',
    categoryId: '5f1d7f1b2c3a4b5c6d7e8f90',
    frequency: 'monthly',
    startDate: '2026-12-01'
  }

  test('accepts valid input and cleans it', () => {
    const { errors, values } = validateScheduleInput(valid)
    expect(errors).toEqual({})
    expect(values.description).toBe('Rent')
    expect(values.amount).toBe(950.5)
    expect(values.startDate.toISOString()).toBe('2026-12-01T00:00:00.000Z')
  })

  test('reports every missing field', () => {
    const { errors } = validateScheduleInput({})
    expect(Object.keys(errors).sort()).toEqual(
      ['amount', 'categoryId', 'description', 'frequency', 'startDate', 'type'].sort()
    )
  })

  test.each([
    ['amount', 0, 'Amount must be more than 0.'],
    ['amount', -5, 'Amount must be more than 0.'],
    ['amount', 'abc', 'Amount must be a number.'],
    ['amount', '1.234', 'Amount can have at most 2 decimal places.'],
    ['frequency', 'yearly', 'Frequency must be daily, weekly or monthly.'],
    ['type', 'income', 'Type must be expense or revenue.'],
    ['startDate', '2026-02-30', 'Start date must be a valid date (YYYY-MM-DD).'],
    ['categoryId', 'nope', 'Choose a valid category.'],
    ['description', '   ', 'Enter a description.'],
    ['description', 'x'.repeat(51), 'Description must be 50 characters or fewer.']
  ])('rejects %s = %p', (field, value, message) => {
    const { errors } = validateScheduleInput({ ...valid, [field]: value })
    expect(errors[field]).toBe(message)
  })

  test('partial mode only checks the fields that were sent', () => {
    expect(validateScheduleInput({ amount: 20 }, { partial: true })).toEqual({
      errors: {},
      values: { amount: 20 }
    })
    expect(validateScheduleInput({ description: '' }, { partial: true }).errors.description).toBe('Enter a description.')
  })

  test('an empty end date clears it', () => {
    expect(validateScheduleInput({ endDate: '' }, { partial: true }).values).toEqual({ endDate: null })
  })
})

describe('validateDateRange', () => {
  test('end before start is rejected; same day is fine', () => {
    expect(validateDateRange('2026-12-10', '2026-12-09').endDate).toBeDefined()
    expect(validateDateRange('2026-12-10', '2026-12-10')).toEqual({})
    expect(validateDateRange('2026-12-10', null)).toEqual({})
  })
})
