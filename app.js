import { StudyAI } from "./ai.js";

const STORAGE_KEY = "atelie_state_v1";

function todayStr() {
  const d = new Date();
  return d.toISOString().split("T")[0];
}

const defaultState = {
  user: null,
  session: false,
  settings: { focusMin: 25, breakMin: 5, apiKey: "" },
  tasks: [
    { id: 1, title: "Revisar Funções do 2º Grau", type: "tarefa", date: todayStr(), time: "15:00", done: false },
    { id: 2, title: "Prova de Biologia", type: "prova", date: todayStr(), time: "08:00", done: false }
  ],
  notes: [
    { id: 1, subject: "Biologia", title: "Respiração Celular", content: "Ocorre na mitocôndria e gera ATP através da glicólise, ciclo de Krebs e cadeia respiratória." }
  ],
  cards: [
    { id: 1, subject: "História", q: "Ano da Revolução Francesa?", a: "1789", flipped: false }
  ],
  quiz: []
};

let state = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null") || structuredClone(defaultState);
state.settings = { ...defaultState.settings, ...(state.settings || {}) };
state.quiz = Array.isArray(state.quiz) ? state.quiz : [];

let currentView = "home";
let calDate = new Date();
let selectedDay = todayStr();

// Timer
let timerSec = state.settings.focusMin * 60;
let timerInterval = null;
let timerMode = "focus";

