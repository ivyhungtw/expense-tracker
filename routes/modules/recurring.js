// Recurring schedule API routes (B1). Mounted at /api/recurring-schedules.
const express = require('express')
const router = express.Router()

const recurringController = require('../../controllers/recurringController')

router.get('/', recurringController.listSchedules)
router.post('/', recurringController.createSchedule)
router.get('/:id', recurringController.getSchedule)
router.put('/:id', recurringController.updateSchedule)

module.exports = router
