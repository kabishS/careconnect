function sanitizeStr(val, maxLen = 2000) {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function requireFields(fields) {
  return (req, res, next) => {
    for (const field of fields) {
      const value = req.body?.[field];
      if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) {
        return res.status(400).json({ error: `Field '${field}' is required` });
      }
    }
    next();
  };
}

module.exports = { sanitizeStr, requireFields };
