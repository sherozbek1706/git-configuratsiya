const TOTAL_STEPS = 5;
const PEER_PREFIX = "git-dars-simple-";

let state = {
  role: null, // 'student' | 'teacher'
  name: "",
  id: "stu_" + Math.random().toString(36).slice(2, 8),
  code: "",
  step: 1,
  students: {}
};

let peer = null;
let teacherConn = null;
let studentConns = [];
let bc = "BroadcastChannel" in window ? new BroadcastChannel("git_simple_sync") : null;

// Elementlar
const loginScreen = document.getElementById("loginScreen");
const appScreen = document.getElementById("appScreen");
const joinForm = document.getElementById("joinForm");
const nameInput = document.getElementById("nameInput");
const codeInput = document.getElementById("codeInput");
const errorMsg = document.getElementById("errorMsg");
const teacherBtn = document.getElementById("teacherBtn");

const userBadge = document.getElementById("userBadge");
const activeCodeText = document.getElementById("activeCodeText");
const exitBtn = document.getElementById("exitBtn");

const teacherBox = document.getElementById("teacherBox");
const teacherBigCode = document.getElementById("teacherBigCode");
const newCodeBtn = document.getElementById("newCodeBtn");
const studentCount = document.getElementById("studentCount");
const studentsList = document.getElementById("studentsList");

const stepDots = document.querySelectorAll(".step-dot");
const stepPages = document.querySelectorAll(".step-page");
const prevBtn = document.getElementById("prevBtn");
const nextBtn = document.getElementById("nextBtn");
const stepCounter = document.getElementById("stepCounter");

// 4 xonali tasodifiy kod yaratish
function makeCode() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

// 1. O'quvchi bo'lib kirish
joinForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const name = nameInput.value.trim();
  const code = codeInput.value.trim();

  if (!name || code.length < 4) {
    errorMsg.textContent = "Ismingizni va 4 xonali kodni to'liq yozing!";
    errorMsg.hidden = false;
    return;
  }

  state.role = "student";
  state.name = name;
  state.code = code;
  state.step = 1;
  openLesson();
  connectAsStudent();
});

// 2. Ustoz bo'lib kirish (Kod generatsiya bo'ladi)
teacherBtn.addEventListener("click", () => {
  state.role = "teacher";
  state.name = "Ustoz";
  state.code = makeCode();
  state.step = 1;
  state.students = {};
  openLesson();
  hostAsTeacher();
});

// Yangi kod yaratish (Ustoz)
newCodeBtn.addEventListener("click", () => {
  state.code = makeCode();
  state.students = {};
  activeCodeText.textContent = state.code;
  teacherBigCode.textContent = state.code;
  renderStudents();
  hostAsTeacher();
});

// Chiqish
exitBtn.addEventListener("click", () => {
  if (peer) peer.destroy();
  appScreen.hidden = true;
  loginScreen.hidden = false;
});

function openLesson() {
  loginScreen.hidden = true;
  appScreen.hidden = false;
  activeCodeText.textContent = state.code;

  if (state.role === "teacher") {
    userBadge.textContent = "👨‍🏫 Ustoz";
    teacherBox.hidden = false;
    teacherBigCode.textContent = state.code;
    renderStudents();
  } else {
    userBadge.textContent = "👤 " + state.name;
    teacherBox.hidden = true;
  }

  showStep(state.step);
}

// Qadamlarni ko'rsatish
function showStep(num) {
  state.step = num;

  stepPages.forEach((page) => {
    page.hidden = Number(page.dataset.step) !== num;
  });

  stepDots.forEach((dot) => {
    dot.classList.toggle("active", Number(dot.dataset.step) === num);
  });

  prevBtn.disabled = num <= 1;
  nextBtn.disabled = num >= TOTAL_STEPS;
  stepCounter.textContent = `${num} / ${TOTAL_STEPS}`;

  if (state.role === "student") {
    sendStudentProgress();
  } else if (state.role === "teacher") {
    sendTeacherStep();
  }
}

prevBtn.addEventListener("click", () => {
  if (state.step > 1) showStep(state.step - 1);
});

nextBtn.addEventListener("click", () => {
  if (state.step < TOTAL_STEPS) showStep(state.step + 1);
});

stepDots.forEach((dot) => {
  dot.addEventListener("click", () => {
    showStep(Number(dot.dataset.step));
  });
});

// Buyruqlarni nusxalash (Copy)
document.querySelectorAll(".copy-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const text = btn.dataset.copy;
    navigator.clipboard.writeText(text);
    const old = btn.textContent;
    btn.textContent = "Nusxalandi ✓";
    setTimeout(() => {
      btn.textContent = old;
    }, 1200);
  });
});

// USTOZ VA O'QUVCHI ALOQASI (BroadcastChannel + PeerJS)
if (bc) {
  bc.onmessage = (e) => handleMessage(e.data);
}

function handleMessage(msg) {
  if (!msg || msg.code !== state.code) return;

  if (state.role === "teacher" && msg.type === "STUDENT_PROGRESS") {
    state.students[msg.id] = { name: msg.name, step: msg.step };
    renderStudents();
  } else if (state.role === "student" && msg.type === "TEACHER_STEP") {
    showStep(msg.step);
  }
}

function renderStudents() {
  const list = Object.values(state.students);
  studentCount.textContent = list.length;

  if (list.length === 0) {
    studentsList.innerHTML = `<span class="muted">Hali hech kim kirmadi. Kodni o'quvchilarga ayting.</span>`;
    return;
  }

  studentsList.innerHTML = list
    .map((s) => `<div class="student-pill">👤 ${s.name} <span>${s.step}-qadam</span></div>`)
    .join("");
}

function sendStudentProgress() {
  const payload = {
    type: "STUDENT_PROGRESS",
    code: state.code,
    id: state.id,
    name: state.name,
    step: state.step
  };
  if (bc) bc.postMessage(payload);
  if (teacherConn && teacherConn.open) teacherConn.send(payload);
}

function sendTeacherStep() {
  const payload = {
    type: "TEACHER_STEP",
    code: state.code,
    step: state.step
  };
  if (bc) bc.postMessage(payload);
  studentConns.forEach((c) => {
    if (c && c.open) c.send(payload);
  });
}

function hostAsTeacher() {
  if (typeof Peer === "undefined") return;
  if (peer) peer.destroy();
  studentConns = [];

  peer = new Peer(PEER_PREFIX + state.code);
  peer.on("connection", (conn) => {
    studentConns.push(conn);
    conn.on("data", (data) => handleMessage(data));
    conn.on("open", () => {
      conn.send({ type: "TEACHER_STEP", code: state.code, step: state.step });
    });
  });
}

function connectAsStudent() {
  sendStudentProgress();
  if (typeof Peer === "undefined") return;
  if (peer) peer.destroy();

  peer = new Peer();
  peer.on("open", () => {
    const conn = peer.connect(PEER_PREFIX + state.code);
    conn.on("open", () => {
      teacherConn = conn;
      sendStudentProgress();
    });
    conn.on("data", (data) => handleMessage(data));
  });
}
