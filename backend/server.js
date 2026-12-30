  import "./env.js";
  import express from "express";
  import mongoose from "mongoose";
  import dotenv from "dotenv";
  import cors from "cors";
  import validator from "validator";


  import router from "./routes/auth.js";
  import courseRoutes from "./routes/courses.js";
  import paymentrouter from "./routes/payments.js";
  import noteRoutes from "./routes/notes.js";
  import liveRoutes from "./routes/live.js";
  import { startLiveClassFinalizer } from "./utils/liveClassService.js";
  import tablaRoutes from "./routes/tabla.js";
  import userRoutes from "./routes/users.js";
  import batchRoutes from "./routes/batches.js";
  dotenv.config();

  const app = express();

  app.use(express.json({ limit: "10mb" }));
  app.use(cors({
    origin: [
        "http://localhost:3000",
        "http://localhost:3001",
        "http://localhost:3002",
        "http://localhost:3003",
        "https://sangeetalaya-1.onrender.com"
    ],
    credentials: true
    }));

  app.get("/", (req, res) => {
      res.send("Ecosystem being prepared");
  });

  app.use("/api/auth", router);
  app.use("/api/courses", courseRoutes);
  app.use("/api/payments", paymentrouter);
  app.use("/api/notes", noteRoutes);
  app.use("/api/live", liveRoutes);
  app.use("/api/tabla", tablaRoutes);  // <-- ADD THIS LINE
  app.use("/api/users", userRoutes);
  app.use("/api/batches", batchRoutes);


  mongoose.connect(process.env.MONGO_URI)
      .then(() => console.log("MongoDB Connected"))
      .catch((err) => console.log(err));

  const PORT = process.env.PORT || 5000;

  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    startLiveClassFinalizer();
    console.log("Live class finalizer started");
});