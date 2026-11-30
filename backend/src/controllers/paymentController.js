const paymentService = require('../services/paymentService');
const { sendSuccess, sendError } = require('../utils/response');

class PaymentController {
  async getPaymentSettings(req, res, next) {
    try {
      const settings = await paymentService.getPublicPaymentSettings();
      return sendSuccess(res, settings);
    } catch (err) {
      next(err);
    }
  }

  async submitProof(req, res, next) {
    try {
      const customerId = req.user ? req.user.uid : null;
      const { orderId, upiReferenceNumber } = req.body;
      const orderAccessToken = (req.body && req.body.orderAccessToken) || req.headers['x-order-token'] || '';

      if (!req.file) {
        return sendError(res, 'SCREENSHOT_REQUIRED', 'Payment proof screenshot file is required.', null, 400);
      }

      const result = await paymentService.submitPaymentProof({
        orderId,
        upiReferenceNumber,
        fileBuffer: req.file.buffer,
        mimeType: req.file.mimetype,
        customerId,
        customerUser: req.user || null,
        orderAccessToken
      });

      return sendSuccess(res, result, 'Payment proof submitted. Staff will verify shortly.');
    } catch (err) {
      next(err);
    }
  }

  async getOrderPaymentStatus(req, res, next) {
    try {
      const orderAccessToken = (req.headers && req.headers['x-order-token']) || (req.query && req.query.token) || '';
      const statusData = await paymentService.getPaymentStatusForOrder(req.params.id, req.user || null, orderAccessToken);
      return sendSuccess(res, statusData);
    } catch (err) {
      next(err);
    }
  }
}

module.exports = new PaymentController();

