const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const ui = {
  score: document.getElementById("score"),
  wave: document.getElementById("wave"),
  best: document.getElementById("best"),
  finalScore: document.getElementById("finalScore"),
  finalBest: document.getElementById("finalBest"),
  startScreen: document.getElementById("startScreen"),
  gameOverScreen: document.getElementById("gameOverScreen"),
  hud: document.getElementById("hud"),
  startButton: document.getElementById("startButton"),
  restartButton: document.getElementById("restartButton"),
  phaseButton: document.getElementById("phaseButton"),
  phaseStatus: document.getElementById("phaseStatus"),
  thrustMeter: document.getElementById("thrustMeter"),
  speedReadout: document.getElementById("speedReadout"),
  speedFill: document.getElementById("speedFill"),
  speedTrack: document.querySelector(".meter-track"),
  boostStatus: document.getElementById("boostStatus"),
  boostFill: document.getElementById("boostFill"),
  soundButton: document.getElementById("soundButton"),
  soundIcon: document.getElementById("soundIcon"),
};

let width = 0;
let height = 0;
let dpr = 1;
let running = false;
let lastTime = 0;
let score = 0;
let wave = 1;
let best = Number(localStorage.getItem("orbitDashBest") || 0);
let spawnTimer = 0;
let coreTimer = 0;
let flash = 0;
let shake = 0;
let soundEnabled = true;
let audioContext = null;

const keys = new Set();
const BOOST_CAPACITY = 1.3;
const pointer = { active: false, x: 0, y: 0 };
const particles = [];
const voids = [];
const cores = [];
const stars = [];
const nebulae = [];
const planets = [];
const galaxies = [];
const constellations = [];

const player = {
  x: 0,
  y: 0,
  radius: 12,
  vx: 0,
  vy: 0,
  boost: BOOST_CAPACITY,
  trailTimer: 0,
};

ui.best.textContent = best;

function resize() {
  const rect = canvas.getBoundingClientRect();
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  width = rect.width;
  height = rect.height;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  if (!running) {
    player.x = width * 0.5;
    player.y = height * 0.68;
  }

  stars.length = 0;
  const count = Math.floor((width * height) / 9000);
  for (let i = 0; i < count; i++) {
    stars.push({
      x: Math.random() * width,
      y: Math.random() * height,
      r: Math.random() * 1.2 + 0.2,
      a: Math.random() * 0.5 + 0.15,
      phase: Math.random() * Math.PI * 2,
    });
  }

  nebulae.length = 0;
  nebulae.push(
    { x: width * 0.25, y: height * 0.36, radius: Math.min(width, height) * 0.48, color: "103, 87, 206" },
    { x: width * 0.76, y: height * 0.68, radius: Math.min(width, height) * 0.42, color: "159, 49, 146" },
    { x: width * 0.8, y: height * 0.22, radius: Math.min(width, height) * 0.3, color: "43, 111, 190" },
  );

  galaxies.length = 0;
  galaxies.push({
    x: width * 0.52,
    y: height * 0.48,
    radius: Math.min(width, height) * 0.38,
    phase: 0.22,
  });

  const sceneScale = Math.min(width, height);
  planets.length = 0;
  planets.push(
    { x: width * 0.15, y: height * 0.3, radius: sceneScale * 0.085, colors: ["#de8c65", "#682b61"], ring: false, phase: 0.4, opacity: 0.58 },
    { x: width * 0.83, y: height * 0.72, radius: sceneScale * 0.067, colors: ["#84c8d0", "#35488f"], ring: true, phase: 2.2, opacity: 0.56 },
    { x: width * 0.82, y: height * 0.2, radius: sceneScale * 0.038, colors: ["#eac879", "#a94e77"], ring: false, phase: 4.1, opacity: 0.5 },
  );

  constellations.length = 0;
  constellations.push(
    [[0.08, 0.2], [0.13, 0.16], [0.18, 0.19], [0.22, 0.12]],
    [[0.68, 0.28], [0.73, 0.34], [0.79, 0.31], [0.84, 0.37], [0.9, 0.34]],
    [[0.25, 0.8], [0.3, 0.75], [0.36, 0.78], [0.4, 0.71]],
  );
}

