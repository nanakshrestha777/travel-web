import { Router } from 'express';
import { authenticate } from '../../lib/auth.js';
import bookings from './bookings.js';
import enquiries from './enquiries.js';
import payments from './payments.js';
import proposals from './proposals.js';
import resources from './resources.js';
import users, { auditEvents } from './users.js';

const router = Router();
router.use(authenticate);
router.use('/enquiries', enquiries);
router.use('/proposals', proposals);
router.use('/bookings', bookings);
router.use('/payments', payments);
router.use('/audit-events', auditEvents);
router.use('/users', users);
router.use(resources);

export default router;