// Quiz UI state
let quizAnswers = {};
let aiStatus = "";

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function esc(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ---------- AUTH ----------
const authScreen = document.getElementById("authScreen");
const appShell = document.getElementById("appShell");
const authError = document.getElementById("authError");
const tabLogin = document.getElementById("tabLogin");
const tabRegister = document.getElementById("tabRegister");
const loginForm = document.getElementById("loginForm");
const registerForm = document.getElementById("registerForm");

tabLogin.onclick = () => {
  tabLogin.classList.add("active");
  tabRegister.classList.remove("active");
  loginForm.classList.remove("hidden");
  registerForm.classList.add("hidden");
  authError.classList.add("hidden");
};
tabRegister.onclick = () => {
  tabRegister.classList.add("active");
  tabLogin.classList.remove("active");
  registerForm.classList.remove("hidden");
  loginForm.classList.add("hidden");
  authError.classList.add("hidden");
};

function showAuthError(msg) {
  authError.textContent = msg;
  authError.classList.remove("hidden");
}

registerForm.onsubmit = (e) => {
  e.preventDefault();
  const name = document.getElementById("regName").value.trim();
  const username = document.getElementById("regUser").value.trim().replace(/^@/, "");
  const email = document.getElementById("regEmail").value.trim();
  const pass = document.getElementById("regPass").value;
  const pass2 = document.getElementById("regPass2").value;

  if (pass !== pass2) return showAuthError("As senhas não coincidem.");
  state.user = { name, username, email, pass };
  state.session = true;
  save();
  boot();
};

loginForm.onsubmit = (e) => {
  e.preventDefault();
  if (!state.user) return showAuthError("Nenhuma conta criada neste aparelho ainda.");
  const id = document.getElementById("loginId").value.trim().replace(/^@/, "");
  const pass = document.getElementById("loginPass").value;
  if ((id === state.user.email || id === state.user.username) && pass === state.user.pass) {
    state.session = true;
    save();
    boot();
  } else {
    showAuthError("E-mail/usuário ou senha incorretos.");
  }
};

document.getElementById("logoutBtn").onclick = () => {
  state.session = false;
  save();
  boot();
};

// ---------- NAVEGAÇÃO ----------
function setView(view) {
  currentView = view;
  document.querySelectorAll(".nav-btn[data-view]").forEach(b => {
    b.classList.toggle("active", b.dataset.view === view);
  });
  render();
}

document.querySelectorAll(".nav-btn[data-view]").forEach(btn => {
  btn.onclick = () => setView(btn.dataset.view);
});

function formatTime(s) {
  const m = String(Math.floor(s / 60)).padStart(2, "0");
  const sec = String(s % 60).padStart(2, "0");
  return `${m}:${sec}`;
}

function render() {
  const main = document.getElementById("mainView");
  if (currentView === "home") renderHome(main);
  if (currentView === "calendar") renderCalendar(main);
  if (currentView === "notes") renderNotes(main);
  if (currentView === "cards") renderCards(main);
  if (currentView === "quiz") renderQuiz(main);
  if (currentView === "settings") renderSettings(main);
}

// ---------- VISÃO GERAL ----------
function renderHome(main) {
  const name = state.user ? state.user.name.split(" ")[0] : "Estudante";
  const todayTasks = state.tasks.filter(t => t.date === todayStr() && !t.done);
  const exams = state.tasks.filter(t => t.type === "prova" && !t.done).sort((a, b) => a.date.localeCompare(b.date));

  main.innerHTML = `
    <div class="hero-banner">
      <div>
        <h3>Seu ateliê de estudos,<br /><em>calmo e com IA</em>.</h3>
        <p style="margin:8px 0 0;opacity:0.9;">Olá, ${esc(name)} · @${esc(state.user?.username || "estudos")}</p>
        <button class="btn hero-cta" id="heroQuizBtn" type="button">Gerar Quiz com IA</button>
      </div>
      <div class="grid-3" style="min-width:260px;">
        <div class="card" style="padding:14px;color:var(--ink);">
          <div class="task-meta">Hoje</div>
          <div class="stat-value">${todayTasks.length}</div>
        </div>
        <div class="card" style="padding:14px;color:var(--ink);">
          <div class="task-meta">Resumos</div>
          <div class="stat-value">${state.notes.length}</div>
        </div>
        <div class="card" style="padding:14px;color:var(--ink);">
          <div class="task-meta">Cards</div>
          <div class="stat-value">${state.cards.length}</div>
        </div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span class="pill">${timerMode === "focus" ? "Foco" : "Pausa"}</span>
          <button class="btn btn-ghost" style="padding:5px 10px;font-size:0.78rem" id="switchModeBtn" type="button">Trocar modo</button>
        </div>
        <div class="timer-display" id="timerDisplay">${formatTime(timerSec)}</div>
        <div class="timer-controls">
          <button class="btn" id="startTimerBtn" type="button">${timerInterval ? "Pausar" : "Iniciar"}</button>
          <button class="btn btn-soft" id="resetTimerBtn" type="button">Zerar</button>
        </div>
      </div>

      <div class="card">
        <h3 style="font-size:1.4rem;margin-bottom:12px;">Próximas Provas</h3>
        ${exams.length ? exams.slice(0, 4).map(e => `
          <div class="task-item">
            <span class="pill pill-exam">Prova</span>
            <div style="flex:1">
              <div class="task-title" style="font-weight:500;">${esc(e.title)}</div>
              <div class="task-meta">${esc(e.date)} às ${esc(e.time || "—")}</div>
            </div>
          </div>
        `).join("") : `<p class="task-meta">Nenhuma prova marcada.</p>`}
      </div>
    </div>
  `;

  document.getElementById("heroQuizBtn").onclick = () => setView("quiz");
  document.getElementById("startTimerBtn").onclick = () => {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    } else {
      timerInterval = setInterval(() => {
        if (timerSec > 0) {
          timerSec--;
          const el = document.getElementById("timerDisplay");
          if (el) el.textContent = formatTime(timerSec);
        } else {
          clearInterval(timerInterval);
          timerInterval = null;
        }
      }, 1000);
    }
    renderHome(main);
  };
  document.getElementById("resetTimerBtn").onclick = () => {
    clearInterval(timerInterval);
    timerInterval = null;
    timerSec = (timerMode === "focus" ? state.settings.focusMin : state.settings.breakMin) * 60;
    renderHome(main);
  };
  document.getElementById("switchModeBtn").onclick = () => {
    clearInterval(timerInterval);
    timerInterval = null;
    timerMode = timerMode === "focus" ? "break" : "focus";
    timerSec = (timerMode === "focus" ? state.settings.focusMin : state.settings.breakMin) * 60;
    renderHome(main);
  };
}

