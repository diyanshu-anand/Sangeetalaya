
import express from "express";
import authMiddleware from "../middleware/auth.js";

import {
  getNotes,
  getNoteById,
  createNote,
  updateNote,
  deleteNote,
} from "../controllers/noteControllers.js";

const router = express.Router();

router.use(authMiddleware);

router.get("/", getNotes);
router.get("/:id", getNoteById);
router.post("/", createNote);
router.patch("/:id", updateNote);
router.delete("/:id", deleteNote);

export default router;
