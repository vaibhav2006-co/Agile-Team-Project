(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const mapCanvas = document.getElementById("minimap");
  const mapCtx = mapCanvas.getContext("2d");
  const WORLD = { width: 2500, height: 1800, road: 92, block: 330 };
  const keys = new Set();
  const player = { x: 467, y: 430, angle: -Math.PI / 2, speed: 0, inCar: false, carId: null };
  const camera = { x: 0, y: 0 };
  const drops = [
    { x: 880, y: 468, collected: false },
    { x: 1300, y: 468, collected: false },
    { x: 2140, y: 880, collected: false },
    { x: 1720, y: 1300, collected: false },
    { x: 468, y: 1300, collected: false }
  ];
  const carColors = ["#ed5c86", "#56c7bb", "#e3b759", "#8592d0", "#f4774f", "#de7da7", "#a3c66e", "#d0cbd2"];
  const cars = [
    { x: 542, y: 480, angle: 0, color: "#ed5c86", parked: true },
    { x: 702, y: 710, angle: Math.PI / 2, color: "#56c7bb", parked: true },
    { x: 1240, y: 469, angle: 0, color: "#e3b759", parked: true },
    { x: 1720, y: 888, angle: Math.PI / 2, color: "#8592d0", parked: true },
    { x: 921, y: 1117, angle: 0, color: "#f4774f", parked: true },
    { x: 1925, y: 1430, angle: 0, color: "#a3c66e", parked: true },
    { x: 342, y: 892, angle: Math.PI / 2, color: "#d0cbd2", parked: true },
    { x: 2110, y: 510, angle: 0, color: "#de7da7", parked: true }
  ];
  const buildings = [];
  const palms = [];
  const names = ["SOUTH SHORE", "ARTS QUARTER", "HAVANA HEIGHTS", "NORTH POINT", "PALM GROVE"];
  const tracks = [["MIDNIGHT CRUISIN'", "THE NEON COAST"], ["AFTER HOURS", "SILK CITY"], ["RUNAWAY SUMMER", "JULIETTE"] ];
  let running = false, paused = false, totalCollected = 0, tonightCash = 0, toastTimer = 0, messageTimer = 0;
  let lastTime = 0, trackIndex = 0;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    canvas.style.width = `${window.innerWidth}px`;
    canvas.style.height = `${window.innerHeight}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", resize);
  resize();

  function seededRandom(seed) {
    let value = seed;
    return () => {
      value = (value * 16807) % 2147483647;
      return (value - 1) / 2147483646;
    };
  }
  const random = seededRandom(42);

  function makeCity() {
    const cols = Math.ceil(WORLD.width / (WORLD.block + WORLD.road));
    const rows = Math.ceil(WORLD.height / (WORLD.block + WORLD.road));
    const buildingColors = ["#e6bb8f", "#c5a5a4", "#e9d8bb", "#9aa9a1", "#dcae9c", "#b8b2a1"];
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const x = col * (WORLD.block + WORLD.road) + WORLD.road + 14;
        const y = row * (WORLD.block + WORLD.road) + WORLD.road + 14;
        const width = Math.min(WORLD.block - 28, WORLD.width - x - 10);
        const height = Math.min(WORLD.block - 28, WORLD.height - y - 10);
        if (width < 100 || height < 100) continue;
        const park = random() < 0.18 || (col === 0 && row === 0);
        if (park) {
          buildings.push({ x, y, w: width, h: height, park: true });
          for (let i = 0; i < 6; i++) {
            palms.push({ x: x + 24 + random() * (width - 48), y: y + 24 + random() * (height - 48), size: 8 + random() * 5 });
          }
        } else {
          const inset = random() * 21;
          buildings.push({
            x: x + inset, y: y + inset, w: width - inset * 1.5, h: height - inset * 1.5,
            color: buildingColors[Math.floor(random() * buildingColors.length)],
            roof: random() > .55, label: ["MOTEL", "PALM CLUB", "MARINA", "HOTEL", "MARKET"][Math.floor(random() * 5)]
          });
        }
      }
    }
  }
  makeCity();

  function showToast(text) {
    const toast = document.getElementById("toast");
    toast.textContent = text;
    toast.classList.add("visible");
    toastTimer = 2.2;
  }
  function showMessage(title, subtitle = "") {
    const box = document.getElementById("center-message");
    box.innerHTML = `${title}${subtitle ? `<small>${subtitle}</small>` : ""}`;
    messageTimer = 2.6;
  }
  function updateHud() {
    document.getElementById("drop-count").innerHTML = `${String(totalCollected).padStart(2, "0")} <small>/ 05</small>`;
    document.getElementById("progress-fill").style.width = `${totalCollected * 20}%`;
    document.getElementById("cash-value").textContent = `$ ${(1250 + tonightCash).toLocaleString()}`;
    document.getElementById("cash-change").textContent = `+ $${tonightCash.toLocaleString()} tonight`;
    const district = getDistrict(player.x, player.y);
    document.getElementById("district-label").textContent = district;
    document.getElementById("location-name").textContent = district;
    if (totalCollected === drops.length) {
      document.getElementById("mission-title").innerHTML = "A night <em>well spent.</em>";
      document.getElementById("mission-copy").textContent = "Every drop delivered. The city still has a few secrets left.";
    }
  }
  function getDistrict(x, y) {
    if (x > 1680 && y < 900) return names[3];
    if (y > 1160 && x > 1050) return names[4];
    if (y > 1120 && x < 1100) return names[2];
    if (x > 900 && y < 1050) return names[1];
    return names[0];
  }

  function isRoad(x, y) {
    const spacing = WORLD.block + WORLD.road;
    return x % spacing < WORLD.road || y % spacing < WORLD.road;
  }
  function canWalk(x, y) {
    if (x < 270 || x > WORLD.width - 12 || y < 12 || y > WORLD.height - 12) return false;
    return !buildings.some((building) => !building.park &&
      x > building.x - 8 && x < building.x + building.w + 8 &&
      y > building.y - 8 && y < building.y + building.h + 8);
  }
  function movePlayer(dx, dy) {
    const nx = Math.max(12, Math.min(WORLD.width - 12, player.x + dx));
    const ny = Math.max(12, Math.min(WORLD.height - 12, player.y + dy));
    if (canWalk(nx, player.y)) player.x = nx;
    if (canWalk(player.x, ny)) player.y = ny;
  }
  function enterExitCar() {
    if (!running || paused) return;
    if (player.inCar) {
      const car = cars[player.carId];
      player.inCar = false;
      car.parked = true;
      player.carId = null;
      player.x += Math.cos(player.angle + Math.PI / 2) * 28;
      player.y += Math.sin(player.angle + Math.PI / 2) * 28;
      showToast("BACK ON YOUR FEET");
      return;
    }
    let nearest = -1, distance = 55;
    cars.forEach((car, index) => {
      const d = Math.hypot(car.x - player.x, car.y - player.y);
      if (d < distance) { distance = d; nearest = index; }
    });
    if (nearest >= 0) {
      player.inCar = true;
      player.carId = nearest;
      cars[nearest].parked = false;
      player.x = cars[nearest].x;
      player.y = cars[nearest].y;
      player.angle = cars[nearest].angle;
      player.speed = 0;
      showToast("NICE RIDE. MAKE IT YOURS.");
    } else {
      showToast("GET CLOSER TO A CAR");
    }
  }
  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
    if (key === "e" && !event.repeat) enterExitCar();
    if ((key === "escape" || key === "p") && !event.repeat && running) togglePause();
    if (key === "m" && !event.repeat) cycleTrack();
    keys.add(key);
  });
  window.addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));
  window.addEventListener("blur", () => keys.clear());

  function togglePause() {
    if (!running) return;
    paused = !paused;
    document.getElementById("pause-button").textContent = paused ? "▶" : "Ⅱ";
    if (paused) showMessage("PAUSED", "PRESS P OR ESC TO KEEP CRUISING");
    else { document.getElementById("center-message").textContent = ""; }
  }
  function cycleTrack() {
    trackIndex = (trackIndex + 1) % tracks.length;
    document.getElementById("track-title").textContent = tracks[trackIndex][0];
    document.getElementById("track-artist").textContent = tracks[trackIndex][1];
  }
  document.getElementById("pause-button").addEventListener("click", togglePause);
  document.getElementById("sound-button").addEventListener("click", cycleTrack);

  function update(dt) {
    const up = keys.has("w") || keys.has("arrowup");
    const down = keys.has("s") || keys.has("arrowdown");
    const left = keys.has("a") || keys.has("arrowleft");
    const right = keys.has("d") || keys.has("arrowright");
    if (player.inCar) {
      const car = cars[player.carId];
      if (up) player.speed = Math.min(280, player.speed + 230 * dt);
      else if (down) player.speed = Math.max(-100, player.speed - 260 * dt);
      else player.speed *= Math.pow(.92, dt * 60);
      if (!up && !down && Math.abs(player.speed) < 3) player.speed = 0;
      const steering = (right ? 1 : 0) - (left ? 1 : 0);
      player.angle += steering * (1.7 + Math.min(Math.abs(player.speed) / 120, 1)) * dt * (player.speed < 0 ? -1 : 1);
      const nx = Math.max(14, Math.min(WORLD.width - 14, player.x + Math.cos(player.angle) * player.speed * dt));
      const ny = Math.max(14, Math.min(WORLD.height - 14, player.y + Math.sin(player.angle) * player.speed * dt));
      if (isRoad(nx, ny)) {
        player.x = nx; player.y = ny; car.x = nx; car.y = ny; car.angle = player.angle;
      } else {
        player.speed *= -.22;
        if (Math.abs(player.speed) > 24) showToast("EASY THERE, DRIVER");
      }
    } else {
      let dx = (right ? 1 : 0) - (left ? 1 : 0);
      let dy = (down ? 1 : 0) - (up ? 1 : 0);
      const length = Math.hypot(dx, dy) || 1;
      const sprint = keys.has("shift") ? 1.55 : 1;
      if (dx || dy) player.angle = Math.atan2(dy, dx);
      movePlayer(dx / length * 128 * sprint * dt, dy / length * 128 * sprint * dt);
    }
    for (const drop of drops) {
      if (!drop.collected && Math.hypot(drop.x - player.x, drop.y - player.y) < (player.inCar ? 42 : 27)) {
        drop.collected = true;
        totalCollected++;
        tonightCash += 500;
        updateHud();
        if (totalCollected === drops.length) {
          tonightCash += 2500;
          updateHud();
          showMessage("CITY'S ALL YOURS", "$2,500 BONUS ADDED");
          showToast("ALL DROPS DELIVERED · +$2,500 BONUS");
        } else {
          showMessage("DROP SECURED", "+$500");
          showToast(`DROP ${totalCollected} OF 5 · +$500`);
        }
      }
    }
    camera.x += (player.x - window.innerWidth / 2 - camera.x) * Math.min(1, dt * 5);
    camera.y += (player.y - window.innerHeight / 2 - camera.y) * Math.min(1, dt * 5);
    camera.x = Math.max(0, Math.min(WORLD.width - window.innerWidth, camera.x));
    camera.y = Math.max(0, Math.min(WORLD.height - window.innerHeight, camera.y));
    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) document.getElementById("toast").classList.remove("visible");
    }
    if (messageTimer > 0) {
      messageTimer -= dt;
      if (messageTimer <= 0 && !paused) document.getElementById("center-message").innerHTML = "";
    }
    updateHud();
  }

  function drawBackground() {
    ctx.fillStyle = "#324e48";
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    // Ocean occupies the western edge; a curving boulevard traces the shoreline.
    const water = ctx.createLinearGradient(0, 0, 310, 0);
    water.addColorStop(0, "#1a5260"); water.addColorStop(1, "#23737b");
    ctx.fillStyle = water;
    ctx.fillRect(0, 0, 205, WORLD.height);
    ctx.fillStyle = "#d1b998";
    ctx.fillRect(205, 0, 47, WORLD.height);
    ctx.fillStyle = "#bba989";
    ctx.fillRect(252, 0, 17, WORLD.height);

    const spacing = WORLD.block + WORLD.road;
    ctx.fillStyle = "#3b3d42";
    for (let x = WORLD.road; x < WORLD.width; x += spacing) ctx.fillRect(x, 0, WORLD.road, WORLD.height);
    for (let y = WORLD.road; y < WORLD.height; y += spacing) ctx.fillRect(0, y, WORLD.width, WORLD.road);
    ctx.strokeStyle = "rgba(231,208,158,.43)";
    ctx.lineWidth = 2;
    ctx.setLineDash([17, 18]);
    for (let x = WORLD.road + WORLD.road / 2; x < WORLD.width; x += spacing) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, WORLD.height); ctx.stroke();
    }
    for (let y = WORLD.road + WORLD.road / 2; y < WORLD.height; y += spacing) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(WORLD.width, y); ctx.stroke();
    }
    ctx.setLineDash([]);
    // Crosswalks add texture and make each intersection legible at a glance.
    ctx.fillStyle = "rgba(240,232,210,.48)";
    for (let x = WORLD.road; x < WORLD.width; x += spacing) {
      for (let y = WORLD.road; y < WORLD.height; y += spacing) {
        for (let n = 0; n < 5; n++) {
          ctx.fillRect(x + 9 + n * 13, y + 7, 7, 2);
          ctx.fillRect(x + 9 + n * 13, y + WORLD.road - 9, 7, 2);
          ctx.fillRect(x + 7, y + 9 + n * 13, 2, 7);
          ctx.fillRect(x + WORLD.road - 9, y + 9 + n * 13, 2, 7);
        }
      }
    }
    for (const building of buildings) {
      if (building.park) {
        ctx.fillStyle = "#49724f";
        ctx.fillRect(building.x, building.y, building.w, building.h);
        ctx.fillStyle = "rgba(210,192,145,.32)";
        ctx.fillRect(building.x + building.w * .15, building.y + building.h * .46, building.w * .7, 4);
        ctx.fillRect(building.x + building.w * .48, building.y + building.h * .15, 4, building.h * .7);
      } else {
        ctx.fillStyle = "rgba(0,0,0,.2)";
        ctx.fillRect(building.x + 8, building.y + 10, building.w, building.h);
        ctx.fillStyle = building.color;
        ctx.fillRect(building.x, building.y, building.w, building.h);
        ctx.fillStyle = "rgba(255,255,255,.19)";
        ctx.fillRect(building.x + 5, building.y + 5, building.w - 10, 4);
        if (building.roof) {
          ctx.fillStyle = "rgba(86,72,78,.4)";
          ctx.fillRect(building.x + building.w * .3, building.y + building.h * .3, building.w * .38, building.h * .35);
        }
        ctx.fillStyle = "rgba(55,45,47,.38)";
        for (let wx = building.x + 13; wx < building.x + building.w - 8; wx += 27) {
          ctx.fillRect(wx, building.y + 13, 8, 4);
          ctx.fillRect(wx, building.y + building.h - 18, 8, 4);
        }
        if (building.w > 210) {
          ctx.fillStyle = "rgba(38,36,43,.5)";
          ctx.font = "8px 'DM Mono', monospace";
          ctx.textAlign = "center";
          ctx.fillText(building.label, building.x + building.w / 2, building.y + building.h / 2);
        }
      }
    }
    for (const palm of palms) drawPalm(palm.x, palm.y, palm.size);
  }
  function drawPalm(x, y, size) {
    ctx.fillStyle = "rgba(0,0,0,.18)";
    ctx.beginPath(); ctx.ellipse(x + 5, y + 7, size * 1.25, size * .72, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#8b6845"; ctx.lineWidth = Math.max(2, size * .28);
    ctx.beginPath(); ctx.moveTo(x, y + size); ctx.quadraticCurveTo(x + 3, y, x, y - size * .8); ctx.stroke();
    ctx.strokeStyle = "#377a50"; ctx.lineWidth = Math.max(2, size * .22);
    for (let i = 0; i < 7; i++) {
      const angle = i * Math.PI / 3.5;
      ctx.beginPath(); ctx.moveTo(x, y - size * .8); ctx.quadraticCurveTo(x + Math.cos(angle) * size * .55, y - size * .8 + Math.sin(angle) * size * .4, x + Math.cos(angle) * size * 1.25, y - size * .8 + Math.sin(angle) * size * .8); ctx.stroke();
    }
  }
  function drawCar(car, active = false) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    ctx.fillStyle = "rgba(0,0,0,.38)";
    ctx.fillRect(-21, -7, 47, 21);
    ctx.fillStyle = "#22232a";
    ctx.fillRect(-20, -11, 6, 4); ctx.fillRect(10, -11, 6, 4); ctx.fillRect(-20, 7, 6, 4); ctx.fillRect(10, 7, 6, 4);
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.roundRect(-23, -9, 43, 18, 5);
    ctx.fill();
    ctx.fillStyle = "rgba(207,239,231,.72)";
    ctx.beginPath(); ctx.roundRect(-9, -7, 15, 14, 3); ctx.fill();
    ctx.fillStyle = "rgba(36,48,54,.9)";
    ctx.fillRect(-7, -6, 5, 12); ctx.fillRect(0, -6, 4, 12);
    ctx.fillStyle = "#fff1bd"; ctx.fillRect(16, -6, 4, 3); ctx.fillRect(16, 3, 4, 3);
    ctx.fillStyle = "#ec5764"; ctx.fillRect(-23, -6, 3, 3); ctx.fillRect(-23, 3, 3, 3);
    if (active) {
      ctx.strokeStyle = "rgba(102,228,211,.7)"; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(-1, 0, 28, 17, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }
  function drawDrop(drop, time) {
    if (drop.collected) return;
    const pulse = 1 + Math.sin(time / 300 + drop.x) * .12;
    ctx.save();
    ctx.translate(drop.x, drop.y);
    ctx.fillStyle = "rgba(255,88,140,.18)";
    ctx.beginPath(); ctx.arc(0, 0, 21 * pulse, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ff588c";
    ctx.beginPath(); ctx.arc(0, 0, 10 * pulse, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff2f5";
    ctx.font = "bold 12px Outfit"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("$", 0, 1);
    ctx.restore();
  }
  function drawPlayer() {
    if (player.inCar) {
      drawCar(cars[player.carId], true);
      return;
    }
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.angle + Math.PI / 2);
    ctx.fillStyle = "rgba(0,0,0,.3)";
    ctx.beginPath(); ctx.ellipse(3, 7, 10, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#38a9a2";
    ctx.beginPath(); ctx.roundRect(-7, -5, 14, 17, 5); ctx.fill();
    ctx.fillStyle = "#e3bb9a";
    ctx.beginPath(); ctx.arc(0, -7, 6.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#20202a";
    ctx.beginPath(); ctx.arc(0, -9, 6.4, Math.PI, 0); ctx.fill();
    ctx.restore();
  }
  function render(time) {
    const w = window.innerWidth, h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(-camera.x, -camera.y);
    drawBackground();
    for (const drop of drops) drawDrop(drop, time);
    for (const car of cars) drawCar(car, player.inCar && cars[player.carId] === car);
    drawPlayer();
    ctx.restore();
    drawMinimap();
  }
  function drawMinimap() {
    const w = mapCanvas.width, h = mapCanvas.height;
    mapCtx.clearRect(0, 0, w, h);
    mapCtx.fillStyle = "#305248"; mapCtx.fillRect(0, 0, w, h);
    mapCtx.fillStyle = "#23616c"; mapCtx.fillRect(0, 0, w * .1, h);
    const scaleX = w / WORLD.width, scaleY = h / WORLD.height;
    const spacing = WORLD.block + WORLD.road;
    mapCtx.fillStyle = "#4a4b50";
    for (let x = WORLD.road; x < WORLD.width; x += spacing) mapCtx.fillRect(x * scaleX, 0, WORLD.road * scaleX, h);
    for (let y = WORLD.road; y < WORLD.height; y += spacing) mapCtx.fillRect(0, y * scaleY, w, WORLD.road * scaleY);
    mapCtx.fillStyle = "rgba(184,198,154,.5)";
    for (const b of buildings) if (b.park) mapCtx.fillRect(b.x * scaleX, b.y * scaleY, b.w * scaleX, b.h * scaleY);
    for (const d of drops) {
      if (!d.collected) {
        mapCtx.fillStyle = "#ff78a1";
        mapCtx.beginPath(); mapCtx.arc(d.x * scaleX, d.y * scaleY, 2.5, 0, Math.PI * 2); mapCtx.fill();
      }
    }
    mapCtx.fillStyle = "#70f1dc";
    mapCtx.beginPath(); mapCtx.arc(player.x * scaleX, player.y * scaleY, 3.4, 0, Math.PI * 2); mapCtx.fill();
    mapCtx.strokeStyle = "rgba(112,241,220,.6)";
    mapCtx.beginPath(); mapCtx.arc(player.x * scaleX, player.y * scaleY, 7, 0, Math.PI * 2); mapCtx.stroke();
  }
  function frame(time) {
    const dt = Math.min(.035, (time - lastTime) / 1000 || 0);
    lastTime = time;
    if (running && !paused) update(dt);
    render(time);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  document.getElementById("start-button").addEventListener("click", () => {
    running = true;
    document.getElementById("start-screen").classList.add("hidden");
    showToast("WASD TO WALK · E TO GET IN");
  });
})();
