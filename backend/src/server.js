import "dotenv/config";
import express from "express";
import cors from "cors";
import { connectDB } from "./config/db.js";
import appointmentsRouter from "./routes/appointments.js";

const app = express();

app.use(cors({
  origin: [
    "http://localhost:5173",
    "https://frontend-teal-psi-61.vercel.app/"
  ]
}));

app.use(express.json());

app.use("/api/appointments", appointmentsRouter);

const port = process.env.PORT || 3001;
await connectDB();
app.listen(port, () => console.log(`API rodando em http://localhost:${port}`));