function startGame() {
  running = true;
  score = 0;
  wave = 1;
  spawnTimer = 0;
  coreTimer = 0.8;
  flash = 0;
  shake = 0;
  player.x = width * 0.5;
  player.y = height * 0.68;
  player.vx = 0;
  player.vy = 0;
  player.boost = BOOST_CAPACITY;
  player.phaseTime = 0;
  player.phaseCooldown = 0;
  keys.clear();
  voids.length = 0;
  cores.length = 0;
  particles.length = 0;
  ui.score.textContent = "0";
  ui.wave.textContent = "1";
  ui.startScreen.classList.add("hidden");
  ui.gameOverScreen.classList.add("hidden");
  ui.hud.classList.remove("hidden");
  ui.phaseButton.classList.remove("hidden");
  ui.thrustMeter.classList.remove("hidden");
  updatePhaseStatus();
  lastTime = performance.now();
  ensureAudio();
  playTone(330, 0.08, "sine", 0.05);
  requestAnimationFrame(loop);
}

function endGame() {
  running = false;
  best = Math.max(best, score);
  localStorage.setItem("orbitDashBest", String(best));
  ui.best.textContent = best;
  ui.finalScore.textContent = score;
  ui.finalBest.textContent = best;
  ui.gameOverScreen.classList.remove("hidden");
  ui.phaseButton.classList.add("hidden");
  ui.thrustMeter.classList.add("hidden");
  playTone(90, 0.35, "sawtooth", 0.055);
  shake = 14;
  flash = 1;
}

function ensureAudio() {
  if (!audioContext) {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioContext.state === "suspended") audioContext.resume();
}

function playTone(frequency, duration, type = "sine", volume = 0.03) {
  if (!soundEnabled) return;
  ensureAudio();
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, audioContext.currentTime);
  gain.gain.setValueAtTime(volume, audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);
  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  oscillator.start();
  oscillator.stop(audioContext.currentTime + duration);
}

function activateQuantumPhase() {
  if (!running || player.phaseCooldown > 0) return;
  player.phaseTime = 0.85;
  player.phaseCooldown = 4.5;
  addBurst(player.x, player.y, "#ff4fd8", 14);
  playTone(680, 0.16, "sine", 0.045);
  updatePhaseStatus();
}

function updatePhaseStatus() {
  const active = player.phaseTime > 0;
  const ready = player.phaseCooldown <= 0;
  const state = active ? "active" : ready ? "ready" : "cooldown";
  const label = active ? "TUNNELING" : ready ? "READY" : `${Math.ceil(player.phaseCooldown)}s`;

  ui.phaseButton.classList.remove("active", "ready", "cooldown");
  ui.phaseButton.classList.add(state);
  ui.phaseButton.disabled = !running || !ready;
  ui.phaseStatus.textContent = label;
  ui.phaseButton.setAttribute(
    "aria-label",
    active
      ? "Quantum phase active. Tunneling through hazards."
      : ready
        ? "Quantum phase ready. Press Q to activate."
        : `Quantum phase recharging. ${label} remaining.`,
  );
}

function spawnVoid() {
  const margin = 50;
  const side = Math.random();
  const kindRoll = Math.random();
  const type = kindRoll < 0.3 ? "asteroid" : kindRoll < 0.45 ? "comet" : "blackhole";
  let x;
  let y;
  let vx;
  let vy;
  const speed = (80 + wave * 12 + Math.random() * 55) * (type === "comet" ? 1.55 : 1);

  if (side < 0.38) {
    x = margin + Math.random() * (width - margin * 2);
    y = -40;
    vx = (Math.random() - 0.5) * 70;
    vy = speed;
  } else if (side < 0.69) {
    x = -40;
    y = 100 + Math.random() * (height - 180);
    vx = speed;
    vy = (Math.random() - 0.5) * 60;
  } else {
    x = width + 40;
    y = 100 + Math.random() * (height - 180);
    vx = -speed;
    vy = (Math.random() - 0.5) * 60;
  }

  voids.push({
    type,
    x,
    y,
    vx,
    vy,
    radius: type === "comet" ? 8 + Math.random() * 4 : type === "asteroid" ? 11 + Math.random() * 8 : 13 + Math.random() * 10,
    spin: Math.random() * Math.PI * 2,
    facets: Array.from({ length: 10 }, (_, index) => 0.78 + Math.sin(index * 9.17 + side * 31) * 0.19),
  });
}

function spawnCore() {
  const margin = 44;
  cores.push({
    x: margin + Math.random() * (width - margin * 2),
    y: margin + 30 + Math.random() * (height - margin * 2 - 90),
    radius: 9,
    pulse: Math.random() * Math.PI * 2,
  });
}