// ---------- CALENDÁRIO & TAREFAS ----------
function renderCalendar(main) {
  const year = calDate.getFullYear();
  const month = calDate.getMonth();
  const monthName = calDate.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  let cells = "";
  for (let i = 0; i < firstDay; i++) cells += `<div></div>`;
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const dayTasks = state.tasks.filter(t => t.date === dateStr);
    const hasExam = dayTasks.some(t => t.type === "prova");
    const hasTask = dayTasks.some(t => t.type === "tarefa");
    cells += `
      <button class="cal-day ${dateStr === selectedDay ? "selected" : ""} ${dateStr === todayStr() ? "today" : ""}" data-date="${dateStr}" type="button">
        ${d}
        <span class="cal-dots">
          ${hasTask ? `<span class="dot"></span>` : ""}
          ${hasExam ? `<span class="dot exam"></span>` : ""}
        </span>
      </button>`;
  }

  const dayList = state.tasks.filter(t => t.date === selectedDay);

  main.innerHTML = `
    <div class="page-header">
      <div><h2>Calendário & Tarefas</h2><p>Clique em um dia para organizar tarefas e provas.</p></div>
    </div>
    <div class="grid-2">
      <div class="card">
        <div class="cal-header">
          <button class="btn btn-soft" id="prevMonth" type="button">‹</button>
          <strong class="serif" style="font-size:1.3rem;text-transform:capitalize;">${esc(monthName)}</strong>
          <button class="btn btn-soft" id="nextMonth" type="button">›</button>
        </div>
        <div class="cal-grid">
          ${["D", "S", "T", "Q", "Q", "S", "S"].map(w => `<div class="cal-weekday">${w}</div>`).join("")}
          ${cells}
        </div>
      </div>

      <div class="card">
        <h3 style="font-size:1.4rem;margin-bottom:14px;">Dia ${esc(selectedDay)}</h3>
        <form id="taskForm" style="margin-bottom:16px;">
          <div class="field"><input id="tTitle" class="input" required placeholder="Título da tarefa ou prova" /></div>
          <div style="display:flex;gap:8px;margin-bottom:12px;">
            <select id="tType"><option value="tarefa">Tarefa</option><option value="prova">Prova</option></select>
            <input id="tTime" type="time" class="input" style="max-width:130px;" />
          </div>
          <button class="btn btn-full">Adicionar neste dia</button>
        </form>
        ${dayList.length ? dayList.map(t => `
          <div class="task-item ${t.done ? "done" : ""}">
            <input type="checkbox" ${t.done ? "checked" : ""} onchange="toggleTask(${t.id})" />
            <div style="flex:1">
              <div class="task-title">${esc(t.title)}</div>
              <div class="task-meta">${t.type === "prova" ? "Prova" : "Tarefa"} · ${esc(t.time || "Sem hora")}</div>
            </div>
            <button class="btn btn-danger" type="button" onclick="deleteTask(${t.id})">Excluir</button>
          </div>
        `).join("") : `<p class="task-meta">Nada agendado para este dia.</p>`}
      </div>
    </div>
  `;

  document.getElementById("prevMonth").onclick = () => { calDate.setMonth(month - 1); renderCalendar(main); };
  document.getElementById("nextMonth").onclick = () => { calDate.setMonth(month + 1); renderCalendar(main); };
  main.querySelectorAll(".cal-day").forEach(btn => {
    btn.onclick = () => { selectedDay = btn.dataset.date; renderCalendar(main); };
  });
  document.getElementById("taskForm").onsubmit = (e) => {
    e.preventDefault();
    state.tasks.push({
      id: Date.now(),
      title: document.getElementById("tTitle").value.trim(),
      type: document.getElementById("tType").value,
      date: selectedDay,
      time: document.getElementById("tTime").value,
      done: false
    });
    save();
    renderCalendar(main);
  };
}
window.toggleTask = (id) => { const t = state.tasks.find(x => x.id === id); if (t) { t.done = !t.done; save(); render(); } };
window.deleteTask = (id) => { state.tasks = state.tasks.filter(x => x.id !== id); save(); render(); };

