function initGame() {
  // 1. Find eksisterende canvas eller opret et nyt automatisk
  let canvas = document.getElementById('gameCanvas') || document.querySelector('canvas');
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'gameCanvas';
    document.body.innerHTML = '';
    document.body.style.background = '#141020';
    document.body.style.display = 'flex';
    document.body.style.flexDirection = 'column';
    document.body.style.alignItems = 'center';
    document.body.style.justifyContent = 'center';
    document.body.style.minHeight = '100vh';
    document.body.style.margin = '0';
    document.body.appendChild(canvas);
  }

  canvas.width = 1100;
  canvas.height = 680;
  canvas.style.display = 'block';
  canvas.style.cursor = 'crosshair';
  canvas.style.border = '3px solid #4a3570';
  canvas.style.borderRadius = '12px';

  const ctx = canvas.getContext('2d');
  const W = 1100, H = 680;

  // 2. Opret Build-bar automatisk under canvas
  let buildBar = document.getElementById('build-bar');
  if (!buildBar) {
    buildBar = document.createElement('div');
    buildBar.id = 'build-bar';
    Object.assign(buildBar.style, {
      display: 'none',
      background: '#1e1730',
      color: '#fff',
      padding: '8px 16px',
      width: '1100px',
      borderRadius: '0 0 12px 12px',
      border: '2px solid #4a3570',
      justifyContent: 'space-between',
      alignItems: 'center',
      fontSize: '14px',
      fontFamily: 'sans-serif',
      boxSizing: 'border-box'
    });
    buildBar.innerHTML = `
      <div><strong>BUILD MODE:</strong> Klik på en genstand og klik i banen</div>
      <div style="display:flex; gap:8px;" id="build-btn-group"></div>
    `;
    canvas.parentNode.insertBefore(buildBar, canvas.nextSibling);

    const tools = [
      { id: 'NONE', label: 'Ingen (Spil)' },
      { id: 'PLATFORM', label: '+ Platform' },
      { id: 'WALL', label: '+ Wall-Jump Væg' },
      { id: 'SPIKES', label: '+ Dødelige Pigge' },
      { id: 'SAW', label: '+ Savklinge' }
    ];
    const btnGroup = buildBar.querySelector('#build-btn-group');
    tools.forEach((t, idx) => {
      const btn = document.createElement('button');
      btn.textContent = t.label;
      Object.assign(btn.style, {
        background: idx === 0 ? '#eebb26' : '#352854',
        color: idx === 0 ? '#141020' : '#fff',
        border: '2px solid #6b52a3',
        padding: '6px 12px',
        borderRadius: '6px',
        cursor: 'pointer',
        fontWeight: 'bold'
      });
      btn.onclick = () => {
        buildTool = t.id;
        Array.from(btnGroup.children).forEach(b => {
          b.style.background = '#352854';
          b.style.color = '#fff';
        });
        btn.style.background = '#eebb26';
        btn.style.color = '#141020';
      };
      btnGroup.appendChild(btn);
    });
  }

  const keys = new Set();
  let screen = 'TITLE';
  let selectedLevel = 0;
  let p1Choice = 0, p2Choice = 1;
  let scores =;
  const WIN_SCORE = 5;

  let players = [];
  let platforms = [];
  let traps = [];
  let particles = [];
  let projectiles = [];
  let goal = { x: 1020, y: 120, w: 45, h: 70 };
  let banner = "";
  let bannerTimer = 0;
  let buildTool = 'NONE';
  let roundWinner = -1;

  const CAST = [
    { name: "DIO", color: "#eebe26", stand: "THE WORLD", power: "TIME STOP (3.5s TOTAL FRYS)" },
    { name: "JOTARO", color: "#735bbe", stand: "STAR PLATINUM", power: "MEGA STAR FINGER (KÆMPE KNOCKBACK)" },
    { name: "JOSEPH", color: "#78ae59", stand: "HAMON", power: "OVERDRIVE CHOKBØLGE (FJERNER FÆLDER)" },
    { name: "KOICHI", color: "#87cdbe", stand: "ECHOES ACT 3", power: "3 FREEZE (KNUSER MODSTANDER TIL JORDEN)" },
    { name: "AVDOL", color: "#cd4e40", stand: "MAGICIAN'S RED", power: "TRIPLE CROSS FIRE (DRÆBENDE ILDKUGLER)" }
  ];

  canvas.addEventListener('mousedown', (e) => {
    if (screen !== 'PLAYING' || buildTool === 'NONE') return;
    const rect = canvas.getBoundingClientRect();
    const mx = (e.clientX - rect.left) * (W / rect.width);
    const my = (e.clientY - rect.top) * (H / rect.height);

    if (buildTool === 'PLATFORM') {
      platforms.push({ x: mx - 60, y: my - 9, w: 120, h: 18, color: '#97694b' });
    } else if (buildTool === 'WALL') {
      platforms.push({ x: mx - 12, y: my - 75, w: 24, h: 150, color: '#7a6396' });
    } else if (buildTool === 'SPIKES') {
      traps.push({ x: mx - 32, y: my - 14, w: 64, h: 28, type: 'SPIKES', cooldown: 0 });
    } else if (buildTool === 'SAW') {
      traps.push({ x: mx - 20, y: my - 20, w: 40, h: 40, type: 'SAW', cooldown: 0, angle: 0 });
    }
  });

  function setBanner(text, time = 150) {
    banner = text;
    bannerTimer = time;
  }

  function startRound() {
    platforms = [];
    traps = [];
    particles = [];
    projectiles = [];
    roundWinner = -1;
    buildLevel(selectedLevel);

    players = [
      createPlayer(60, 520, p1Choice, 0),
      createPlayer(115, 520, p2Choice, 1)
    ];
    screen = 'PLAYING';
    buildBar.style.display = 'flex';
  }

  function createPlayer(x, y, charIdx, id) {
    return {
      x, y, vx: 0, vy: 0,
      w: 28, h: 42,
      character: charIdx,
      id: id,
      facing: 1,
      onGround: false,
      touchingWall: false,
      wallDir: 0,
      jumpHeld: false,
      specialHeld: false,
      wallJumpLock: 0,
      powerTimer: 0,
      cooldown: 0,
      frozenTimer: 0,
      heavyTimer: 0,
      deadTimer: 0,
      spawnX: x,
      spawnY: y
    };
  }

  function buildLevel(lvl) {
    platforms.push({ x: -20, y: 0, w: 20, h: H, color: '#453d4b' });
    platforms.push({ x: W, y: 0, w: 20, h: H, color: '#453d4b' });

    if (lvl === 0) {
      setBanner("DIO'S PALACE - Klatr op gennem pig-skakterne!");
      const c = '#97694b';
      const wCol = '#6b4c5e';
      platforms.push({ x: 0, y: 600, w: 240, h: 80, color: c });

      platforms.push({ x: 220, y: 240, w: 25, h: 360, color: wCol });
      platforms.push({ x: 100, y: 180, w: 25, h: 330, color: wCol });
      traps.push({ x: 125, y: 360, w: 32, h: 24, type: 'SPIKES_RIGHT' });
      traps.push({ x: 188, y: 250, w: 32, h: 24, type: 'SPIKES_LEFT' });

      platforms.push({ x: 100, y: 180, w: 330, h: 20, color: c });
      traps.push({ x: 270, y: 152, w: 64, h: 28, type: 'SPIKES' });

      platforms.push({ x: 480, y: 460, w: 120, h: 20, color: c });
      traps.push({ x: 520, y: 420, w: 40, h: 40, type: 'SAW' });

      platforms.push({ x: 670, y: 200, w: 25, h: 420, color: wCol });
      platforms.push({ x: 810, y: 140, w: 25, h: 440, color: wCol });
      traps.push({ x: 695, y: 420, w: 32, h: 24, type: 'SPIKES_RIGHT' });
      traps.push({ x: 778, y: 310, w: 32, h: 24, type: 'SPIKES_LEFT' });
      traps.push({ x: 695, y: 210, w: 32, h: 24, type: 'SPIKES_RIGHT' });

      platforms.push({ x: 810, y: 140, w: 290, h: 22, color: c });
      traps.push({ x: 890, y: 112, w: 48, h: 28, type: 'SPIKES' });
      goal = { x: 1030, y: 70, w: 45, h: 70 };

    } else if (lvl === 1) {
      setBanner("LISA LISA'S TRAINING HALL - Wall-jump til toppen!");
      const c = '#ab895f';
      const wCol = '#4c6b8a';
      platforms.push({ x: 0, y: 600, w: 200, h: 80, color: c });

      platforms.push({ x: 240, y: 150, w: 22, h: 460, color: wCol });
      platforms.push({ x: 370, y: 100, w: 22, h: 450, color: wCol });
      traps.push({ x: 262, y: 390, w: 32, h: 24, type: 'SPIKES_RIGHT' });
      traps.push({ x: 338, y: 270, w: 32, h: 24, type: 'SPIKES_LEFT' });

      platforms.push({ x: 450, y: 220, w: 140, h: 18, color: c });
      traps.push({ x: 500, y: 180, w: 42, h: 42, type: 'SAW' });

      platforms.push({ x: 640, y: 320, w: 110, h: 18, color: c });
      platforms.push({ x: 780, y: 130, w: 22, h: 480, color: wCol });
      platforms.push({ x: 910, y: 90, w: 22, h: 460, color: wCol });
      traps.push({ x: 802, y: 400, w: 32, h: 24, type: 'SPIKES_RIGHT' });
      traps.push({ x: 878, y: 260, w: 32, h: 24, type: 'SPIKES_LEFT' });

      platforms.push({ x: 910, y: 140, w: 190, h: 20, color: c });
      goal = { x: 1035, y: 70, w: 45, h: 70 };

    } else {
      setBanner("DEATH 13'S DREAM PARK - Pas på klokker, save og pigge!");
      const c = '#ae68ad';
      const wCol = '#6c3b7a';
      platforms.push({ x: 0, y: 600, w: 190, h: 80, color: c });

      platforms.push({ x: 240, y: 530, w: 90, h: 18, color: c });
      platforms.push({ x: 380, y: 450, w: 90, h: 18, color: c });
      traps.push({ x: 405, y: 410, w: 40, h: 40, type: 'SAW' });

      platforms.push({ x: 520, y: 140, w: 24, h: 420, color: wCol });
      platforms.push({ x: 660, y: 140, w: 24, h: 420, color: wCol });
      traps.push({ x: 544, y: 370, w: 32, h: 24, type: 'SPIKES_RIGHT' });
      traps.push({ x: 628, y: 240, w: 32, h: 24, type: 'SPIKES_LEFT' });
      traps.push({ x: 565, y: 130, w: 50, h: 26, type: 'BELL', cooldown: 0 });

      platforms.push({ x: 750, y: 380, w: 100, h: 18, color: c });
      platforms.push({ x: 890, y: 130, w: 24, h: 420, color: wCol });
      platforms.push({ x: 1005, y: 130, w: 95, h: 20, color: c });
      traps.push({ x: 858, y: 270, w: 32, h: 24, type: 'SPIKES_LEFT' });

      goal = { x: 1035, y: 60, w: 45, h: 70 };
    }
  }

  function killPlayer(p, reason) {
    if (p.deadTimer > 0) return;
    p.deadTimer = 45;
    setBanner(`${CAST[p.character].name} ${reason}!`, 90);
    for (let i = 0; i < 32; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 2 + Math.random() * 6;
      particles.push({
        x: p.x + p.w / 2,
        y: p.y + p.h / 2,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 2,
        color: i % 2 === 0 ? '#ff2a2a' : CAST[p.character].color,
        life: 35 + Math.random() * 20
      });
    }
  }

  function respawnPlayer(p) {
    p.x = p.spawnX;
    p.y = p.spawnY;
    p.vx = 0;
    p.vy = 0;
    p.frozenTimer = 0;
    p.heavyTimer = 0;
    p.deadTimer = 0;
  }

  function usePower(p, opp) {
    if (p.cooldown > 0 || p.frozenTimer > 0 || p.deadTimer > 0) return;
