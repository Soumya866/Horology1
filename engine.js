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

  // Starting state (nearly parallel so player starts in bright daylight field)
  const START_F1 = 12;
  const START_F2 = 18;

  // DOM references
  const canvas = document.getElementById("watch-canvas");
  const ctx = canvas.getContext("2d");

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
  const elBtnAudio = document.getElementById("btn-audio");
  const elBtnReset = document.getElementById("btn-reset");
  const elCompleteModal = document.getElementById("complete-modal");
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
    f1: START_F1, // degrees [0, 180)
    f2: START_F2, // degrees [0, 180)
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
    hoverTarget: null, // 'f1' | 'f2' | 'stress' | null
    dragTarget: null, // 'f1' | 'f2' | null
    dragPrevAngle: 0,
    lastAudioAngle1: START_F1,
    lastAudioAngle2: START_F2,
    scanPulse: 0, // 0..1 expanding optical pulse from explorer
    scanBoost: 0,
    completionFlash: 0,
    pointerWorld: { x: 0, y: 0 },
    particles: [],
    dust: [],
    explorer: {
      x: -178,
      y: 4,
      vx: 0,
      vy: 0,
      facing: 0, // radians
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
    const size = 700;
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

    // Reserve gentle margin for top & bottom HUD bars
    const availW = viewW - 44;
    const availH = viewH - 188;
    const maxScale = Math.min(availW / 690, availH / 690);
    scale = clamp(maxScale, 0.45, 1.38);
    originX = viewW * 0.5;
    originY = viewH * 0.5 - 8;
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

  function hitTestFilter(wx, wy) {
    // Check explicit brass thumb-tabs first for effortless grabbing
    const tabHits = [
      { id: "f1", cx: F1_POS.x, cy: F1_POS.y, deg: state.f1 },
      { id: "f2", cx: F2_POS.x, cy: F2_POS.y, deg: state.f2 },
    ];
    for (const f of tabHits) {
      for (const offset of [0, 180]) {
        const a = (f.deg + offset) * DEG;
        const tx = f.cx + Math.cos(a) * (FILTER_RADIUS + 10);
        const ty = f.cy + Math.sin(a) * (FILTER_RADIUS + 10);
        if (Math.hypot(wx - tx, wy - ty) <= 26) {
          return f.id;
        }
      }
    }

    // Check exposed bezel rings (outer 22px rim of each lens)
    const d1 = Math.hypot(wx - F1_POS.x, wy - F1_POS.y);
    const d2 = Math.hypot(wx - F2_POS.x, wy - F2_POS.y);
    const onRim1 = Math.abs(d1 - FILTER_RADIUS) <= 20;
    const onRim2 = Math.abs(d2 - FILTER_RADIUS) <= 20;

    if (onRim1 && !onRim2) return "f1";
    if (onRim2 && !onRim1) return "f2";
    if (onRim1 && onRim2) {
      return Math.abs(d1 - FILTER_RADIUS) <= Math.abs(d2 - FILTER_RADIUS) ? "f1" : "f2";
    }

    // Also allow grabbing inside the exclusive left/right crescents (away from explorer bridge)
    const inBridge = Math.abs(wx) < BRIDGE_HALF_W + 6 && Math.abs(wy) < 58;
    if (!inBridge) {
      if (d1 < FILTER_RADIUS - 16 && d2 > FILTER_RADIUS + 8) return "f1";
      if (d2 < FILTER_RADIUS - 16 && d1 > FILTER_RADIUS + 8) return "f2";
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

  function triggerPulseScan() {
    audio.unlock();
    const optics = computeOptics();
    state.scanPulse = 1;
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

  function resetPhase() {
    audio.unlock();
    state.f1 = START_F1;
    state.f2 = START_F2;
    state.linked = false;
    state.phaseElapsed = 0;
    state.lockProgress = 0;
    state.completed = false;
    state.freeInspect = false;
    state.peakSignal = 0;
    state.bestDelta = 0;
    state.scanPulse = 0;
    state.scanBoost = 0;
    state.completionFlash = 0;
    state.explorer.x = -178;
    state.explorer.y = 4;
    state.explorer.vx = 0;
    state.explorer.vy = 0;
    state.explorer.target = null;
    state.explorer.facing = 0;
    state.particles.length = 0;
    elBtnLink.classList.remove("is-active");
    elBtnLink.setAttribute("aria-pressed", "false");
    elLinkLabel.textContent = "LINK";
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

    // Burst golden sparks along the entire illuminated stress line
    for (let i = 0; i < stressSamples.length; i += 2) {
      const p = stressSamples[i];
      spawnSpark(p.x, p.y, i % 4 === 0 ? "#ffffff" : "#ffd875", 3, 62);
    }

    elStatDelta.textContent = `${Math.round(optics.delta)}°`;
    elStatSignal.textContent = `${Math.round(Math.max(state.peakSignal, optics.stressSignal) * 100)}%`;
    elStatTime.textContent = formatTime(state.phaseElapsed);

    setTimeout(() => {
      if (state.completed && !state.freeInspect) {
        elCompleteModal.classList.remove("hidden");
      }
    }, 850);
  }

  // Update DOM HUD readouts
  function syncHUD() {
    const optics = computeOptics();
    const f1r = Math.round(state.f1);
    const f2r = Math.round(state.f2);
    const deltar = Math.round(optics.delta);
    const sigPct = Math.round(optics.stressSignal * 100);

    elReadoutF1.textContent = `${f1r}°`;
    elReadoutF2.textContent = `${f2r}°`;
    elSliderF1.value = String(f1r);
    elSliderF2.value = String(f2r);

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
        "Phase I complete — stress line illuminated! Keep rotating the filters to inspect the photoelastic field.";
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

    // Keyboard rotation for Filter I (Q/E) and Filter II (Z/C)
    const rotSpeed = 62 * dt; // deg/s
    if (state.keys.has("KeyQ")) rotateFilterBy(1, -rotSpeed);
    if (state.keys.has("KeyE")) rotateFilterBy(1, rotSpeed);
    if (state.keys.has("KeyZ")) rotateFilterBy(2, -rotSpeed);
    if (state.keys.has("KeyC")) rotateFilterBy(2, rotSpeed);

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

    // Keep explorer safely inside the watch mainplate
    const rMax = R_PLATE - 44;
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
  function drawFilterLens(c, cx, cy, angleDeg, tint, isHovered, isDragging, labelText) {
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

    // Small engraved bezel label on outer crescent
    c.save();
    c.font = "700 10px 'Segoe UI', system-ui, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    const lx = tint === "amber" ? -FILTER_RADIUS + 40 : FILTER_RADIUS - 40;
    const ly = -126;
    c.fillStyle = tint === "amber" ? "rgba(255,222,148,0.82)" : "rgba(148,236,255,0.82)";
    c.fillText(labelText, lx, ly);
    c.restore();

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
    ctx.drawImage(plateCache, -350, -350);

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
    drawBalanceWheel(ctx, 0, -142, 42, stepOsc);

    // Warm backlighting jewel aperture behind the transparent bridge
    const lampGrad = ctx.createRadialGradient(0, 0, 12, 0, 0, 185);
    lampGrad.addColorStop(0, `rgba(255, 224, 152, ${0.26 + optics.bgTransmission * 0.24})`);
    lampGrad.addColorStop(0.55, `rgba(220, 168, 86, ${0.09 + optics.bgTransmission * 0.1})`);
    lampGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = lampGrad;
    ctx.fillRect(-200, -200, 400, 400);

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

      const hit = hitTestFilter(w.x, w.y);
      if (hit) {
        state.dragTarget = hit;
        const center = hit === "f1" ? F1_POS : F2_POS;
        state.dragPrevAngle = Math.atan2(w.y - center.y, w.x - center.x) * RAD;
        canvas.setPointerCapture(e.pointerId);
        canvas.style.cursor = "grabbing";
        return;
      }

      // Clicking inside the pocketwatch sends the mechanical explorer walking there!
      const r = Math.hypot(w.x, w.y);
      if (r <= R_PLATE - 24) {
        const clampedR = Math.min(r, R_PLATE - 44);
        const a = Math.atan2(w.y, w.x);
        state.explorer.target = {
          x: Math.cos(a) * clampedR,
          y: Math.sin(a) * clampedR,
        };
        spawnSpark(state.explorer.target.x, state.explorer.target.y, "#f2cf84", 5, 22);

        // If clicking directly on an illuminated stress line, also fire a Pulse Scan!
        const optics = computeOptics();
        if (optics.stressSignal >= 0.45 && distToStressCurve(w.x, w.y) < 32) {
          triggerPulseScan();
        }
      }
    });

    canvas.addEventListener("pointermove", (e) => {
      const w = screenToWorld(e.clientX, e.clientY);
      state.pointerWorld = w;

      if (state.dragTarget) {
        const center = state.dragTarget === "f1" ? F1_POS : F2_POS;
        const curAngle = Math.atan2(w.y - center.y, w.x - center.x) * RAD;
        let diff = curAngle - state.dragPrevAngle;
        while (diff > 180) diff -= 360;
        while (diff < -180) diff += 360;
        state.dragPrevAngle = curAngle;
        rotateFilterBy(state.dragTarget === "f1" ? 1 : 2, diff);
        return;
      }

      const hit = hitTestFilter(w.x, w.y);
      state.hoverTarget = hit;
      if (hit) {
        canvas.style.cursor = "grab";
      } else if (Math.hypot(w.x, w.y) <= R_PLATE - 24) {
        canvas.style.cursor = "pointer";
      } else {
        canvas.style.cursor = "default";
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
        const hit = hitTestFilter(w.x, w.y);
        if (!hit) return;
        e.preventDefault();
        const step = e.deltaY > 0 ? 4 : -4;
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
        ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)
      ) {
        e.preventDefault();
      }
      state.keys.add(e.code);

      if (e.code === "Space" && !e.repeat) {
        triggerPulseScan();
      } else if (e.code === "KeyL" && !e.repeat) {
        toggleLink();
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

    // HUD sliders & step buttons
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

    elBtnReplay.addEventListener("click", resetPhase);
  }

  // Boot
  buildFringeCaches();
  buildPlateCache();
  resize();
  bindEvents();
  syncHUD();
  requestAnimationFrame(frame);
})();