// ---------- RESUMOS (V2 + IA) ----------
function renderNotes(main) {
  main.innerHTML = `
    <div class="page-header"><div><h2>Resumos</h2><p>Salve manualmente ou gere com IA a partir de texto, foto ou arquivo.</p></div></div>
    <div class="card" style="margin-bottom:18px;">
      <form id="noteForm">
        <div class="grid-2">
          <div class="field"><input id="nTitle" class="input" required placeholder="Título do resumo" /></div>
          <div class="field"><input id="nSub" class="input" required placeholder="Matéria" /></div>
        </div>
        <div class="field"><textarea id="nContent" rows="4" required placeholder="Escreva seu resumo ou base para a IA..."></textarea></div>
        <div class="field">
          <label for="nMedia">Foto ou PDF opcional para resumo por IA</label>
          <input id="nMedia" type="file" class="input" accept="image/*,application/pdf" />
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <button class="btn" type="submit">Salvar resumo</button>
          <button class="btn btn-soft" id="aiNoteBtn" type="button">Gerar com IA</button>
        </div>
        ${aiStatus ? `<p class="task-meta" style="margin-top:10px;">${esc(aiStatus)}</p>` : ""}
      </form>
    </div>
    <div class="grid-2">
      ${state.notes.map(n => `
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <span class="pill">${esc(n.subject)}</span>
            <button class="btn btn-danger" type="button" onclick="deleteNote(${n.id})">Excluir</button>
          </div>
          <h3 style="font-size:1.35rem;margin-bottom:8px;">${esc(n.title)}</h3>
          <p style="color:var(--muted);line-height:1.6;white-space:pre-wrap;font-size:0.9rem;">${esc(n.content)}</p>
        </div>
      `).join("")}
    </div>
  `;

  document.getElementById("noteForm").onsubmit = (e) => {
    e.preventDefault();
    state.notes.unshift({
      id: Date.now(),
      title: document.getElementById("nTitle").value.trim(),
      subject: document.getElementById("nSub").value.trim(),
      content: document.getElementById("nContent").value.trim()
    });
    aiStatus = "";
    save();
    renderNotes(main);
  };

  document.getElementById("aiNoteBtn").onclick = async () => {
    const subject = document.getElementById("nSub").value.trim() || "Geral";
    const titleInput = document.getElementById("nTitle").value.trim();
    const notesText = document.getElementById("nContent").value.trim();
    const mediaFile = document.getElementById("nMedia").files[0] || null;
    try {
      aiStatus = "Gerando resumo com Gemini...";
      renderNotes(main);
      const summary = await StudyAI.summarizeMaterial({
        apiKey: state.settings.apiKey,
        subject,
        notesText,
        mediaFile
      });
      state.notes.unshift({
        id: Date.now(),
        title: titleInput || `Resumo IA — ${subject}`,
        subject,
        content: summary
      });
      aiStatus = "Resumo criado pela IA e salvo.";
      save();
      renderNotes(main);
    } catch (err) {
      aiStatus = err.message;
      renderNotes(main);
    }
  };
}
window.deleteNote = (id) => { state.notes = state.notes.filter(n => n.id !== id); save(); render(); };

