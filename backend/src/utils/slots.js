export function minToHHMM(min) {
  const h = String(Math.floor(min / 60)).padStart(2, "0");
  const m = String(min % 60).padStart(2, "0");
  return `${h}:${m}`;
}

function getTodayBRT() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
}

function getNowMinutesBRT() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(new Date());
  const h = Number(parts.find((p) => p.type === "hour")?.value || 0);
  const m = Number(parts.find((p) => p.type === "minute")?.value || 0);
  return h * 60 + m;
}

export function buildFreeSlots({ barber, service, existingAppointments, date }) {
  const totalBlock = service.durationMin + (service.bufferMin || 0);
  const slots = [];

  const isToday = date === getTodayBRT();
  const nowMin = getNowMinutesBRT();

  for (
    let start = barber.workStartMin;
    start + totalBlock <= barber.workEndMin;
    start += barber.slotStepMin
  ) {
    if (isToday && start <= nowMin) continue;

    const end = start + totalBlock;

    const overlaps = existingAppointments.some((appt) => {
      if (appt.status === "cancelled") return false;
      const apptEnd = appt.endMin + (appt.delayMinutes || 0);
      return start < apptEnd && end > appt.startMin;
    });

    if (!overlaps) {
      slots.push({ startMin: start, endMin: end, label: minToHHMM(start) });
    }
  }

  return slots;
}