// backend/src/models/Service.js
import mongoose from "mongoose";

const ServiceSchema = new mongoose.Schema({
  name: { type: String, required: true },
  durationMin: { type: Number, default: 45 }, // corte masculino padrão
  bufferMin: { type: Number, default: 0 },    // margem opcional extra
  price: { type: Number, required: true }
});

export const Service = mongoose.model("Service", ServiceSchema);