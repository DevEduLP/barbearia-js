import { Router } from "express";
import { Barber } from "../models/Barber.js";
import { Service } from "../models/Service.js";
import { Appointment } from "../models/Appointment.js";
import { buildFreeSlots } from "../utils/slots.js";

const router = Router();

function requireAdmin(req, res, next) {
  const token = req.headers["x-admin-token"];
  if (!token || token !== process.env.ADMIN_PASSWORD) {
    return res.status(401).json({ error: "Senha incorreta ou sessão expirada." });
  }
  next();
}

router.post("/admin/login", (req, res) => {
  const { password } = req.body;
  if (!password || password !== process.env.ADMIN_PASSWORD) {
    return res.status(401).json({ error: "Senha incorreta." });
  }
  res.json({ ok: true, token: password });
});

router.get("/meta", async (_req, res) => {
  const [barbers, services] = await Promise.all([
    Barber.find({ active: true }),
    Service.find({})
  ]);
  res.json({ barbers, services });
});

router.get("/slots", async (req, res) => {
  const { barberId, serviceId, date } = req.query;
  const [barber, service] = await Promise.all([
    Barber.findById(barberId),
    Service.findById(serviceId)
  ]);
  if (!barber || !service) return res.status(404).json({ error: "Dados inválidos" });

  const existing = await Appointment.find({ barberId, date });
  const slots = buildFreeSlots({
    barber,
    service,
    existingAppointments: existing,
    date
  });
  res.json({ slots });
});

router.get("/", requireAdmin, async (req, res) => {
  const filter = req.query.date ? { date: req.query.date } : {};
  const list = await Appointment.find(filter)
    .populate("barberId", "name")
    .populate("serviceId", "name durationMin bufferMin")
    .sort({ startMin: 1 });
  res.json(list);
});

router.post("/", async (req, res) => {
  const { barberId, serviceId, clientName, clientPhone, date, startMin } = req.body;
  const [barber, service] = await Promise.all([
    Barber.findById(barberId),
    Service.findById(serviceId)
  ]);
  if (!barber || !service) return res.status(400).json({ error: "Barbeiro ou serviço inválido" });

  const endMin = startMin + service.durationMin + (service.bufferMin || 0);
  const existing = await Appointment.find({ barberId, date });
  const conflict = existing.some((a) => {
    if (a.status === "cancelled") return false;
    return startMin < a.endMin + (a.delayMinutes || 0) && endMin > a.startMin;
  });

  if (conflict) return res.status(409).json({ error: "Horário já ocupado" });

  const created = await Appointment.create({
  barberId,
  serviceId,
  clientName,
  clientPhone,
  date,
  startMin,
  endMin,
  status: "pending"
});

await sendTelegramMessage(
  `Novo agendamento pendente!\n` +
  `Cliente: ${clientName}\n` +
  `WhatsApp: ${clientPhone}\n` +
  `Serviço: ${service.name} (${service.durationMin} min)\n` +
  `Barbeiro: ${barber.name}\n` +
  `Data: ${date} às ${minToHHMM(startMin)}`
);

res.status(201).json(created);
});

router.patch("/:id/delay", requireAdmin, async (req, res) => {
  const addMin = Number(req.body.addMin || 15);
  const appt = await Appointment.findByIdAndUpdate(
    req.params.id,
    { $inc: { delayMinutes: addMin }, status: "in_progress" },
    { new: true }
  );
  res.json(appt);
});

router.patch("/:id/status", requireAdmin, async (req, res) => {
  const appt = await Appointment.findByIdAndUpdate(
    req.params.id,
    { status: req.body.status },
    { new: true }
  );
  res.json(appt);
});

router.patch("/:id/confirm", requireAdmin, async (req, res) => {
  const appt = await Appointment.findByIdAndUpdate(
    req.params.id,
    { status: "scheduled" },
    { new: true }
  )
    .populate("barberId", "name")
    .populate("serviceId", "name durationMin");

  if (!appt) return res.status(404).json({ error: "Agendamento não encontrado" });
  res.json(appt);
});

router.patch("/:id/reschedule", requireAdmin, async (req, res) => {
  const { date, startMin } = req.body;
  const appt = await Appointment.findById(req.params.id).populate("serviceId");
  if (!appt) return res.status(404).json({ error: "Agendamento não encontrado" });

  const duration = appt.serviceId?.durationMin || 45;
  const buffer = appt.serviceId?.bufferMin || 0;
  const nextStart = Number(startMin);
  const nextEnd = nextStart + duration + buffer;

  const existing = await Appointment.find({
    barberId: appt.barberId,
    date,
    _id: { $ne: appt._id }
  });

  const conflict = existing.some((a) => {
    if (a.status === "cancelled") return false;
    return nextStart < a.endMin + (a.delayMinutes || 0) && nextEnd > a.startMin;
  });

  if (conflict) return res.status(409).json({ error: "Conflito com outro horário" });

  appt.date = date;
  appt.startMin = nextStart;
  appt.endMin = nextEnd;
  appt.delayMinutes = 0;
  appt.status = "scheduled";
  await appt.save();

  res.json(appt);
});

router.patch("/services/:id/buffer", requireAdmin, async (req, res) => {
  const bufferMin = Math.max(0, Number(req.body.bufferMin || 0));
  const updated = await Service.findByIdAndUpdate(
    req.params.id,
    { bufferMin },
    { new: true }
  );
  if (!updated) return res.status(404).json({ error: "Serviço não encontrado" });
  res.json(updated);
});

function minToHHMM(min) {
  const h = String(Math.floor(min / 60)).padStart(2, "0");
  const m = String(min % 60).padStart(2, "0");
  return `${h}:${m}`;
}

async function sendTelegramMessage(text) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return;

  try {
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text })
    });
  } catch (err) {
    console.error("Erro ao enviar Telegram:", err.message);
  }
}

export default router;