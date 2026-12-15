  import mongoose from "mongoose";

  const tablaBookingSchema = new mongoose.Schema({
    date: { type: Date, required: true, index: true },
    dayOfWeek: { type: String, required: true }, // e.g., "Monday"
    bookedStudents: [{ type: mongoose.Schema.Types.ObjectId, ref: "User"
  }],
    maxCapacity: { type: Number, default: 5 },
    basePrice: { type: Number, default: 500 }, // 2000 per month / 4 days
  });

  export default mongoose.model("TablaBooking", tablaBookingSchema);