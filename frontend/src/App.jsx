import { useEffect, useState } from "react";

const API =
  import.meta.env.VITE_API_URL || "http://localhost:3001/api/appointments";
const BARBER_WA = (import.meta.env.VITE_BARBER_WHATSAPP || "").replace(/\D/g, "");

function formatMin(min) {
  const h = String(Math.floor(min / 60)).padStart(2, "0");
  const m = String(min % 60).padStart(2, "0");
  return `${h}:${m}`;
}

function formatPhoneBR(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.startsWith("55")) return digits;
  return `55${digits}`;
}

function getTodayBRT() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
}

const STATUS_LABEL = {
  pending: { text: "Pendente", bg: "#fef3c7", color: "#92400e", border: "#fcd34d" },
  scheduled: { text: "Agendado", bg: "#dbeafe", color: "#1e40af", border: "#93c5fd" },
  in_progress: { text: "Em atendimento", bg: "#ffedd5", color: "#9a3412", border: "#fdba74" },
  done: { text: "Concluído", bg: "#dcfce7", color: "#166534", border: "#86efac" },
  cancelled: { text: "Cancelado", bg: "#fee2e2", color: "#991b1b", border: "#fca5a5" }
};

export default function App() {
  const [view, setView] = useState("client");
  const [logoOk, setLogoOk] = useState(true);

  const [barbers, setBarbers] = useState([]);
  const [services, setServices] = useState([]);

  // Cliente
  const [barberId, setBarberId] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [date, setDate] = useState(getTodayBRT);
  const [slots, setSlots] = useState([]);
  const [selectedStart, setSelectedStart] = useState(null);
  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [confirmation, setConfirmation] = useState(null);

  // Painel do barbeiro
  const [agendaDate, setAgendaDate] = useState(getTodayBRT);
  const [agendaBarberFilter, setAgendaBarberFilter] = useState("all");
  const [agenda, setAgenda] = useState([]);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [reschedulingId, setReschedulingId] = useState(null);
  const [rescheduleDate, setRescheduleDate] = useState(getTodayBRT);
  const [rescheduleTime, setRescheduleTime] = useState("09:00");

  // Auth
  const [adminToken, setAdminToken] = useState(() => localStorage.getItem("barber_token") || "");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");

  async function loadMeta() {
    const r = await fetch(`${API}/meta`);
    if (!r.ok) throw new Error(`Erro /meta: ${r.status}`);
    const data = await r.json();
    setBarbers(data.barbers || []);
    setServices(data.services || []);
    if (data.barbers?.[0] && !barberId) setBarberId(data.barbers[0]._id);
    if (data.services?.[0] && !serviceId) setServiceId(data.services[0]._id);
  }

  async function loadSlots(bId = barberId, sId = serviceId, d = date) {
    if (!bId || !sId || !d) return;
    setLoadingSlots(true);
    setErrorMsg("");
    try {
      const res = await fetch(`${API}/slots?barberId=${bId}&serviceId=${sId}&date=${d}`);
      if (!res.ok) throw new Error(`Erro ao carregar horários (${res.status})`);
      const data = await res.json();
      setSlots(data.slots || []);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoadingSlots(false);
    }
  }

  async function handleAdminLogin(e) {
    e.preventDefault();
    setLoginError("");
    const res = await fetch(`${API}/admin/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: loginPassword })
    });
    const data = await res.json();
    if (!res.ok) {
      setLoginError(data.error || "Senha inválida.");
      return;
    }
    localStorage.setItem("barber_token", data.token);
    setAdminToken(data.token);
    setLoginPassword("");
  }

  function handleAdminLogout() {
    localStorage.removeItem("barber_token");
    setAdminToken("");
    setAgenda([]);
  }

  async function loadAgenda(d = agendaDate, token = adminToken) {
    if (!token) return;
    try {
      const res = await fetch(`${API}?date=${d}`, {
        headers: { "x-admin-token": token }
      });
      if (res.status === 401) {
        handleAdminLogout();
        return;
      }
      if (!res.ok) throw new Error(`Erro ao carregar agenda (${res.status})`);
      setAgenda(await res.json());
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  useEffect(() => {
    loadMeta().catch((err) => setErrorMsg(err.message));
  }, []);

  useEffect(() => {
    setSelectedStart(null);
    loadSlots();
  }, [barberId, serviceId, date]);

  useEffect(() => {
    if (adminToken) loadAgenda(agendaDate, adminToken);
  }, [agendaDate, adminToken]);

  async function handleBook(e) {
    e.preventDefault();
    if (selectedStart === null) {
      setErrorMsg("Escolhe um horário livre antes de confirmar.");
      return;
    }

    setErrorMsg("");
    try {
      const res = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          barberId,
          serviceId,
          date,
          startMin: selectedStart,
          clientName: clientName.trim(),
          clientPhone: clientPhone.trim()
        })
      });

      const body = await res.json();
      if (!res.ok) {
        setErrorMsg(body.error || "Não foi possível agendar.");
        return;
      }

      const barberName = barbers.find((b) => b._id === barberId)?.name || "";
      const serviceName = services.find((s) => s._id === serviceId)?.name || "";

      setConfirmation({
        clientName: clientName.trim(),
        clientPhone: clientPhone.trim(),
        barberName,
        serviceName,
        date,
        time: formatMin(selectedStart)
      });

      setClientName("");
      setClientPhone("");
      setSelectedStart(null);
      await loadSlots();
      await loadAgenda();
    } catch {
      setErrorMsg("Falha de ligação com a API.");
    }
  }

  async function addDelay(id) {
    await fetch(`${API}/${id}/delay`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "x-admin-token": adminToken },
      body: JSON.stringify({ addMin: 15 })
    });
    await loadAgenda();
    await loadSlots();
  }

  async function updateStatus(id, status) {
    await fetch(`${API}/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "x-admin-token": adminToken },
      body: JSON.stringify({ status })
    });
    await loadAgenda();
    await loadSlots();
  }

  async function confirmAndOpenWhatsApp(appt) {
    const res = await fetch(`${API}/${appt._id}/confirm`, {
      method: "PATCH",
      headers: { "x-admin-token": adminToken }
    });
    if (!res.ok) return;

    await loadAgenda();
    await loadSlots();

    const msg = `Olá ${appt.clientName}, tudo bem? O teu horário no Bem Estar está CONFIRMADO para ${appt.date} às ${formatMin(appt.startMin)} (${appt.serviceId?.name}). Até já!`;
    window.open(
      `https://wa.me/${formatPhoneBR(appt.clientPhone)}?text=${encodeURIComponent(msg)}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  async function handleReschedule(id) {
    const [hh, mm] = rescheduleTime.split(":").map(Number);
    const startMin = (hh || 9) * 60 + (mm || 0);
    setErrorMsg("");
    const res = await fetch(`${API}/${id}/reschedule`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "x-admin-token": adminToken },
      body: JSON.stringify({ date: rescheduleDate, startMin })
    });
    const body = await res.json();
    if (!res.ok) {
      setErrorMsg(body.error || "Não foi possível remarcar.");
      return;
    }
    setReschedulingId(null);
    await loadAgenda();
    await loadSlots();
  }

  async function handleBufferChange(srvId, bufferMin) {
    const res = await fetch(`${API}/services/${srvId}/buffer`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "x-admin-token": adminToken },
      body: JSON.stringify({ bufferMin: Number(bufferMin) })
    });
    if (res.ok) {
      await loadMeta();
      await loadSlots();
    }
  }

  const filteredAgenda = agenda.filter((a) =>
    agendaBarberFilter === "all" ? true : a.barberId?._id === agendaBarberFilter
  );

  function copyDaySummary() {
    const lines = filteredAgenda.map(
      (a) =>
        `${formatMin(a.startMin)} - ${a.clientName} (${a.serviceId?.name || "Serviço"}) [${
          STATUS_LABEL[a.status]?.text || a.status
        }]`
    );
    const text = `Agenda Bem Estar — ${agendaDate}:\n${lines.length ? lines.join("\n") : "Sem agendamentos."}`;
    navigator.clipboard?.writeText(text);
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2000);
  }

  const barberNotifyHref =
    confirmation && BARBER_WA
      ? `https://wa.me/${BARBER_WA}?text=${encodeURIComponent(
          `Novo agendamento (Bem Estar): ${confirmation.clientName} (${confirmation.clientPhone}) — ${confirmation.serviceName} com ${confirmation.barberName} em ${confirmation.date} às ${confirmation.time}.`
        )}`
      : null;

  return (
    <div style={styles.page}>
      <header style={styles.header}>
        <div style={styles.brandStack}>
          {logoOk ? (
            <img
              src="/bem-estar.png"
              alt="Logo Bem Estar"
              style={styles.logo}
              onError={() => setLogoOk(false)}
            />
          ) : (
            <div style={styles.logoFallback}>BE</div>
          )}
          <p style={styles.subtitle}>agendamento online</p>
        </div>

        <nav style={styles.tabs}>
          <button
            type="button"
            onClick={() => setView("client")}
            style={view === "client" ? styles.tabActive : styles.tab}
          >
            Cliente
          </button>
          <button
            type="button"
            onClick={() => setView("barber")}
            style={view === "barber" ? styles.tabActive : styles.tab}
          >
            Painel do Barbeiro
          </button>
        </nav>
      </header>

      {errorMsg && <div style={styles.alert}>{errorMsg}</div>}

      {view === "client" ? (
        <main style={styles.card}>
          {confirmation ? (
            <div>
              <h2 style={styles.cardTitle}>Agendamento solicitado</h2>
              <p style={{ color: "#374151", lineHeight: 1.5 }}>
                <strong style={styles.strongText}>{confirmation.clientName}</strong>, o teu horário com{" "}
                <strong style={styles.strongText}>{confirmation.barberName}</strong> para{" "}
                <strong style={styles.strongText}>{confirmation.serviceName}</strong> no dia{" "}
                <strong style={styles.strongText}>{confirmation.date}</strong> às{" "}
                <strong style={styles.strongText}>{confirmation.time}</strong> foi enviado para aprovação do Bem Estar.
              </p>

              <div style={{ display: "flex", gap: 10, marginTop: 18, flexWrap: "wrap" }}>
                {barberNotifyHref && (
                  <a
                    href={barberNotifyHref}
                    target="_blank"
                    rel="noreferrer"
                    style={styles.whatsappBtn}
                  >
                    Avisar no WhatsApp
                  </a>
                )}
                <a
                  href={`https://wa.me/${formatPhoneBR(confirmation.clientPhone)}?text=${encodeURIComponent(
                    `Olá! Solicitei um agendamento no Bem Estar: ${confirmation.serviceName} com ${confirmation.barberName} no dia ${confirmation.date} às ${confirmation.time}.`
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  style={styles.secondaryLink}
                >
                  Guardar comprovante
                </a>
                <button
                  type="button"
                  onClick={() => setConfirmation(null)}
                  style={styles.secondaryBtn}
                >
                  Novo agendamento
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleBook} style={{ display: "grid", gap: 16 }}>
              <div style={styles.field}>
                <label style={styles.label}>1. Escolhe o profissional</label>
                <select
                  style={styles.input}
                  value={barberId}
                  onChange={(e) => setBarberId(e.target.value)}
                >
                  {barbers.map((b) => (
                    <option key={b._id} value={b._id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div style={styles.field}>
                <label style={styles.label}>2. Escolhe o serviço</label>
                <select
                  style={styles.input}
                  value={serviceId}
                  onChange={(e) => setServiceId(e.target.value)}
                >
                  {services.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.name} — {s.durationMin} min
                      {s.bufferMin ? ` (+${s.bufferMin}m margem)` : ""} • R$ {s.price}
                    </option>
                  ))}
                </select>
              </div>

              <div style={styles.field}>
                <label style={styles.label}>3. Escolhe o dia</label>
                <input
                  style={styles.input}
                  type="date"
                  min={getTodayBRT()}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>

              <div style={styles.field}>
                <label style={styles.label}>4. Horários disponíveis</label>
                {loadingSlots ? (
                  <p style={styles.muted}>A carregar horários...</p>
                ) : slots.length === 0 ? (
                  <p style={styles.muted}>Nenhum horário livre para essa data.</p>
                ) : (
                  <div style={styles.slotGrid}>
                    {slots.map((slot) => {
                      const active = selectedStart === slot.startMin;
                      return (
                        <button
                          key={slot.startMin}
                          type="button"
                          onClick={() => setSelectedStart(slot.startMin)}
                          style={active ? styles.slotActive : styles.slot}
                        >
                          {slot.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div style={styles.row2}>
                <div style={styles.field}>
                  <label style={styles.label}>O teu nome</label>
                  <input
                    style={styles.input}
                    placeholder="Ex.: João Silva"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    required
                  />
                </div>
                <div style={styles.field}>
                  <label style={styles.label}>WhatsApp</label>
                  <input
                    style={styles.input}
                    placeholder="(49) 99999-9999"
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                    required
                  />
                </div>
              </div>

              <button type="submit" style={styles.primaryBtn}>
                Confirmar Agendamento
              </button>
            </form>
          )}
        </main>
      ) : !adminToken ? (
        <main style={styles.card}>
          <h2 style={styles.cardTitle}>Acesso do Painel</h2>
          <p style={styles.muted}>Introduz a senha para visualizar e gerir a agenda do dia.</p>

          <form onSubmit={handleAdminLogin} style={{ display: "grid", gap: 12, marginTop: 16 }}>
            <input
              type="password"
              style={styles.input}
              placeholder="Senha do painel"
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              required
            />
            {loginError && <div style={styles.alert}>{loginError}</div>}
            <button type="submit" style={styles.primaryBtn}>
              Entrar no Painel
            </button>
          </form>
        </main>
      ) : (
        <main style={styles.card}>
          <div style={styles.agendaHeader}>
            <div>
              <h2 style={styles.cardTitle}>Agenda do Dia</h2>
              <p style={styles.muted}>{filteredAgenda.length} cliente(s) listado(s)</p>
            </div>

            <div style={styles.filters}>
              <input
                type="date"
                style={styles.inputSmall}
                value={agendaDate}
                onChange={(e) => setAgendaDate(e.target.value)}
              />
              <select
                style={styles.inputSmall}
                value={agendaBarberFilter}
                onChange={(e) => setAgendaBarberFilter(e.target.value)}
              >
                <option value="all">Todos os profissionais</option>
                {barbers.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <button type="button" onClick={copyDaySummary} style={styles.secondaryBtn}>
                {copiedSummary ? "Copiado!" : "Copiar resumo"}
              </button>
              <button type="button" onClick={handleAdminLogout} style={styles.secondaryBtn}>
                Sair
              </button>
            </div>
          </div>

          <div style={styles.bufferBar}>
            <span style={styles.muted}>Margem de conversa por serviço:</span>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 6 }}>
              {services.map((s) => (
                <label key={s._id} style={styles.bufferChip}>
                  <span>{s.name} ({s.durationMin}m):</span>
                  <select
                    value={s.bufferMin || 0}
                    onChange={(e) => handleBufferChange(s._id, e.target.value)}
                    style={styles.inputMini}
                  >
                    <option value={0}>0m</option>
                    <option value={5}>+5m</option>
                    <option value={10}>+10m</option>
                    <option value={15}>+15m</option>
                  </select>
                </label>
              ))}
            </div>
          </div>

          {filteredAgenda.length === 0 ? (
            <p style={{ ...styles.muted, padding: "24px 0", textAlign: "center" }}>
              Nenhum cliente marcado para essa data.
            </p>
          ) : (
            <div style={{ display: "grid", gap: 12, marginTop: 16 }}>
              {filteredAgenda.map((a) => {
                const badge = STATUS_LABEL[a.status] || STATUS_LABEL.scheduled;
                const delayText = a.delayMinutes > 0 ? ` (+${a.delayMinutes} min)` : "";
                const waMsg = `Olá ${a.clientName}, tudo bem? ${
                  a.delayMinutes > 0
                    ? `A conversa estendeu-se e estou cerca de ${a.delayMinutes} min atrasado para o teu horário no Bem Estar às ${formatMin(a.startMin)}.`
                    : `Só a passar para confirmar o teu horário no Bem Estar hoje às ${formatMin(a.startMin)}.`
                }`;

                return (
                  <div key={a._id} style={styles.apptCard}>
                    <div style={styles.apptTop}>
                      <div>
                        <span style={styles.time}>{formatMin(a.startMin)}</span>
                        <strong style={{ ...styles.strongText, marginLeft: 10, fontSize: 16 }}>
                          {a.clientName}
                        </strong>
                        <p style={styles.muted}>
                          {a.serviceId?.name} • {a.barberId?.name} • {a.clientPhone}
                        </p>
                      </div>
                      <span
                        style={{
                          ...styles.badge,
                          background: badge.bg,
                          color: badge.color,
                          border: `1px solid ${badge.border}`
                        }}
                      >
                        {badge.text}
                        {delayText}
                      </span>
                    </div>

                    {reschedulingId === a._id && (
                      <div style={styles.rescheduleBox}>
                        <input
                          type="date"
                          min={getTodayBRT()}
                          value={rescheduleDate}
                          onChange={(e) => setRescheduleDate(e.target.value)}
                          style={styles.inputSmall}
                        />
                        <input
                          type="time"
                          value={rescheduleTime}
                          onChange={(e) => setRescheduleTime(e.target.value)}
                          style={styles.inputSmall}
                        />
                        <button
                          type="button"
                          onClick={() => handleReschedule(a._id)}
                          style={styles.primaryMiniBtn}
                        >
                          Guardar
                        </button>
                        <button
                          type="button"
                          onClick={() => setReschedulingId(null)}
                          style={styles.secondaryBtn}
                        >
                          Fechar
                        </button>
                      </div>
                    )}

                    <div style={styles.actions}>
                      {a.status === "pending" && (
                        <button
                          type="button"
                          onClick={() => confirmAndOpenWhatsApp(a)}
                          style={styles.whatsappSmallBtn}
                        >
                          Confirmar + WhatsApp
                        </button>
                      )}
                      <button type="button" onClick={() => addDelay(a._id)} style={styles.warnBtn}>
                        +15 min papo
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReschedulingId(a._id);
                          setRescheduleDate(a.date);
                          setRescheduleTime(formatMin(a.startMin));
                        }}
                        style={styles.secondaryBtn}
                      >
                        Remarcar
                      </button>
                      <button
                        type="button"
                        onClick={() => updateStatus(a._id, "done")}
                        style={styles.secondaryBtn}
                      >
                        Concluir
                      </button>
                      <button
                        type="button"
                        onClick={() => updateStatus(a._id, "cancelled")}
                        style={styles.dangerBtn}
                      >
                        Cancelar
                      </button>
                      <a
                        href={`https://wa.me/${formatPhoneBR(a.clientPhone)}?text=${encodeURIComponent(waMsg)}`}
                        target="_blank"
                        rel="noreferrer"
                        style={styles.whatsappSmall}
                      >
                        Avisar no WhatsApp
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </main>
      )}
    </div>
  );
}

const styles = {
  page: { maxWidth: 680, margin: "0 auto", padding: "24px 16px 48px", color: "#111827" },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 12,
    marginBottom: 20,
    background: "#ffffff",
    padding: "14px 16px",
    borderRadius: 14,
    border: "1px solid #e5e7eb"
  },
  brandStack: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: 4
  },
  logo: {
    height: 85,
    width: "auto",
    maxWidth: 220,
    objectFit: "contain",
    display: "block"
  },
  logoFallback: {
    width: 50,
    height: 50,
    borderRadius: 12,
    background: "#d97706",
    color: "#ffffff",
    display: "grid",
    placeItems: "center",
    fontWeight: 800
  },
  cardTitle: { fontSize: 18, fontWeight: 700, color: "#111827", marginBottom: 4 },
  strongText: { color: "#111827" },
  subtitle: { fontSize: 13, color: "#4b5563", fontWeight: 500 },
  tabs: {
    display: "flex",
    gap: 6,
    background: "#e5e7eb",
    padding: 4,
    borderRadius: 10
  },
  tab: {
    padding: "8px 14px",
    border: "none",
    background: "transparent",
    color: "#374151",
    borderRadius: 7,
    cursor: "pointer",
    fontSize: 13,
    fontWeight: 600
  },
  tabActive: {
    padding: "8px 14px",
    border: "none",
    background: "#ffffff",
    color: "#111827",
    borderRadius: 7,
    cursor: "pointer",
    fontSize: 13,
    fontWeight: 700,
    boxShadow: "0 1px 2px rgba(0,0,0,0.08)"
  },
  card: {
    background: "#ffffff",
    border: "1px solid #e5e7eb",
    borderRadius: 14,
    padding: 20,
    boxShadow: "0 1px 3px rgba(0,0,0,0.05)"
  },
  alert: {
    background: "#fef2f2",
    color: "#991b1b",
    border: "1px solid #fecaca",
    padding: "10px 14px",
    borderRadius: 10,
    marginBottom: 16,
    fontSize: 14
  },
  field: { display: "grid", gap: 6 },
  label: { fontSize: 13, color: "#1f2937", fontWeight: 600 },
  input: {
    width: "100%",
    padding: "11px 12px",
    borderRadius: 9,
    border: "1px solid #d1d5db",
    background: "#ffffff",
    color: "#111827",
    fontSize: 14
  },
  inputSmall: {
    padding: "8px 10px",
    borderRadius: 8,
    border: "1px solid #d1d5db",
    background: "#ffffff",
    color: "#111827",
    fontSize: 13
  },
  inputMini: {
    padding: "4px 6px",
    borderRadius: 6,
    border: "1px solid #d1d5db",
    background: "#ffffff",
    color: "#111827",
    fontSize: 12
  },
  row2: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 },
  slotGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(76px, 1fr))",
    gap: 8
  },
  slot: {
    padding: "10px 0",
    borderRadius: 8,
    border: "1px solid #d1d5db",
    background: "#f9fafb",
    color: "#111827",
    cursor: "pointer",
    fontWeight: 600,
    fontSize: 13
  },
  slotActive: {
    padding: "10px 0",
    borderRadius: 8,
    border: "1px solid #d97706",
    background: "#d97706",
    color: "#ffffff",
    cursor: "pointer",
    fontWeight: 700,
    fontSize: 13
  },
  primaryBtn: {
    width: "100%",
    padding: "13px 16px",
    border: "none",
    borderRadius: 10,
    background: "#d97706",
    color: "#ffffff",
    fontWeight: 700,
    fontSize: 15,
    cursor: "pointer"
  },
  primaryMiniBtn: {
    padding: "8px 12px",
    border: "none",
    borderRadius: 8,
    background: "#d97706",
    color: "#ffffff",
    fontWeight: 700,
    fontSize: 12,
    cursor: "pointer"
  },
  secondaryBtn: {
    padding: "8px 12px",
    borderRadius: 8,
    border: "1px solid #d1d5db",
    background: "#f3f4f6",
    color: "#1f2937",
    fontSize: 12,
    fontWeight: 600,
    cursor: "pointer"
  },
  secondaryLink: {
    display: "inline-block",
    padding: "10px 14px",
    borderRadius: 8,
    border: "1px solid #d1d5db",
    background: "#f3f4f6",
    color: "#1f2937",
    textDecoration: "none",
    fontSize: 13,
    fontWeight: 600
  },
  warnBtn: {
    padding: "8px 12px",
    borderRadius: 8,
    border: "1px solid #fcd34d",
    background: "#fef3c7",
    color: "#92400e",
    fontSize: 12,
    fontWeight: 600,
    cursor: "pointer"
  },
  dangerBtn: {
    padding: "8px 12px",
    borderRadius: 8,
    border: "1px solid #fecaca",
    background: "#fef2f2",
    color: "#991b1b",
    fontSize: 12,
    fontWeight: 600,
    cursor: "pointer"
  },
  whatsappBtn: {
    display: "inline-block",
    padding: "10px 14px",
    borderRadius: 8,
    background: "#16a34a",
    color: "#ffffff",
    textDecoration: "none",
    fontWeight: 700,
    fontSize: 13
  },
  whatsappSmallBtn: {
    padding: "8px 12px",
    border: "none",
    borderRadius: 8,
    background: "#16a34a",
    color: "#ffffff",
    fontSize: 12,
    fontWeight: 700,
    cursor: "pointer"
  },
  whatsappSmall: {
    display: "inline-block",
    padding: "8px 12px",
    borderRadius: 8,
    background: "#15803d",
    color: "#ffffff",
    textDecoration: "none",
    fontWeight: 600,
    fontSize: 12
  },
  agendaHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 12
  },
  filters: { display: "flex", gap: 8, flexWrap: "wrap" },
  bufferBar: {
    marginTop: 14,
    padding: 12,
    borderRadius: 10,
    background: "#f9fafb",
    border: "1px solid #e5e7eb"
  },
  bufferChip: {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    fontSize: 12,
    color: "#374151"
  },
  apptCard: {
    background: "#f9fafb",
    border: "1px solid #e5e7eb",
    borderRadius: 10,
    padding: 14
  },
  apptTop: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 10,
    flexWrap: "wrap"
  },
  time: {
    background: "#fef3c7",
    color: "#92400e",
    padding: "3px 8px",
    borderRadius: 6,
    fontWeight: 700,
    fontSize: 13
  },
  badge: {
    padding: "4px 10px",
    borderRadius: 999,
    fontSize: 11,
    fontWeight: 700
  },
  rescheduleBox: {
    display: "flex",
    gap: 8,
    flexWrap: "wrap",
    marginTop: 10,
    paddingTop: 10,
    borderTop: "1px dashed #d1d5db"
  },
  actions: {
    display: "flex",
    gap: 8,
    flexWrap: "wrap",
    marginTop: 12,
    paddingTop: 12,
    borderTop: "1px solid #e5e7eb"
  },
  muted: { color: "#4b5563", fontSize: 13, marginTop: 4 }
};