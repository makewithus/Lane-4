const { body } = require('express-validator');

const registerValidator = [
  body('email').isEmail().normalizeEmail({ gmail_remove_dots: false }).withMessage('Valid email address is required'),
  body('password').isString().withMessage('Password must be a string').isLength({ min: 6 }).withMessage('Password must be at least 6 characters long'),
  body('displayName').isString().withMessage('Full name must be a string').trim().notEmpty().withMessage('Full name is required')
];

const loginValidator = [
  body().custom((value, { req }) => {
    if (req.body && typeof req.body.idToken === 'string' && req.body.idToken.trim()) return true;
    if (req.body && typeof req.body.email === 'string' && req.body.email.trim() && typeof req.body.password === 'string' && req.body.password) return true;
    throw new Error('Either email and password or valid ID token is required');
  })
];

const adminLoginValidator = [
  body().custom((value, { req }) => {
    if (req.body && typeof req.body.idToken === 'string' && req.body.idToken.trim()) return true;
    if (req.body && typeof req.body.email === 'string' && req.body.email.trim() && typeof req.body.password === 'string' && req.body.password) return true;
    throw new Error('Either administrator email and password or valid Firebase ID token is required');
  })
];

module.exports = {
  registerValidator,
  loginValidator,
  adminLoginValidator
};