// ---------- FLASHCARDS (V2 + IA) ----------
function renderCards(main) {
  main.innerHTML = `
    <div class="page-header"><div><h2>Flashcards</h2><p>Toque em um card para virar ou gere um baralho com IA.</p></div></div>
    <div class="card" style="margin-bottom:18px;">
      <form id="cardForm" class="grid-3" style="align-items:end;">
        <div class="field" style="margin:0"><label>Pergunta</label><input id="cQ" class="input" required placeholder="Frente do card" /></div>
        <div class="field" style="margin:0"><label>Resposta</label><input id="cA" class="input" required placeholder="Verso do card" /></div>
        <div class="field" style="margin:0"><label>Matéria</label><input id="cSub" class="input" required placeholder="Ex: História" /></div>
        <button class="btn" type="submit">Criar card</button>
      </form>
      <div style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
        <input id="aiCardTopic" class="input" style="max-width:300px;" placeholder="Tema para IA (opcional)" />
        <input id="aiCardMedia" type="file" class="input" style="max-width:260px;" accept="image/*,application/pdf" />
        <button class="btn btn-soft" id="aiCardsBtn" type="button">Gerar 6 cards com IA</button>
      </div>
      ${aiStatus ? `<p class="task-meta" style="margin-top:10px;">${esc(aiStatus)}</p>` : ""}
    </div>
    <div class="grid-3">
      ${state.cards.map(c => `
        <div class="flashcard" onclick="flipCard(${c.id})">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="pill">${esc(c.subject)}</span>
            <small class="task-meta">${c.flipped ? "Resposta" : "Virar"}</small>
          </div>
          <p style="margin-top:16px;font-weight:${c.flipped ? "400" : "600"};">${esc(c.flipped ? c.a : c.q)}</p>
        </div>
      `).join("")}
    </div>
  `;

  document.getElementById("cardForm").onsubmit = (e) => {
    e.preventDefault();
    state.cards.unshift({
      id: Date.now(),
      q: document.getElementById("cQ").value.trim(),
      a: document.getElementById("cA").value.trim(),
      subject: document.getElementById("cSub").value.trim(),
      flipped: false
    });
    aiStatus = "";
    save();
    renderCards(main);
  };

  document.getElementById("aiCardsBtn").onclick = async () => {
    const topic = document.getElementById("aiCardTopic").value.trim();
    const mediaFile = document.getElementById("aiCardMedia").files[0] || null;
    try {
      aiStatus = "Gerando flashcards com Gemini...";
      renderCards(main);
      const generated = await StudyAI.generateFlashcards({
        apiKey: state.settings.apiKey,
        subject: topic || "Estudos",
        topic,
        mediaFile,
        count: 6
      });
      const mapped = generated.map((item, idx) => ({
        id: Date.now() + idx,
        subject: topic || "IA",
        q: item.q || "Pergunta",
        a: item.a || "Resposta",
        flipped: false
      }));
      state.cards = [...mapped, ...state.cards];
      aiStatus = `${mapped.length} flashcards adicionados.`;
      save();
      renderCards(main);
    } catch (err) {
      aiStatus = err.message;
      renderCards(main);
    }
  };
}
window.flipCard = (id) => { const c = state.cards.find(x => x.id === id); if (c) { c.flipped = !c.flipped; render(); } };

