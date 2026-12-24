 import express from "express";
  import {
    getNotes,
    getNoteById,
    createNote,
    updateNote,
    deleteNote,
  } from "../controllers/noteControllers.js";
  import { protect } from "../middleware/auth.js";

  const router = express.Router();

  router.route("/").get(protect, getNotes).post(protect, createNote);
  router.route("/:id").get(protect, getNoteById).patch(protect,
  updateNote).delete(protect, deleteNote);

  export default router;