// B2, B4, B5: create, list and edit API, including ownership checks (NFR01)
jest.mock('../models/recurringSchedule', () => require('./helpers/fakeModels').RecurringSchedule)
jest.mock('../models/category', () => require('./helpers/fakeModels').Category)

const express = require('express')
const request = require('supertest')
const mongoose = require('mongoose')
const fakes = require('./helpers/fakeModels')
const { apiAuthenticator } = require('../middleware/auth')
const recurringRoutes = require('../routes/modules/recurring')

const userA = { _id: new mongoose.Types.ObjectId() }
const userB = { _id: new mongoose.Types.ObjectId() }
const rent = { _id: new mongoose.Types.ObjectId(), type: 'expense', name: 'Home', icon: 'fas fa-home' }
const salary = { _id: new mongoose.Types.ObjectId(), type: 'revenue', name: 'Revenue', icon: 'fas fa-money-check-alt' }

// Build an app the same way app.js mounts the router, with a chosen user
function appFor(user) {
  const app = express()
  app.use(express.json())
  app.use((req, res, next) => {
    req.user = user
    req.isAuthenticated = () => Boolean(user)
    next()
  })
  app.use('/api/recurring-schedules', apiAuthenticator, recurringRoutes)
  return app
}

const validRent = () => ({
  type: 'expense',
  description: 'Rent',
  amount: 950,
  categoryId: String(rent._id),
  frequency: 'monthly',
  startDate: '2026-01-31'
})

beforeAll(() => {
  // Freeze "today" at 2026-11-29 (only Date is faked)
  jest.useFakeTimers({
    now: new Date('2026-11-29T10:00:00Z'),
    doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask']
  })
})
afterAll(() => jest.useRealTimers())

