import { validationResult } from 'express-validator';

const validateRequest = (req, res, next) => {
  const result = validationResult(req);
  if (!result.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: result.array()[0].msg,
      errors: result.array().map(({ path, msg }) => ({ field: path, message: msg }))
    });
  }
  next();
};

export default validateRequest;