function addBurst(x, y, color, count = 12) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 40 + Math.random() * 160;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.5 + Math.random() * 0.5,
      maxLife: 1,
      color,
      radius: 1 + Math.random() * 2,
    });
  }
}

function update(dt) {
  for (const star of stars) star.phase += dt;
  for (const planet of planets) planet.phase += dt * 0.08;
  for (const galaxy of galaxies) galaxy.phase += dt * 0.006;

  player.phaseTime = Math.max(0, player.phaseTime - dt);
  player.phaseCooldown = Math.max(0, player.phaseCooldown - dt);
  updatePhaseStatus();

  const boostActive = keys.has(" ") && player.boost > 0;
  const acceleration = boostActive ? 1450 : 900;
  let inputX = 0;
  let inputY = 0;

  if (keys.has("arrowleft") || keys.has("a")) inputX -= 1;
  if (keys.has("arrowright") || keys.has("d")) inputX += 1;
  if (keys.has("arrowup") || keys.has("w")) inputY -= 1;
  if (keys.has("arrowdown") || keys.has("s")) inputY += 1;

  if (pointer.active) {
    const dx = pointer.x - player.x;
    const dy = pointer.y - player.y;
    const distance = Math.hypot(dx, dy);
    if (distance > 8) {
      inputX = dx / distance;
      inputY = dy / distance;
    }
  }

  if (inputX !== 0 || inputY !== 0) {
    const length = Math.hypot(inputX, inputY);
    player.vx += (inputX / length) * acceleration * dt;
    player.vy += (inputY / length) * acceleration * dt;
  }

  const drag = Math.pow(boostActive ? 0.98 : 0.955, dt * 60);
  player.vx *= drag;
  player.vy *= drag;

  const maxSpeed = boostActive ? 470 : 330;
  const speed = Math.hypot(player.vx, player.vy);
  if (speed > maxSpeed) {
    player.vx = (player.vx / speed) * maxSpeed;
    player.vy = (player.vy / speed) * maxSpeed;
  }

  if (boostActive) {
    player.boost = Math.max(0, player.boost - dt);
  } else if (!keys.has(" ")) {
    player.boost = Math.min(BOOST_CAPACITY, player.boost + dt * 0.45);
  }

  const velocityPercent = Math.round(Math.min(Math.hypot(player.vx, player.vy) / maxSpeed, 1) * 100);
  const boostPercent = Math.round((player.boost / BOOST_CAPACITY) * 100);
  ui.speedReadout.textContent = velocityPercent;
  ui.speedFill.style.width = `${velocityPercent}%`;
  ui.speedTrack.setAttribute("aria-valuenow", velocityPercent);
  ui.boostFill.style.width = `${boostPercent}%`;
  ui.thrustMeter.classList.toggle("boosting", boostActive);
  ui.boostStatus.textContent = boostActive
    ? "BOOSTING"
    : player.boost >= BOOST_CAPACITY
      ? "READY"
      : player.boost > 0
        ? "RECHARGING"
        : keys.has(" ")
          ? "RELEASE SPACE"
          : "RECHARGING";

  player.x = Math.max(player.radius, Math.min(width - player.radius, player.x + player.vx * dt));
  player.y = Math.max(player.radius, Math.min(height - player.radius, player.y + player.vy * dt));

  player.trailTimer -= dt;
  if (player.trailTimer <= 0) {
    player.trailTimer = boostActive ? 0.025 : 0.045;
    particles.push({
      x: player.x,
      y: player.y,
      vx: -player.vx * 0.12 + (Math.random() - 0.5) * 18,
      vy: -player.vy * 0.12 + (Math.random() - 0.5) * 18,
      life: 0.35,
      maxLife: 0.35,
      color: player.phaseTime > 0 ? "#ff4fd8" : boostActive ? "#ff4fd8" : "#67e8f9",
      radius: boostActive ? 3 : 2,
    });
  }

  spawnTimer -= dt;
  if (spawnTimer <= 0) {
    spawnVoid();
    const interval = Math.max(0.34, 1.05 - wave * 0.055);
    spawnTimer = interval * (0.72 + Math.random() * 0.65);
  }

  coreTimer -= dt;
  if (coreTimer <= 0) {
    if (cores.length < 2) spawnCore();
    coreTimer = 2.2 + Math.random() * 1.8;
  }

  for (const item of voids) {
    item.x += item.vx * dt;
    item.y += item.vy * dt;
    item.spin += dt * 1.8;

    if (
      player.phaseTime <= 0 &&
      Math.hypot(item.x - player.x, item.y - player.y) < item.radius + player.radius
    ) {
      addBurst(player.x, player.y, "#ff4fd8", 28);
      endGame();
      return;
    }
  }

  for (let i = cores.length - 1; i >= 0; i--) {
    const core = cores[i];
    core.pulse += dt * 4;
    if (Math.hypot(core.x - player.x, core.y - player.y) < core.radius + player.radius + 5) {
      cores.splice(i, 1);
      score += 100 * wave;
      wave = 1 + Math.floor(score / 700);
      ui.score.textContent = score;
      ui.wave.textContent = wave;
      flash = 0.45;
      addBurst(core.x, core.y, "#67e8f9", 18);
      playTone(440 + wave * 35, 0.1, "triangle", 0.04);
    }
  }

  for (let i = voids.length - 1; i >= 0; i--) {
    const item = voids[i];
    if (item.x < -100 || item.x > width + 100 || item.y < -100 || item.y > height + 100) {
      voids.splice(i, 1);
      score += 5;
      ui.score.textContent = score;
      wave = 1 + Math.floor(score / 700);
      ui.wave.textContent = wave;
    }
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const particle = particles[i];
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vx *= Math.pow(0.96, dt * 60);
    particle.vy *= Math.pow(0.96, dt * 60);
    if (particle.life <= 0) particles.splice(i, 1);
  }

  flash = Math.max(0, flash - dt * 2.5);
  shake = Math.max(0, shake - dt * 28);
}

