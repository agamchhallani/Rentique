function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'AUTH_REQUIRED',
        message: 'You must be authenticated to perform this operation.'
      });
    }

    const userRole = req.user.role || 'CUSTOMER';

    if (!allowedRoles.includes(userRole)) {
      return res.status(403).json({
        success: false,
        error: 'FORBIDDEN',
        message: `Access denied. Requires role: [${allowedRoles.join(', ')}]. Current role: ${userRole}`
      });
    }

    next();
  };
}

module.exports = {
  authorize,
  requireAdmin: authorize('ADMIN'),
  requireOwnerOrAdmin: authorize('ADMIN', 'OWNER', 'SELLER'),
  requireStaffOrAdmin: authorize('ADMIN', 'STAFF', 'OWNER', 'SELLER')
};
