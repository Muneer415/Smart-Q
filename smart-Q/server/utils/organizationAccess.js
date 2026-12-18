export const assertOrganizationAccess = (user, organizationId, branchId) => {
  if (user.role === 'super_admin') return;
  if (user.role === 'customer') return;

  if (!user.organization || user.organization.toString() !== organizationId.toString()) {
    const error = new Error('You do not have access to this organization');
    error.status = 403;
    throw error;
  }

  if (
    user.role === 'staff' &&
    branchId &&
    (!user.branch || user.branch.toString() !== branchId.toString())
  ) {
    const error = new Error('You do not have access to this branch');
    error.status = 403;
    throw error;
  }
};
