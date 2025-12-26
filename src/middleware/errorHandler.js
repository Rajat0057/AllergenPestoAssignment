const rateLimit = require('express-rate-limit');

// Rate limiting - 100 requests per minute
const rateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 2, // 100 requests per window
  message: {
    success: false,
    error: {
      message: 'Too many requests, please try again later.',
      code: 429
    }
  }
});

// Error handling middleware
const errorHandler = (err, req, res, next) => {
  console.error('Error:', err.message);

  const statusCode = err.statusCode || 500;
  const message = err.message || 'Internal server error';

  res.status(statusCode).json({
    success: false,
    error: {
      message: message,
      code: statusCode
    }
  });
};

// 404 Not Found handler
const notFoundHandler = (req, res) => {
  res.status(404).json({
    success: false,
    error: {
      message: `Route ${req.method} ${req.path} not found`,
      code: 404
    }
  });
};

module.exports = {
  rateLimiter,
  errorHandler,
  notFoundHandler
};