beforeEach(() => {
  fakes.reset()
  fakes.categories.push(rent, salary)
  jest.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => jest.restoreAllMocks())

describe('authentication', () => {
  test('returns 401 JSON when not logged in', async () => {
    const res = await request(appFor(null)).get('/api/recurring-schedules')
    expect(res.status).toBe(401)
    expect(res.body.message).toBe('Please login first!')
  })
})

describe('POST /api/recurring-schedules (B2)', () => {
  test('creates an expense schedule for the logged-in user', async () => {
    const res = await request(appFor(userA)).post('/api/recurring-schedules').send(validRent())
    expect(res.status).toBe(201)
    expect(res.body.schedule).toMatchObject({
      type: 'expense',
      description: 'Rent',
      amount: 950,
      frequency: 'monthly',
      startDate: '2026-01-31',
      endDate: null,
      // started in the past: next run is the next 31st-or-month-end from today
      nextRunDate: '2026-11-30',
      status: 'active'
    })
    expect(fakes.schedules).toHaveLength(1)
    expect(String(fakes.schedules[0].userId)).toBe(String(userA._id))
  })

  test('creates a revenue schedule', async () => {
    const res = await request(appFor(userA))
      .post('/api/recurring-schedules')
      .send({ ...validRent(), type: 'revenue', description: 'Salary', categoryId: String(salary._id), startDate: '2026-12-25' })
    expect(res.status).toBe(201)
    expect(res.body.schedule.nextRunDate).toBe('2026-12-25')
  })

  test('ignores a userId or status sent by the client', async () => {
    await request(appFor(userA))
      .post('/api/recurring-schedules')
      .send({ ...validRent(), userId: String(userB._id), status: 'cancelled', nextRunDate: '2000-01-01' })
    expect(String(fakes.schedules[0].userId)).toBe(String(userA._id))
    expect(fakes.schedules[0].status).toBe('active')
  })

  test('returns 400 with a message per field', async () => {
    const res = await request(appFor(userA))
      .post('/api/recurring-schedules')
      .send({ type: 'expense', amount: -1, frequency: 'yearly' })
    expect(res.status).toBe(400)
    expect(Object.keys(res.body.errors).sort()).toEqual(['amount', 'categoryId', 'description', 'frequency', 'startDate'])
    expect(fakes.schedules).toHaveLength(0)
  })

  test('rejects an end date before the start date', async () => {
    const res = await request(appFor(userA))
      .post('/api/recurring-schedules')
      .send({ ...validRent(), startDate: '2026-12-10', endDate: '2026-12-01' })
    expect(res.status).toBe(400)
    expect(res.body.errors.endDate).toBe('End date must be on or after the start date.')
  })

  test('rejects a schedule whose dates are all in the past', async () => {
    const res = await request(appFor(userA))
      .post('/api/recurring-schedules')
      .send({ ...validRent(), startDate: '2026-01-01', endDate: '2026-06-01' })
    expect(res.status).toBe(400)
    expect(res.body.errors.endDate).toMatch(/no dates left/)
  })

  test('rejects an unknown category or one for the other type', async () => {
    let res = await request(appFor(userA))
      .post('/api/recurring-schedules')
      .send({ ...validRent(), categoryId: String(new mongoose.Types.ObjectId()) })
    expect(res.body.errors.categoryId).toBe('Choose a valid category.')

    res = await request(appFor(userA))
      .post('/api/recurring-schedules')
      .send({ ...validRent(), categoryId: String(salary._id) })
    expect(res.status).toBe(400)
    expect(res.body.errors.categoryId).toBe('This category cannot be used for expense.')
  })
})

describe('GET /api/recurring-schedules (B4)', () => {
  test('lists only my schedules, active first and soonest first, with category', async () => {
    await request(appFor(userA)).post('/api/recurring-schedules').send({ ...validRent(), description: 'Later', startDate: '2026-12-20' })
    await request(appFor(userA)).post('/api/recurring-schedules').send({ ...validRent(), description: 'Sooner', startDate: '2026-12-02' })
    await request(appFor(userB)).post('/api/recurring-schedules').send({ ...validRent(), description: 'Not mine' })
    fakes.schedules.push({
      _id: new mongoose.Types.ObjectId(), userId: userA._id, type: 'expense', description: 'Paused gym',
      amount: 30, categoryId: rent._id, frequency: 'monthly', startDate: new Date('2026-01-01'),
      endDate: null, nextRunDate: new Date('2026-12-01'), status: 'paused'
    })

    const res = await request(appFor(userA)).get('/api/recurring-schedules')
    expect(res.status).toBe(200)
    expect(res.body.schedules.map(s => s.description)).toEqual(['Sooner', 'Later', 'Paused gym'])
    expect(res.body.schedules[0].category).toEqual({ id: String(rent._id), name: 'Home', icon: 'fas fa-home' })
    // paused schedules do not show a next run date
    expect(res.body.schedules[2]).toMatchObject({ status: 'paused', nextRunDate: null })
  })

  test('returns an empty list when I have no schedules', async () => {
    const res = await request(appFor(userA)).get('/api/recurring-schedules')
    expect(res.body).toEqual({ schedules: [] })
  })

  test('can filter by status, and rejects an unknown status', async () => {
    await request(appFor(userA)).post('/api/recurring-schedules').send(validRent())
    expect((await request(appFor(userA)).get('/api/recurring-schedules?status=paused')).body.schedules).toEqual([])
    expect((await request(appFor(userA)).get('/api/recurring-schedules?status=bogus')).status).toBe(400)
  })
})

describe('GET and PUT /api/recurring-schedules/:id (B5)', () => {
  let id
  beforeEach(async () => {
    const res = await request(appFor(userA)).post('/api/recurring-schedules').send(validRent())
    id = res.body.schedule.id
  })

  test('the owner can read one schedule', async () => {
    const res = await request(appFor(userA)).get(`/api/recurring-schedules/${id}`)
    expect(res.status).toBe(200)
    expect(res.body.schedule.description).toBe('Rent')
  })

  test('another user gets 404 on read and edit, and nothing changes', async () => {
    expect((await request(appFor(userB)).get(`/api/recurring-schedules/${id}`)).status).toBe(404)
    const res = await request(appFor(userB)).put(`/api/recurring-schedules/${id}`).send({ amount: 1 })
    expect(res.status).toBe(404)
    expect(fakes.schedules[0].amount).toBe(950)
  })

  test('a malformed id gets 404', async () => {
    expect((await request(appFor(userA)).put('/api/recurring-schedules/abc').send({ amount: 1 })).status).toBe(404)
  })

  test('the owner can edit fields and the next run date is recalculated', async () => {
    const res = await request(appFor(userA))
      .put(`/api/recurring-schedules/${id}`)
      .send({ amount: 1000, frequency: 'weekly', startDate: '2026-11-02' })
    expect(res.status).toBe(200)
    expect(res.body.schedule).toMatchObject({ amount: 1000, frequency: 'weekly', nextRunDate: '2026-11-30' })
  })

  test('changes apply to the future only: an already generated date is not repeated', async () => {
    fakes.schedules[0].frequency = 'daily'
    fakes.schedules[0].lastGeneratedAt = new Date('2026-11-29T00:00:00Z')
    const res = await request(appFor(userA)).put(`/api/recurring-schedules/${id}`).send({ amount: 5 })
    expect(res.body.schedule.nextRunDate).toBe('2026-11-30')
  })

  test('cannot change status, owner or next run date through edit', async () => {
    await request(appFor(userA))
      .put(`/api/recurring-schedules/${id}`)
      .send({ status: 'cancelled', userId: String(userB._id), nextRunDate: '2000-01-01' })
    expect(fakes.schedules[0].status).toBe('active')
    expect(String(fakes.schedules[0].userId)).toBe(String(userA._id))
    expect(fakes.schedules[0].nextRunDate.toISOString()).toBe('2026-11-30T00:00:00.000Z')
  })

  test('validates edited values, including the merged date range', async () => {
    let res = await request(appFor(userA)).put(`/api/recurring-schedules/${id}`).send({ amount: 0 })
    expect(res.body.errors.amount).toBe('Amount must be more than 0.')
    res = await request(appFor(userA)).put(`/api/recurring-schedules/${id}`).send({ endDate: '2026-01-01' })
    expect(res.status).toBe(400)
    expect(res.body.errors.endDate).toBe('End date must be on or after the start date.')
  })

  test('changing type checks the existing category still fits', async () => {
    const res = await request(appFor(userA)).put(`/api/recurring-schedules/${id}`).send({ type: 'revenue' })
    expect(res.status).toBe(400)
    expect(res.body.errors.categoryId).toBe('This category cannot be used for revenue.')
  })

  test('a cancelled schedule cannot be edited', async () => {
    fakes.schedules[0].status = 'cancelled'
    const res = await request(appFor(userA)).put(`/api/recurring-schedules/${id}`).send({ amount: 5 })
    expect(res.status).toBe(409)
  })
})
