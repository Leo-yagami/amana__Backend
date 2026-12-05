const PERMISSIONS = {
  // Families
  'families:read': ['super_admin', 'admin', 'staff'],
  'families:create': ['super_admin', 'admin', 'staff'],
  'families:update': ['super_admin', 'admin', 'staff'], // Note: Staff edit restricted by selfOrStaffEdit middleware
  'families:delete': ['super_admin'],
  
  // Donors
  'donors:read': ['super_admin', 'admin', 'staff'],
  'donors:create': ['super_admin', 'admin', 'staff'],
  'donors:update': ['super_admin', 'admin'],
  'donors:delete': ['super_admin'],
  'donors:read_own': ['donor'],
  
  // Donations
  'donations:read': ['super_admin', 'admin', 'staff'],
  'donations:create': ['super_admin', 'admin', 'staff'],
  'donations:update': ['super_admin', 'admin', 'staff'], // Note: Staff edit restricted
  'donations:delete': ['super_admin'],
  'donations:read_own': ['donor'],
  
  // Events
  'events:read': ['super_admin', 'admin', 'staff', 'donor'],
  'events:create': ['super_admin', 'admin'],
  'events:update': ['super_admin', 'admin'],
  'events:delete': ['super_admin'],
  
  // Support
  'support:read': ['super_admin', 'admin', 'staff'],
  'support:create': ['super_admin', 'admin', 'staff'],
  'support:update': ['super_admin', 'admin', 'staff'], // Note: Staff edit restricted
  'support:delete': ['super_admin'],
  
  // Admin & Settings
  'dashboard:view_full': ['super_admin', 'admin'],
  'dashboard:view_limited': ['super_admin', 'admin', 'staff'],
  'reports:view': ['super_admin', 'admin'],
  'users:manage': ['super_admin', 'admin'],
};

// Check if a role has a specific permission
const roleHasPermission = (role, permission) => {
  if (role === 'super_admin') return true;
  const rolesWithPermission = PERMISSIONS[permission];
  if (!rolesWithPermission) return false;
  return rolesWithPermission.includes(role);
};

// Computes the full list of permissions for a user
const computeUserPermissions = (user) => {
  if (!user || !user.role) return [];
  if (user.role === 'super_admin') {
    return Object.keys(PERMISSIONS);
  }
  const perms = [];
  Object.keys(PERMISSIONS).forEach(perm => {
    if (PERMISSIONS[perm].includes(user.role)) {
      perms.push(perm);
    }
  });
  // Add per-user overrides if any exist
  if (user.permissions && user.permissions.length > 0) {
    user.permissions.forEach(p => {
      if (!perms.includes(p)) perms.push(p);
    });
  }
  return perms;
};

// Middleware to check if user has one of the allowed roles
const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !req.user.role) {
      return res.status(403).json({ message: 'Forbidden: No role assigned' });
    }

    if (req.user.role === 'super_admin') {
      return next();
    }
    
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Forbidden: Insufficient role' });
    }
    
    next();
  };
};

// Middleware to check if user has a specific permission
const authorizePermission = (permission) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(403).json({ message: 'Forbidden: Not authenticated' });
    }

    if (req.user.role === 'super_admin') {
      return next();
    }

    const hasPerm = roleHasPermission(req.user.role, permission) || 
                    (req.user.permissions && req.user.permissions.includes(permission));
                    
    if (!hasPerm) {
      return res.status(403).json({ message: `Forbidden: Missing permission ${permission}` });
    }
    
    next();
  };
};

// Middleware to enforce that staff can only edit/delete records they created
// Admins and Super Admins bypass this check.
// Requires the Model to be passed in, and req.params.id to be the document ID
const authorizeSelfOrAdmin = (Model) => {
  return async (req, res, next) => {
    if (!req.user) return res.status(401).json({ message: 'Not authenticated' });
    
    // Super admins and admins can edit anything
    if (['super_admin', 'admin'].includes(req.user.role)) {
      return next();
    }
    
    try {
      const doc = await Model.findById(req.params.id);
      if (!doc) {
        return res.status(404).json({ message: 'Resource not found' });
      }
      
      // If document has no createdBy, fallback to rejecting staff edits to be safe,
      // or allow it. We'll reject it to be safe, unless we specifically want to allow.
      if (!doc.createdBy) {
        return res.status(403).json({ message: 'Forbidden: Legacy records without creator cannot be edited by staff' });
      }
      
      if (doc.createdBy.toString() !== req.user._id.toString()) {
        return res.status(403).json({ message: 'Forbidden: You can only modify records you created' });
      }
      
      // Attach the fetched doc to req so downstream route handlers don't need to fetch it again
      req.requestedDoc = doc;
      next();
    } catch (error) {
      res.status(500).json({ message: 'Server error while checking permissions' });
    }
  };
};

module.exports = {
  PERMISSIONS,
  roleHasPermission,
  computeUserPermissions,
  authorizeRoles,
  authorizePermission,
  authorizeSelfOrAdmin
};
