// Small in-memory stand-ins for the Mongoose models, so the API can be tested
// without a MongoDB server. They support only the calls the controller makes.
const mongoose = require('mongoose')

const same = (a, b) => String(a) === String(b)

function matches(doc, filter) {
  return Object.entries(filter).every(([key, value]) => same(doc[key], value))
}

class Query {
  constructor(run, populateFrom) {
    this.run = run
    this.populateFrom = populateFrom
    this.populateField = null
  }
  populate(field) {
    this.populateField = field
    return this
  }
  lean() {
    this.isLean = true
    return this
  }
  async exec() {
    let result = this.run()
    const populate = doc => {
      if (!doc || !this.populateField) return doc
      const category = this.populateFrom().find(c => same(c._id, doc[this.populateField]))
      return { ...doc, [this.populateField]: category || doc[this.populateField] }
    }
    return Array.isArray(result) ? result.map(populate) : populate(result)
  }
}

function createFakes() {
  const categories = []
  const schedules = []

  const withSave = doc => {
    if (!doc) return doc
    return Object.assign({ ...doc }, {
      save: async function () {
        const { save, ...plain } = this
        const index = schedules.findIndex(s => same(s._id, plain._id))
        schedules[index] = plain
        return this
      }
    })
  }

  const Category = {
    findById: id => new Query(() => categories.find(c => same(c._id, id)) || null)
  }

  const RecurringSchedule = {
    find: filter =>
      new Query(() => schedules.filter(s => matches(s, filter)).map(s => ({ ...s })), () => categories),
    findOne: filter => {
      const query = new Query(() => {
        const found = schedules.find(s => matches(s, filter))
        return query.isLean ? (found ? { ...found } : null) : withSave(found)
      }, () => categories)
      return query
    },
    create: async values => {
      const doc = {
        _id: new mongoose.Types.ObjectId(),
        endDate: null,
        lastGeneratedAt: null,
        ...values
      }
      schedules.push(doc)
      return { ...doc }
    }
  }

  const reset = () => {
    categories.length = 0
    schedules.length = 0
  }

  return { Category, RecurringSchedule, categories, schedules, reset }
}

module.exports = createFakes()
