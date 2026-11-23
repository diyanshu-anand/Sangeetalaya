// Use AFTER protect:  router.post("/x", protect, requireRole("TEACHER", "ADMIN"), handler)
export const requireRole = (...roles) => (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
        return res.status(403).json({ error: "Not allowed" });
    }
    next();
};
