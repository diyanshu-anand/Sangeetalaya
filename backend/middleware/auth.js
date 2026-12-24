
import jwt from "jsonwebtoken";
import User from "../models/User.js";

// ========================================
// DATABASE-BACKED AUTHENTICATION MIDDLEWARE
// ========================================
const authenticateUser = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        // Check Authorization header
        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return res.status(401).json({
                error: "No token provided",
            });
        }

        const token = authHeader.split(" ")[1];

        if (!token) {
            return res.status(401).json({
                error: "No token provided",
            });
        }

        // Verify JWT
        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        // Fetch the latest user from MongoDB
        const user = await User.findById(decoded.id)
            .select("-passwordHash");

        // Reject deleted or unavailable users
        if (!user) {
            return res.status(401).json({
                error: "User no longer exists",
            });
        }

        // Attach database user to request
        // Both req.user.id and req.user._id remain available.
        req.user = user;

        return next();

    } catch (error) {
        console.error(
            "Authentication middleware error:",
            error.message
        );

        return res.status(401).json({
            error: "Invalid or expired token",
        });
    }
};

// ========================================
// DEFAULT AUTH MIDDLEWARE
// Used by existing authMiddleware imports
// ========================================
export default authenticateUser;

// ========================================
// PROTECT MIDDLEWARE
// Used by existing protect imports
// ========================================
export const protect = authenticateUser;
