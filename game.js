(() => {
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  // HUD Elements
  const levelSubtitle = document.getElementById('level-subtitle');
  const heatBar = document.getElementById('heat-bar');
  const heatValue = document.getElementById('heat-value');
  const heatCard = document.querySelector('.heat-card');
  const biomassBar = document.getElementById('biomass-bar');
  const biomassValue = document.getElementById('biomass-value');
  const nutrientsValue = document.getElementById('nutrients-value');
  const energyValue = document.getElementById('energy-value');
  const energyPill = document.querySelector('.energy-pill');
  const networkValue = document.getElementById('network-value');
  const networkPill = document.querySelector('.network-pill');
  const embersValue = document.getElementById('embers-value');
  const timerValue = document.getElementById('timer-value');
  const scoreValue = document.getElementById('score-value');
  const statusHint = document.getElementById('status-hint');
  const thermalStatus = document.getElementById('thermal-status');

  // Overlays & Buttons
  const overlays = {
    menu: document.getElementById('overlay-menu'),
    pause: document.getElementById('overlay-pause'),
    win: document.getElementById('overlay-win'),
    lose: document.getElementById('overlay-lose'),
  };

  const btnStart = document.getElementById('btn-start');
  const btnPause = document.getElementById('btn-pause');
  const btnRestart = document.getElementById('btn-restart');
  const btnSound = document.getElementById('btn-sound');
  const btnResume = document.getElementById('btn-resume');
  const btnMenu = document.getElementById('btn-menu');
  const btnNextLevel = document.getElementById('btn-next-level');
  const btnWinMenu = document.getElementById('btn-win-menu');
  const btnRetry = document.getElementById('btn-retry');
  const btnLoseMenu = document.getElementById('btn-lose-menu');
  const levelBtns = document.querySelectorAll('.level-btn');

  const winTitle = document.getElementById('win-title');
  const winStats = document.getElementById('win-stats');
  const loseReason = document.getElementById('lose-reason');

  // Simple Web Audio Synthesizer
  class SoundEngine {
    constructor() {
      this.enabled = true;
      this.ctx = null;
    }
    init() {
      if (!this.ctx && (window.AudioContext || window.webkitAudioContext)) {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      }
    }
    playTone(freq, duration, type = 'sine', volume = 0.08, slideTo = null) {
      if (!this.enabled) return;
      this.init();
      if (!this.ctx) return;
      if (this.ctx.state === 'suspended') this.ctx.resume();

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(slideTo, this.ctx.currentTime + duration);
      }
      gain.gain.setValueAtTime(volume, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + duration);
    }
    collect() {
      this.playTone(520, 0.14, 'triangle', 0.1, 880);
    }
    absorbHeat() {
      this.playTone(330, 0.18, 'sine', 0.1, 660);
    }
    surge() {
      this.playTone(220, 0.18, 'sine', 0.07, 440);
    }
    damage() {
      this.playTone(150, 0.22, 'sawtooth', 0.08, 70);
    }
    win() {
      this.playTone(440, 0.18, 'triangle', 0.09);
      setTimeout(() => this.playTone(554, 0.18, 'triangle', 0.09), 110);
      setTimeout(() => this.playTone(659, 0.35, 'triangle', 0.1), 220);
    }
    lose() {
      this.playTone(260, 0.22, 'sawtooth', 0.08, 130);
      setTimeout(() => this.playTone(130, 0.35, 'sawtooth', 0.08, 80), 180);
    }
    startMusic() {
      if (!this.enabled || this.musicTimer) return;
      this.init();
      const notes = [110, 130.81, 146.83, 164.81, 196];
      let step = 0;
      this.musicTimer = setInterval(() => {
        if (!this.enabled || gameState !== 'playing') return;
        const freq = notes[step % notes.length];
        this.playTone(freq, 0.9, 'sine', 0.025);
        step++;
      }, 1100);
    }
    stopMusic() {
      if (this.musicTimer) {
        clearInterval(this.musicTimer);
        this.musicTimer = null;
      }
    }
  }

  const sfx = new SoundEngine();

  // 3 Playable Levels
  const LEVELS = [
    {
      name: 'Level 1: Fungal Awakening',
      hint: 'Tutorial: Press [E] near orange Heat Sources to absorb heat, [Space] to release & convert 30 kW Energy, then reach the Exit!',
      start: { x: 110, y: 320 },
      core: { x: 960, y: 320, r: 36 },
      energyRequired: 30,
      heatDrain: 1.6,
      vents: [
        { x: 180, y: 320, r: 85 },
        { x: 560, y: 320, r: 85 },
      ],
      coldZones: [],
      magma: [],
      nutrients: [
        { x: 350, y: 240 },
        { x: 560, y: 320 },
        { x: 760, y: 240 },
      ],
    },
    {
      name: 'Level 2: Spore Circuit',
      hint: 'Spore Circuit: Limited vent charges! Energize Chute B first (30 kW), then reach Chute A (60 kW)!',
      start: { x: 95, y: 520 },
      core: { x: 990, y: 120, r: 34 },
      decoyCore: { x: 990, y: 500, r: 32, charged: false },
      energyRequired: 60,
      heatDrain: 4.2,
      vents: [
        { x: 95, y: 520, r: 72, charges: 3 },
        { x: 380, y: 340, r: 70, charges: 3 },
        { x: 710, y: 460, r: 72, charges: 3 },
        { x: 810, y: 180, r: 68, charges: 3 },
      ],
      coldZones: [
        { x: 240, y: 410, r: 82 },
        { x: 580, y: 300, r: 85 },
      ],
      magma: [
        { x: 560, y: 510, r: 34, pulse: 0 },
      ],
      dormantSpores: [
        { x: 340, y: 180, vx: 65, vy: 0, minX: 250, maxX: 520, r: 18 },
        { x: 740, y: 300, vx: 0, vy: 70, minY: 190, maxY: 420, r: 18 },
        { x: 520, y: 400, vx: 75, vy: 0, minX: 400, maxX: 680, r: 16 },
      ],
      nutrients: [
        { x: 210, y: 220 },
        { x: 380, y: 340 },
        { x: 430, y: 540 },
        { x: 580, y: 140 },
        { x: 710, y: 460 },
        { x: 810, y: 180 },
      ],
    },
    {
      name: 'Level 3: Thermophile Master',
      hint: 'Final Challenge: Manage limited vents, dodge Magma & Dormant Spores, balance Chute B, and reach 90 kW!',
      start: { x: 95, y: 120 },
      core: { x: 995, y: 520, r: 36 },
      decoyCore: { x: 960, y: 130, r: 32, charged: false },
      energyRequired: 90,
      heatDrain: 5.4,
      vents: [
        { x: 95, y: 120, r: 70, charges: 3 },
        { x: 330, y: 470, r: 68, charges: 3 },
        { x: 550, y: 160, r: 68, charges: 3 },
        { x: 770, y: 380, r: 70, charges: 3 },
      ],
      coldZones: [
        { x: 280, y: 230, r: 78 },
        { x: 550, y: 390, r: 85 },
        { x: 840, y: 150, r: 82 },
      ],
      magma: [
        { x: 410, y: 130, r: 34, pulse: 0.5 },
        { x: 420, y: 330, r: 38, pulse: 1.2 },
        { x: 680, y: 240, r: 36, pulse: 2.1 },
        { x: 690, y: 520, r: 40, pulse: 0.8 },
      ],
      dormantSpores: [
        { x: 240, y: 340, vx: 80, vy: 0, minX: 140, maxX: 360, r: 18 },
        { x: 620, y: 320, vx: 0, vy: 85, minY: 200, maxY: 460, r: 18 },
        { x: 860, y: 290, vx: 75, vy: 0, minX: 760, maxX: 980, r: 18 },
      ],
      nutrients: [
        { x: 140, y: 360 },
        { x: 240, y: 540 },
        { x: 330, y: 470 },
        { x: 430, y: 230 },
        { x: 550, y: 160 },
        { x: 550, y: 530 },
        { x: 770, y: 130 },
        { x: 770, y: 380 },
        { x: 950, y: 280 },
      ],
    },
  ];

  // Game State
  const STORAGE_KEY = 'mycelium_thermophile_unlocked';
  let unlockedLevel = Number(localStorage.getItem(STORAGE_KEY) || 0);
  let currentLevelIndex = 0;
  let selectedMenuLevel = 0;
  let gameState = 'menu'; // 'menu' | 'playing' | 'paused' | 'win' | 'lose'
  let score = 0;
  let energy = 0;
  let embers = 0;
  let levelTime = 0;
  let lastTime = 0;
  let elapsed = 0;

  // Player & Mycelium Network
  const player = {
    x: 100,
    y: 320,
    vx: 0,
    vy: 0,
    angle: 0,
    speed: 175,
    radius: 10,
    heat: 100,
    biomass: 100,
    trail: [],
    branches: [],
    invulnTimer: 0,
  };

  let activeLevel = null;
  let nutrients = [];
  let particles = [];
  let spores = [];
  let bgMushrooms = [];
  let bgRoots = [];
  let heatPulses = [];

  // Input State
  const keys = {};
  const pointer = { active: false, x: 0, y: 0 };

  function showOverlay(name) {
    Object.values(overlays).forEach((el) => el.classList.remove('active'));
    if (name && overlays[name]) {
      overlays[name].classList.add('active');
    }
  }

  function initAmbientSpores() {
    spores = [];
    const sporeColors = ['56, 242, 216', '167, 139, 250', '255, 190, 66'];
    for (let i = 0; i < 65; i++) {
      spores.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        r: 1 + Math.random() * 2.6,
        vx: (Math.random() - 0.5) * 14,
        vy: -5 - Math.random() * 14,
        alpha: 0.18 + Math.random() * 0.55,
        phase: Math.random() * Math.PI * 2,
        color: sporeColors[i % sporeColors.length],
      });
    }

    // Decorative glowing background mushrooms
    bgMushrooms = [];
    const mushColors = ['#38f2d8', '#a78bfa', '#ffbe42'];
    for (let i = 0; i < 14; i++) {
      const fromTop = i % 3 === 0;
      bgMushrooms.push({
        x: 45 + (i * (canvas.width - 90)) / 13 + (Math.random() - 0.5) * 30,
        y: fromTop ? 16 + Math.random() * 18 : canvas.height - 12 - Math.random() * 18,
        scale: 0.65 + Math.random() * 0.7,
        flip: fromTop ? -1 : 1,
        color: mushColors[i % mushColors.length],
        phase: Math.random() * Math.PI * 2,
      });
    }

    // Animated hanging/rising underground roots
    bgRoots = [];
    for (let i = 0; i < 16; i++) {
      bgRoots.push({
        x: 30 + (i * (canvas.width - 60)) / 15 + (Math.random() - 0.5) * 25,
        len: 45 + Math.random() * 75,
        fromTop: i % 2 === 0,
        phase: Math.random() * Math.PI * 2,
        width: 1.5 + Math.random() * 2,
      });
    }
  }

  function loadLevel(index) {
    currentLevelIndex = index;
    activeLevel = LEVELS[index];
    levelSubtitle.textContent = activeLevel.name;
    statusHint.textContent = activeLevel.hint;

    player.x = activeLevel.start.x;
    player.y = activeLevel.start.y;
    player.vx = 0;
    player.vy = 0;
    player.angle = 0;
    player.heat = 100;
    player.biomass = 100;
    player.trail = [{ x: player.x, y: player.y }];
    player.branches = [];
    player.invulnTimer = 0;

    nutrients = activeLevel.nutrients.map((n) => ({
      x: n.x,
      y: n.y,
      r: 11,
      collected: false,
      bob: Math.random() * Math.PI * 2,
    }));

    // Reset decoyCore charged state on level load
    if (activeLevel.decoyCore) activeLevel.decoyCore.charged = false;

    particles = [];
    heatPulses = [];
    levelTime = 0;
    embers = 0;
    initAmbientSpores();
    updateHUD(inVent, inCold);
  }

  function spawnParticles(x, y, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 30 + Math.random() * 90;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.5 + Math.random() * 0.4,
        maxLife: 0.9,
        color,
        r: 2 + Math.random() * 2.5,
      });
    }
  }

  function updateHUD(inVent = false, inCold = false) {
    const collected = nutrients.filter((n) => n.collected).length;
    heatBar.style.width = `${Math.max(0, Math.min(100, player.heat))}%`;
    heatValue.textContent = `${Math.ceil(player.heat)}%`;
    biomassBar.style.width = `${Math.max(0, Math.min(100, player.biomass))}%`;
    biomassValue.textContent = `${Math.ceil(player.biomass)}%`;
    nutrientsValue.textContent = `${collected} / ${nutrients.length}`;
    if (energyValue) energyValue.textContent = `${Math.floor(energy)} kW`;
    if (networkValue && nutrients.length > 0) {
      const pct = Math.round((collected / nutrients.length) * 100);
      networkValue.textContent = `${pct}%`;
    }
    if (embersValue) embersValue.textContent = embers;
    if (timerValue) {
      const mins = String(Math.floor(levelTime / 60)).padStart(2, '0');
      const secs = String(Math.floor(levelTime % 60)).padStart(2, '0');
      timerValue.textContent = `${mins}:${secs}`;
    }
    scoreValue.textContent = score;

    if (thermalStatus) {
      thermalStatus.classList.remove('optimal', 'warming', 'chilled', 'critical');
      if (player.heat <= 25 || player.biomass <= 30) {
        thermalStatus.textContent = 'CRITICAL';
        thermalStatus.classList.add('critical');
      } else if (inVent) {
        thermalStatus.textContent = 'WARMING';
        thermalStatus.classList.add('warming');
      } else if (inCold) {
        thermalStatus.textContent = 'CHILLED';
        thermalStatus.classList.add('chilled');
      } else {
        thermalStatus.textContent = 'OPTIMAL';
        thermalStatus.classList.add('optimal');
      }
    }
  }

  function update(dt) {
    elapsed += dt;
    levelTime += dt;

    // Update ambient spores
    for (const s of spores) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.y < -10) s.y = canvas.height + 10;
      if (s.x < -10) s.x = canvas.width + 10;
      if (s.x > canvas.width + 10) s.x = -10;
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    // Update travelling orange heat pulses along fungal pathways & convert to electrical energy
    for (let i = heatPulses.length - 1; i >= 0; i--) {
      const hp = heatPulses[i];
      hp.progress += dt * 42;
      energy += 18 * dt;
      if (energyPill && !energyPill.classList.contains('charging')) {
        energyPill.classList.add('charging');
        setTimeout(() => energyPill.classList.remove('charging'), 280);
      }
      if (hp.progress >= player.trail.length - 1) {
        energy += 25;
        score += 40;
        heatPulses.splice(i, 1);
      }
    }

    if (player.invulnTimer > 0) player.invulnTimer -= dt;

    // Steering input
    let dx = 0;
    let dy = 0;
    if (keys['ArrowUp'] || keys['KeyW']) dy -= 1;
    if (keys['ArrowDown'] || keys['KeyS']) dy += 1;
    if (keys['ArrowLeft'] || keys['KeyA']) dx -= 1;
    if (keys['ArrowRight'] || keys['KeyD']) dx += 1;

    if (dx === 0 && dy === 0 && pointer.active) {
      const pdx = pointer.x - player.x;
      const pdy = pointer.y - player.y;
      const dist = Math.hypot(pdx, pdy);
      if (dist > 8) {
        dx = pdx / dist;
        dy = pdy / dist;
      }
    }

    const len = Math.hypot(dx, dy);
    if (len > 0) {
      dx /= len;
      dy /= len;
      player.angle = Math.atan2(dy, dx);
    }

    // Smooth velocity-based keyboard movement
    const accel = 950;
    const damping = 0.86;
    const surging = (keys['Space'] || keys['ShiftLeft']) && player.heat > 15 && len > 0;
    const maxSpeed = surging ? player.speed * 1.55 : player.speed;

    if (len > 0) {
      player.vx += dx * accel * dt;
      player.vy += dy * accel * dt;
      const spd = Math.hypot(player.vx, player.vy);
      if (spd > maxSpeed) {
        player.vx = (player.vx / spd) * maxSpeed;
        player.vy = (player.vy / spd) * maxSpeed;
      }
    } else {
      player.vx *= Math.pow(damping, dt * 60);
      player.vy *= Math.pow(damping, dt * 60);
    }

    if (surging) {
      player.heat -= 14 * dt;
      if (Math.random() < 0.35) {
        spawnParticles(player.x, player.y, '#ffbe42', 1);
      }
    }

    player.x += player.vx * dt;
    player.y += player.vy * dt;

    // Keep inside cavern bounds
    const pad = 18;
    player.x = Math.max(pad, Math.min(canvas.width - pad, player.x));
    player.y = Math.max(pad, Math.min(canvas.height - pad, player.y));

    // Record mycelium trail & organic branches
    const lastPt = player.trail[player.trail.length - 1];
    if (Math.hypot(player.x - lastPt.x, player.y - lastPt.y) > 8) {
      player.trail.push({ x: player.x, y: player.y });
      if (player.trail.length > 420) player.trail.shift();

      if (Math.random() < 0.24) {
        const branchAngle = player.angle + (Math.random() - 0.5) * 1.8;
        const branchLen = 14 + Math.random() * 24;
        player.branches.push({
          x1: player.x,
          y1: player.y,
          x2: player.x + Math.cos(branchAngle) * branchLen,
          y2: player.y + Math.sin(branchAngle) * branchLen,
          alpha: 0.7,
        });
        if (player.branches.length > 140) player.branches.shift();
      }
    }

    // Environmental effects: Thermal Vents
    let inVent = false;
    for (const v of activeLevel.vents) {
      if (Math.hypot(player.x - v.x, player.y - v.y) < v.r) {
        inVent = true;
        player.heat = Math.min(100, player.heat + 26 * dt);
        player.biomass = Math.min(100, player.biomass + 10 * dt);
      }
    }

    // Cold Zones
    let inCold = false;
    for (const c of activeLevel.coldZones) {
      if (Math.hypot(player.x - c.x, player.y - c.y) < c.r) {
        inCold = true;
        player.heat -= 18 * dt;
      }
    }

    if (!inVent && !inCold) {
      player.heat -= activeLevel.heatDrain * dt;
    }

    // Magma Hazards
    for (const m of activeLevel.magma) {
      const dist = Math.hypot(player.x - m.x, player.y - m.y);
      if (dist < m.r + player.radius - 2 && player.invulnTimer <= 0) {
        player.biomass -= 34;
        player.invulnTimer = 0.75;
        sfx.damage();
        spawnParticles(player.x, player.y, '#ff4d6d', 16);
        // Knockback
        const kAngle = Math.atan2(player.y - m.y, player.x - m.x);
        player.x += Math.cos(kAngle) * 28;
        player.y += Math.sin(kAngle) * 28;
      }
    }

    // Moving Dormant Spore Dead-Ends
    if (activeLevel.dormantSpores) {
      for (const ds of activeLevel.dormantSpores) {
        ds.x += (ds.vx || 0) * dt;
        ds.y += (ds.vy || 0) * dt;
        if (ds.minX !== undefined && (ds.x < ds.minX || ds.x > ds.maxX)) ds.vx *= -1;
        if (ds.minY !== undefined && (ds.y < ds.minY || ds.y > ds.maxY)) ds.vy *= -1;

        const dist = Math.hypot(player.x - ds.x, player.y - ds.y);
        if (dist < ds.r + player.radius && player.invulnTimer <= 0) {
          player.biomass -= 22;
          player.invulnTimer = 0.65;
          sfx.damage();
          spawnParticles(player.x, player.y, '#94a3b8', 12);
          const kAngle = Math.atan2(player.y - ds.y, player.x - ds.x);
          player.x += Math.cos(kAngle) * 24;
          player.y += Math.sin(kAngle) * 24;
        }
      }
    }

    // Nutrient collection
    for (const n of nutrients) {
      if (!n.collected && Math.hypot(player.x - n.x, player.y - n.y) < n.r + player.radius + 6) {
        n.collected = true;
        score += 150;
        player.biomass = Math.min(100, player.biomass + 18);
        player.heat = Math.min(100, player.heat + 12);
        sfx.collect();
        spawnParticles(n.x, n.y, '#38f2d8', 16);
        if (networkPill) {
          networkPill.classList.add('linked');
          setTimeout(() => networkPill.classList.remove('linked'), 320);
        }
      }
    }

    // Balance energy with Secondary Output Chute (Chute B) if present
    if (activeLevel.decoyCore && !activeLevel.decoyCore.charged && energy >= 30) {
      const dc = activeLevel.decoyCore;
      if (Math.hypot(player.x - dc.x, player.y - dc.y) < dc.r + player.radius) {
        dc.charged = true;
        score += 150;
        sfx.collect();
        spawnParticles(dc.x, dc.y, '#38f2d8', 18);
      }
    }

    // Check Exit Door (Win) - requires all nutrients, sufficient converted energy, and Chute B balanced if present
    const allCollected = nutrients.every((n) => n.collected);
    const chuteBalanced = !activeLevel.decoyCore || activeLevel.decoyCore.charged;
    const doorOpen = allCollected && chuteBalanced && energy >= activeLevel.energyRequired;
    const core = activeLevel.core;
    if (doorOpen && Math.hypot(player.x - core.x, player.y - core.y) < core.r + player.radius) {
      score += 300 + Math.round(player.heat * 2);
      sfx.win();
      gameState = 'win';
      if (currentLevelIndex + 1 > unlockedLevel && currentLevelIndex + 1 < LEVELS.length) {
        unlockedLevel = currentLevelIndex + 1;
        localStorage.setItem(STORAGE_KEY, String(unlockedLevel));
        syncLevelButtons();
      }
      if (currentLevelIndex < LEVELS.length - 1) {
        winTitle.textContent = 'LEVEL COMPLETE';
        btnNextLevel.textContent = 'NEXT LEVEL';
      } else {
        winTitle.textContent = 'EXPEDITION COMPLETE!';
        btnNextLevel.textContent = 'PLAY AGAIN';
      }
      winStats.textContent = `Total Score: ${score} • Remaining Heat: ${Math.ceil(player.heat)}%`;
      showOverlay('win');
    }

    // Check Lose
    if (player.heat <= 0 || player.biomass <= 0) {
      loseReason.textContent =
        player.heat <= 0
          ? 'Thermal heat depleted in the cavern.'
          : 'Biomass collapsed from magma damage.';
      sfx.lose();
      gameState = 'lose';
      showOverlay('lose');
    }

    updateHUD(inVent, inCold);
  }

  function draw() {
    // Deep cavern atmospheric gradient
    const bgGrad = ctx.createRadialGradient(
      canvas.width * 0.5,
      canvas.height * 0.45,
      60,
      canvas.width * 0.5,
      canvas.height * 0.5,
      canvas.width * 0.75
    );
    bgGrad.addColorStop(0, '#0c1626');
    bgGrad.addColorStop(0.55, '#070d18');
    bgGrad.addColorStop(1, '#03060c');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle hex/grid pattern
    ctx.strokeStyle = 'rgba(56, 242, 216, 0.03)';
    ctx.lineWidth = 1;
    const gridSize = 48;
    for (let x = 0; x < canvas.width; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y < canvas.height; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    // Animated underground roots
    for (const r of bgRoots) {
      const sway = Math.sin(elapsed * 1.1 + r.phase) * 10;
      const startY = r.fromTop ? 0 : canvas.height;
      const endY = r.fromTop ? r.len : canvas.height - r.len;
      ctx.strokeStyle = 'rgba(72, 118, 136, 0.22)';
      ctx.lineWidth = r.width;
      ctx.beginPath();
      ctx.moveTo(r.x, startY);
      ctx.quadraticCurveTo(r.x + sway * 0.6, (startY + endY) * 0.5, r.x + sway, endY);
      ctx.stroke();
    }

    // Glowing background mushrooms
    for (const m of bgMushrooms) {
      const glow = 0.55 + Math.sin(elapsed * 2 + m.phase) * 0.25;
      const capY = m.y - 18 * m.scale * m.flip;

      // Soft ambient halo
      const halo = ctx.createRadialGradient(m.x, capY, 2, m.x, capY, 34 * m.scale);
      halo.addColorStop(0, m.color + '44');
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(m.x, capY, 34 * m.scale, 0, Math.PI * 2);
      ctx.fill();

      // Stem
      ctx.strokeStyle = 'rgba(180, 220, 230, 0.35)';
      ctx.lineWidth = 2.5 * m.scale;
      ctx.beginPath();
      ctx.moveTo(m.x, m.y);
      ctx.lineTo(m.x, capY);
      ctx.stroke();

      // Cap
      ctx.globalAlpha = glow;
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.ellipse(m.x, capY, 12 * m.scale, 6.5 * m.scale, 0, Math.PI, Math.PI * 2, m.flip < 0);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Magical floating spores
    for (const s of spores) {
      const driftX = s.x + Math.sin(elapsed * 1.5 + s.phase) * 4;
      ctx.fillStyle = `rgba(${s.color}, ${s.alpha})`;
      ctx.beginPath();
      ctx.arc(driftX, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (!activeLevel) return;

    // Cold Zones
    for (const c of activeLevel.coldZones) {
      const grad = ctx.createRadialGradient(c.x, c.y, 10, c.x, c.y, c.r);
      grad.addColorStop(0, 'rgba(76, 201, 240, 0.28)');
      grad.addColorStop(0.7, 'rgba(76, 201, 240, 0.1)');
      grad.addColorStop(1, 'rgba(76, 201, 240, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(76, 201, 240, 0.35)';
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r * 0.85, elapsed * 0.3, elapsed * 0.3 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Thermal Vents
    for (const v of activeLevel.vents) {
      const pulse = 1 + Math.sin(elapsed * 3) * 0.06;
      const nearVent = Math.hypot(player.x - v.x, player.y - v.y) < v.r;
      const grad = ctx.createRadialGradient(v.x, v.y, 6, v.x, v.y, v.r * pulse);
      grad.addColorStop(0, nearVent ? 'rgba(255, 190, 66, 0.62)' : 'rgba(255, 190, 66, 0.42)');
      grad.addColorStop(0.55, 'rgba(255, 138, 61, 0.16)');
      grad.addColorStop(1, 'rgba(255, 138, 61, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(v.x, v.y, v.r * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ff8a3d';
      ctx.beginPath();
      ctx.arc(v.x, v.y, 8, 0, Math.PI * 2);
      ctx.fill();

      if (nearVent && gameState === 'playing') {
        ctx.fillStyle = '#ffbe42';
        ctx.font = 'bold 11px Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('[E] ABSORB HEAT', v.x, v.y - 16);
      }
    }

    // Magma Hazards
    for (const m of activeLevel.magma) {
      const p = 1 + Math.sin(elapsed * 4 + m.pulse) * 0.08;
      const grad = ctx.createRadialGradient(m.x, m.y, 4, m.x, m.y, m.r * p);
      grad.addColorStop(0, '#ffbe42');
      grad.addColorStop(0.45, '#ff4d6d');
      grad.addColorStop(1, 'rgba(255, 77, 109, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r * p, 0, Math.PI * 2);
      ctx.fill();
    }

    // Moving Dormant Spore Dead-Ends
    if (activeLevel.dormantSpores) {
      for (const ds of activeLevel.dormantSpores) {
        ctx.save();
        ctx.fillStyle = 'rgba(100, 116, 139, 0.35)';
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ds.x, ds.y, ds.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#cbd5e1';
        ctx.font = 'bold 9px Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('DORMANT', ds.x, ds.y + 3);
        ctx.restore();
      }
    }

    // Secondary Output Chute (Chute B)
    if (activeLevel.decoyCore) {
      const dc = activeLevel.decoyCore;
      ctx.save();
      ctx.beginPath();
      ctx.arc(dc.x, dc.y, dc.r, 0, Math.PI * 2);
      ctx.fillStyle = dc.charged ? 'rgba(56, 242, 216, 0.22)' : 'rgba(255, 190, 66, 0.14)';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = dc.charged ? '#38f2d8' : '#ffbe42';
      ctx.stroke();
      ctx.fillStyle = dc.charged ? '#38f2d8' : '#ffbe42';
      ctx.font = 'bold 10px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(dc.charged ? 'CHUTE B: OK' : 'CHUTE B (30kW)', dc.x, dc.y + 4);
      ctx.restore();
    }

    // Geothermal Core / Exit Door (opens with sufficient converted energy)
    const allCollected = nutrients.every((n) => n.collected);
    const chuteBalanced = !activeLevel.decoyCore || activeLevel.decoyCore.charged;
    const doorOpen = allCollected && chuteBalanced && energy >= activeLevel.energyRequired;
    const core = activeLevel.core;
    ctx.save();
    if (doorOpen) {
      const openPulse = (elapsed * 2) % 1;
      ctx.strokeStyle = `rgba(56, 242, 216, ${1 - openPulse})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(core.x, core.y, core.r + openPulse * 24, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(core.x, core.y, core.r + Math.sin(elapsed * 4) * 3, 0, Math.PI * 2);
    ctx.fillStyle = doorOpen ? 'rgba(56, 242, 216, 0.32)' : 'rgba(138, 163, 184, 0.12)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = doorOpen ? '#38f2d8' : '#52657a';
    ctx.stroke();

    ctx.fillStyle = doorOpen ? '#38f2d8' : '#8aa3b8';
    ctx.font = 'bold 11px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    const doorLabel = doorOpen
      ? 'EXIT OPEN'
      : allCollected
      ? `NEED ${activeLevel.energyRequired} kW`
      : 'LOCKED';
    ctx.fillText(doorLabel, core.x, core.y + 4);
    ctx.restore();

    // Interconnected Hyphae Pathways between connected thermophile nodes
    const connectedNodes = nutrients.filter((n) => n.collected);
    if (connectedNodes.length > 0) {
      ctx.save();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = 'rgba(167, 139, 250, 0.55)';
      ctx.shadowColor = '#a78bfa';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(activeLevel.start.x, activeLevel.start.y);
      for (const cn of connectedNodes) {
        ctx.lineTo(cn.x, cn.y);
      }
      if (allCollected) {
        ctx.lineTo(core.x, core.y);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Nutrients
    for (const n of nutrients) {
      if (n.collected) continue;
      const bobY = n.y + Math.sin(elapsed * 3.5 + n.bob) * 4;
      ctx.shadowColor = '#38f2d8';
      ctx.shadowBlur = 14;
      ctx.fillStyle = '#38f2d8';
      ctx.beginPath();
      ctx.arc(n.x, bobY, n.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(n.x - 3, bobY - 3, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mycelium Branches
    ctx.lineWidth = 1.6;
    for (const b of player.branches) {
      ctx.strokeStyle = `rgba(56, 242, 216, ${b.alpha * 0.45})`;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
    }

    // Main Mycelium Trail
    if (player.trail.length > 1) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = '#38f2d8';
      ctx.shadowBlur = 12;
      ctx.strokeStyle = 'rgba(56, 242, 216, 0.78)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(player.trail[0].x, player.trail[0].y);
      for (let i = 1; i < player.trail.length; i++) {
        ctx.lineTo(player.trail[i].x, player.trail[i].y);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Glowing Blue Circular Player Character
    ctx.save();
    const blink = player.invulnTimer > 0 && Math.floor(elapsed * 16) % 2 === 0;
    if (!blink) {
      const auraGrad = ctx.createRadialGradient(
        player.x,
        player.y,
        player.radius * 0.4,
        player.x,
        player.y,
        player.radius * 2.4
      );
      auraGrad.addColorStop(0, 'rgba(56, 189, 248, 0.55)');
      auraGrad.addColorStop(1, 'rgba(25, 181, 254, 0)');
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(player.x, player.y, player.radius * 2.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 20;
      ctx.fillStyle = '#19b5fe';
      ctx.beginPath();
      ctx.arc(player.x, player.y, player.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#e0f7ff';
      ctx.beginPath();
      ctx.arc(player.x, player.y, player.radius * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Travelling Orange Heat Energy along Fungal Pathways
    for (const hp of heatPulses) {
      const idx = Math.max(0, player.trail.length - 1 - Math.floor(hp.progress));
      const pt = player.trail[idx];
      if (!pt) continue;
      ctx.save();
      ctx.shadowColor = '#ff8a3d';
      ctx.shadowBlur = 18;
      ctx.fillStyle = '#ffbe42';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff8a3d';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 10, 0, Math.PI * 2);
      ctx.globalAlpha = 0.35;
      ctx.fill();
      ctx.restore();
    }

    // Particles
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function loop(timestamp) {
    const dt = Math.min(0.05, (timestamp - lastTime) / 1000 || 0.016);
    lastTime = timestamp;

    if (gameState === 'playing') {
      update(dt);
    }
    draw();
    requestAnimationFrame(loop);
  }

  // Event Listeners
  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (e.code === 'Space' && gameState === 'playing') {
      e.preventDefault();
      if (player.heat >= 15) {
        player.heat -= 15;
        sfx.surge();
        heatPulses.push({ progress: 0 });
        spawnParticles(player.x, player.y, '#ff8a3d', 14);
        // Energize nearby thermophile nutrient nodes
        for (const n of nutrients) {
          if (!n.collected && Math.hypot(player.x - n.x, player.y - n.y) < 70) {
            n.collected = true;
            score += 200;
            player.biomass = Math.min(100, player.biomass + 18);
            sfx.collect();
            spawnParticles(n.x, n.y, '#ffbe42', 18);
          }
        }
        updateHUD();
      }
    }
    if (e.code === 'KeyE' && gameState === 'playing' && activeLevel) {
      for (const v of activeLevel.vents) {
        if (Math.hypot(player.x - v.x, player.y - v.y) < v.r) {
          if (v.charges !== undefined && v.charges <= 0) continue;
          if (v.charges !== undefined) v.charges -= 1;
          player.heat = Math.min(100, player.heat + 25);
          player.biomass = Math.min(100, player.biomass + 10);
          embers += 1;
          score += 50;
          sfx.absorbHeat();
          spawnParticles(v.x, v.y, '#ffbe42', 18);
          if (heatCard) {
            heatCard.classList.add('absorbing');
            setTimeout(() => heatCard.classList.remove('absorbing'), 320);
          }
          updateHUD(true, false);
          break;
        }
      }
    }
    if (e.code === 'KeyP') {
      togglePause();
    }
    if (e.code === 'KeyR' && (gameState === 'playing' || gameState === 'paused')) {
      loadLevel(currentLevelIndex);
      gameState = 'playing';
      showOverlay(null);
    }
  });

  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
  });

  function updatePointer(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    pointer.x = (e.clientX - rect.left) * scaleX;
    pointer.y = (e.clientY - rect.top) * scaleY;
  }

  canvas.addEventListener('pointerdown', (e) => {
    pointer.active = true;
    updatePointer(e);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (pointer.active) updatePointer(e);
  });
  window.addEventListener('pointerup', () => {
    pointer.active = false;
  });

  function togglePause() {
    if (gameState === 'playing') {
      gameState = 'paused';
      showOverlay('pause');
    } else if (gameState === 'paused') {
      gameState = 'playing';
      showOverlay(null);
    }
  }

  function syncLevelButtons() {
    levelBtns.forEach((btn) => {
      const idx = Number(btn.dataset.level);
      const isLocked = idx > unlockedLevel;
      btn.disabled = isLocked;
      btn.classList.toggle('locked', isLocked);
      const baseText = LEVELS[idx].name.replace(/^Level \d+:\s*/, `${idx + 1}. `);
      btn.textContent = isLocked ? `🔒 ${baseText}` : baseText;
    });
  }

  levelBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      levelBtns.forEach((b) => b.classList.remove('selected'));
      btn.classList.add('selected');
      selectedMenuLevel = Number(btn.dataset.level);
    });
  });

  syncLevelButtons();

  btnStart.addEventListener('click', () => {
    score = 0;
    loadLevel(selectedMenuLevel);
    gameState = 'playing';
    sfx.startMusic();
    showOverlay(null);
  });

  btnPause.addEventListener('click', togglePause);
  btnResume.addEventListener('click', togglePause);

  btnRestart.addEventListener('click', () => {
    if (gameState === 'menu') return;
    loadLevel(currentLevelIndex);
    gameState = 'playing';
    showOverlay(null);
  });

  btnSound.addEventListener('click', () => {
    sfx.enabled = !sfx.enabled;
    btnSound.textContent = sfx.enabled ? '🔊' : '🔇';
  });

  function goToMenu() {
    gameState = 'menu';
    showOverlay('menu');
  }

  btnMenu.addEventListener('click', goToMenu);
  btnWinMenu.addEventListener('click', goToMenu);
  btnLoseMenu.addEventListener('click', goToMenu);

  btnNextLevel.addEventListener('click', () => {
    if (currentLevelIndex < LEVELS.length - 1) {
      loadLevel(currentLevelIndex + 1);
    } else {
      score = 0;
      loadLevel(0);
    }
    gameState = 'playing';
    showOverlay(null);
  });

  btnRetry.addEventListener('click', () => {
    loadLevel(currentLevelIndex);
    gameState = 'playing';
    showOverlay(null);
  });

  // Boot
  loadLevel(0);
  requestAnimationFrame(loop);
})();