function draw() {
  ctx.save();
  if (shake > 0) {
    ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  }

  const gradient = ctx.createRadialGradient(width * 0.5, height * 0.45, 20, width * 0.5, height * 0.45, Math.max(width, height) * 0.7);
  gradient.addColorStop(0, "#15152f");
  gradient.addColorStop(0.62, "#0b0c20");
  gradient.addColorStop(1, "#070816");
  ctx.fillStyle = gradient;
  ctx.fillRect(-30, -30, width + 60, height + 60);

  for (const cloud of nebulae) {
    const glow = ctx.createRadialGradient(cloud.x, cloud.y, 0, cloud.x, cloud.y, cloud.radius);
    glow.addColorStop(0, `rgba(${cloud.color}, 0.12)`);
    glow.addColorStop(0.55, `rgba(${cloud.color}, 0.045)`);
    glow.addColorStop(1, `rgba(${cloud.color}, 0)`);
    ctx.fillStyle = glow;
    ctx.fillRect(cloud.x - cloud.radius, cloud.y - cloud.radius, cloud.radius * 2, cloud.radius * 2);
  }

  for (const galaxy of galaxies) {
    ctx.save();
    ctx.translate(galaxy.x, galaxy.y);
    ctx.rotate(galaxy.phase);
    ctx.scale(1, 0.42);
    const galaxyGlow = ctx.createRadialGradient(0, 0, 0, 0, 0, galaxy.radius);
    galaxyGlow.addColorStop(0, "rgba(210, 220, 255, 0.2)");
    galaxyGlow.addColorStop(0.08, "rgba(142, 155, 255, 0.13)");
    galaxyGlow.addColorStop(0.38, "rgba(103, 116, 230, 0.055)");
    galaxyGlow.addColorStop(1, "rgba(103, 116, 230, 0)");
    ctx.fillStyle = galaxyGlow;
    ctx.beginPath();
    ctx.arc(0, 0, galaxy.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(176, 191, 255, 0.15)";
    ctx.lineWidth = 1.5;
    for (let arm = 0; arm < 3; arm++) {
      ctx.beginPath();
      for (let step = 0; step <= 70; step++) {
        const progress = step / 70;
        const angle = progress * Math.PI * 3.2 + arm * (Math.PI * 2 / 3);
        const radius = progress * galaxy.radius * 0.88;
        const x = Math.cos(angle) * radius;
        const y = Math.sin(angle) * radius;
        if (step === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  for (const constellation of constellations) {
    ctx.strokeStyle = "rgba(151, 174, 255, 0.13)";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    constellation.forEach(([x, y], index) => {
      const starX = x * width;
      const starY = y * height;
      if (index === 0) ctx.moveTo(starX, starY);
      else ctx.lineTo(starX, starY);
    });
    ctx.stroke();
    for (const [x, y] of constellation) {
      ctx.fillStyle = "rgba(203, 222, 255, 0.52)";
      ctx.beginPath();
      ctx.arc(x * width, y * height, 1.15, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  for (const planet of planets) {
    const { x, y, radius } = planet;
    ctx.save();
    ctx.globalAlpha = planet.opacity;
    if (planet.ring) {
      ctx.strokeStyle = "rgba(190, 218, 255, 0.32)";
      ctx.lineWidth = radius * 0.2;
      ctx.beginPath();
      ctx.ellipse(x, y, radius * 1.7, radius * 0.42, -0.3, 0, Math.PI * 2);
      ctx.stroke();
    }
    const planetGradient = ctx.createLinearGradient(x - radius, y - radius, x + radius, y + radius);
    planetGradient.addColorStop(0, planet.colors[0]);
    planetGradient.addColorStop(1, planet.colors[1]);
    ctx.shadowColor = planet.colors[0];
    ctx.shadowBlur = 18;
    ctx.fillStyle = planetGradient;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(240, 218, 255, 0.12)";
    ctx.beginPath();
    ctx.ellipse(x - radius * 0.22, y - radius * 0.3, radius * 0.95, radius * 0.15, -0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(10, 12, 35, 0.17)";
    ctx.beginPath();
    ctx.ellipse(x + radius * 0.48, y, radius * 0.38, radius * 1.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const moonAngle = planet.phase;
    const moonX = x + Math.cos(moonAngle) * radius * 1.9;
    const moonY = y + Math.sin(moonAngle) * radius * 0.62;
    ctx.fillStyle = "rgba(220, 226, 255, 0.72)";
    ctx.shadowColor = "#c5d5ff";
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(moonX, moonY, Math.max(2, radius * 0.1), 0, Math.PI * 2);
    ctx.fill();
    if (planet.ring) {
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(190, 218, 255, 0.24)";
      ctx.lineWidth = radius * 0.11;
      ctx.beginPath();
      ctx.ellipse(x, y, radius * 1.7, radius * 0.42, -0.3, Math.PI, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.strokeStyle = "rgba(116, 109, 180, 0.055)";
  ctx.lineWidth = 1;
  const grid = 48;
  const offsetX = (player.x * 0.015) % grid;
  const offsetY = (player.y * 0.015) % grid;
  ctx.beginPath();
  for (let x = -grid + offsetX; x < width + grid; x += grid) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let y = -grid + offsetY; y < height + grid; y += grid) {
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();

  for (const star of stars) {
    ctx.globalAlpha = star.a * (0.72 + Math.sin(star.phase * 1.5) * 0.28);
    ctx.fillStyle = "#d9dbff";
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  for (const core of cores) {
    const pulse = 1 + Math.sin(core.pulse) * 0.18;
    ctx.save();
    ctx.translate(core.x, core.y);
    ctx.rotate(core.pulse * 0.25);
    ctx.shadowColor = "#67e8f9";
    ctx.shadowBlur = 18;
    ctx.fillStyle = "#67e8f9";
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const radius = i % 2 === 0 ? core.radius * pulse : core.radius * 0.48 * pulse;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  for (const item of voids) {
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate(item.type === "comet" ? Math.atan2(item.vy, item.vx) : item.spin);
    if (item.type === "comet") {
      const tailLength = item.radius * 7;
      const tail = ctx.createLinearGradient(0, 0, -tailLength, 0);
      tail.addColorStop(0, "rgba(255, 244, 202, 0.75)");
      tail.addColorStop(0.35, "rgba(255, 153, 111, 0.3)");
      tail.addColorStop(1, "rgba(255, 79, 216, 0)");
      ctx.strokeStyle = tail;
      ctx.lineWidth = item.radius * 1.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-tailLength, 0);
      ctx.stroke();
      ctx.fillStyle = "#fff2c2";
      ctx.shadowColor = "#ff9d73";
      ctx.shadowBlur = 17;
      ctx.beginPath();
      ctx.arc(0, 0, item.radius, 0, Math.PI * 2);
      ctx.fill();
    } else if (item.type === "asteroid") {
      const rockGradient = ctx.createRadialGradient(-item.radius * 0.35, -item.radius * 0.42, 1, 0, 0, item.radius * 1.3);
      rockGradient.addColorStop(0, "#c8a58d");
      rockGradient.addColorStop(1, "#51465e");
      ctx.fillStyle = rockGradient;
      ctx.strokeStyle = "rgba(236, 193, 159, 0.5)";
      ctx.lineWidth = 1.5;
      ctx.shadowColor = "#c28b6b";
      ctx.shadowBlur = 9;
      ctx.beginPath();
      item.facets.forEach((scale, index) => {
        const angle = (index / item.facets.length) * Math.PI * 2;
        const pointX = Math.cos(angle) * item.radius * scale;
        const pointY = Math.sin(angle) * item.radius * scale;
        if (index === 0) ctx.moveTo(pointX, pointY);
        else ctx.lineTo(pointX, pointY);
      });
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "rgba(35, 30, 48, 0.4)";
      ctx.beginPath();
      ctx.arc(-item.radius * 0.25, -item.radius * 0.14, item.radius * 0.18, 0, Math.PI * 2);
      ctx.arc(item.radius * 0.32, item.radius * 0.28, item.radius * 0.11, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = "rgba(255, 79, 216, 0.42)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, item.radius + 5, 0, Math.PI * 1.55);
      ctx.stroke();
      ctx.rotate(-item.spin * 2);
      ctx.fillStyle = "#090818";
      ctx.shadowColor = "#ff4fd8";
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(0, 0, item.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 79, 216, 0.55)";
      ctx.beginPath();
      ctx.arc(-item.radius * 0.22, -item.radius * 0.25, item.radius * 0.38, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  for (const particle of particles) {
    ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
    ctx.fillStyle = particle.color;
    ctx.shadowColor = particle.color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;

  if (running) {
    ctx.save();
    ctx.translate(player.x, player.y);
    const angle = Math.atan2(player.vy, player.vx) + Math.PI / 2;
    ctx.rotate(angle);
    const phaseActive = player.phaseTime > 0;
    ctx.shadowColor = phaseActive ? "#ff4fd8" : "#67e8f9";
    ctx.shadowBlur = 18;
    ctx.globalAlpha = phaseActive ? 0.7 : 1;
    if (phaseActive) {
      ctx.strokeStyle = "rgba(255, 79, 216, 0.8)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 20, 8, Math.sin(performance.now() * 0.012) * 0.3, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = phaseActive ? "#ffe2f8" : "#dffcff";
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(11, 11);
    ctx.lineTo(0, 7);
    ctx.lineTo(-11, 11);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#67e8f9";
    ctx.beginPath();
    ctx.moveTo(-4, 9);
    ctx.lineTo(0, 18 + Math.random() * 5);
    ctx.lineTo(4, 9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  if (flash > 0) {
    ctx.fillStyle = `rgba(103, 232, 249, ${flash * 0.12})`;
    ctx.fillRect(-30, -30, width + 60, height + 60);
  }
  ctx.restore();
}

function loop(time) {
  if (!running) {
    draw();
    return;
  }
  const dt = Math.min((time - lastTime) / 1000, 0.033);
  lastTime = time;
  update(dt);
  draw();
  if (running) requestAnimationFrame(loop);
  else draw();
}

window.addEventListener("resize", resize);
window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  const gameKeys = ["arrowleft", "arrowright", "arrowup", "arrowdown", " ", "w", "a", "s", "d", "q"];
  if (gameKeys.includes(key)) {
    event.preventDefault();
  }
  if (key === "q" && !event.repeat) activateQuantumPhase();
  if (["arrowleft", "arrowright", "arrowup", "arrowdown", " ", "w", "a", "s", "d"].includes(key)) {
    keys.add(key);
  }
});
window.addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));
window.addEventListener("blur", () => {
  keys.clear();
  pointer.active = false;
});

canvas.addEventListener("pointerdown", (event) => {
  pointer.active = true;
  const rect = canvas.getBoundingClientRect();
  pointer.x = event.clientX - rect.left;
  pointer.y = event.clientY - rect.top;
  canvas.setPointerCapture?.(event.pointerId);
});
canvas.addEventListener("pointermove", (event) => {
  if (!pointer.active) return;
  const rect = canvas.getBoundingClientRect();
  pointer.x = event.clientX - rect.left;
  pointer.y = event.clientY - rect.top;
});
canvas.addEventListener("pointerup", () => {
  pointer.active = false;
});
canvas.addEventListener("pointercancel", () => {
  pointer.active = false;
});

ui.startButton.addEventListener("click", startGame);
ui.restartButton.addEventListener("click", startGame);
ui.phaseButton.addEventListener("click", activateQuantumPhase);
ui.soundButton.addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  ui.soundIcon.textContent = soundEnabled ? "♪" : "×";
  ui.soundButton.setAttribute("aria-label", soundEnabled ? "Mute sound" : "Enable sound");
  if (soundEnabled) playTone(440, 0.08, "sine", 0.04);
});

resize();
draw();
