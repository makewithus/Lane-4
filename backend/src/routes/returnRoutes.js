const express = require('express');
const router = express.Router();
const returnController = require('../controllers/returnController');
const { authenticate, optionalAuthenticate } = require('../middleware/authenticate');
const { body } = require('express-validator');
const { validateRequest } = require('../middleware/validateRequest');

router.post(
  '/',
  optionalAuthenticate,
  [
    body('orderId').isString().withMessage('Order ID must be a string').trim().notEmpty().withMessage('Order ID is required'),
    body('reason').isString().withMessage('Return reason must be a string').trim().notEmpty().withMessage('Return reason is required'),
    body('upiIdForRefund').isString().withMessage('UPI ID for refund must be a string').trim().notEmpty().withMessage('UPI ID for refund is required'),
    body('comments').optional({ nullable: true }).isString().isLength({ max: 2000 }).withMessage('Comments must be a string under 2000 characters')
  ],
  validateRequest,
  returnController.submitReturn
);

router.get('/my-returns', authenticate, returnController.getMyReturns);

module.exports = router;

