const { config } = require('../config/environment');
const { logger } = require('../utils/logger');
const { sendError } = require('../utils/response');

function errorHandler(err, req, res, next) {
  if (err.name === 'MulterError') {
    logger.warn('Upload Error', { code: err.code, message: err.message, path: req.originalUrl });
    if (err.code === 'LIMIT_FILE_SIZE') {
      return sendError(res, 'FILE_TOO_LARGE', 'Uploaded image exceeds maximum size of 5 MB.', null, 400);
    }
    return sendError(res, 'UPLOAD_ERROR', err.message, null, 400);
  }

  const statusCode = err.statusCode || err.status || 500;
  if (statusCode >= 500) {
    logger.error('Unhandled Server Error', err);
  } else {
    logger.warn(`Client Request Error (${statusCode})`, {
      code: err.code,
      message: err.message,
      path: req.originalUrl
    });
  }

  const isProd5xx = statusCode >= 500 && config.env === 'production';
  const message = isProd5xx ? 'Internal Server Error' : (err.message || 'Internal Server Error');
  const code = err.code || (statusCode >= 500 ? 'INTERNAL_SERVER_ERROR' : 'BAD_REQUEST');

  return sendError(res, code, message, null, statusCode);
}

module.exports = {
  errorHandler
};

