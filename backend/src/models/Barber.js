import mongoose from "mongoose";

const BarberSchema = new mongoose.Schema({
  name: { type: String, required: true },
  active: { type: Boolean, default: true },
  workStartMin: { type: Number, default: 540 },
  workEndMin: { type: Number, default: 1140 }, // 19:00
  slotStepMin: { type: Number, default: 45 }
});

export const Barber = mongoose.model("Barber", BarberSchema);