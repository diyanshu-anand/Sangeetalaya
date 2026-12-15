  import express from "express";
  import TablaBooking from "../models/TablaBooking.js";
  import { protect } from "../middleware/auth.js";

  const router = express.Router();

  // GET /api/tabla/slots - Get dynamic prices for upcoming slots
  router.get("/slots", protect, async (req, res) => {
    try {
      const slots = await TablaBooking.find({ date: { $gte: new Date() }
  });
  
      const formattedSlots = slots.map(slot => {
        const bookedCount = slot.bookedStudents.length;
        // Formula: BasePrice * (1 + (Booked / Max) * 0.5)
        // If 0 booked, price is 500. If full (5/5), price is 750.
        const currentPrice = slot.basePrice * (1 + (bookedCount /
  slot.maxCapacity) * 0.5);

        return {
          ...slot.toObject(),
          currentPrice: Math.round(currentPrice),
          availableSpots: slot.maxCapacity - bookedCount
        };
      });

      res.json(formattedSlots);
    } catch (err) {
      res.status(500).json({ error: "Failed to fetch slots" });
    }
  });

  // POST /api/tabla/book - Book a slot
  router.post("/book", protect, async (req, res) => {
    try {
      const { slotId } = req.body;
      const slot = await TablaBooking.findById(slotId);

      if (!slot) return res.status(404).json({ error: "Slot not found" });
      if (slot.bookedStudents.length >= slot.maxCapacity) {
        return res.status(400).json({ error: "Slot is full" });
      }
      if (slot.bookedStudents.includes(req.user._id)) {
        return res.status(400).json({ error: "Already booked this slot"
  });
      }

      slot.bookedStudents.push(req.user._id);
      await slot.save();

      res.json({ message: "Booking successful" });
    } catch (err) {
      res.status(500).json({ error: "Booking failed" });
    }
  });

  export default router;