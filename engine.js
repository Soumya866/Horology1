// Horology — Phase I: Filter Introduction
// 2D pocketwatch interior polariscope game with mechanical explorer,
// two rotatable cross-filters, and a transparent sapphire bridge with
// Michel-Lévy photoelastic stress fringes.

(function () {
  "use strict";

  const DEG = Math.PI / 180;
  const RAD = 180 / Math.PI;

  // World coordinate geometry (centered at 0,0)
  const R_CASE = 308;
  const R_BEZEL = 286;
  const R_PLATE = 270;

  const FILTER_RADIUS = 198;
  const FILTER_OFFSET_X = 48; // Left center (-48,0), Right center (+48,0) -> overlap [-150, +150]
  const F1_POS = { x: -FILTER_OFFSET_X, y: 0 };
  const F2_POS = { x: FILTER_OFFSET_X, y: 0 };

  const BRIDGE_HALF_W = 140;
  const PILLAR_X = 114;

  // Principal stress axis (degrees) inside the crystal bridge.
  // Crossing both filters (Δ = 90°) reveals rainbow photoelastic fringes immediately;
  // tuning θ₁ toward φ_s ± 45° (53° or 143°) drives the hidden stress line to 100%!
  const STRESS_AXIS_DEG = 8;
  const LOCK_THRESHOLD = 0.78;
  const LOCK_DURATION = 1.15; // seconds at >= threshold to auto-lock

  // Smooth cubic Bézier defining the primary stress line across the bridge waist
  const STRESS_CURVE = [
    { x: -102, y: 20 },
    { x: -34, y: 24 },
    { x: 28, y: -22 },
    { x: 100, y: -16 },
  ];

  // Phase II geometry (Twin Polariscope Nodes + Vertical Bridge + Exit Iris)
  const P2_NODE_A = { id: "A", x: -138, y: -12, axisDeg: 18, start1: 8, start2: 16 };
  const P2_NODE_B = { id: "B", x: 138, y: -12, axisDeg: 132, start1: 148, start2: 158 };
  const P2_OUTER_R = 74;
  const P2_INNER_R = 50;
  const P2_CORE_R = 33;
  const P2_EXIT = { x: 0, y: -166, r: 42 };
  const P2_START_PAD = { x: 0, y: 152, r: 44 };
  const P2_BRIDGE_TOP = -114;
  const P2_BRIDGE_BOT = 96;
  const P2_LOCK_ON = 0.78;
  const P2_LOCK_OFF = 0.64;

  // Phase III geometry (Three Radial Transparent Bridges + Central Prism)
  const P3_HUB = { x: 0, y: 12, r: 28 };
  const P3_F1_POS = { x: -30, y: 12 };
  const P3_F2_POS = { x: 30, y: 12 };
  const P3_FILTER_R = 218;
  const P3_LOCK_ON = 0.78;
  const P3_LOCK_DURATION = 0.55; // seconds at peak to permanently reveal a stress line
  const P3_BRIDGES = [
    {
      id: "I",
      label: "BRIDGE I",
      angleDeg: -150,
      length: 168,
      peakF1: 22,
      color: "#ffd866",
      glow: "#ffbe3b",
      style: "scurve",
    },
    {
      id: "II",
      label: "BRIDGE II",
      angleDeg: -30,
      length: 168,
      peakF1: 52,
      color: "#63e6ff",
      glow: "#29d4ff",
      style: "arc",
    },
    {
      id: "III",
      label: "BRIDGE III",
      angleDeg: 90,
      length: 162,
      peakF1: 82,
      color: "#ff73b9",
      glow: "#ff47a3",
      style: "fork",
    },
  ];
  const P3_START_F1 = 4;
  const P3_START_F2 = 12;

  // Starting state (nearly parallel so player starts in bright daylight field)
  const START_F1 = 12;
  const START_F2 = 18;

  // DOM references
  const canvas = document.getElementById("watch-canvas");
  const ctx = canvas.getContext("2d");

  const elPhaseTag = document.getElementById("phase-tag");
  const elPhaseTitle = document.getElementById("phase-title");
  const elBtnPhase1 = document.getElementById("btn-phase-1");
  const elBtnPhase2 = document.getElementById("btn-phase-2");
  const elBtnPhase3 = document.getElementById("btn-phase-3");
  const elHudPhase1 = document.getElementById("hud-phase-1");
  const elHudPhase2 = document.getElementById("hud-phase-2");

  const elMetricRightLabel = document.getElementById("metric-right-label");
  const elP1MeterWrap = document.getElementById("p1-meter-wrap");
  const elP3LinesWrap = document.getElementById("p3-lines-wrap");
  const elGaugeHint = document.getElementById("gauge-hint");
  const elP3Pills = [
    document.getElementById("p3-pill-0"),
    document.getElementById("p3-pill-1"),
    document.getElementById("p3-pill-2"),
  ];
  const elP3Pcts = [
    document.getElementById("p3-pct-0"),
    document.getElementById("p3-pct-1"),
    document.getElementById("p3-pct-2"),
  ];

  const elObjectiveBanner = document.getElementById("objective-banner");
  const elObjectiveText = document.getElementById("objective-text");
  const elReadoutF1 = document.getElementById("readout-f1");
  const elReadoutF2 = document.getElementById("readout-f2");
  const elReadoutDelta = document.getElementById("readout-delta");
  const elReadoutSignal = document.getElementById("readout-signal");
  const elMeterSignal = document.getElementById("meter-signal");
  const elSliderF1 = document.getElementById("slider-f1");
  const elSliderF2 = document.getElementById("slider-f2");
  const elBtnLink = document.getElementById("btn-link");
  const elLinkLabel = document.getElementById("link-label");

  // Phase II DOM references
  const elCardA = document.getElementById("card-node-a");
  const elCardB = document.getElementById("card-node-b");
  const elBtnSelectA = document.getElementById("btn-select-a");
  const elBtnSelectB = document.getElementById("btn-select-b");
  const elStatusA = document.getElementById("status-node-a");
  const elStatusB = document.getElementById("status-node-b");
  const elDeltaA = document.getElementById("delta-node-a");
  const elDeltaB = document.getElementById("delta-node-b");
  const elBtnLinkA = document.getElementById("btn-link-a");
  const elBtnLinkB = document.getElementById("btn-link-b");
  const elSliderA1 = document.getElementById("slider-a1");
  const elSliderA2 = document.getElementById("slider-a2");
  const elSliderB1 = document.getElementById("slider-b1");
  const elSliderB2 = document.getElementById("slider-b2");
  const elReadoutA1 = document.getElementById("readout-a1");
  const elReadoutA2 = document.getElementById("readout-a2");
  const elReadoutB1 = document.getElementById("readout-b1");
  const elReadoutB2 = document.getElementById("readout-b2");
  const elMeterA = document.getElementById("meter-node-a");
  const elMeterB = document.getElementById("meter-node-b");
  const elChipA = document.getElementById("chip-node-a");
  const elChipB = document.getElementById("chip-node-b");
  const elChipBridge = document.getElementById("chip-bridge");
  const elChipExit = document.getElementById("chip-exit");

  const elBtnAudio = document.getElementById("btn-audio");
  const elBtnReset = document.getElementById("btn-reset");
  const elCompleteModal = document.getElementById("complete-modal");
  const elCompleteEyebrow = document.getElementById("complete-eyebrow");
  const elCompleteTitle = document.getElementById("complete-title");
  const elCompleteDesc = document.getElementById("complete-desc");
  const elStat1Label = document.getElementById("stat-1-label");
  const elStat2Label = document.getElementById("stat-2-label");
  const elStatDelta = document.getElementById("stat-delta");
  const elStatSignal = document.getElementById("stat-signal");
  const elStatTime = document.getElementById("stat-time");
  const elBtnInspect = document.getElementById("btn-inspect");
  const elBtnReplay = document.getElementById("btn-replay");
  const elWave1 = document.getElementById("audio-wave-1");
  const elWave2 = document.getElementById("audio-wave-2");
  const elMute1 = document.getElementById("audio-mute");
  const elMute2 = document.getElementById("audio-mute-2");

  const audio = new window.HorologyAudio();

  // Viewport transform
  let viewW = 1280;
  let viewH = 720;
  let dpr = 1;
  let scale = 1;
  let originX = 640;
  let originY = 360;

  // Game state
  const state = {
    phase: 3, // Launch on Phase III; switch freely between Phases I, II, and III
    f1: P3_START_F1, // degrees [0, 180)
    f2: P3_START_F2, // degrees [0, 180)
    linked: false,
    shiftHeld: false,
    time: 0,
    phaseElapsed: 0,
    lockProgress: 0,
    completed: false,
    freeInspect: false,
    peakSignal: 0,
    bestDelta: 0,
    lastTickStep: -1,
    hoverTarget: null, // 'f1'|'f2'|'a1'|'a2'|'b1'|'b2'|'coreA'|'coreB'|'exit'|null
    dragTarget: null,
    dragPrevAngle: 0,
    lastAudioAngle1: START_F1,
    lastAudioAngle2: START_F2,
    scanPulse: 0, // 0..1 expanding optical pulse from explorer
    scanBoost: 0,
    completionFlash: 0,
    pointerWorld: { x: 0, y: 0 },
    particles: [],
    dust: [],
    // Phase II twin polariscope nodes state
    p2: {
      activeNode: "A", // keyboard focus: 'A' | 'B'
      a1: P2_NODE_A.start1,
      a2: P2_NODE_A.start2,
      b1: P2_NODE_B.start1,
      b2: P2_NODE_B.start2,
      linkA: false,
      linkB: false,
      alignedA: false,
      alignedB: false,
      bridgeActive: false,
      bridgeCharge: 0, // 0..1 energizing glow along vertical bridge
      irisOpen: 0, // 0..1 brass aperture door opening
      sealFlash: 0, // warning flash when explorer bumps sealed bridge
      lastAudioA1: P2_NODE_A.start1,
      lastAudioA2: P2_NODE_A.start2,
      lastAudioB1: P2_NODE_B.start1,
      lastAudioB2: P2_NODE_B.start2,
      exited: false,
    },
    // Phase III stress line discovery state
    p3: {
      found: [false, false, false],
      progress: [0, 0, 0],
      prismGlow: 0,
    },
    explorer: {
      x: 0,
      y: 12,
      vx: 0,
      vy: 0,
      facing: -Math.PI / 2, // facing north toward the bridge & exit
      target: null, // {x, y} or null
      gait: 0,
      keySpin: 0,
      loupeRaise: 0,
      onBridge: false,
      nearStress: false,
      stepAccum: 0,
    },
    keys: new Set(),
  };

  // Precomputed stress samples along Bézier curve
  const stressSamples = [];
  for (let i = 0; i <= 48; i++) {
    stressSamples.push(bezierPoint(STRESS_CURVE, i / 48));
  }

  // Offscreen cached layers for crisp 60 FPS rendering
  const plateCache = document.createElement("canvas");
  const fringeCache = document.createElement("canvas");
  const stressHaloCache = document.createElement("canvas");

  // Initialize floating dust motes inside the watch case
  for (let i = 0; i < 42; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * (R_PLATE - 24);
    state.dust.push({
      x: Math.cos(a) * r,
      y: Math.sin(a) * r,
      vx: (Math.random() - 0.5) * 6,
      vy: (Math.random() - 0.5) * 5 - 1.5,
      size: 0.9 + Math.random() * 1.9,
      phase: Math.random() * Math.PI * 2,
    });
  }

  // Math helpers
  function wrap180(deg) {
    let a = deg % 180;
    if (a < 0) a += 180;
    return a;
  }

  function deltaAngle(a, b) {
    const d = Math.abs(wrap180(a) - wrap180(b));
    return d > 90 ? 180 - d : d;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function bezierPoint(pts, t) {
    const mt = 1 - t;
    const mt2 = mt * mt;
    const t2 = t * t;
    return {
      x:
        mt2 * mt * pts[0].x +
        3 * mt2 * t * pts[1].x +
        3 * mt * t2 * pts[2].x +
        t2 * t * pts[3].x,
      y:
        mt2 * mt * pts[0].y +
        3 * mt2 * t * pts[1].y +
        3 * mt * t2 * pts[2].y +
        t2 * t * pts[3].y,
    };
  }

  function distToStressCurve(x, y) {
    let minD2 = Infinity;
    for (let i = 0; i < stressSamples.length; i++) {
      const dx = x - stressSamples[i].x;
      const dy = y - stressSamples[i].y;
      const d2 = dx * dx + dy * dy;
      if (d2 < minD2) minD2 = d2;
    }
    return Math.sqrt(minD2);
  }

  // Bridge outer silhouette path in world coordinates
  function traceBridgePath(c) {
    c.beginPath();
    c.moveTo(-BRIDGE_HALF_W, -20);
    c.quadraticCurveTo(-BRIDGE_HALF_W, -50, -106, -50);
    c.bezierCurveTo(-52, -50, -40, -34, 0, -34);
    c.bezierCurveTo(40, -34, 52, -50, 106, -50);
    c.quadraticCurveTo(BRIDGE_HALF_W, -50, BRIDGE_HALF_W, -20);
    c.lineTo(BRIDGE_HALF_W, 20);
    c.quadraticCurveTo(BRIDGE_HALF_W, 50, 106, 50);
    c.bezierCurveTo(52, 50, 40, 34, 0, 34);
    c.bezierCurveTo(-40, 34, -52, 50, -106, 50);
    c.quadraticCurveTo(-BRIDGE_HALF_W, 50, -BRIDGE_HALF_W, 20);
    c.closePath();
  }

  // True optical polariscope response
  function computeOptics() {
    const delta = deltaAngle(state.f1, state.f2); // 0..90
    const crossFactor = Math.sin(delta * DEG); // 0 parallel, 1 crossed
    const bgTransmission = Math.cos(delta * DEG) ** 2; // Malus's law
    const axisSin = Math.abs(Math.sin(2 * (state.f1 - STRESS_AXIS_DEG) * DEG));
    const fringeIntensity = Math.pow(crossFactor, 1.25);
    const stressSignal =
      Math.pow(crossFactor, 1.55) * (0.28 + 0.72 * Math.pow(axisSin, 1.1));
    const isCrossed = delta >= 74;
    return {
      delta,
      crossFactor,
      bgTransmission,
      axisSin,
      fringeIntensity,
      stressSignal,
      isCrossed,
    };
  }

  // Build offscreen Michel-Lévy photoelastic fringe map across the crystal bridge
  function buildFringeCaches() {
    const w = 300;
    const h = 120;
    fringeCache.width = w;
    fringeCache.height = h;
    const fctx = fringeCache.getContext("2d");
    const img = fctx.createImageData(w, h);
    const data = img.data;

    stressHaloCache.width = w;
    stressHaloCache.height = h;
    const sctx = stressHaloCache.getContext("2d");
    const simg = sctx.createImageData(w, h);
    const sdata = simg.data;

    for (let py = 0; py < h; py++) {
      const y = (py / (h - 1) - 0.5) * 116;
      for (let px = 0; px < w; px++) {
        const x = (px / (w - 1) - 0.5) * 296;
        const idx = (py * w + px) * 4;

        // Distance to primary curved stress path
        const dLine = distToStressCurve(x, y);

        // Distance to ruby anchor screw holes (birefringent stress rosettes!)
        const dL = Math.hypot(x + PILLAR_X, y);
        const dR = Math.hypot(x - PILLAR_X, y);

        // Distance to upper/lower waist shoulder notches
        const dTop = Math.hypot(x, y + 36);
        const dBot = Math.hypot(x, y - 36);

        // Synthetic optical path difference (retardation in nanometers)
        const ridge = 1080 * Math.exp(-(dLine * dLine) / (2 * 16 * 16));
        const rosetteL =
          920 *
          Math.exp(-Math.pow(dL - 18, 2) / (2 * 18 * 18)) *
          (0.45 + 0.55 * Math.abs(Math.sin(2 * Math.atan2(y, x + PILLAR_X))));
        const rosetteR =
          920 *
          Math.exp(-Math.pow(dR - 18, 2) / (2 * 18 * 18)) *
          (0.45 + 0.55 * Math.abs(Math.sin(2 * Math.atan2(y, x - PILLAR_X))));
        const waistTop = 640 * Math.exp(-(dTop * dTop) / (2 * 26 * 26));
        const waistBot = 640 * Math.exp(-(dBot * dBot) / (2 * 26 * 26));

        const ret = ridge + rosetteL + rosetteR + waistTop + waistBot;

        // Authentic Michel-Lévy crossed-polarizer interference formula
        const ir = Math.sin((Math.PI * ret) / 640) ** 2;
        const ig = Math.sin((Math.PI * ret) / 535) ** 2;
        const ib = Math.sin((Math.PI * ret) / 445) ** 2;

        // Envelope fades gently near outer edges and deep screw core
        const screwMaskL = clamp((dL - 9) / 10, 0, 1);
        const screwMaskR = clamp((dR - 9) / 10, 0, 1);
        const strength = clamp((ret - 40) / 380, 0, 1) * screwMaskL * screwMaskR;

        data[idx] = Math.round(clamp(ir * 255 * 1.08 + 18 * strength, 0, 255));
        data[idx + 1] = Math.round(clamp(ig * 242 * 1.04 + 10 * strength, 0, 255));
        data[idx + 2] = Math.round(clamp(ib * 255 * 1.15 + 32 * strength, 0, 255));
        data[idx + 3] = Math.round(clamp(strength * 238, 0, 255));

        // Concentrated glow specifically along the hidden stress line
        const halo = Math.exp(-(dLine * dLine) / (2 * 9.5 * 9.5));
        const core = Math.exp(-(dLine * dLine) / (2 * 3.1 * 3.1));
        const endFade = clamp((108 - Math.abs(x)) / 18, 0, 1);
        const a = clamp((halo * 0.68 + core * 0.92) * endFade, 0, 1);

        sdata[idx] = Math.round(lerp(90, 255, core));
        sdata[idx + 1] = Math.round(lerp(220, 232, core));
        sdata[idx + 2] = Math.round(lerp(255, 165, core));
        sdata[idx + 3] = Math.round(a * 255);
      }
    }

    fctx.putImageData(img, 0, 0);
    sctx.putImageData(simg, 0, 0);
  }

  // Build static pocketwatch mainplate with perlage engine-turning & fluted bezel
  function buildPlateCache() {
    const size = 820;
    plateCache.width = size;
    plateCache.height = size;
    const c = plateCache.getContext("2d");
    c.save();
    c.translate(size / 2, size / 2);

    // Subtle drop shadow under the case
    c.save();
    c.beginPath();
    c.arc(0, 10, R_CASE + 6, 0, Math.PI * 2);
    c.fillStyle = "rgba(0,0,0,0.52)";
    c.filter = "blur(14px)";
    c.fill();
    c.restore();

    // Winding bow & crown at 12 o'clock
    c.save();
    c.lineWidth = 10;
    c.strokeStyle = "#b8893c";
    c.beginPath();
    c.arc(0, -R_CASE - 48, 30, 0.28 * Math.PI, 0.72 * Math.PI, true);
    c.stroke();
    c.lineWidth = 4;
    c.strokeStyle = "#f2cf84";
    c.beginPath();
    c.arc(0, -R_CASE - 48, 30, 1.15 * Math.PI, 1.85 * Math.PI);
    c.stroke();

    // Stem neck
    const stemGrad = c.createLinearGradient(-16, 0, 16, 0);
    stemGrad.addColorStop(0, "#6e4e1c");
    stemGrad.addColorStop(0.45, "#f0c975");
    stemGrad.addColorStop(1, "#5c3f14");
    c.fillStyle = stemGrad;
    c.fillRect(-14, -R_CASE - 24, 28, 28);

    // Knurled winding crown
    c.beginPath();
    c.roundRect(-22, -R_CASE - 42, 44, 22, 6);
    c.fillStyle = stemGrad;
    c.fill();
    c.strokeStyle = "#3b260c";
    c.lineWidth = 1.5;
    c.stroke();
    for (let x = -16; x <= 16; x += 4) {
      c.beginPath();
      c.moveTo(x, -R_CASE - 40);
      c.lineTo(x, -R_CASE - 22);
      c.strokeStyle = "rgba(50,32,10,0.45)";
      c.lineWidth = 1.2;
      c.stroke();
    }
    c.restore();

    // Left brass hinge barrel
    c.save();
    const hingeGrad = c.createLinearGradient(-R_CASE - 10, -40, -R_CASE + 10, 40);
    hingeGrad.addColorStop(0, "#6b4b1c");
    hingeGrad.addColorStop(0.5, "#e8c06f");
    hingeGrad.addColorStop(1, "#4e3512");
    c.fillStyle = hingeGrad;
    c.beginPath();
    c.roundRect(-R_CASE - 7, -38, 16, 76, 5);
    c.fill();
    c.strokeStyle = "#33210b";
    c.lineWidth = 1.2;
    c.stroke();
    c.restore();

    // Outer brass hunter case rim
    const caseGrad = c.createRadialGradient(-80, -90, 90, 0, 0, R_CASE + 10);
    caseGrad.addColorStop(0, "#f5d78c");
    caseGrad.addColorStop(0.55, "#b7873a");
    caseGrad.addColorStop(0.85, "#6b4b1d");
    caseGrad.addColorStop(1, "#35220a");
    c.beginPath();
    c.arc(0, 0, R_CASE, 0, Math.PI * 2);
    c.fillStyle = caseGrad;
    c.fill();

    // Coin-edge flutes around outer bezel
    c.save();
    for (let i = 0; i < 120; i++) {
      const a = (i / 120) * Math.PI * 2;
      c.beginPath();
      c.moveTo(Math.cos(a) * (R_CASE - 14), Math.sin(a) * (R_CASE - 14));
      c.lineTo(Math.cos(a) * (R_CASE - 2), Math.sin(a) * (R_CASE - 2));
      c.strokeStyle = i % 2 === 0 ? "rgba(255,236,184,0.22)" : "rgba(40,26,8,0.4)";
      c.lineWidth = 1.4;
      c.stroke();
    }
    c.restore();

    // Inner chamfered brass step
    const bezelGrad = c.createRadialGradient(60, 70, 60, 0, 0, R_BEZEL);
    bezelGrad.addColorStop(0, "#3b2914");
    bezelGrad.addColorStop(0.86, "#8c6529");
    bezelGrad.addColorStop(0.95, "#e6c172");
    bezelGrad.addColorStop(1, "#4e3410");
    c.beginPath();
    c.arc(0, 0, R_BEZEL, 0, Math.PI * 2);
    c.fillStyle = bezelGrad;
    c.fill();

    // Recessed mainplate
    c.save();
    c.beginPath();
    c.arc(0, 0, R_PLATE, 0, Math.PI * 2);
    c.clip();

    const plateGrad = c.createRadialGradient(0, -10, 20, 0, 0, R_PLATE);
    plateGrad.addColorStop(0, "#604724");
    plateGrad.addColorStop(0.42, "#3f2e18");
    plateGrad.addColorStop(0.78, "#291f14");
    plateGrad.addColorStop(1, "#18120c");
    c.fillStyle = plateGrad;
    c.fillRect(-R_PLATE, -R_PLATE, R_PLATE * 2, R_PLATE * 2);

    // Engine-turned perlage circular spotting texture
    c.lineWidth = 0.7;
    for (let ring = 26; ring < R_PLATE + 12; ring += 24) {
      const count = Math.max(8, Math.round((Math.PI * 2 * ring) / 26));
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + ring * 0.03;
        const cx = Math.cos(a) * ring;
        const cy = Math.sin(a) * ring;
        const g = c.createRadialGradient(cx - 3, cy - 3, 1, cx, cy, 13);
        g.addColorStop(0, "rgba(255, 224, 152, 0.09)");
        g.addColorStop(0.7, "rgba(255, 210, 125, 0.025)");
        g.addColorStop(1, "rgba(0, 0, 0, 0.09)");
        c.fillStyle = g;
        c.beginPath();
        c.arc(cx, cy, 13, 0, Math.PI * 2);
        c.fill();
      }
    }

    // Subtle engraved Roman degree ring along inner mainplate
    c.strokeStyle = "rgba(232, 194, 114, 0.24)";
    c.lineWidth = 1;
    c.beginPath();
    c.arc(0, 0, R_PLATE - 8, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.arc(0, 0, R_PLATE - 22, 0, Math.PI * 2);
    c.stroke();

    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const major = i % 6 === 0;
      const r0 = major ? R_PLATE - 21 : R_PLATE - 14;
      const r1 = R_PLATE - 8;
      c.beginPath();
      c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      c.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      c.strokeStyle = major ? "rgba(244, 212, 138, 0.55)" : "rgba(218, 178, 98, 0.26)";
      c.lineWidth = major ? 1.6 : 0.9;
      c.stroke();
    }

    // Inner recessed bevel shadow
    const insetShadow = c.createRadialGradient(0, 0, R_PLATE - 28, 0, 0, R_PLATE);
    insetShadow.addColorStop(0, "rgba(0,0,0,0)");
    insetShadow.addColorStop(1, "rgba(0,0,0,0.68)");
    c.fillStyle = insetShadow;
    c.fillRect(-R_PLATE, -R_PLATE, R_PLATE * 2, R_PLATE * 2);
    c.restore();

    // Case perimeter blued-steel screws
    [0.24, 0.76, 1.24, 1.76].forEach((f) => {
      const a = f * Math.PI;
      drawBluedScrew(c, Math.cos(a) * (R_BEZEL - 12), Math.sin(a) * (R_BEZEL - 12), 5.6, a + 0.5);
    });

    // Subtle maker's engraving at top and bottom of brass bezel
    c.save();
    c.fillStyle = "rgba(42, 26, 8, 0.55)";
    c.font = "bold 9px Georgia, serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("CHRONO · POLARISCOPE", 0, -R_BEZEL + 13);
    c.fillText("N° 1874 · GENÈVE", 0, R_BEZEL - 13);
    c.restore();

    c.restore();
  }

  function drawBluedScrew(c, x, y, r, angle) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    const g = c.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
    g.addColorStop(0, "#7ab4ff");
    g.addColorStop(0.45, "#234a8a");
    g.addColorStop(1, "#0b1a36");
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.fillStyle = g;
    c.fill();
    c.strokeStyle = "rgba(0,0,0,0.6)";
    c.lineWidth = 0.8;
    c.stroke();

    c.beginPath();
    c.moveTo(-r * 0.78, 0);
    c.lineTo(r * 0.78, 0);
    c.strokeStyle = "#081226";
    c.lineWidth = Math.max(1.2, r * 0.28);
    c.stroke();
    c.restore();
  }

  function drawRubyJewel(c, x, y, r) {
    c.save();
    c.translate(x, y);
    // Gold chaton ring
    const gold = c.createRadialGradient(-r * 0.35, -r * 0.35, 1, 0, 0, r * 1.48);
    gold.addColorStop(0, "#ffe8aa");
    gold.addColorStop(0.6, "#c28e34");
    gold.addColorStop(1, "#4e340e");
    c.beginPath();
    c.arc(0, 0, r * 1.42, 0, Math.PI * 2);
    c.fillStyle = gold;
    c.fill();

    // Faceted ruby dome
    const ruby = c.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
    ruby.addColorStop(0, "#ff99b8");
    ruby.addColorStop(0.32, "#e02458");
    ruby.addColorStop(0.8, "#820b2d");
    ruby.addColorStop(1, "#3b0314");
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.fillStyle = ruby;
    c.fill();

    // Tiny glossy highlight
    c.beginPath();
    c.arc(-r * 0.3, -r * 0.32, r * 0.26, 0, Math.PI * 2);
    c.fillStyle = "rgba(255,255,255,0.68)";
    c.fill();
    c.restore();
  }

  function drawGear(c, x, y, outerR, teeth, rot, colorA, colorB, spokes = 5) {
    c.save();
    c.translate(x, y);
    c.rotate(rot);

    const innerR = outerR * 0.84;
    const step = (Math.PI * 2) / teeth;

    // Shadow
    c.save();
    c.translate(2, 4);
    c.beginPath();
    for (let i = 0; i < teeth; i++) {
      const a0 = i * step;
      const a1 = a0 + step * 0.22;
      const a2 = a0 + step * 0.5;
      const a3 = a0 + step * 0.72;
      if (i === 0) c.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      else c.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      c.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
      c.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
      c.lineTo(Math.cos(a3) * innerR, Math.sin(a3) * innerR);
    }
    c.closePath();
    c.fillStyle = "rgba(0,0,0,0.42)";
    c.fill();
    c.restore();

    // Gear body
    const g = c.createRadialGradient(-outerR * 0.25, -outerR * 0.25, 4, 0, 0, outerR);
    g.addColorStop(0, colorA);
    g.addColorStop(1, colorB);
    c.beginPath();
    for (let i = 0; i < teeth; i++) {
      const a0 = i * step;
      const a1 = a0 + step * 0.22;
      const a2 = a0 + step * 0.5;
      const a3 = a0 + step * 0.72;
      if (i === 0) c.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      else c.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      c.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
      c.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
      c.lineTo(Math.cos(a3) * innerR, Math.sin(a3) * innerR);
    }
    c.closePath();

    // Cutout holes between spokes
    const hubR = outerR * 0.24;
    const rimR = innerR * 0.84;
    for (let i = 0; i < spokes; i++) {
      const aStart = (i / spokes) * Math.PI * 2 + 0.14;
      const aEnd = ((i + 1) / spokes) * Math.PI * 2 - 0.14;
      c.moveTo(Math.cos(aEnd) * rimR, Math.sin(aEnd) * rimR);
      c.arc(0, 0, rimR, aEnd, aStart, true);
      c.arc(0, 0, hubR, aStart, aEnd, false);
      c.closePath();
    }
    c.fillStyle = g;
    c.fill("evenodd");
    c.strokeStyle = "rgba(32, 20, 6, 0.55)";
    c.lineWidth = 1;
    c.stroke();

    drawRubyJewel(c, 0, 0, Math.max(4.5, outerR * 0.11));
    c.restore();
  }

  function drawBalanceWheel(c, x, y, r, oscAngle) {
    c.save();
    c.translate(x, y);

    // Delicate spiral hairspring
    c.beginPath();
    for (let t = 0; t < 5.5 * Math.PI * 2; t += 0.25) {
      const sr = 4 + t * 0.9;
      const sa = t + oscAngle * 0.45;
      const px = Math.cos(sa) * sr;
      const py = Math.sin(sa) * sr;
      if (t === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.strokeStyle = "rgba(130, 185, 255, 0.72)";
    c.lineWidth = 1.1;
    c.stroke();

    c.rotate(oscAngle);
    c.strokeStyle = "#e3ba66";
    c.lineWidth = 4.6;
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.stroke();

    // Crossbar
    c.lineWidth = 3.2;
    c.beginPath();
    c.moveTo(-r + 2, 0);
    c.lineTo(r - 2, 0);
    c.stroke();

    // Timing screws around rim
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      c.beginPath();
      c.arc(Math.cos(a) * (r + 3.4), Math.sin(a) * (r + 3.4), 1.9, 0, Math.PI * 2);
      c.fillStyle = "#f2d38a";
      c.fill();
    }
    drawRubyJewel(c, 0, 0, 5.2);
    c.restore();
  }

  // Resize canvas to fill viewport crisply
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);

    // Reserve gentle margin for top & bottom HUD bars and top winding crown
    const availW = viewW - 44;
    const availH = viewH - 178;
    const maxScale = Math.min(availW / 650, availH / 710);
    scale = clamp(maxScale, 0.44, 1.42);
    originX = viewW * 0.5;
    originY = viewH * 0.5 + 14;
  }

  function screenToWorld(sx, sy) {
    return {
      x: (sx - originX) / scale,
      y: (sy - originY) / scale,
    };
  }

  // Rotate filter(s) respecting Link toggle / Shift key
  function setFilterAngle(which, newDeg, respectLink = true) {
    const wrapped = wrap180(newDeg);
    const shouldLink = respectLink && (state.linked || state.shiftHeld);
    if (which === 1) {
      const diff = wrapped - state.f1;
      state.f1 = wrapped;
      if (shouldLink) {
        state.f2 = wrap180(state.f2 + diff);
      }
      if (Math.abs(state.f1 - state.lastAudioAngle1) >= 4) {
        audio.playFilterClick(0.95);
        state.lastAudioAngle1 = state.f1;
      }
    } else {
      const diff = wrapped - state.f2;
      state.f2 = wrapped;
      if (shouldLink) {
        state.f1 = wrap180(state.f1 + diff);
      }
      if (Math.abs(state.f2 - state.lastAudioAngle2) >= 4) {
        audio.playFilterClick(1.12);
        state.lastAudioAngle2 = state.f2;
      }
    }
    syncHUD();
  }

  function rotateFilterBy(which, deltaDeg) {
    const current = which === 1 ? state.f1 : state.f2;
    setFilterAngle(which, current + deltaDeg, true);
  }

  function computePhase3BridgeOptics(bridgeCfg) {
    const delta = deltaAngle(state.f1, state.f2);
    const cross = Math.sin(delta * DEG);
    const bgTransmission = Math.cos(delta * DEG) ** 2;
    const align = Math.abs(Math.cos(2 * (state.f1 - bridgeCfg.peakF1) * DEG));
    const fringeIntensity = Math.pow(cross, 1.2);
    const signal = Math.pow(cross, 1.45) * Math.pow(align, 4.0);
    return {
      delta,
      cross,
      bgTransmission,
      fringeIntensity,
      signal,
      isCrossed: delta >= 74,
    };
  }

  function p3BridgeEndpoint(b, dist = b.length) {
    const a = b.angleDeg * DEG;
    return {
      x: P3_HUB.x + Math.cos(a) * dist,
      y: P3_HUB.y + Math.sin(a) * dist,
    };
  }

  function distToSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const l2 = dx * dx + dy * dy;
    if (l2 === 0) return Math.hypot(px - x1, py - y1);
    const t = clamp(((px - x1) * dx + (py - y1) * dy) / l2, 0, 1);
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function lockPhase3Bridge(idx) {
    const p3 = state.p3;
    if (p3.found[idx]) return;
    const b = P3_BRIDGES[idx];
    p3.found[idx] = true;
    p3.progress[idx] = 1;
    const count = p3.found.filter(Boolean).length;
    audio.playNodeLock(count >= 2);
    for (let s = 0.25; s <= 0.92; s += 0.12) {
      const pt = p3BridgeEndpoint(b, b.length * s);
      spawnSpark(pt.x, pt.y, b.color, 5, 48);
    }
    if (count === 3 && !state.completed) {
      audio.playBridgeActivate();
      spawnSpark(P3_HUB.x, P3_HUB.y, "#ffffff", 24, 72);
      spawnSpark(P3_HUB.x, P3_HUB.y, "#ffd866", 14, 58);
      spawnSpark(P3_HUB.x, P3_HUB.y, "#63e6ff", 14, 58);
      spawnSpark(P3_HUB.x, P3_HUB.y, "#ff73b9", 14, 58);
      completePhase({ delta: deltaAngle(state.f1, state.f2) });
    }
    syncHUD();
  }

  function hitTestFilter(wx, wy) {
    const p1 = state.phase === 3 ? P3_F1_POS : F1_POS;
    const p2 = state.phase === 3 ? P3_F2_POS : F2_POS;
    const rad = state.phase === 3 ? P3_FILTER_R : FILTER_RADIUS;

    // Check explicit brass thumb-tabs first for effortless grabbing
    const tabHits = [
      { id: "f1", cx: p1.x, cy: p1.y, deg: state.f1 },
      { id: "f2", cx: p2.x, cy: p2.y, deg: state.f2 },
    ];
    for (const f of tabHits) {
      for (const offset of [0, 180]) {
        const a = (f.deg + offset) * DEG;
        const tx = f.cx + Math.cos(a) * (rad + 8);
        const ty = f.cy + Math.sin(a) * (rad + 8);
        if (Math.hypot(wx - tx, wy - ty) <= 26) {
          return f.id;
        }
      }
    }

    // Check exposed bezel rings (outer 22px rim of each lens)
    const d1 = Math.hypot(wx - p1.x, wy - p1.y);
    const d2 = Math.hypot(wx - p2.x, wy - p2.y);
    const onRim1 = Math.abs(d1 - rad) <= 20;
    const onRim2 = Math.abs(d2 - rad) <= 20;

    if (onRim1 && !onRim2) return "f1";
    if (onRim2 && !onRim1) return "f2";
    if (onRim1 && onRim2) {
      return Math.abs(d1 - rad) <= Math.abs(d2 - rad) ? "f1" : "f2";
    }

    // Also allow grabbing inside the exclusive left/right crescents (away from explorer bridge)
    if (state.phase === 1) {
      const inBridge = Math.abs(wx) < BRIDGE_HALF_W + 6 && Math.abs(wy) < 58;
      if (!inBridge) {
        if (d1 < rad - 16 && d2 > rad + 8) return "f1";
        if (d2 < rad - 16 && d1 > rad + 8) return "f2";
      }
    } else if (state.phase === 3) {
      if (d1 < rad - 16 && d2 > rad + 8) return "f1";
      if (d2 < rad - 16 && d1 > rad + 8) return "f2";
    }

    return null;
  }

  function spawnSpark(x, y, color, count = 1, speed = 28) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.35 + Math.random() * 0.85);
      state.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 8,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.55,
        size: 1.5 + Math.random() * 2.2,
        color,
      });
    }
  }

  // Optical polariscope response for a single node (Phase II)
  function computeNodeOptics(ang1, ang2, axisDeg) {
    const delta = deltaAngle(ang1, ang2);
    const crossFactor = Math.sin(delta * DEG);
    const bgTransmission = Math.cos(delta * DEG) ** 2;
    const axisSin = Math.abs(Math.sin(2 * (ang1 - axisDeg) * DEG));
    const fringeIntensity = Math.pow(crossFactor, 1.25);
    const signal =
      Math.pow(crossFactor, 1.5) * (0.26 + 0.74 * Math.pow(axisSin, 1.08));
    return {
      delta,
      crossFactor,
      bgTransmission,
      axisSin,
      fringeIntensity,
      signal,
      isCrossed: delta >= 74,
    };
  }

  function setNodeFilter(target, newDeg, respectLink = true) {
    const p2 = state.p2;
    const wrapped = wrap180(newDeg);
    const isA = target === "a1" || target === "a2";
    const isOuter = target === "a1" || target === "b1";
    const shouldLink =
      respectLink && ((isA ? p2.linkA : p2.linkB) || state.shiftHeld);

    if (isA) {
      if (isOuter) {
        const diff = wrapped - p2.a1;
        p2.a1 = wrapped;
        if (shouldLink) p2.a2 = wrap180(p2.a2 + diff);
        if (Math.abs(p2.a1 - p2.lastAudioA1) >= 4) {
          audio.playFilterClick(0.94);
          p2.lastAudioA1 = p2.a1;
        }
      } else {
        const diff = wrapped - p2.a2;
        p2.a2 = wrapped;
        if (shouldLink) p2.a1 = wrap180(p2.a1 + diff);
        if (Math.abs(p2.a2 - p2.lastAudioA2) >= 4) {
          audio.playFilterClick(1.14);
          p2.lastAudioA2 = p2.a2;
        }
      }
      p2.activeNode = "A";
    } else {
      if (isOuter) {
        const diff = wrapped - p2.b1;
        p2.b1 = wrapped;
        if (shouldLink) p2.b2 = wrap180(p2.b2 + diff);
        if (Math.abs(p2.b1 - p2.lastAudioB1) >= 4) {
          audio.playFilterClick(0.98);
          p2.lastAudioB1 = p2.b1;
        }
      } else {
        const diff = wrapped - p2.b2;
        p2.b2 = wrapped;
        if (shouldLink) p2.b1 = wrap180(p2.b1 + diff);
        if (Math.abs(p2.b2 - p2.lastAudioB2) >= 4) {
          audio.playFilterClick(1.18);
          p2.lastAudioB2 = p2.b2;
        }
      }
      p2.activeNode = "B";
    }
    syncHUD();
  }

  function rotateNodeFilterBy(target, deltaDeg) {
    const cur = state.p2[target];
    setNodeFilter(target, cur + deltaDeg, true);
  }

  function hitTestPhase2(wx, wy) {
    const nodes = [
      { key: "A", cfg: P2_NODE_A, outer: "a1", inner: "a2", ang1: state.p2.a1, ang2: state.p2.a2 },
      { key: "B", cfg: P2_NODE_B, outer: "b1", inner: "b2", ang1: state.p2.b1, ang2: state.p2.b2 },
    ];
    for (const n of nodes) {
      // Check outer amber thumb-tab first
      for (const offset of [0, 180]) {
        const oa = (n.ang1 + offset) * DEG;
        const ox = n.cfg.x + Math.cos(oa) * (P2_OUTER_R + 7);
        const oy = n.cfg.y + Math.sin(oa) * (P2_OUTER_R + 7);
        if (Math.hypot(wx - ox, wy - oy) <= 17) return n.outer;
      }
      // Check inner cyan diamond-tab
      for (const offset of [0, 180]) {
        const ia = (n.ang2 + offset) * DEG;
        const ix = n.cfg.x + Math.cos(ia) * (P2_INNER_R + 3);
        const iy = n.cfg.y + Math.sin(ia) * (P2_INNER_R + 3);
        if (Math.hypot(wx - ix, wy - iy) <= 15) return n.inner;
      }
      const d = Math.hypot(wx - n.cfg.x, wy - n.cfg.y);
      if (d >= P2_INNER_R + 10 && d <= P2_OUTER_R + 13) return n.outer;
      if (d >= P2_CORE_R && d < P2_INNER_R + 10) return n.inner;
      if (d < P2_CORE_R) return n.key === "A" ? "coreA" : "coreB";
    }
    if (Math.hypot(wx - P2_EXIT.x, wy - P2_EXIT.y) <= P2_EXIT.r + 6) {
      return "exit";
    }
    return null;
  }

  function triggerPulseScan() {
    audio.unlock();
    state.scanPulse = 1;
    if (state.phase === 2) {
      const optA = computeNodeOptics(state.p2.a1, state.p2.a2, P2_NODE_A.axisDeg);
      const optB = computeNodeOptics(state.p2.b1, state.p2.b2, P2_NODE_B.axisDeg);
      const avg = (optA.signal + optB.signal) * 0.5;
      audio.playScanPing(avg);
      spawnSpark(
        state.explorer.x,
        state.explorer.y,
        state.p2.bridgeActive ? "#6ee7b7" : "#63e2ff",
        state.p2.bridgeActive ? 12 : 7,
        44
      );
      if (state.p2.bridgeActive) {
        spawnSpark(P2_EXIT.x, P2_EXIT.y, "#6ee7b7", 8, 36);
      }
      return;
    }

    if (state.phase === 3) {
      let best = 0;
      P3_BRIDGES.forEach((b, i) => {
        const opt = computePhase3BridgeOptics(b);
        if (opt.signal > best) best = opt.signal;
        if (!state.p3.found[i] && opt.signal >= 0.62) {
          lockPhase3Bridge(i);
        }
      });
      audio.playScanPing(best);
      spawnSpark(state.explorer.x, state.explorer.y, best >= 0.6 ? "#ffe08a" : "#63e6ff", 10, 48);
      return;
    }

    const optics = computeOptics();
    audio.playScanPing(optics.stressSignal);

    if (optics.stressSignal >= 0.55) {
      spawnSpark(state.explorer.x, state.explorer.y, "#ffe08a", 12, 54);
    } else {
      spawnSpark(state.explorer.x, state.explorer.y, "#63e2ff", 6, 36);
    }

    // If signal is already strong enough, Pulse Scan gives an immediate lock boost!
    if (!state.completed && optics.stressSignal >= LOCK_THRESHOLD) {
      state.lockProgress = Math.min(1, state.lockProgress + 0.55);
      state.scanBoost = 1;
    }
  }

  function setPhase(phaseNum) {
    state.phase = phaseNum === 1 ? 1 : phaseNum === 2 ? 2 : 3;
    elBtnPhase1.classList.toggle("is-active", state.phase === 1);
    elBtnPhase2.classList.toggle("is-active", state.phase === 2);
    elBtnPhase3.classList.toggle("is-active", state.phase === 3);
    elBtnPhase1.setAttribute("aria-selected", String(state.phase === 1));
    elBtnPhase2.setAttribute("aria-selected", String(state.phase === 2));
    elBtnPhase3.setAttribute("aria-selected", String(state.phase === 3));

    elHudPhase1.classList.toggle("hidden", state.phase === 2);
    elHudPhase2.classList.toggle("hidden", state.phase !== 2);
    elP1MeterWrap.classList.toggle("hidden", state.phase !== 1);
    elP3LinesWrap.classList.toggle("hidden", state.phase !== 3);

    if (state.phase === 1) {
      elPhaseTag.textContent = "PHASE I";
      elPhaseTitle.textContent = "Filter Introduction";
      elMetricRightLabel.textContent = "STRESS LINE";
      document.title = "Horology — Phase I: Filter Introduction";
    } else if (state.phase === 2) {
      elPhaseTag.textContent = "PHASE II";
      elPhaseTitle.textContent = "Twin Polariscope Nodes";
      document.title = "Horology — Phase II: Twin Polariscope Nodes";
    } else {
      elPhaseTag.textContent = "PHASE III";
      elPhaseTitle.textContent = "Stress Line Discovery";
      elMetricRightLabel.textContent = "DISCOVERED";
      document.title = "Horology — Phase III: Stress Line Discovery";
    }
    resetPhase();
  }

  function resetPhase() {
    audio.unlock();
    state.phaseElapsed = 0;
    state.lockProgress = 0;
    state.completed = false;
    state.freeInspect = false;
    state.peakSignal = 0;
    state.bestDelta = 0;
    state.scanPulse = 0;
    state.scanBoost = 0;
    state.completionFlash = 0;
    state.particles.length = 0;
    state.dragTarget = null;
    state.hoverTarget = null;

    if (state.phase === 1) {
      state.f1 = START_F1;
      state.f2 = START_F2;
      state.linked = false;
      state.explorer.x = -178;
      state.explorer.y = 4;
      state.explorer.vx = 0;
      state.explorer.vy = 0;
      state.explorer.target = null;
      state.explorer.facing = 0;
      elBtnLink.classList.remove("is-active");
      elBtnLink.setAttribute("aria-pressed", "false");
      elLinkLabel.textContent = "LINK";
    } else if (state.phase === 2) {
      const p2 = state.p2;
      p2.activeNode = "A";
      p2.a1 = P2_NODE_A.start1;
      p2.a2 = P2_NODE_A.start2;
      p2.b1 = P2_NODE_B.start1;
      p2.b2 = P2_NODE_B.start2;
      p2.linkA = false;
      p2.linkB = false;
      p2.alignedA = false;
      p2.alignedB = false;
      p2.bridgeActive = false;
      p2.bridgeCharge = 0;
      p2.irisOpen = 0;
      p2.sealFlash = 0;
      p2.lastAudioA1 = p2.a1;
      p2.lastAudioA2 = p2.a2;
      p2.lastAudioB1 = p2.b1;
      p2.lastAudioB2 = p2.b2;
      p2.exited = false;
      state.explorer.x = 0;
      state.explorer.y = 148;
      state.explorer.vx = 0;
      state.explorer.vy = 0;
      state.explorer.target = null;
      state.explorer.facing = -Math.PI / 2;
    } else {
      state.f1 = P3_START_F1;
      state.f2 = P3_START_F2;
      state.linked = false;
      state.p3.found = [false, false, false];
      state.p3.progress = [0, 0, 0];
      state.p3.prismGlow = 0;
      state.explorer.x = P3_HUB.x;
      state.explorer.y = P3_HUB.y;
      state.explorer.vx = 0;
      state.explorer.vy = 0;
      state.explorer.target = null;
      state.explorer.facing = -Math.PI / 2;
      elBtnLink.classList.remove("is-active");
      elBtnLink.setAttribute("aria-pressed", "false");
      elLinkLabel.textContent = "LINK";
    }

    elCompleteModal.classList.add("hidden");
    syncHUD();
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  }

  function completePhase(optics) {
    state.completed = true;
    state.completionFlash = 1;
    audio.playPhaseComplete();

    if (state.phase === 1) {
      // Burst golden sparks along the entire illuminated stress line
      for (let i = 0; i < stressSamples.length; i += 2) {
        const p = stressSamples[i];
        spawnSpark(p.x, p.y, i % 4 === 0 ? "#ffffff" : "#ffd875", 3, 62);
      }
      elCompleteEyebrow.textContent = "PHASE I COMPLETE";
      elCompleteTitle.textContent = "Stress Line Illuminated";
      elCompleteDesc.textContent =
        "Under crossed polarizers, internal strain in the sapphire bridge splits light into glowing photoelastic fringes — exposing the hidden fracture axis for the mechanical explorer.";
      elStat1Label.textContent = "CROSS ANGLE";
      elStat2Label.textContent = "PEAK SIGNAL";
      elStatDelta.textContent = `${Math.round(optics.delta)}°`;
      elStatSignal.textContent = `${Math.round(Math.max(state.peakSignal, optics.stressSignal) * 100)}%`;
      elStatTime.textContent = formatTime(state.phaseElapsed);
      elBtnReplay.textContent = "Next: Phase II";
    } else if (state.phase === 2) {
      spawnSpark(P2_EXIT.x, P2_EXIT.y, "#6ee7b7", 24, 78);
      spawnSpark(P2_EXIT.x, P2_EXIT.y, "#ffe596", 16, 60);
      elCompleteEyebrow.textContent = "PHASE II COMPLETE";
      elCompleteTitle.textContent = "Exit Iris Unlocked";
      elCompleteDesc.textContent =
        "Both polariscope nodes locked into optical resonance, energizing the sapphire bridge and opening the brass iris hatch so the mechanical explorer could pass through.";
      elStat1Label.textContent = "NODE A Δ";
      elStat2Label.textContent = "NODE B Δ";
      elStatDelta.textContent = `${Math.round(optics.deltaA)}°`;
      elStatSignal.textContent = `${Math.round(optics.deltaB)}°`;
      elStatTime.textContent = formatTime(state.phaseElapsed);
      elBtnReplay.textContent = "Next: Phase III";
    } else {
      elCompleteEyebrow.textContent = "PHASE III COMPLETE";
      elCompleteTitle.textContent = "All Stress Lines Discovered";
      elCompleteDesc.textContent =
        "Sweeping the crossed polarizers revealed every hidden fracture filament inside the three sapphire bridges — converging amber, cyan, and rose beams into the central prism.";
      elStat1Label.textContent = "CROSS ANGLE";
      elStat2Label.textContent = "STRESS LINES";
      elStatDelta.textContent = `${Math.round(optics.delta)}°`;
      elStatSignal.textContent = "3 / 3";
      elStatTime.textContent = formatTime(state.phaseElapsed);
      elBtnReplay.textContent = "Replay Phase III";
    }

    setTimeout(() => {
      if (state.completed && !state.freeInspect) {
        elCompleteModal.classList.remove("hidden");
      }
    }, 780);
  }

  // Update DOM HUD readouts
  function syncHUD() {
    if (state.phase === 3) {
      const f1r = Math.round(state.f1);
      const f2r = Math.round(state.f2);
      const delta = deltaAngle(state.f1, state.f2);
      const isCrossed = delta >= 74;
      const foundCount = state.p3.found.filter(Boolean).length;

      elReadoutF1.textContent = `${f1r}°`;
      elReadoutF2.textContent = `${f2r}°`;
      if (document.activeElement !== elSliderF1) elSliderF1.value = String(f1r);
      if (document.activeElement !== elSliderF2) elSliderF2.value = String(f2r);

      const effectiveLinked = state.linked || state.shiftHeld;
      elBtnLink.classList.toggle("is-active", effectiveLinked);
      elBtnLink.setAttribute("aria-pressed", String(state.linked));
      elLinkLabel.textContent = effectiveLinked ? "LINKED" : "LINK";

      elReadoutDelta.textContent = `${Math.round(delta)}°`;
      elReadoutDelta.classList.toggle("is-good", isCrossed);
      elReadoutSignal.textContent = `${foundCount} / 3`;
      elReadoutSignal.classList.toggle("is-good", foundCount > 0 && foundCount < 3);
      elReadoutSignal.classList.toggle("is-peak", foundCount === 3);

      let anyPeak = false;
      let glowingLabel = null;
      P3_BRIDGES.forEach((b, i) => {
        const opt = computePhase3BridgeOptics(b);
        const pct = Math.round(opt.signal * 100);
        const found = state.p3.found[i];
        const pill = elP3Pills[i];
        pill.classList.toggle(`is-found-${i}`, found);
        pill.classList.toggle("is-glowing", !found && opt.signal >= 0.45);
        elP3Pcts[i].textContent = found ? `${b.id} ✓` : `${b.id} · ${pct}%`;
        if (!found && opt.signal >= P3_LOCK_ON) {
          anyPeak = true;
          glowingLabel = b.label;
        }
      });

      elObjectiveBanner.classList.toggle("is-crossed", isCrossed && !anyPeak && !state.completed);
      elObjectiveBanner.classList.toggle("is-locked", anyPeak || state.completed);

      if (state.completed) {
        elObjectiveText.textContent =
          "Phase III complete — all 3 hidden stress lines discovered and glowing in the central prism!";
      } else if (anyPeak) {
        elObjectiveText.textContent =
          `${glowingLabel} stress line blazing! Hold steady (or tap Space / click) to lock it in.`;
      } else if (isCrossed) {
        elObjectiveText.textContent =
          `Filters crossed! Toggle LINK (or hold Shift) and sweep to reveal hidden stress lines (${foundCount}/3 found).`;
      } else {
        elObjectiveText.textContent =
          "Cross both filters (90°), then sweep to reveal and lock all 3 hidden stress lines.";
      }
      return;
    }

    if (state.phase === 2) {
      const p2 = state.p2;
      const optA = computeNodeOptics(p2.a1, p2.a2, P2_NODE_A.axisDeg);
      const optB = computeNodeOptics(p2.b1, p2.b2, P2_NODE_B.axisDeg);
      const pctA = Math.round(optA.signal * 100);
      const pctB = Math.round(optB.signal * 100);

      elReadoutA1.textContent = `${Math.round(p2.a1)}°`;
      elReadoutA2.textContent = `${Math.round(p2.a2)}°`;
      elReadoutB1.textContent = `${Math.round(p2.b1)}°`;
      elReadoutB2.textContent = `${Math.round(p2.b2)}°`;
      if (document.activeElement !== elSliderA1) elSliderA1.value = String(Math.round(p2.a1));
      if (document.activeElement !== elSliderA2) elSliderA2.value = String(Math.round(p2.a2));
      if (document.activeElement !== elSliderB1) elSliderB1.value = String(Math.round(p2.b1));
      if (document.activeElement !== elSliderB2) elSliderB2.value = String(Math.round(p2.b2));

      elDeltaA.textContent = `Δ ${Math.round(optA.delta)}°`;
      elDeltaB.textContent = `Δ ${Math.round(optB.delta)}°`;
      elDeltaA.classList.toggle("is-good", optA.isCrossed);
      elDeltaB.classList.toggle("is-good", optB.isCrossed);

      elStatusA.textContent = p2.alignedA ? "ALIGNED" : `${pctA}%`;
      elStatusB.textContent = p2.alignedB ? "ALIGNED" : `${pctB}%`;
      elMeterA.style.width = `${pctA}%`;
      elMeterB.style.width = `${pctB}%`;

      elCardA.classList.toggle("is-selected", p2.activeNode === "A");
      elCardB.classList.toggle("is-selected", p2.activeNode === "B");
      elCardA.classList.toggle("is-aligned", p2.alignedA);
      elCardB.classList.toggle("is-aligned", p2.alignedB);

      const effLinkA = p2.linkA || state.shiftHeld;
      const effLinkB = p2.linkB || state.shiftHeld;
      elBtnLinkA.classList.toggle("is-active", effLinkA);
      elBtnLinkB.classList.toggle("is-active", effLinkB);
      elBtnLinkA.setAttribute("aria-pressed", String(p2.linkA));
      elBtnLinkB.setAttribute("aria-pressed", String(p2.linkB));

      elChipA.classList.toggle("is-on", p2.alignedA);
      elChipB.classList.toggle("is-on", p2.alignedB);
      elChipBridge.classList.toggle("is-gold", p2.bridgeActive);
      elChipExit.classList.toggle("is-on", p2.irisOpen > 0.7);

      elObjectiveBanner.classList.toggle("is-crossed", (p2.alignedA || p2.alignedB) && !p2.bridgeActive);
      elObjectiveBanner.classList.toggle("is-locked", p2.bridgeActive || state.completed);

      if (state.completed) {
        elObjectiveText.textContent =
          "Phase II complete — explorer escaped through the unlocked iris! Replay or inspect freely.";
      } else if (p2.irisOpen > 0.7) {
        elObjectiveText.textContent =
          "Bridge active & Exit Iris unlocked! Walk or click the glowing north portal to escape.";
      } else if (p2.bridgeActive) {
        elObjectiveText.textContent =
          "Both nodes aligned! Energizing sapphire bridge and opening the exit iris…";
      } else if (p2.alignedA && !p2.alignedB) {
        elObjectiveText.textContent =
          "Node A aligned! Now cross & tune Node B's separate filters to power the bridge.";
      } else if (!p2.alignedA && p2.alignedB) {
        elObjectiveText.textContent =
          "Node B aligned! Now cross & tune Node A's separate filters to power the bridge.";
      } else {
        elObjectiveText.textContent =
          "Align both polariscope nodes (A & B) to activate the sapphire bridge and unlock the exit.";
      }
      return;
    }

    const optics = computeOptics();
    const f1r = Math.round(state.f1);
    const f2r = Math.round(state.f2);
    const deltar = Math.round(optics.delta);
    const sigPct = Math.round(optics.stressSignal * 100);

    elReadoutF1.textContent = `${f1r}°`;
    elReadoutF2.textContent = `${f2r}°`;
    if (document.activeElement !== elSliderF1) elSliderF1.value = String(f1r);
    if (document.activeElement !== elSliderF2) elSliderF2.value = String(f2r);

    const effectiveLinked = state.linked || state.shiftHeld;
    elBtnLink.classList.toggle("is-active", effectiveLinked);
    elBtnLink.setAttribute("aria-pressed", String(state.linked));
    elLinkLabel.textContent = effectiveLinked ? "LINKED" : "LINK";

    elReadoutDelta.textContent = `${deltar}°`;
    elReadoutSignal.textContent = `${sigPct}%`;
    elMeterSignal.style.width = `${sigPct}%`;

    elReadoutDelta.classList.toggle("is-good", optics.isCrossed);
    elReadoutSignal.classList.toggle("is-good", optics.isCrossed && optics.stressSignal < LOCK_THRESHOLD);
    elReadoutSignal.classList.toggle("is-peak", optics.stressSignal >= LOCK_THRESHOLD);

    elObjectiveBanner.classList.toggle("is-crossed", optics.isCrossed && optics.stressSignal < LOCK_THRESHOLD);
    elObjectiveBanner.classList.toggle("is-locked", optics.stressSignal >= LOCK_THRESHOLD || state.completed);

    if (state.completed) {
      elObjectiveText.textContent =
        "Phase I complete — stress line illuminated! Keep rotating the filters or advance to Phase II.";
    } else if (optics.stressSignal >= LOCK_THRESHOLD) {
      elObjectiveText.textContent =
        state.explorer.nearStress
          ? "Perfect alignment! Explorer inspecting stress line — locking now (or tap Space)…"
          : "Stress line illuminated! Hold alignment to lock — or press Space to Pulse Scan.";
    } else if (optics.isCrossed) {
      elObjectiveText.textContent =
        "Filters crossed! Rainbow stress fringes revealed — now link or rotate the pair to peak the stress line.";
    } else if (optics.delta >= 42) {
      elObjectiveText.textContent =
        "Darkening nicely… keep rotating until the two filters sit 90° apart (crossed).";
    } else {
      elObjectiveText.textContent =
        "Rotate both brass filters until they cross (90° apart) to reveal the bridge's stress field.";
    }
  }

  // Update simulation
  function update(dt) {
    state.time += dt;
    if (!state.completed) {
      state.phaseElapsed += dt;
    }

    // Subtle watch tick-tock every 0.5 seconds
    const tickStep = Math.floor(state.time * 2);
    if (tickStep !== state.lastTickStep) {
      state.lastTickStep = tickStep;
      audio.playWatchTick(tickStep % 2 === 1);
    }

    // Keyboard rotation for filters (Phase I & III: F1/F2, Phase II: active node A/B)
    const rotSpeed = 64 * dt; // deg/s
    if (state.phase === 1 || state.phase === 3) {
      if (state.keys.has("KeyQ")) rotateFilterBy(1, -rotSpeed);
      if (state.keys.has("KeyE")) rotateFilterBy(1, rotSpeed);
      if (state.keys.has("KeyZ")) rotateFilterBy(2, -rotSpeed);
      if (state.keys.has("KeyC")) rotateFilterBy(2, rotSpeed);
    } else {
      const outer = state.p2.activeNode === "A" ? "a1" : "b1";
      const inner = state.p2.activeNode === "A" ? "a2" : "b2";
      if (state.keys.has("KeyQ")) rotateNodeFilterBy(outer, -rotSpeed);
      if (state.keys.has("KeyE")) rotateNodeFilterBy(outer, rotSpeed);
      if (state.keys.has("KeyZ")) rotateNodeFilterBy(inner, -rotSpeed);
      if (state.keys.has("KeyC")) rotateNodeFilterBy(inner, rotSpeed);
    }

    // Update mechanical explorer movement
    const ex = state.explorer;
    let mx = 0;
    let my = 0;
    if (state.keys.has("KeyW") || state.keys.has("ArrowUp")) my -= 1;
    if (state.keys.has("KeyS") || state.keys.has("ArrowDown")) my += 1;
    if (state.keys.has("KeyA") || state.keys.has("ArrowLeft")) mx -= 1;
    if (state.keys.has("KeyD") || state.keys.has("ArrowRight")) mx += 1;

    const maxSpeed = 128;
    if (mx !== 0 || my !== 0) {
      ex.target = null;
      const len = Math.hypot(mx, my);
      mx /= len;
      my /= len;
      ex.vx = lerp(ex.vx, mx * maxSpeed, Math.min(1, dt * 10));
      ex.vy = lerp(ex.vy, my * maxSpeed, Math.min(1, dt * 10));
    } else if (ex.target) {
      const dx = ex.target.x - ex.x;
      const dy = ex.target.y - ex.y;
      const d = Math.hypot(dx, dy);
      if (d < 5) {
        ex.target = null;
        ex.vx *= 0.6;
        ex.vy *= 0.6;
      } else {
        const sp = Math.min(maxSpeed, 40 + d * 2.2);
        ex.vx = lerp(ex.vx, (dx / d) * sp, Math.min(1, dt * 9));
        ex.vy = lerp(ex.vy, (dy / d) * sp, Math.min(1, dt * 9));
      }
    } else {
      ex.vx *= Math.pow(0.001, dt);
      ex.vy *= Math.pow(0.001, dt);
    }

    ex.x += ex.vx * dt;
    ex.y += ex.vy * dt;

    // Keep explorer safely inside the watch mainplate (and Phase II bridge bounds)
    const rMax = R_PLATE - 44;
    if (state.phase === 2) {
      const p2 = state.p2;
      if (!p2.bridgeActive) {
        // Explorer stays on the southern deck while bridge is dormant
        if (ex.y < 84) {
          ex.y = 84;
          if (ex.vy < 0) ex.vy = 0;
          p2.sealFlash = 0.85;
        }
      } else {
        // Once active, guide explorer cleanly through the vertical bridge corridor
        if (ex.y < 86 && ex.y > -128 && Math.abs(ex.x) > 25) {
          ex.x = ex.x > 0 ? 25 : -25;
          ex.vx *= 0.2;
        }
      }
    }
    const rEx = Math.hypot(ex.x, ex.y);
    if (rEx > rMax) {
      ex.x = (ex.x / rEx) * rMax;
      ex.y = (ex.y / rEx) * rMax;
    }

    const speed = Math.hypot(ex.vx, ex.vy);
    if (speed > 8) {
      const targetAngle = Math.atan2(ex.vy, ex.vx);
      let diff = targetAngle - ex.facing;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      ex.facing += diff * Math.min(1, dt * 11);
      ex.gait += speed * dt * 0.16;
      ex.keySpin += speed * dt * 0.08;
      ex.stepAccum += speed * dt;
      if (ex.stepAccum > 24) {
        ex.stepAccum = 0;
        audio.playExplorerStep();
      }
    } else {
      // Gently turn toward cursor or stress center when idle
      const aimX = state.pointerWorld.x;
      const aimY = state.pointerWorld.y;
      const desired = Math.atan2(aimY - ex.y, aimX - ex.x);
      let diff = desired - ex.facing;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      ex.facing += diff * Math.min(1, dt * 3.5);
      ex.keySpin += dt * 0.9;
    }

    if (state.phase === 3) {
      const p3 = state.p3;
      let maxSig = 0;
      let foundCount = 0;
      let nearAny = false;
      P3_BRIDGES.forEach((b, i) => {
        const opt = computePhase3BridgeOptics(b);
        if (opt.signal > maxSig) maxSig = opt.signal;
        const end = p3BridgeEndpoint(b, b.length);
        const dSeg = distToSegment(ex.x, ex.y, P3_HUB.x, P3_HUB.y, end.x, end.y);
        if (dSeg < 30) nearAny = true;

        if (!p3.found[i]) {
          if (opt.signal >= P3_LOCK_ON) {
            const mult = dSeg < 42 ? 1.5 : 1.0;
            p3.progress[i] = clamp(p3.progress[i] + (dt * mult) / P3_LOCK_DURATION, 0, 1);
            if (Math.random() < 0.42) {
              const pt = p3BridgeEndpoint(b, 38 + Math.random() * (b.length - 56));
              spawnSpark(pt.x, pt.y, b.color, 1, 24);
            }
            if (p3.progress[i] >= 1) {
              lockPhase3Bridge(i);
            }
          } else {
            p3.progress[i] = Math.max(0, p3.progress[i] - dt * 0.9);
          }
        }
        if (p3.found[i]) foundCount++;
      });

      p3.prismGlow = lerp(p3.prismGlow, foundCount / 3, Math.min(1, dt * 4.5));
      ex.onBridge = nearAny;
      ex.nearStress = nearAny && maxSig >= 0.45;
      ex.loupeRaise = lerp(ex.loupeRaise, Math.max(maxSig, foundCount / 3), Math.min(1, dt * 6));
      audio.updateResonance(Math.max(maxSig, foundCount === 3 ? 0.85 : 0));
    } else if (state.phase === 2) {
      const p2 = state.p2;
      const optA = computeNodeOptics(p2.a1, p2.a2, P2_NODE_A.axisDeg);
      const optB = computeNodeOptics(p2.b1, p2.b2, P2_NODE_B.axisDeg);

      const wasA = p2.alignedA;
      const wasB = p2.alignedB;
      if (!p2.alignedA && optA.signal >= P2_LOCK_ON) {
        p2.alignedA = true;
        audio.playNodeLock(p2.alignedB);
        spawnSpark(P2_NODE_A.x, P2_NODE_A.y, "#6ee7b7", 18, 56);
      } else if (p2.alignedA && optA.signal < P2_LOCK_OFF) {
        p2.alignedA = false;
      }

      if (!p2.alignedB && optB.signal >= P2_LOCK_ON) {
        p2.alignedB = true;
        audio.playNodeLock(p2.alignedA);
        spawnSpark(P2_NODE_B.x, P2_NODE_B.y, "#6ee7b7", 18, 56);
      } else if (p2.alignedB && optB.signal < P2_LOCK_OFF) {
        p2.alignedB = false;
      }

      const bothNow = p2.alignedA && p2.alignedB;
      if (bothNow && !p2.bridgeActive) {
        p2.bridgeActive = true;
        audio.playBridgeActivate();
        spawnSpark(0, -12, "#ffe08a", 20, 68);
        spawnSpark(-40, -12, "#6ee7b7", 10, 44);
        spawnSpark(40, -12, "#6ee7b7", 10, 44);
      } else if (!bothNow && p2.bridgeActive && !state.completed) {
        p2.bridgeActive = false;
      }

      // Smoothly charge bridge and spiral open exit iris
      if (p2.bridgeActive) {
        p2.bridgeCharge = clamp(p2.bridgeCharge + dt * 1.35, 0, 1);
      } else if (!state.completed) {
        p2.bridgeCharge = Math.max(0, p2.bridgeCharge - dt * 1.1);
      }
      if (p2.bridgeCharge > 0.65) {
        p2.irisOpen = clamp(p2.irisOpen + dt * 1.25, 0, 1);
      } else if (!state.completed) {
        p2.irisOpen = Math.max(0, p2.irisOpen - dt * 1.15);
      }
      p2.sealFlash = Math.max(0, p2.sealFlash - dt * 2.2);

      ex.onBridge = p2.bridgeActive && Math.abs(ex.x) < 36 && ex.y > P2_BRIDGE_TOP && ex.y < P2_BRIDGE_BOT;
      ex.nearStress = ex.onBridge;
      const avgSig = (optA.signal + optB.signal) * 0.5;
      audio.updateResonance(Math.max(avgSig, p2.bridgeCharge * 0.85));
      ex.loupeRaise = lerp(ex.loupeRaise, p2.bridgeActive ? 0.85 : avgSig * 0.5, Math.min(1, dt * 6));

      if (wasA !== p2.alignedA || wasB !== p2.alignedB) {
        syncHUD();
      }

      // Complete Phase II when explorer walks into the unlocked Exit Iris!
      if (
        !state.completed &&
        p2.irisOpen > 0.7 &&
        Math.hypot(ex.x - P2_EXIT.x, ex.y - P2_EXIT.y) <= P2_EXIT.r - 4
      ) {
        p2.exited = true;
        completePhase({ deltaA: optA.delta, deltaB: optB.delta });
      }
    } else {
      ex.onBridge = Math.abs(ex.x) < BRIDGE_HALF_W && Math.abs(ex.y) < 48;
      const dStress = distToStressCurve(ex.x, ex.y);
      ex.nearStress = dStress < 42;

      const optics = computeOptics();
      audio.updateResonance(optics.stressSignal);

      const interest = ex.nearStress ? optics.stressSignal : optics.stressSignal * 0.25;
      ex.loupeRaise = lerp(ex.loupeRaise, interest, Math.min(1, dt * 6));

      // Lock progress when stress line is brightly highlighted
      if (!state.completed) {
        if (optics.stressSignal > state.peakSignal) {
          state.peakSignal = optics.stressSignal;
          state.bestDelta = optics.delta;
        }
        if (optics.stressSignal >= LOCK_THRESHOLD) {
          // Explorer inspecting the bridge accelerates lock subtly!
          const mult = ex.nearStress ? 1.55 : 1.0;
          state.lockProgress = clamp(
            state.lockProgress + (dt * mult) / LOCK_DURATION,
            0,
            1
          );
          if (Math.random() < 0.35) {
            const sample = stressSamples[Math.floor(Math.random() * stressSamples.length)];
            spawnSpark(sample.x, sample.y, "#ffe596", 1, 20);
          }
          if (state.lockProgress >= 1) {
            completePhase(optics);
          }
        } else {
          state.lockProgress = Math.max(0, state.lockProgress - dt * 0.65);
        }
      }
    }

    state.scanPulse = Math.max(0, state.scanPulse - dt * 1.45);
    state.scanBoost = Math.max(0, state.scanBoost - dt * 1.6);
    state.completionFlash = Math.max(0, state.completionFlash - dt * 1.1);

    // Animate dust motes
    for (const d of state.dust) {
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      const dist = Math.hypot(d.x, d.y);
      if (dist > R_PLATE - 20) {
        const a = Math.atan2(d.y, d.x) + Math.PI + (Math.random() - 0.5) * 0.4;
        d.x = Math.cos(a) * (R_PLATE - 26);
        d.y = Math.sin(a) * (R_PLATE - 26);
      }
    }

    // Animate sparks
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        state.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
    }

    syncHUD();
  }

  // Draw one circular polarizing glass filter + brass bezel + engraved grating lines
  function drawFilterLens(c, cx, cy, angleDeg, tint, isHovered, isDragging, labelText, showLabel = true) {
    c.save();
    c.translate(cx, cy);

    const aRad = angleDeg * DEG;

    // Soft glass edge & faint tint over non-overlapped crescent
    c.save();
    c.beginPath();
    c.arc(0, 0, FILTER_RADIUS, 0, Math.PI * 2);
    c.clip();

    // Very subtle optical glass tint
    c.fillStyle = tint === "amber" ? "rgba(255, 198, 102, 0.055)" : "rgba(96, 224, 255, 0.055)";
    c.fillRect(-FILTER_RADIUS, -FILTER_RADIUS, FILTER_RADIUS * 2, FILTER_RADIUS * 2);

    // Fine parallel polarization grating lines rotated with the filter!
    c.save();
    c.rotate(aRad);
    c.strokeStyle =
      tint === "amber" ? "rgba(255, 222, 148, 0.14)" : "rgba(130, 232, 255, 0.14)";
    c.lineWidth = 1;
    for (let y = -FILTER_RADIUS; y <= FILTER_RADIUS; y += 11) {
      c.beginPath();
      c.moveTo(-FILTER_RADIUS, y);
      c.lineTo(FILTER_RADIUS, y);
      c.stroke();
    }

    // Center axis alignment dashed hairline
    c.strokeStyle =
      tint === "amber" ? "rgba(255, 212, 120, 0.34)" : "rgba(116, 228, 255, 0.34)";
    c.setLineDash([6, 6]);
    c.lineWidth = 1.25;
    c.beginPath();
    c.moveTo(-FILTER_RADIUS, 0);
    c.lineTo(FILTER_RADIUS, 0);
    c.stroke();
    c.setLineDash([]);
    c.restore();

    // Specular curved glass reflection
    const sheen = c.createLinearGradient(
      -FILTER_RADIUS * 0.7,
      -FILTER_RADIUS * 0.85,
      FILTER_RADIUS * 0.4,
      FILTER_RADIUS * 0.5
    );
    sheen.addColorStop(0, "rgba(255,255,255,0.12)");
    sheen.addColorStop(0.28, "rgba(255,255,255,0.02)");
    sheen.addColorStop(0.65, "rgba(255,255,255,0)");
    sheen.addColorStop(1, "rgba(255,255,255,0.06)");
    c.fillStyle = sheen;
    c.fillRect(-FILTER_RADIUS, -FILTER_RADIUS, FILTER_RADIUS * 2, FILTER_RADIUS * 2);
    c.restore();

    // Brass / blued bezel ring
    const ringGlow = isDragging ? 0.95 : isHovered ? 0.65 : 0;
    if (ringGlow > 0) {
      c.save();
      c.beginPath();
      c.arc(0, 0, FILTER_RADIUS + 1, 0, Math.PI * 2);
      c.strokeStyle =
        tint === "amber"
          ? `rgba(255, 206, 108, ${ringGlow * 0.45})`
          : `rgba(104, 228, 255, ${ringGlow * 0.45})`;
      c.lineWidth = 16;
      c.stroke();
      c.restore();
    }

    c.beginPath();
    c.arc(0, 0, FILTER_RADIUS, 0, Math.PI * 2);
    c.strokeStyle = "rgba(0,0,0,0.45)";
    c.lineWidth = 12;
    c.stroke();

    c.beginPath();
    c.arc(0, 0, FILTER_RADIUS, 0, Math.PI * 2);
    c.strokeStyle = tint === "amber" ? "#c99842" : "#4b95ab";
    c.lineWidth = 8.5;
    c.stroke();

    c.beginPath();
    c.arc(0, 0, FILTER_RADIUS, 0, Math.PI * 2);
    c.strokeStyle = tint === "amber" ? "#fae09b" : "#9beeff";
    c.lineWidth = 1.6;
    c.stroke();

    // Engraved degree ticks rotating with the filter
    c.save();
    c.rotate(aRad);
    for (let i = 0; i < 36; i++) {
      const ta = (i / 36) * Math.PI * 2;
      const major = i % 9 === 0;
      const mid = i % 3 === 0;
      const r0 = FILTER_RADIUS - (major ? 5 : mid ? 3.5 : 2.2);
      const r1 = FILTER_RADIUS + (major ? 4.5 : 3);
      c.beginPath();
      c.moveTo(Math.cos(ta) * r0, Math.sin(ta) * r0);
      c.lineTo(Math.cos(ta) * r1, Math.sin(ta) * r1);
      c.strokeStyle = major
        ? "#fff2cb"
        : tint === "amber"
        ? "rgba(255,220,145,0.52)"
        : "rgba(155,238,255,0.52)";
      c.lineWidth = major ? 2 : 1;
      c.stroke();
    }

    // Two opposing knurled brass thumb-tabs along the polarization axis!
    for (const side of [-1, 1]) {
      const tx = side * (FILTER_RADIUS + 8);
      c.save();
      c.translate(tx, 0);

      // Tab shadow
      c.fillStyle = "rgba(0,0,0,0.48)";
      c.beginPath();
      c.roundRect(-8, -12, 18, 28, 6);
      c.fill();

      // Knurled tab body
      const tabGrad = c.createLinearGradient(-8, -14, 10, 14);
      if (tint === "amber") {
        tabGrad.addColorStop(0, "#ffe8a6");
        tabGrad.addColorStop(0.5, "#c99233");
        tabGrad.addColorStop(1, "#6b4712");
      } else {
        tabGrad.addColorStop(0, "#c8f6ff");
        tabGrad.addColorStop(0.5, "#3ea0bd");
        tabGrad.addColorStop(1, "#184f63");
      }
      c.fillStyle = tabGrad;
      c.beginPath();
      c.roundRect(-8, -14, 16, 28, 6);
      c.fill();
      c.strokeStyle = isHovered || isDragging ? "#fff5d2" : "#241808";
      c.lineWidth = isHovered || isDragging ? 1.8 : 1.2;
      c.stroke();

      // Grip lines
      c.strokeStyle = "rgba(20, 14, 6, 0.45)";
      c.lineWidth = 1.2;
      for (let gy = -8; gy <= 8; gy += 4) {
        c.beginPath();
        c.moveTo(-4, gy);
        c.lineTo(4, gy);
        c.stroke();
      }
      c.restore();
    }
    c.restore();

    // Small engraved bezel label tucked cleanly inside the exclusive outer crescent
    if (showLabel) {
      c.save();
      c.font = "700 10px 'Segoe UI', system-ui, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      const lx = tint === "amber" ? -128 : 128;
      const ly = -104;
      c.fillStyle = tint === "amber" ? "rgba(255,222,148,0.88)" : "rgba(148,236,255,0.88)";
      c.fillText(labelText, lx, ly);
      c.restore();
    }

    c.restore();
  }

  // Draw the sculpted transparent sapphire crystal bridge and photoelastic stress field
  function drawTransparentBridge(c, optics) {
    // Contact shadow beneath bridge on mainplate
    c.save();
    c.translate(0, 7);
    traceBridgePath(c);
    c.fillStyle = "rgba(0, 0, 0, 0.46)";
    c.filter = "blur(8px)";
    c.fill();
    c.restore();

    // Bridge anchor pillars (brass pedestals under the ends)
    for (const sx of [-PILLAR_X, PILLAR_X]) {
      c.save();
      c.translate(sx, 0);
      const pg = c.createRadialGradient(-4, -4, 3, 0, 0, 22);
      pg.addColorStop(0, "#ffe8ab");
      pg.addColorStop(0.65, "#9c6d27");
      pg.addColorStop(1, "#3d280b");
      c.fillStyle = pg;
      c.beginPath();
      c.arc(0, 0, 20, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    // Main transparent sapphire glass slab
    c.save();
    traceBridgePath(c);
    const glassGrad = c.createLinearGradient(0, -52, 0, 52);
    const darkAmt = optics.crossFactor;
    glassGrad.addColorStop(0, `rgba(182, 226, 255, ${lerp(0.24, 0.14, darkAmt)})`);
    glassGrad.addColorStop(0.45, `rgba(128, 192, 240, ${lerp(0.11, 0.08, darkAmt)})`);
    glassGrad.addColorStop(1, `rgba(92, 148, 208, ${lerp(0.22, 0.18, darkAmt)})`);
    c.fillStyle = glassGrad;
    c.fill();

    // Clip interior of crystal bridge for authentic photoelastic fringes!
    c.clip();

    // Subtle internal horizontal optical sheen lines
    c.fillStyle = "rgba(255, 255, 255, 0.08)";
    c.beginPath();
    c.moveTo(-140, -52);
    c.lineTo(-42, -52);
    c.lineTo(-95, 52);
    c.lineTo(-165, 52);
    c.closePath();
    c.fill();

    c.beginPath();
    c.moveTo(45, -52);
    c.lineTo(80, -52);
    c.lineTo(25, 52);
    c.lineTo(-8, 52);
    c.closePath();
    c.fill();

    // Michel-Lévy photoelastic rainbow stress fringes (bloom as filters cross!)
    if (optics.fringeIntensity > 0.02) {
      c.save();
      c.globalCompositeOperation = "screen";
      c.globalAlpha = clamp(optics.fringeIntensity * 0.94, 0, 0.95);
      c.drawImage(fringeCache, -148, -58, 296, 116);
      c.restore();
    }

    // Subtle faint crystalline flaw hint even before full alignment so players know where to look
    c.save();
    c.beginPath();
    c.moveTo(STRESS_CURVE[0].x, STRESS_CURVE[0].y);
    c.bezierCurveTo(
      STRESS_CURVE[1].x,
      STRESS_CURVE[1].y,
      STRESS_CURVE[2].x,
      STRESS_CURVE[2].y,
      STRESS_CURVE[3].x,
      STRESS_CURVE[3].y
    );
    c.strokeStyle = `rgba(210, 236, 255, ${0.14 + optics.crossFactor * 0.14})`;
    c.lineWidth = 1.4;
    c.setLineDash([4, 6]);
    c.stroke();
    c.setLineDash([]);
    c.restore();

    // Primary hidden stress line — glows brightly when crossed & tuned!
    const sig = clamp(optics.stressSignal + state.scanBoost * 0.18, 0, 1);
    if (sig > 0.06) {
      const pulse = 0.88 + 0.12 * Math.sin(state.time * 6.5);
      c.save();
      c.globalCompositeOperation = "screen";
      c.globalAlpha = clamp(sig * pulse, 0, 1);
      c.drawImage(stressHaloCache, -148, -58, 296, 116);
      c.restore();

      // Razor-sharp incandescent fracture/stress filament
      c.save();
      c.beginPath();
      c.moveTo(STRESS_CURVE[0].x, STRESS_CURVE[0].y);
      c.bezierCurveTo(
        STRESS_CURVE[1].x,
        STRESS_CURVE[1].y,
        STRESS_CURVE[2].x,
        STRESS_CURVE[2].y,
        STRESS_CURVE[3].x,
        STRESS_CURVE[3].y
      );
      c.lineCap = "round";

      // Outer cyan-gold aura
      c.strokeStyle =
        sig >= LOCK_THRESHOLD
          ? `rgba(255, 212, 112, ${sig * 0.88})`
          : `rgba(99, 226, 255, ${sig * 0.7})`;
      c.lineWidth = 3.5 + sig * 7.5;
      c.shadowColor = sig >= LOCK_THRESHOLD ? "#ffcb57" : "#4de2ff";
      c.shadowBlur = 10 + sig * 18;
      c.stroke();

      // Inner blazing core
      c.strokeStyle =
        sig >= LOCK_THRESHOLD
          ? `rgba(255, 250, 226, ${0.8 + sig * 0.2})`
          : `rgba(220, 248, 255, ${sig * 0.88})`;
      c.lineWidth = 1.4 + sig * 1.9;
      c.stroke();

      // Animated traveling highlight glint along the stress line
      if (sig > 0.35) {
        const gt = (state.time * 0.55) % 1;
        const gp = bezierPoint(STRESS_CURVE, gt);
        const gg = c.createRadialGradient(gp.x, gp.y, 1, gp.x, gp.y, 18);
        gg.addColorStop(0, `rgba(255,255,255,${sig})`);
        gg.addColorStop(0.45, `rgba(255,220,120,${sig * 0.65})`);
        gg.addColorStop(1, "rgba(255,220,120,0)");
        c.fillStyle = gg;
        c.beginPath();
        c.arc(gp.x, gp.y, 18, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }

    // Tiny engraved bridge serial mark
    c.fillStyle = `rgba(218, 238, 255, ${0.28 + optics.crossFactor * 0.2})`;
    c.font = "600 8px Georgia, serif";
    c.textAlign = "center";
    c.fillText("SAPPHIRE BRIDGE · I", 0, -22);
    c.restore();

    // Beveled sapphire rim stroke
    c.save();
    traceBridgePath(c);
    c.strokeStyle =
      optics.stressSignal >= LOCK_THRESHOLD
        ? "rgba(255, 228, 152, 0.88)"
        : "rgba(182, 224, 255, 0.62)";
    c.lineWidth = 2.6;
    c.stroke();

    c.strokeStyle = "rgba(255, 255, 255, 0.38)";
    c.lineWidth = 1;
    c.stroke();
    c.restore();

    // Ruby bearings & blued mounting screws at both ends of the bridge
    drawRubyJewel(c, -PILLAR_X, 0, 8.5);
    drawRubyJewel(c, PILLAR_X, 0, 8.5);
    drawBluedScrew(c, -PILLAR_X - 18, -26, 4.4, 0.6);
    drawBluedScrew(c, -PILLAR_X - 18, 26, 4.4, 1.9);
    drawBluedScrew(c, PILLAR_X + 18, -26, 4.4, 1.2);
    drawBluedScrew(c, PILLAR_X + 18, 26, 4.4, 2.4);

    // Subtle brass lock progress ring centered around the bridge waist when locking
    if (state.lockProgress > 0.01 && !state.completed) {
      c.save();
      c.beginPath();
      c.arc(0, 0, 62, -Math.PI / 2, -Math.PI / 2 + state.lockProgress * Math.PI * 2);
      c.strokeStyle = "#ffe28a";
      c.lineWidth = 4;
      c.lineCap = "round";
      c.shadowColor = "#ffbf47";
      c.shadowBlur = 14;
      c.stroke();
      c.restore();
    }
  }

  // Draw the adorable brass-and-enamel Mechanical Explorer automaton
  function drawMechanicalExplorer(c, optics) {
    const ex = state.explorer;
    c.save();
    c.translate(ex.x, ex.y);

    // Soft shadow beneath explorer (slightly softer/deeper when walking across glass bridge)
    c.save();
    c.translate(2, 6);
    c.fillStyle = ex.onBridge ? "rgba(0, 0, 0, 0.32)" : "rgba(0, 0, 0, 0.48)";
    c.beginPath();
    c.ellipse(0, 0, 15, 11, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();

    c.rotate(ex.facing);

    // Soft lantern light cone cast ahead
    const coneLen = 58 + optics.crossFactor * 36;
    const coneGrad = c.createRadialGradient(10, 0, 2, 26, 0, coneLen);
    const coneTint =
      optics.stressSignal >= LOCK_THRESHOLD
        ? "255, 224, 128"
        : optics.isCrossed
        ? "125, 232, 255"
        : "255, 214, 145";
    coneGrad.addColorStop(0, `rgba(${coneTint}, ${0.32 + optics.crossFactor * 0.22})`);
    coneGrad.addColorStop(1, `rgba(${coneTint}, 0)`);
    c.fillStyle = coneGrad;
    c.beginPath();
    c.moveTo(8, 0);
    c.arc(8, 0, coneLen, -0.44, 0.44);
    c.closePath();
    c.fill();

    // Articulated brass legs (4 clockwork spider-beetle legs animated by gait cycle)
    const swing = Math.sin(ex.gait) * 5.2;
    const legSpecs = [
      { bx: 5, by: -9, fx: 10 + swing, fy: -16 },
      { bx: -5, by: -9, fx: -9 - swing, fy: -16 },
      { bx: 5, by: 9, fx: 10 - swing, fy: 16 },
      { bx: -5, by: 9, fx: -9 + swing, fy: 16 },
    ];
    c.strokeStyle = "#d9ac56";
    c.lineWidth = 2.6;
    c.lineCap = "round";
    for (const l of legSpecs) {
      c.beginPath();
      c.moveTo(l.bx, l.by);
      c.lineTo((l.bx + l.fx) * 0.5, l.fy * 0.92);
      c.lineTo(l.fx, l.fy);
      c.stroke();
      c.beginPath();
      c.arc(l.fx, l.fy, 1.8, 0, Math.PI * 2);
      c.fillStyle = "#ffe5a3";
      c.fill();
    }

    // Back winding key that spins while scurrying
    c.save();
    c.translate(-14, 0);
    c.strokeStyle = "#f2cd7c";
    c.lineWidth = 2.2;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(-7, 0);
    c.stroke();
    const keyScale = Math.max(0.25, Math.abs(Math.cos(ex.keySpin)));
    c.fillStyle = "#e8be66";
    c.beginPath();
    c.ellipse(-8.5, -3.5 * keyScale, 3.2, 2.2 * keyScale, 0, 0, Math.PI * 2);
    c.ellipse(-8.5, 3.5 * keyScale, 3.2, 2.2 * keyScale, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();

    // Carapace body (cream enamel & riveted brass dome)
    const bodyGrad = c.createRadialGradient(-2, -4, 2, 0, 0, 14);
    bodyGrad.addColorStop(0, "#fff2cf");
    bodyGrad.addColorStop(0.55, "#c9923d");
    bodyGrad.addColorStop(1, "#5c3b11");
    c.fillStyle = bodyGrad;
    c.beginPath();
    c.ellipse(0, 0, 13, 11.2, 0, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "#2b1a07";
    c.lineWidth = 1.4;
    c.stroke();

    // Enamel center stripe
    c.fillStyle = "#2d4c6e";
    c.beginPath();
    c.roundRect(-8, -4.5, 13, 9, 4);
    c.fill();

    // Tiny rotating dorsal brass gear
    c.save();
    c.translate(-2, 0);
    c.rotate(ex.keySpin * 0.8);
    c.fillStyle = "#f5d382";
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      c.fillRect(Math.cos(a) * 3.8 - 1, Math.sin(a) * 3.8 - 1, 2, 2);
    }
    c.beginPath();
    c.arc(0, 0, 2.2, 0, Math.PI * 2);
    c.fillStyle = "#d93259";
    c.fill();
    c.restore();

    // Brass surveyor's loupe arm that extends when near the illuminated stress line
    const loupeExt = 14 + ex.loupeRaise * 8;
    c.save();
    c.strokeStyle = "#efd088";
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(8, 7);
    c.lineTo(loupeExt, 9.5);
    c.stroke();
    c.beginPath();
    c.arc(loupeExt + 2, 9.5, 3.6, 0, Math.PI * 2);
    c.fillStyle = `rgba(110, 238, 255, ${0.35 + ex.loupeRaise * 0.55})`;
    c.fill();
    c.strokeStyle = "#fae09b";
    c.lineWidth = 1.3;
    c.stroke();
    c.restore();

    // Glowing monocle eye / brass headlamp at front
    c.fillStyle = "#3a250d";
    c.beginPath();
    c.arc(10.5, 0, 5.2, 0, Math.PI * 2);
    c.fill();
    const eyeGlow =
      optics.stressSignal >= LOCK_THRESHOLD
        ? "#ffe694"
        : optics.isCrossed
        ? "#7be8ff"
        : "#ffd484";
    c.fillStyle = eyeGlow;
    c.shadowColor = eyeGlow;
    c.shadowBlur = 10 + optics.stressSignal * 10;
    c.beginPath();
    c.arc(11.3, 0, 3.2, 0, Math.PI * 2);
    c.fill();
    c.shadowBlur = 0;

    c.restore();

    // Expanding optical Pulse Scan ring around explorer
    if (state.scanPulse > 0.01) {
      const pr = 16 + (1 - state.scanPulse) * 145;
      c.save();
      c.beginPath();
      c.arc(ex.x, ex.y, pr, 0, Math.PI * 2);
      c.strokeStyle =
        optics.stressSignal >= LOCK_THRESHOLD
          ? `rgba(255, 224, 128, ${state.scanPulse * 0.85})`
          : `rgba(99, 226, 255, ${state.scanPulse * 0.72})`;
      c.lineWidth = 3 * state.scanPulse + 1;
      c.stroke();
      c.restore();
    }
  }

  // Draw a curved quartz optical conduit linking a polariscope node to the bridge socket
  function drawOpticalConduit(c, x1, y1, x2, y2, energized, signal) {
    c.save();
    // Outer brass tube shadow
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.strokeStyle = "rgba(0,0,0,0.52)";
    c.lineWidth = 14;
    c.stroke();

    // Brass collar housing
    c.strokeStyle = energized ? "#e5be66" : "#6e5122";
    c.lineWidth = 10;
    c.stroke();

    // Inner smoked quartz glass channel
    c.strokeStyle = energized ? "#0a2a24" : "#121622";
    c.lineWidth = 6.2;
    c.stroke();

    // Luminous optical beam flowing into the bridge socket
    if (signal > 0.14 || energized) {
      const alpha = energized ? 0.96 : clamp(signal * 0.72, 0, 0.75);
      c.save();
      c.strokeStyle = energized
        ? `rgba(110, 240, 192, ${alpha})`
        : `rgba(99, 226, 255, ${alpha * 0.75})`;
      c.lineWidth = energized ? 4.4 : 2.6;
      c.shadowColor = energized ? "#6ee7b7" : "#63e2ff";
      c.shadowBlur = energized ? 16 : 8;
      c.stroke();

      // Travelling energy pulse beads
      const dir = x2 > x1 ? 1 : -1;
      for (let i = 0; i < 2; i++) {
        const pt = ((state.time * (energized ? 1.55 : 0.7) + i * 0.5) % 1);
        const px = lerp(x1, x2, pt);
        const py = lerp(y1, y2, pt);
        c.beginPath();
        c.arc(px + dir * 0.1, py, energized ? 3.2 : 2.0, 0, Math.PI * 2);
        c.fillStyle = energized ? "#fff6cc" : "#d0f8ff";
        c.fill();
      }
      c.restore();
    }
    c.restore();
  }

  // Draw one Phase II polariscope node with separate rotating outer (amber) & inner (cyan) filters
  function drawPolariscopeNode(c, cfg, ang1, ang2, opt, aligned, isSelected, hoverTarget, dragTarget) {
    c.save();
    c.translate(cfg.x, cfg.y);

    // Selection halo for keyboard-focused node
    if (isSelected && !aligned) {
      c.save();
      c.beginPath();
      c.arc(0, 0, P2_OUTER_R + 13, 0, Math.PI * 2);
      c.strokeStyle = `rgba(255, 220, 128, ${0.26 + 0.12 * Math.sin(state.time * 4)})`;
      c.lineWidth = 2;
      c.setLineDash([7, 5]);
      c.stroke();
      c.setLineDash([]);
      c.restore();
    }

    // Drop shadow beneath turret
    c.save();
    c.beginPath();
    c.arc(0, 5, P2_OUTER_R + 5, 0, Math.PI * 2);
    c.fillStyle = "rgba(0,0,0,0.48)";
    c.filter = "blur(8px)";
    c.fill();
    c.restore();

    // Central crystal core housing
    c.save();
    c.beginPath();
    c.arc(0, 0, P2_OUTER_R, 0, Math.PI * 2);
    c.fillStyle = "#16141a";
    c.fill();
    c.restore();

    // Crystal core optics (Malus's law dark-field + photoelastic stress glyph!)
    c.save();
    c.beginPath();
    c.arc(0, 0, P2_CORE_R, 0, Math.PI * 2);
    c.clip();

    // Warm base backlight fading into deep indigo dark-field as filters cross
    const bright = opt.bgTransmission;
    const coreBg = c.createRadialGradient(0, 0, 3, 0, 0, P2_CORE_R);
    if (bright > 0.25) {
      coreBg.addColorStop(0, `rgba(255, 228, 162, ${0.28 + bright * 0.42})`);
      coreBg.addColorStop(1, `rgba(82, 56, 22, ${0.72})`);
    } else {
      coreBg.addColorStop(0, "#121833");
      coreBg.addColorStop(1, "#060812");
    }
    c.fillStyle = coreBg;
    c.fillRect(-P2_CORE_R, -P2_CORE_R, P2_CORE_R * 2, P2_CORE_R * 2);

    // Rainbow photoelastic rosettes blooming as the two node filters cross
    if (opt.fringeIntensity > 0.04) {
      c.save();
      c.globalCompositeOperation = "screen";
      c.globalAlpha = opt.fringeIntensity * 0.85;
      c.rotate(cfg.axisDeg * DEG);
      const rg1 = c.createRadialGradient(0, -14, 1, 0, -14, 18);
      rg1.addColorStop(0, "#fff2a8");
      rg1.addColorStop(0.45, "#ff4d94");
      rg1.addColorStop(0.8, "#45d9ff");
      rg1.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = rg1;
      c.beginPath();
      c.arc(0, -14, 18, 0, Math.PI * 2);
      c.fill();

      const rg2 = c.createRadialGradient(0, 14, 1, 0, 14, 18);
      rg2.addColorStop(0, "#fff2a8");
      rg2.addColorStop(0.45, "#ff4d94");
      rg2.addColorStop(0.8, "#45d9ff");
      rg2.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = rg2;
      c.beginPath();
      c.arc(0, 14, 18, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    // Internal etched principal stress filament (glows bright gold/emerald when tuned!)
    c.save();
    c.rotate(cfg.axisDeg * DEG);
    const sig = opt.signal;
    c.beginPath();
    c.moveTo(-24, 0);
    c.lineTo(24, 0);
    c.strokeStyle = aligned
      ? "#b5ffe0"
      : sig > 0.45
      ? `rgba(255, 224, 132, ${0.4 + sig * 0.6})`
      : `rgba(200, 226, 255, ${0.22 + opt.crossFactor * 0.25})`;
    c.lineWidth = aligned ? 4.2 : 1.6 + sig * 2.4;
    if (sig > 0.4 || aligned) {
      c.shadowColor = aligned ? "#6ee7b7" : "#ffd166";
      c.shadowBlur = aligned ? 14 : 10;
    }
    c.lineCap = "round";
    c.stroke();

    // Subtle target resonance ticks perpendicular to core rim
    if (aligned) {
      c.strokeStyle = "#6ee7b7";
      c.lineWidth = 2;
      c.beginPath();
      c.arc(0, 0, P2_CORE_R - 4, 0, Math.PI * 2);
      c.stroke();
    }
    c.restore();

    // Fine parallel grating lines from outer polarizer (amber)
    c.save();
    c.rotate(ang1 * DEG);
    c.strokeStyle = "rgba(255, 214, 130, 0.16)";
    c.lineWidth = 1;
    for (let y = -P2_CORE_R; y <= P2_CORE_R; y += 8) {
      c.beginPath();
      c.moveTo(-P2_CORE_R, y);
      c.lineTo(P2_CORE_R, y);
      c.stroke();
    }
    c.restore();

    // Fine parallel grating lines from inner analyzer (cyan)
    c.save();
    c.rotate(ang2 * DEG);
    c.strokeStyle = "rgba(116, 232, 255, 0.16)";
    c.lineWidth = 1;
    for (let y = -P2_CORE_R; y <= P2_CORE_R; y += 8) {
      c.beginPath();
      c.moveTo(-P2_CORE_R, y);
      c.lineTo(P2_CORE_R, y);
      c.stroke();
    }
    c.restore();

    c.restore(); // end core clip

    // --- Inner rotating cyan analyzer ring ---
    const innerHover =
      hoverTarget === (cfg.id === "A" ? "a2" : "b2") ||
      dragTarget === (cfg.id === "A" ? "a2" : "b2");
    if (innerHover) {
      c.beginPath();
      c.arc(0, 0, P2_INNER_R, 0, Math.PI * 2);
      c.strokeStyle = "rgba(99, 226, 255, 0.36)";
      c.lineWidth = 14;
      c.stroke();
    }
    c.beginPath();
    c.arc(0, 0, P2_INNER_R, 0, Math.PI * 2);
    c.strokeStyle = "#2b6c82";
    c.lineWidth = 10;
    c.stroke();
    c.beginPath();
    c.arc(0, 0, P2_INNER_R, 0, Math.PI * 2);
    c.strokeStyle = aligned ? "#9cf5d0" : "#96eeff";
    c.lineWidth = 1.6;
    c.stroke();

    c.save();
    c.rotate(ang2 * DEG);
    for (let i = 0; i < 18; i++) {
      const ta = (i / 18) * Math.PI * 2;
      const major = i % 9 === 0;
      c.beginPath();
      c.moveTo(Math.cos(ta) * (P2_INNER_R - 4), Math.sin(ta) * (P2_INNER_R - 4));
      c.lineTo(Math.cos(ta) * (P2_INNER_R + 4), Math.sin(ta) * (P2_INNER_R + 4));
      c.strokeStyle = major ? "#e2fbff" : "rgba(155, 238, 255, 0.48)";
      c.lineWidth = major ? 2 : 1;
      c.stroke();
    }
    // Two opposing cyan diamond grip tabs on inner ring
    for (const side of [-1, 1]) {
      c.save();
      c.translate(side * P2_INNER_R, 0);
      c.rotate(Math.PI / 4);
      c.fillStyle = innerHover ? "#c4f9ff" : "#44b3d4";
      c.fillRect(-5.5, -5.5, 11, 11);
      c.strokeStyle = "#082430";
      c.lineWidth = 1.2;
      c.strokeRect(-5.5, -5.5, 11, 11);
      c.restore();
    }
    c.restore();

    // --- Outer rotating amber polarizer ring ---
    const outerHover =
      hoverTarget === (cfg.id === "A" ? "a1" : "b1") ||
      dragTarget === (cfg.id === "A" ? "a1" : "b1");
    if (outerHover) {
      c.beginPath();
      c.arc(0, 0, P2_OUTER_R, 0, Math.PI * 2);
      c.strokeStyle = "rgba(255, 206, 108, 0.4)";
      c.lineWidth = 15;
      c.stroke();
    }
    c.beginPath();
    c.arc(0, 0, P2_OUTER_R, 0, Math.PI * 2);
    c.strokeStyle = aligned ? "#57c89c" : "#b8842e";
    c.lineWidth = 10.5;
    c.stroke();
    c.beginPath();
    c.arc(0, 0, P2_OUTER_R, 0, Math.PI * 2);
    c.strokeStyle = aligned ? "#d6ffec" : "#fce09c";
    c.lineWidth = 1.7;
    c.stroke();

    c.save();
    c.rotate(ang1 * DEG);
    for (let i = 0; i < 24; i++) {
      const ta = (i / 24) * Math.PI * 2;
      const major = i % 6 === 0;
      c.beginPath();
      c.moveTo(Math.cos(ta) * (P2_OUTER_R - 4.5), Math.sin(ta) * (P2_OUTER_R - 4.5));
      c.lineTo(Math.cos(ta) * (P2_OUTER_R + 4.5), Math.sin(ta) * (P2_OUTER_R + 4.5));
      c.strokeStyle = major ? "#fff4d2" : "rgba(255, 224, 152, 0.5)";
      c.lineWidth = major ? 2 : 1;
      c.stroke();
    }
    // Two opposing brass thumb tabs sticking outward
    for (const side of [-1, 1]) {
      c.save();
      c.translate(side * (P2_OUTER_R + 6), 0);
      c.fillStyle = outerHover ? "#fff0b8" : "#d9a243";
      c.beginPath();
      c.roundRect(-6, -9, 12, 18, 4);
      c.fill();
      c.strokeStyle = "#2b1b07";
      c.lineWidth = 1.2;
      c.stroke();
      c.restore();
    }
    c.restore();

    // Crisp node nameplate badge at bottom rim
    c.save();
    c.translate(0, P2_OUTER_R + 24);
    c.fillStyle = aligned ? "rgba(18, 52, 40, 0.9)" : "rgba(24, 19, 14, 0.88)";
    c.strokeStyle = aligned ? "#6ee7b7" : "rgba(226, 184, 102, 0.52)";
    c.lineWidth = 1.2;
    c.beginPath();
    c.roundRect(-36, -11, 72, 22, 11);
    c.fill();
    c.stroke();
    c.font = "700 10px 'Segoe UI', system-ui, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = aligned ? "#9cf8d2" : "#f7ebd2";
    c.fillText(aligned ? `NODE ${cfg.id} ✓` : `NODE ${cfg.id}`, 0, 0.5);
    c.restore();

    c.restore();
  }

  // Draw south brass starting deck platform
  function drawStartPad(c) {
    c.save();
    c.translate(P2_START_PAD.x, P2_START_PAD.y);
    const g = c.createRadialGradient(-10, -10, 4, 0, 0, P2_START_PAD.r);
    g.addColorStop(0, "#7c5a27");
    g.addColorStop(0.72, "#463116");
    g.addColorStop(1, "#22170a");
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, P2_START_PAD.r, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "#d9ac56";
    c.lineWidth = 2.4;
    c.stroke();
    c.strokeStyle = "rgba(255, 224, 152, 0.28)";
    c.lineWidth = 1;
    c.beginPath();
    c.arc(0, 0, P2_START_PAD.r - 8, 0, Math.PI * 2);
    c.stroke();
    c.font = "700 8.5px Georgia, serif";
    c.textAlign = "center";
    c.fillStyle = "rgba(244, 214, 146, 0.65)";
    c.fillText("ENTRY", 0, 28);
    c.restore();
  }

  // Draw Phase II vertical transparent sapphire bridge connecting Start Pad -> Exit Iris
  function drawVerticalBridge(c, p2) {
    const ch = p2.bridgeCharge;

    // Contact shadow
    c.save();
    c.beginPath();
    c.moveTo(-40, P2_BRIDGE_TOP);
    c.lineTo(40, P2_BRIDGE_TOP);
    c.bezierCurveTo(38, -50, 28, -32, 28, -12);
    c.bezierCurveTo(28, 12, 38, 36, 40, P2_BRIDGE_BOT);
    c.lineTo(-40, P2_BRIDGE_BOT);
    c.bezierCurveTo(-38, 36, -28, 12, -28, -12);
    c.bezierCurveTo(-28, -32, -38, -50, -40, P2_BRIDGE_TOP);
    c.closePath();

    // Subtle dark backing shadow
    c.save();
    c.translate(0, 6);
    c.fillStyle = "rgba(0,0,0,0.48)";
    c.filter = "blur(7px)";
    c.fill();
    c.restore();

    // Translucent crystal fill
    const bg = c.createLinearGradient(0, P2_BRIDGE_BOT, 0, P2_BRIDGE_TOP);
    if (ch > 0.05) {
      bg.addColorStop(0, `rgba(98, 232, 198, ${0.14 + ch * 0.24})`);
      bg.addColorStop(0.5, `rgba(110, 224, 255, ${0.16 + ch * 0.28})`);
      bg.addColorStop(1, `rgba(255, 220, 122, ${0.16 + ch * 0.3})`);
    } else {
      bg.addColorStop(0, "rgba(120, 146, 175, 0.14)");
      bg.addColorStop(1, "rgba(80, 102, 130, 0.12)");
    }
    c.fillStyle = bg;
    c.fill();

    // Clip interior for photoelastic bands & dual stress rails
    c.save();
    c.clip();

    // Cross-bridge structural chevron ribs (dim when dormant, luminous when active!)
    for (let y = P2_BRIDGE_BOT - 18; y >= P2_BRIDGE_TOP + 16; y -= 22) {
      const wave = 0.5 + 0.5 * Math.sin(state.time * 5.2 + y * 0.09);
      c.beginPath();
      c.moveTo(-36, y + 6);
      c.lineTo(0, y - 5);
      c.lineTo(36, y + 6);
      c.strokeStyle =
        ch > 0.1
          ? `rgba(118, 245, 206, ${ch * (0.24 + wave * 0.42)})`
          : "rgba(165, 192, 220, 0.14)";
      c.lineWidth = ch > 0.1 ? 2.2 : 1.2;
      c.stroke();
    }

    // Photoelastic rainbow shimmer blooming along the energized vertical bridge
    if (ch > 0.08) {
      c.save();
      c.globalCompositeOperation = "screen";
      c.globalAlpha = ch * 0.42;
      c.rotate(Math.PI / 2);
      c.drawImage(fringeCache, -110, -40, 220, 80);
      c.restore();
    }

    // Dual energized golden-cyan photoelastic stress rails!
    if (ch > 0.05) {
      c.save();
      c.shadowColor = "#6ee7b7";
      c.shadowBlur = 14 * ch;
      for (const side of [-1, 1]) {
        c.beginPath();
        c.moveTo(side * 22, P2_BRIDGE_BOT);
        c.bezierCurveTo(side * 22, 32, side * 14, 12, side * 14, -12);
        c.bezierCurveTo(side * 14, -36, side * 22, -56, side * 22, P2_BRIDGE_TOP);
        c.strokeStyle = `rgba(255, 234, 162, ${ch * 0.9})`;
        c.lineWidth = 1.8 + ch * 2.2;
        c.stroke();
      }
      // Radiant center energy surge
      c.beginPath();
      c.moveTo(0, P2_BRIDGE_BOT);
      c.lineTo(0, lerp(P2_BRIDGE_BOT, P2_BRIDGE_TOP, ch));
      c.strokeStyle = `rgba(140, 255, 214, ${ch * 0.72})`;
      c.lineWidth = 4;
      c.stroke();
      c.restore();
    }

    // Southern barrier seal bar while bridge is inactive
    if (ch < 0.72) {
      const sealAlpha = (1 - ch / 0.72) * (0.72 + p2.sealFlash * 0.28);
      c.beginPath();
      c.moveTo(-40, 86);
      c.lineTo(40, 86);
      c.strokeStyle =
        p2.sealFlash > 0.05
          ? `rgba(255, 118, 138, ${sealAlpha})`
          : `rgba(255, 186, 98, ${sealAlpha * 0.78})`;
      c.lineWidth = 4.5 + p2.sealFlash * 3;
      c.setLineDash([7, 5]);
      c.stroke();
      c.setLineDash([]);
    }

    c.restore(); // end bridge clip

    // Outer beveled sapphire border
    c.strokeStyle =
      ch > 0.5
        ? `rgba(140, 255, 210, ${0.65 + ch * 0.35})`
        : "rgba(182, 208, 235, 0.42)";
    c.lineWidth = 2.6;
    c.stroke();
    c.restore();

    // West & East ruby input sockets where optical conduits plug in!
    drawRubyJewel(c, -36, -12, p2.alignedA ? 8 : 6.5);
    drawRubyJewel(c, 36, -12, p2.alignedB ? 8 : 6.5);
    if (p2.alignedA) {
      c.save();
      c.beginPath();
      c.arc(-36, -12, 13 + Math.sin(state.time * 6) * 2, 0, Math.PI * 2);
      c.strokeStyle = "rgba(110, 231, 183, 0.58)";
      c.lineWidth = 2;
      c.stroke();
      c.restore();
    }
    if (p2.alignedB) {
      c.save();
      c.beginPath();
      c.arc(36, -12, 13 + Math.sin(state.time * 6) * 2, 0, Math.PI * 2);
      c.strokeStyle = "rgba(110, 231, 183, 0.58)";
      c.lineWidth = 2;
      c.stroke();
      c.restore();
    }
  }

  // Draw the north ornate 8-blade brass Exit Iris Gate
  function drawExitIris(c, p2, isHovered) {
    c.save();
    c.translate(P2_EXIT.x, P2_EXIT.y);

    const open = p2.irisOpen;

    // Outer housing shadow
    c.save();
    c.beginPath();
    c.arc(0, 4, P2_EXIT.r + 5, 0, Math.PI * 2);
    c.fillStyle = "rgba(0,0,0,0.5)";
    c.filter = "blur(8px)";
    c.fill();
    c.restore();

    // Open portal glowing emerald & gold vortex underneath the blades
    c.save();
    c.beginPath();
    c.arc(0, 0, P2_EXIT.r - 6, 0, Math.PI * 2);
    c.clip();

    const pg = c.createRadialGradient(0, 0, 2, 0, 0, P2_EXIT.r);
    if (open > 0.05) {
      pg.addColorStop(0, "#ffffff");
      pg.addColorStop(0.28, "#7fffca");
      pg.addColorStop(0.68, "#109e72");
      pg.addColorStop(1, "#04291f");
    } else {
      pg.addColorStop(0, "#241e1c");
      pg.addColorStop(1, "#0d0b0d");
    }
    c.fillStyle = pg;
    c.fillRect(-P2_EXIT.r, -P2_EXIT.r, P2_EXIT.r * 2, P2_EXIT.r * 2);

    // Interlocking 8-blade brass iris shutter that spirals cleanly from fully sealed to wide open!
    const blades = 8;
    const pivotR = P2_EXIT.r - 2;
    for (let i = 0; i < blades; i++) {
      const a = (i / blades) * Math.PI * 2;
      c.save();
      c.rotate(a);
      c.translate(pivotR, 0);
      // At open=0 blades pivot inward to completely seal the aperture; at open=1 they fold flush to the rim
      c.rotate(lerp(0.0, 1.32, open));
      c.beginPath();
      c.moveTo(4, -22);
      c.lineTo(-pivotR * 1.18, -32);
      c.lineTo(-pivotR * 1.24, 6);
      c.lineTo(-pivotR * 0.55, 24);
      c.lineTo(4, 18);
      c.closePath();
      const bgBlade = c.createLinearGradient(-pivotR, -18, 4, 18);
      if (i % 2 === 0) {
        bgBlade.addColorStop(0, "#5c4324");
        bgBlade.addColorStop(1, "#2f2213");
      } else {
        bgBlade.addColorStop(0, "#4b371e");
        bgBlade.addColorStop(1, "#241a0f");
      }
      c.fillStyle = bgBlade;
      c.fill();
      c.strokeStyle = open > 0.5 ? "rgba(140, 255, 206, 0.42)" : "rgba(232, 194, 114, 0.46)";
      c.lineWidth = 1.15;
      c.stroke();
      c.restore();
    }

    // Subtle brass center lock medallion that fades away as the iris spirals open
    if (open < 0.45) {
      const lockAlpha = 1 - open / 0.45;
      c.save();
      c.globalAlpha = lockAlpha;
      c.beginPath();
      c.arc(0, 0, 11, 0, Math.PI * 2);
      c.fillStyle = "#3a2915";
      c.fill();
      c.strokeStyle = "#d9ac56";
      c.lineWidth = 1.6;
      c.stroke();
      c.beginPath();
      c.arc(0, -1.5, 2.8, 0, Math.PI * 2);
      c.fillStyle = "#171109";
      c.fill();
      c.fillRect(-1.5, 0.5, 3, 5.2);
      c.restore();
    }
    c.restore(); // end portal clip

    // Outer engraved brass rim
    c.beginPath();
    c.arc(0, 0, P2_EXIT.r, 0, Math.PI * 2);
    c.strokeStyle =
      open > 0.65
        ? isHovered
          ? "#c7ffe6"
          : "#6ee7b7"
        : "#b88635";
    c.lineWidth = open > 0.65 ? 7.5 : 6.5;
    if (open > 0.65) {
      c.shadowColor = "#6ee7b7";
      c.shadowBlur = isHovered ? 22 : 14;
    }
    c.stroke();
    c.shadowBlur = 0;

    c.beginPath();
    c.arc(0, 0, P2_EXIT.r, 0, Math.PI * 2);
    c.strokeStyle = open > 0.65 ? "#e6fff3" : "#fce09b";
    c.lineWidth = 1.4;
    c.stroke();

    // Two lock ruby indicators flanking the exit hatch
    drawRubyJewel(c, -P2_EXIT.r - 12, 0, 5.2);
    drawRubyJewel(c, P2_EXIT.r + 12, 0, 5.2);
    if (p2.alignedA) {
      c.beginPath();
      c.arc(-P2_EXIT.r - 12, 0, 9.5, 0, Math.PI * 2);
      c.strokeStyle = "#6ee7b7";
      c.lineWidth = 2;
      c.stroke();
    }
    if (p2.alignedB) {
      c.beginPath();
      c.arc(P2_EXIT.r + 12, 0, 9.5, 0, Math.PI * 2);
      c.strokeStyle = "#6ee7b7";
      c.lineWidth = 2;
      c.stroke();
    }

    // Label below/above iris
    c.font = "700 9px Georgia, serif";
    c.textAlign = "center";
    c.fillStyle = open > 0.65 ? "#a8ffda" : "rgba(242, 210, 144, 0.72)";
    c.fillText(open > 0.65 ? "EXIT · OPEN" : "EXIT · SEALED", 0, -P2_EXIT.r - 11);
    c.restore();
  }

  // Draw one radial transparent sapphire bridge for Phase III Stress Line Discovery
  function drawPhase3Bridge(c, cfg, idx) {
    const opt = computePhase3BridgeOptics(cfg);
    const found = state.p3.found[idx];
    const prog = state.p3.progress[idx];
    const len = cfg.length;
    const visSig = found ? 1.0 : opt.signal;

    c.save();
    c.translate(P3_HUB.x, P3_HUB.y);
    c.rotate(cfg.angleDeg * DEG);

    // Bridge silhouette path in local coords (0 -> len along +x)
    function traceLocal() {
      c.beginPath();
      c.moveTo(22, -24);
      c.bezierCurveTo(len * 0.36, -24, len * 0.44, -17, len * 0.56, -17);
      c.bezierCurveTo(len * 0.68, -17, len * 0.78, -24, len - 8, -24);
      c.arc(len - 8, 0, 24, -Math.PI / 2, Math.PI / 2);
      c.bezierCurveTo(len * 0.78, 24, len * 0.68, 17, len * 0.56, 17);
      c.bezierCurveTo(len * 0.44, 17, len * 0.36, 24, 22, 24);
      c.closePath();
    }

    // Contact shadow
    c.save();
    c.translate(0, 5);
    traceLocal();
    c.fillStyle = "rgba(0,0,0,0.46)";
    c.filter = "blur(6px)";
    c.fill();
    c.restore();

    // Transparent sapphire slab fill
    c.save();
    traceLocal();
    const glass = c.createLinearGradient(0, -24, 0, 24);
    glass.addColorStop(0, `rgba(182, 224, 255, ${lerp(0.2, 0.14, opt.cross)})`);
    glass.addColorStop(0.5, `rgba(110, 178, 232, ${lerp(0.1, 0.08, opt.cross)})`);
    glass.addColorStop(1, `rgba(88, 142, 206, ${lerp(0.19, 0.17, opt.cross)})`);
    c.fillStyle = glass;
    c.fill();
    c.clip();

    // Diagonal glass specular sheen
    c.fillStyle = "rgba(255,255,255,0.08)";
    c.beginPath();
    c.moveTo(46, -26);
    c.lineTo(74, -26);
    c.lineTo(54, 26);
    c.lineTo(28, 26);
    c.closePath();
    c.fill();

    // Michel-Lévy photoelastic rainbow fringes when filters are crossed!
    if (opt.fringeIntensity > 0.04 || found) {
      c.save();
      c.globalCompositeOperation = "screen";
      c.globalAlpha = found ? 0.55 : clamp(opt.fringeIntensity * 0.65, 0, 0.65);
      c.drawImage(fringeCache, 18, -32, len - 18, 64);
      c.restore();
    }

    // Distinct hidden stress-line geometry per bridge
    function traceFracture() {
      c.beginPath();
      if (cfg.style === "scurve") {
        c.moveTo(28, 6);
        c.bezierCurveTo(len * 0.34, 14, len * 0.56, -13, len * 0.78, -5);
        c.lineTo(len - 18, 2);
      } else if (cfg.style === "arc") {
        c.moveTo(28, -5);
        c.quadraticCurveTo(len * 0.52, -16, len - 18, 6);
      } else {
        c.moveTo(28, 0);
        c.bezierCurveTo(len * 0.38, -8, len * 0.54, 8, len - 32, -2);
        c.lineTo(len - 18, -8);
        c.moveTo(len * 0.68, 2);
        c.lineTo(len - 24, 11);
      }
    }

    // Very subtle dormant crystalline whisper inside unaligned glass
    traceFracture();
    c.strokeStyle = `rgba(214, 236, 255, ${0.12 + opt.cross * 0.14})`;
    c.lineWidth = 1.25;
    c.setLineDash([4, 6]);
    c.stroke();
    c.setLineDash([]);

    // Blazing hidden stress line when tuned or discovered!
    if (visSig > 0.08) {
      const pulse = found ? 0.92 + 0.08 * Math.sin(state.time * 4.2 + idx) : 0.85 + 0.15 * Math.sin(state.time * 7);
      c.save();
      c.lineCap = "round";
      c.lineJoin = "round";
      traceFracture();
      c.strokeStyle = cfg.color;
      c.globalAlpha = clamp(visSig * 0.78 * pulse, 0, 1);
      c.lineWidth = 3.2 + visSig * 6.4;
      c.shadowColor = cfg.glow;
      c.shadowBlur = 12 + visSig * 18;
      c.stroke();

      traceFracture();
      c.strokeStyle = "#fffdf4";
      c.globalAlpha = clamp(visSig * 0.95 * pulse, 0, 1);
      c.lineWidth = 1.2 + visSig * 1.9;
      c.stroke();

      // Animated traveling glint along glowing stress line
      if (visSig > 0.38) {
        const gt = (state.time * (found ? 0.52 : 0.85) + idx * 0.33) % 1;
        const gx = lerp(30, len - 20, gt);
        const gg = c.createRadialGradient(gx, 0, 1, gx, 0, 16);
        gg.addColorStop(0, "rgba(255,255,255,0.95)");
        gg.addColorStop(0.5, cfg.color);
        gg.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = gg;
        c.beginPath();
        c.arc(gx, 0, 16, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }

    c.restore(); // end bridge clip

    // Beveled sapphire rim
    traceLocal();
    c.strokeStyle = found
      ? cfg.color
      : visSig >= P3_LOCK_ON
      ? cfg.color
      : "rgba(182, 224, 255, 0.5)";
    c.lineWidth = found ? 2.8 : 2.2;
    if (found || visSig >= P3_LOCK_ON) {
      c.shadowColor = cfg.glow;
      c.shadowBlur = 10;
    }
    c.stroke();
    c.shadowBlur = 0;

    // Outer ruby end bearing
    drawRubyJewel(c, len - 8, 0, found ? 8.2 : 6.8);

    // Subtle discovery lock ring around outer ruby bearing when locking!
    if (!found && prog > 0.02) {
      c.beginPath();
      c.arc(len - 8, 0, 16, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2);
      c.strokeStyle = cfg.color;
      c.lineWidth = 3.2;
      c.lineCap = "round";
      c.stroke();
    }
    if (found) {
      c.beginPath();
      c.arc(len - 8, 0, 14 + Math.sin(state.time * 5 + idx) * 1.5, 0, Math.PI * 2);
      c.strokeStyle = cfg.color;
      c.globalAlpha = 0.6;
      c.lineWidth = 2;
      c.stroke();
      c.globalAlpha = 1;
    }

    // Small Roman numeral bridge tag tucked neatly outside the ruby anchor
    c.save();
    c.translate(len + 10, 0);
    c.rotate(-cfg.angleDeg * DEG);
    c.font = "700 9.5px Georgia, serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = found ? cfg.color : "rgba(244, 220, 168, 0.85)";
    c.fillText(found ? `${cfg.id} ✓` : cfg.id, 0, 0);
    c.restore();

    c.restore();
  }

  // Draw the central brass & quartz convergence prism uniting all 3 stress lines
  function drawPhase3Prism(c, p3) {
    const g = p3.prismGlow;
    const foundCount = p3.found.filter(Boolean).length;

    c.save();
    c.translate(P3_HUB.x, P3_HUB.y);

    // Ambient prismatic halo as stress lines converge
    if (g > 0.05) {
      const h = c.createRadialGradient(0, 0, 4, 0, 0, 48 + g * 28);
      h.addColorStop(0, `rgba(255, 252, 232, ${g * 0.62})`);
      h.addColorStop(0.5, `rgba(110, 232, 255, ${g * 0.25})`);
      h.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = h;
      c.beginPath();
      c.arc(0, 0, 48 + g * 28, 0, Math.PI * 2);
      c.fill();
    }

    // Brass pedestal ring
    const base = c.createRadialGradient(-6, -6, 3, 0, 0, P3_HUB.r + 4);
    base.addColorStop(0, "#f5d78c");
    base.addColorStop(0.65, "#8c6122");
    base.addColorStop(1, "#3b270b");
    c.fillStyle = base;
    c.beginPath();
    c.arc(0, 0, P3_HUB.r + 4, 0, Math.PI * 2);
    c.fill();

    // Faceted dark-field prism core
    c.beginPath();
    c.arc(0, 0, P3_HUB.r - 4, 0, Math.PI * 2);
    c.fillStyle = foundCount === 3 ? "#fff8de" : "#141828";
    c.fill();
    c.strokeStyle = foundCount === 3 ? "#ffe596" : "rgba(218, 190, 128, 0.55)";
    c.lineWidth = 1.6;
    c.stroke();

    // Three inlaid wedge sectors lighting up Amber / Cyan / Rose as discovered
    P3_BRIDGES.forEach((b, i) => {
      const a0 = (b.angleDeg - 42) * DEG;
      const a1 = (b.angleDeg + 42) * DEG;
      c.beginPath();
      c.moveTo(0, 0);
      c.arc(0, 0, P3_HUB.r - 6, a0, a1);
      c.closePath();
      c.fillStyle = p3.found[i] ? b.color : "rgba(255,255,255,0.06)";
      c.globalAlpha = p3.found[i] ? 0.72 : 1;
      c.fill();
      c.globalAlpha = 1;
    });

    c.font = "700 9px Georgia, serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = foundCount === 3 ? "#2b1d09" : "rgba(255,244,218,0.88)";
    c.fillText(`${foundCount}/3`, 0, 1);

    c.restore();
  }

  // Main frame render
  function render() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, viewW, viewH);

    // Rich ambient desk vignette behind the pocketwatch
    const bg = ctx.createRadialGradient(originX, originY, 40, originX, originY, Math.max(viewW, viewH) * 0.72);
    bg.addColorStop(0, "#241b14");
    bg.addColorStop(0.55, "#111015");
    bg.addColorStop(1, "#06070a");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, viewW, viewH);

    const optics = computeOptics();

    ctx.save();
    ctx.translate(originX, originY);
    ctx.scale(scale, scale);

    // 1. Static watch case & mainplate cache
    ctx.drawImage(plateCache, -410, -410);

    // Clip dynamic movement elements inside the recessed mainplate
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, R_PLATE, 0, Math.PI * 2);
    ctx.clip();

    // 2. Animated pocketwatch gear train underneath the bridge & filters
    const t = state.time;
    const stepOsc = Math.sin(t * 2 * Math.PI) * 0.58; // Balance wheel rhythmic beat
    drawGear(ctx, -108, -118, 56, 24, t * 0.28, "#d4a44d", "#6e4d18", 5);
    drawGear(ctx, 118, -112, 48, 20, -t * 0.34, "#c99640", "#5d4013", 5);
    drawGear(ctx, -124, 128, 62, 26, -t * 0.22, "#c6923d", "#5e3e13", 6);
    drawGear(ctx, 42, 134, 52, 22, t * 0.26, "#dfb460", "#76511b", 5);
    drawGear(ctx, 148, 108, 36, 16, -t * 0.36, "#c28f39", "#5c3e12", 4);
    if (state.phase === 1) {
      drawBalanceWheel(ctx, 0, -142, 42, stepOsc);
    } else {
      // In Phase II, tuck two symmetrical delicate escapement balance wheels near the lower flanks
      drawBalanceWheel(ctx, -182, 132, 24, stepOsc);
      drawBalanceWheel(ctx, 182, 132, 24, -stepOsc);
    }

    // Warm backlighting jewel aperture behind the transparent bridge
    const lampGrad = ctx.createRadialGradient(0, 0, 12, 0, 0, 185);
    lampGrad.addColorStop(0, `rgba(255, 224, 152, ${0.26 + optics.bgTransmission * 0.24})`);
    lampGrad.addColorStop(0.55, `rgba(220, 168, 86, ${0.09 + optics.bgTransmission * 0.1})`);
    lampGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = lampGrad;
    ctx.fillRect(-200, -200, 400, 400);

    if (state.phase === 3) {
      // Polarizer dark-field darkening inside the Phase III giant overlapping lens
      ctx.save();
      ctx.beginPath();
      ctx.arc(P3_F1_POS.x, P3_F1_POS.y, P3_FILTER_R, 0, Math.PI * 2);
      ctx.clip();
      ctx.beginPath();
      ctx.arc(P3_F2_POS.x, P3_F2_POS.y, P3_FILTER_R, 0, Math.PI * 2);
      ctx.clip();

      const extinction = 1 - optics.bgTransmission;
      if (extinction > 0.02) {
        const ov = ctx.createRadialGradient(P3_HUB.x, P3_HUB.y, 14, P3_HUB.x, P3_HUB.y, 235);
        ov.addColorStop(0, `rgba(8, 12, 28, ${extinction * 0.85})`);
        ov.addColorStop(1, `rgba(4, 6, 18, ${extinction * 0.91})`);
        ctx.fillStyle = ov;
        ctx.fillRect(-270, -270, 540, 540);
      }
      if (optics.bgTransmission > 0.35) {
        ctx.fillStyle = `rgba(255, 224, 152, ${((optics.bgTransmission - 0.35) / 0.65) * 0.13})`;
        ctx.fillRect(-270, -270, 540, 540);
      }
      ctx.restore();

      // Three radial transparent sapphire bridges hiding amber, cyan & rose stress lines
      P3_BRIDGES.forEach((b, i) => drawPhase3Bridge(ctx, b, i));
      drawPhase3Prism(ctx, state.p3);

      // Dust motes
      for (const d of state.dust) {
        const twinkle = 0.35 + 0.65 * Math.sin(state.time * 2 + d.phase);
        ctx.fillStyle = state.completed
          ? `rgba(255, 244, 198, ${twinkle * 0.56})`
          : `rgba(255, 224, 168, ${twinkle * 0.32})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2);
        ctx.fill();
      }

      // Mechanical explorer
      drawMechanicalExplorer(ctx, {
        crossFactor: optics.crossFactor,
        stressSignal: state.p3.prismGlow,
        isCrossed: optics.isCrossed,
      });

      // Spark particles
      for (const p of state.particles) {
        const a = 1 - p.life / p.maxLife;
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * a + 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Two giant overlapping rotating cross-filters framing all three bridges
      const fScale = P3_FILTER_R / FILTER_RADIUS;
      ctx.save();
      ctx.translate(P3_F1_POS.x, P3_F1_POS.y);
      ctx.scale(fScale, fScale);
      drawFilterLens(ctx, 0, 0, state.f1, "amber", state.hoverTarget === "f1", state.dragTarget === "f1", "FILTER I", false);
      ctx.restore();

      ctx.save();
      ctx.translate(P3_F2_POS.x, P3_F2_POS.y);
      ctx.scale(fScale, fScale);
      drawFilterLens(ctx, 0, 0, state.f2, "cyan", state.hoverTarget === "f2", state.dragTarget === "f2", "FILTER II", false);
      ctx.restore();
    } else if (state.phase === 2) {
      const p2 = state.p2;
      const optA = computeNodeOptics(p2.a1, p2.a2, P2_NODE_A.axisDeg);
      const optB = computeNodeOptics(p2.b1, p2.b2, P2_NODE_B.axisDeg);
      const p2Optics = {
        crossFactor: p2.bridgeCharge,
        stressSignal: p2.bridgeCharge,
        isCrossed: p2.bridgeActive,
      };

      // Conduits connecting Node A & Node B to the vertical bridge sockets
      drawOpticalConduit(ctx, P2_NODE_A.x + P2_OUTER_R - 2, P2_NODE_A.y, -38, -12, p2.alignedA, optA.signal);
      drawOpticalConduit(ctx, P2_NODE_B.x - P2_OUTER_R + 2, P2_NODE_B.y, 38, -12, p2.alignedB, optB.signal);

      // Start platform, vertical sapphire bridge, and north exit iris gate
      drawStartPad(ctx);
      drawVerticalBridge(ctx, p2);
      drawExitIris(ctx, p2, state.hoverTarget === "exit");

      // Two separate rotatable polariscope nodes (A & B)
      drawPolariscopeNode(
        ctx,
        P2_NODE_A,
        p2.a1,
        p2.a2,
        optA,
        p2.alignedA,
        p2.activeNode === "A",
        state.hoverTarget,
        state.dragTarget
      );
      drawPolariscopeNode(
        ctx,
        P2_NODE_B,
        p2.b1,
        p2.b2,
        optB,
        p2.alignedB,
        p2.activeNode === "B",
        state.hoverTarget,
        state.dragTarget
      );

      // Floating dust motes
      for (const d of state.dust) {
        const twinkle = 0.35 + 0.65 * Math.sin(state.time * 2 + d.phase);
        ctx.fillStyle = p2.bridgeActive
          ? `rgba(182, 255, 224, ${twinkle * 0.48})`
          : `rgba(255, 224, 168, ${twinkle * 0.32})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2);
        ctx.fill();
      }

      // Mechanical Explorer
      if (!p2.exited) {
        drawMechanicalExplorer(ctx, p2Optics);
      }

      // Spark particles
      for (const p of state.particles) {
        const a = 1 - p.life / p.maxLife;
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * a + 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else {
      // 3. Optical Polarizer dark-field darkening inside the lens overlap (vesica piscis!)
      //    When both filters are parallel (Δ=0°): clear warm light passes through.
      //    When crossed (Δ=90°): deep indigo velvet dark-field makes the stress line pop!
      ctx.save();
      ctx.beginPath();
      ctx.arc(F1_POS.x, F1_POS.y, FILTER_RADIUS, 0, Math.PI * 2);
      ctx.clip();
      ctx.beginPath();
      ctx.arc(F2_POS.x, F2_POS.y, FILTER_RADIUS, 0, Math.PI * 2);
      ctx.clip();

      const extinction = 1 - optics.bgTransmission; // 0 parallel, 1 crossed
      const overlapGrad = ctx.createRadialGradient(0, 0, 10, 0, 0, 210);
      if (extinction > 0.02) {
        overlapGrad.addColorStop(0, `rgba(8, 12, 28, ${extinction * 0.84})`);
        overlapGrad.addColorStop(1, `rgba(4, 6, 18, ${extinction * 0.90})`);
        ctx.fillStyle = overlapGrad;
        ctx.fillRect(-260, -260, 520, 520);
      }

      // Subtle warm parallel transmission glow when uncrossed
      if (optics.bgTransmission > 0.35) {
        const bright = (optics.bgTransmission - 0.35) / 0.65;
        ctx.fillStyle = `rgba(255, 224, 152, ${bright * 0.14})`;
        ctx.fillRect(-260, -260, 520, 520);
      }
      ctx.restore();

      // 4. Transparent Sapphire Bridge & Michel-Lévy photoelastic stress line
      drawTransparentBridge(ctx, optics);

      // 5. Floating brass-lit dust motes
      for (const d of state.dust) {
        const twinkle = 0.35 + 0.65 * Math.sin(state.time * 2 + d.phase);
        ctx.fillStyle =
          optics.stressSignal >= LOCK_THRESHOLD
            ? `rgba(255, 232, 156, ${twinkle * 0.55})`
            : `rgba(255, 224, 168, ${twinkle * 0.32})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2);
        ctx.fill();
      }

      // 6. Mechanical Explorer automaton walking across the watch interior & bridge
      drawMechanicalExplorer(ctx, optics);

      // 7. Spark particles
      for (const p of state.particles) {
        const a = 1 - p.life / p.maxLife;
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * a + 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 8. Two rotatable polarizing cross-filters framing & overlapping the bridge
      drawFilterLens(
        ctx,
        F1_POS.x,
        F1_POS.y,
        state.f1,
        "amber",
        state.hoverTarget === "f1",
        state.dragTarget === "f1",
        "FILTER I"
      );
      drawFilterLens(
        ctx,
        F2_POS.x,
        F2_POS.y,
        state.f2,
        "cyan",
        state.hoverTarget === "f2",
        state.dragTarget === "f2",
        "FILTER II"
      );

      // Subtle overlap lens rim shimmer when filters are crossed!
      if (optics.isCrossed) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(F1_POS.x, F1_POS.y, FILTER_RADIUS - 4, 0, Math.PI * 2);
        ctx.clip();
        ctx.beginPath();
        ctx.arc(F2_POS.x, F2_POS.y, FILTER_RADIUS - 4, 0, Math.PI * 2);
        ctx.strokeStyle =
          optics.stressSignal >= LOCK_THRESHOLD
            ? "rgba(255, 224, 128, 0.55)"
            : "rgba(110, 232, 255, 0.35)";
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      }
    }

    // Completion golden shimmer wash
    if (state.completionFlash > 0.01) {
      const fg = ctx.createRadialGradient(0, 0, 10, 0, 0, 260);
      fg.addColorStop(0, `rgba(255, 236, 175, ${state.completionFlash * 0.42})`);
      fg.addColorStop(1, "rgba(255, 210, 96, 0)");
      ctx.fillStyle = fg;
      ctx.fillRect(-R_PLATE, -R_PLATE, R_PLATE * 2, R_PLATE * 2);
    }

    ctx.restore(); // end mainplate clip
    ctx.restore(); // end viewport transform
  }

  // Main animation loop
  let lastTs = performance.now();
  function frame(ts) {
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  // Pointer & keyboard interaction
  function bindEvents() {
    window.addEventListener("resize", resize);

    canvas.addEventListener("pointerdown", (e) => {
      audio.unlock();
      const w = screenToWorld(e.clientX, e.clientY);
      state.pointerWorld = w;

      if (state.phase === 2) {
        const hit2 = hitTestPhase2(w.x, w.y);
        if (hit2 === "a1" || hit2 === "a2" || hit2 === "b1" || hit2 === "b2") {
          state.dragTarget = hit2;
          const center = hit2[0] === "a" ? P2_NODE_A : P2_NODE_B;
          state.p2.activeNode = hit2[0].toUpperCase();
          state.dragPrevAngle = Math.atan2(w.y - center.y, w.x - center.x) * RAD;
          canvas.setPointerCapture(e.pointerId);
          canvas.style.cursor = "grabbing";
          syncHUD();
          return;
        }
        if (hit2 === "coreA" || hit2 === "coreB") {
          state.p2.activeNode = hit2 === "coreA" ? "A" : "B";
          audio.playFilterClick(hit2 === "coreA" ? 0.92 : 1.08);
          syncHUD();
          return;
        }
        if (hit2 === "exit" && state.p2.irisOpen > 0.65) {
          state.explorer.target = { x: P2_EXIT.x, y: P2_EXIT.y };
          spawnSpark(P2_EXIT.x, P2_EXIT.y, "#6ee7b7", 8, 30);
          return;
        }
      } else {
        const hit = hitTestFilter(w.x, w.y);
        if (hit) {
          state.dragTarget = hit;
          const p1 = state.phase === 3 ? P3_F1_POS : F1_POS;
          const p2 = state.phase === 3 ? P3_F2_POS : F2_POS;
          const center = hit === "f1" ? p1 : p2;
          state.dragPrevAngle = Math.atan2(w.y - center.y, w.x - center.x) * RAD;
          canvas.setPointerCapture(e.pointerId);
          canvas.style.cursor = "grabbing";
          return;
        }
      }

      // Clicking inside the pocketwatch sends the mechanical explorer walking there!
      const r = Math.hypot(w.x, w.y);
      if (r <= R_PLATE - 24) {
        const clampedR = Math.min(r, R_PLATE - 44);
        const a = Math.atan2(w.y, w.x);
        const tx = Math.cos(a) * clampedR;
        const ty = Math.sin(a) * clampedR;

        if (state.phase === 2 && !state.p2.bridgeActive && ty < 84) {
          state.p2.sealFlash = 1;
          spawnSpark(clamp(tx, -34, 34), 86, "#ff768a", 7, 28);
          state.explorer.target = { x: clamp(tx, -30, 30), y: 90 };
          return;
        }

        state.explorer.target = { x: tx, y: ty };
        spawnSpark(state.explorer.target.x, state.explorer.target.y, "#f2cf84", 5, 22);

        // If clicking directly on an illuminated stress line in Phase I, also fire a Pulse Scan!
        if (state.phase === 1) {
          const optics = computeOptics();
          if (optics.stressSignal >= 0.45 && distToStressCurve(w.x, w.y) < 32) {
            triggerPulseScan();
          }
        } else if (state.phase === 3) {
          P3_BRIDGES.forEach((b, i) => {
            if (state.p3.found[i]) return;
            const end = p3BridgeEndpoint(b, b.length);
            const d = distToSegment(w.x, w.y, P3_HUB.x, P3_HUB.y, end.x, end.y);
            if (d < 30 && computePhase3BridgeOptics(b).signal >= 0.6) {
              lockPhase3Bridge(i);
            }
          });
        }
      }
    });

    canvas.addEventListener("pointermove", (e) => {
      const w = screenToWorld(e.clientX, e.clientY);
      state.pointerWorld = w;

      if (state.dragTarget) {
        if (state.phase === 2) {
          const center = state.dragTarget[0] === "a" ? P2_NODE_A : P2_NODE_B;
          const curAngle = Math.atan2(w.y - center.y, w.x - center.x) * RAD;
          let diff = curAngle - state.dragPrevAngle;
          while (diff > 180) diff -= 360;
          while (diff < -180) diff += 360;
          state.dragPrevAngle = curAngle;
          rotateNodeFilterBy(state.dragTarget, diff);
        } else {
          const p1 = state.phase === 3 ? P3_F1_POS : F1_POS;
          const p2 = state.phase === 3 ? P3_F2_POS : F2_POS;
          const center = state.dragTarget === "f1" ? p1 : p2;
          const curAngle = Math.atan2(w.y - center.y, w.x - center.x) * RAD;
          let diff = curAngle - state.dragPrevAngle;
          while (diff > 180) diff -= 360;
          while (diff < -180) diff += 360;
          state.dragPrevAngle = curAngle;
          rotateFilterBy(state.dragTarget === "f1" ? 1 : 2, diff);
        }
        return;
      }

      if (state.phase === 2) {
        const hit2 = hitTestPhase2(w.x, w.y);
        state.hoverTarget = hit2;
        if (hit2 === "a1" || hit2 === "a2" || hit2 === "b1" || hit2 === "b2") {
          canvas.style.cursor = "grab";
        } else if (hit2 === "coreA" || hit2 === "coreB" || (hit2 === "exit" && state.p2.irisOpen > 0.65)) {
          canvas.style.cursor = "pointer";
        } else if (Math.hypot(w.x, w.y) <= R_PLATE - 24) {
          canvas.style.cursor = "pointer";
        } else {
          canvas.style.cursor = "default";
        }
      } else {
        const hit = hitTestFilter(w.x, w.y);
        state.hoverTarget = hit;
        if (hit) {
          canvas.style.cursor = "grab";
        } else if (Math.hypot(w.x, w.y) <= R_PLATE - 24) {
          canvas.style.cursor = "pointer";
        } else {
          canvas.style.cursor = "default";
        }
      }
    });

    function endDrag(e) {
      if (state.dragTarget) {
        state.dragTarget = null;
        if (e && canvas.hasPointerCapture && canvas.hasPointerCapture(e.pointerId)) {
          canvas.releasePointerCapture(e.pointerId);
        }
        canvas.style.cursor = state.hoverTarget ? "grab" : "default";
      }
    }
    canvas.addEventListener("pointerup", endDrag);
    canvas.addEventListener("pointercancel", endDrag);

    // Mouse wheel rotates the hovered filter smoothly
    canvas.addEventListener(
      "wheel",
      (e) => {
        audio.unlock();
        const w = screenToWorld(e.clientX, e.clientY);
        const step = e.deltaY > 0 ? 4 : -4;
        if (state.phase === 2) {
          const hit2 = hitTestPhase2(w.x, w.y);
          if (hit2 === "a1" || hit2 === "a2" || hit2 === "b1" || hit2 === "b2") {
            e.preventDefault();
            rotateNodeFilterBy(hit2, step);
          }
          return;
        }
        const hit = hitTestFilter(w.x, w.y);
        if (!hit) return;
        e.preventDefault();
        rotateFilterBy(hit === "f1" ? 1 : 2, step);
      },
      { passive: false }
    );

    // Keyboard shortcuts
    window.addEventListener("keydown", (e) => {
      if (e.code === "ShiftLeft" || e.code === "ShiftRight") {
        state.shiftHeld = true;
      }
      if (
        ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Tab"].includes(e.code)
      ) {
        e.preventDefault();
      }
      state.keys.add(e.code);

      if (e.code === "Space" && !e.repeat) {
        triggerPulseScan();
      } else if (e.code === "Tab" && !e.repeat && state.phase === 2) {
        state.p2.activeNode = state.p2.activeNode === "A" ? "B" : "A";
        audio.playFilterClick(state.p2.activeNode === "A" ? 0.92 : 1.08);
        syncHUD();
      } else if (e.code === "KeyL" && !e.repeat) {
        if (state.phase === 2) {
          if (state.p2.activeNode === "A") toggleNodeLink("A");
          else toggleNodeLink("B");
        } else {
          toggleLink();
        }
      } else if (e.code === "KeyR" && !e.repeat) {
        resetPhase();
      }
    });

    window.addEventListener("keyup", (e) => {
      if (e.code === "ShiftLeft" || e.code === "ShiftRight") {
        state.shiftHeld = false;
      }
      state.keys.delete(e.code);
    });

    window.addEventListener("blur", () => {
      state.keys.clear();
      state.shiftHeld = false;
    });

    // Phase switcher buttons
    elBtnPhase1.addEventListener("click", () => setPhase(1));
    elBtnPhase2.addEventListener("click", () => setPhase(2));
    elBtnPhase3.addEventListener("click", () => setPhase(3));

    // Phase I HUD sliders & step buttons
    elSliderF1.addEventListener("input", (e) => {
      audio.unlock();
      setFilterAngle(1, Number(e.target.value), true);
    });
    elSliderF2.addEventListener("input", (e) => {
      audio.unlock();
      setFilterAngle(2, Number(e.target.value), true);
    });

    document.querySelectorAll(".step-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        audio.unlock();
        const which = Number(btn.dataset.filter);
        const step = Number(btn.dataset.step);
        rotateFilterBy(which, step);
      });
    });

    function toggleLink() {
      audio.unlock();
      state.linked = !state.linked;
      elBtnLink.classList.toggle("is-active", state.linked);
      elBtnLink.setAttribute("aria-pressed", String(state.linked));
      elLinkLabel.textContent = state.linked ? "LINKED" : "LINK";
      audio.playFilterClick(state.linked ? 1.32 : 0.84);
    }

    elBtnLink.addEventListener("click", toggleLink);

    // Phase II Node controls
    function toggleNodeLink(which) {
      audio.unlock();
      if (which === "A") {
        state.p2.linkA = !state.p2.linkA;
        audio.playFilterClick(state.p2.linkA ? 1.3 : 0.84);
      } else {
        state.p2.linkB = !state.p2.linkB;
        audio.playFilterClick(state.p2.linkB ? 1.3 : 0.84);
      }
      syncHUD();
    }

    elBtnSelectA.addEventListener("click", () => {
      audio.unlock();
      state.p2.activeNode = "A";
      audio.playFilterClick(0.92);
      syncHUD();
    });
    elBtnSelectB.addEventListener("click", () => {
      audio.unlock();
      state.p2.activeNode = "B";
      audio.playFilterClick(1.08);
      syncHUD();
    });
    elBtnLinkA.addEventListener("click", () => toggleNodeLink("A"));
    elBtnLinkB.addEventListener("click", () => toggleNodeLink("B"));

    elSliderA1.addEventListener("input", (e) => {
      audio.unlock();
      setNodeFilter("a1", Number(e.target.value), true);
    });
    elSliderA2.addEventListener("input", (e) => {
      audio.unlock();
      setNodeFilter("a2", Number(e.target.value), true);
    });
    elSliderB1.addEventListener("input", (e) => {
      audio.unlock();
      setNodeFilter("b1", Number(e.target.value), true);
    });
    elSliderB2.addEventListener("input", (e) => {
      audio.unlock();
      setNodeFilter("b2", Number(e.target.value), true);
    });

    elBtnAudio.addEventListener("click", () => {
      audio.unlock();
      const next = !audio.enabled;
      audio.setEnabled(next);
      elBtnAudio.setAttribute("aria-pressed", String(next));
      elWave1.style.display = next ? "" : "none";
      elWave2.style.display = next ? "" : "none";
      elMute1.style.display = next ? "none" : "";
      elMute2.style.display = next ? "none" : "";
    });

    elBtnReset.addEventListener("click", resetPhase);

    elBtnInspect.addEventListener("click", () => {
      state.freeInspect = true;
      elCompleteModal.classList.add("hidden");
    });

    elBtnReplay.addEventListener("click", () => {
      if (state.phase === 1) {
        setPhase(2);
      } else if (state.phase === 2) {
        setPhase(3);
      } else {
        resetPhase();
      }
    });
  }

  // Boot directly on Phase III (with I & II preserved in top pill)
  buildFringeCaches();
  buildPlateCache();
  resize();
  bindEvents();
  setPhase(3);
  requestAnimationFrame(frame);
})();
