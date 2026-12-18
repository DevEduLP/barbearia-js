// backend/src/models/Appointment.js
import mongoose from "mongoose";

const AppointmentSchema = new mongoose.Schema(
  {
    barberId: { type: mongoose.Schema.Types.ObjectId, ref: "Barber", required: true },
    serviceId: { type: mongoose.Schema.Types.ObjectId, ref: "Service", required: true },
    clientName: { type: String, required: true },
    clientPhone: { type: String, required: true },
    date: { type: String, required: true }, // "YYYY-MM-DD"
    startMin: { type: Number, required: true },
    endMin: { type: Number, required: true },
    status: {
      type: String,
      enum: ["pending", "scheduled", "in_progress", "done", "cancelled"],
      default: "pending"
    },
    delayMinutes: { type: Number, default: 0 }
  },
  { timestamps: true }
);

export const Appointment = mongoose.model("Appointment", AppointmentSchema);