const sanitizeUser = (user) => {
  if (!user) {
    return null;
  }

  const userId = user.id || user._id;

  return {
    id: userId ? String(userId) : undefined,
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
};

module.exports = sanitizeUser;