// ---------- QUIZ (V2 + IA) ----------
function renderQuiz(main) {
  main.innerHTML = `
    <div class="page-header"><div><h2>Quiz por IA</h2><p>Gere questões de múltipla escolha por tema ou arquivo.</p></div></div>
    <div class="card" style="margin-bottom:18px;">
      <div style="display:flex;gap:10px;flex-wrap:wrap;">
        <input id="qTopic" class="input" style="max-width:320px;" placeholder="Ex: Fotossíntese, Revolução Francesa..." />
        <input id="qMedia" type="file" class="input" style="max-width:260px;" accept="image/*,application/pdf" />
        <button class="btn" id="genQuizBtn" type="button">Gerar 5 questões</button>
      </div>
      ${aiStatus ? `<p class="task-meta" style="margin-top:10px;">${esc(aiStatus)}</p>` : ""}
    </div>
    ${state.quiz.length ? state.quiz.map((item, qIdx) => {
      const picked = quizAnswers[qIdx];
      return `
        <div class="card" style="margin-bottom:14px;">
          <h3 style="font-size:1.3rem;">${qIdx + 1}. ${esc(item.question)}</h3>
          ${(item.options || []).map((opt, oIdx) => {
            let cls = "quiz-opt";
            if (picked !== undefined) {
              if (oIdx === item.answerIndex) cls += " correct";
              else if (oIdx === picked) cls += " wrong";
            }
            return `<button class="${cls}" type="button" onclick="answerQuiz(${qIdx}, ${oIdx})">${esc(opt)}</button>`;
          }).join("")}
          ${picked !== undefined && item.explanation ? `<p class="task-meta" style="margin-top:10px;">${esc(item.explanation)}</p>` : ""}
        </div>
      `;
    }).join("") : `<div class="card"><p class="task-meta">Salve sua chave Gemini em Configurações e gere um quiz acima.</p></div>`}
  `;

  document.getElementById("genQuizBtn").onclick = async () => {
    const topic = document.getElementById("qTopic").value.trim();
    const mediaFile = document.getElementById("qMedia").files[0] || null;
    try {
      aiStatus = "Gerando quiz com Gemini...";
      renderQuiz(main);
      state.quiz = await StudyAI.generateQuiz({
        apiKey: state.settings.apiKey,
        subject: topic || "Geral",
        topic,
        mediaFile,
        count: 5
      });
      quizAnswers = {};
      aiStatus = "Quiz pronto.";
      save();
      renderQuiz(main);
    } catch (err) {
      aiStatus = err.message;
      renderQuiz(main);
    }
  };
}
window.answerQuiz = (qIdx, oIdx) => { quizAnswers[qIdx] = oIdx; render(); };

// ---------- CONFIGURAÇÕES ----------
function renderSettings(main) {
  main.innerHTML = `
    <div class="page-header"><div><h2>Configurações</h2><p>Ajuste seu perfil, timer e chave de IA.</p></div></div>
    <div class="card" style="max-width:560px;">
      <form id="settingsForm">
        <div class="field"><label>Nome de exibição</label><input id="sName" class="input" value="${esc(state.user?.name || "")}" /></div>
        <div class="grid-2">
          <div class="field"><label>Foco (minutos)</label><input id="sFocus" type="number" class="input" value="${state.settings.focusMin}" min="1" /></div>
          <div class="field"><label>Pausa (minutos)</label><input id="sBreak" type="number" class="input" value="${state.settings.breakMin}" min="1" /></div>
        </div>
        <div class="field">
          <label>Chave de API do Gemini (salva apenas neste aparelho)</label>
          <input id="sApiKey" type="password" class="input" value="${esc(state.settings.apiKey)}" placeholder="AIza..." />
        </div>
        <button class="btn" type="submit">Salvar configurações</button>
      </form>
    </div>
  `;
  document.getElementById("settingsForm").onsubmit = (e) => {
    e.preventDefault();
    if (state.user) state.user.name = document.getElementById("sName").value.trim() || state.user.name;
    state.settings.focusMin = Number(document.getElementById("sFocus").value) || 25;
    state.settings.breakMin = Number(document.getElementById("sBreak").value) || 5;
    state.settings.apiKey = document.getElementById("sApiKey").value.trim();
    timerSec = state.settings.focusMin * 60;
    save();
    alert("Configurações salvas!");
  };
}

function boot() {
  if (state.session && state.user) {
    authScreen.classList.add("hidden");
    appShell.classList.remove("hidden");
    render();
  } else {
    authScreen.classList.remove("hidden");
    appShell.classList.add("hidden");
  }
}

if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
boot();
