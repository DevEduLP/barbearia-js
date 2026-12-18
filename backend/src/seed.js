import "dotenv/config";
import { connectDB } from "./config/db.js";
import { Barber } from "./models/Barber.js";
import { Service } from "./models/Service.js";

await connectDB();

await Barber.deleteMany({});
await Service.deleteMany({});

const barbers = await Barber.insertMany([
  { name: "Rafael (Titular)", workStartMin: 540, workEndMin: 1125, slotStepMin: 45 }, // 09:00 - 18:45
  { name: "Lucas", workStartMin: 600, workEndMin: 1140, slotStepMin: 45 }             // 10:00 - 19:00
]);

const services = await Service.insertMany([
  { name: "Corte Masculino", durationMin: 45, bufferMin: 0, price: 45 },
  { name: "Barba", durationMin: 30, bufferMin: 5, price: 30 },
  { name: "Corte + Barba", durationMin: 75, bufferMin: 10, price: 70 }
]);

console.log("Seed concluído:", { barbers: barbers.length, services: services.length });
process.exit(0);