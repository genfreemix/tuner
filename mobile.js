// Mobile tuner mockup — компактный экран для iOS / Android

const M_NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const M_STRINGS = [{
  name: '6',
  note: 'E',
  octave: 2,
  freq: 82.41
}, {
  name: '5',
  note: 'A',
  octave: 2,
  freq: 110.00
}, {
  name: '4',
  note: 'D',
  octave: 3,
  freq: 146.83
}, {
  name: '3',
  note: 'G',
  octave: 3,
  freq: 196.00
}, {
  name: '2',
  note: 'B',
  octave: 3,
  freq: 246.94
}, {
  name: '1',
  note: 'E',
  octave: 4,
  freq: 329.63
}];
function mClamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}
function mMedian(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
function mRefScale(refA) {
  return (refA || 440) / 440;
}
const M_SETTINGS_KEY = 'gr100-settings';
function mLoadSettings() {
  try {
    const raw = localStorage.getItem(M_SETTINGS_KEY);
    return raw ? JSON.parse(raw) || {} : {};
  } catch (_) {
    return {};
  }
}
function mSaveSettings(s) {
  try {
    localStorage.setItem(M_SETTINGS_KEY, JSON.stringify(s));
  } catch (_) {}
}
function mCorrectedPitchForString(freq, targetFreq, maxHarmonic = 4) {
  let best = {
    freq,
    cents: 1200 * Math.log2(freq / targetFreq),
    harmonic: 1,
    score: Infinity
  };
  [1, 2, 3, 4].filter(h => h <= maxHarmonic).forEach(harmonic => {
    const corrected = freq / harmonic;
    const cents = 1200 * Math.log2(corrected / targetFreq);
    const score = Math.abs(cents) + (harmonic - 1) * 18;
    if (score < best.score) best = {
      freq: corrected,
      cents,
      harmonic,
      score
    };
  });
  return best;
}
function mNearestStringMatch(freq, refScale) {
  let best = {
    idx: 0,
    freq,
    cents: 0,
    harmonic: 1,
    score: Infinity
  };
  M_STRINGS.forEach((s, idx) => {
    const match = mCorrectedPitchForString(freq, s.freq * refScale, idx >= 4 ? 1 : 4);
    if (match.score < best.score) best = {
      idx,
      ...match
    };
  });
  return best;
}

// ─── Mini VU (mobile) ───────────────────────────────────────────────
function MobileVU({
  cents,
  theme,
  lampColor,
  lampOn,
  inTune,
  signal = false,
  readingReady = false,
  springK = 0.06,
  springD = 0.88
}) {
  const isMid = theme === 'midnight';
  const ink = isMid ? '#f3d58a' : '#1a1612';
  const needleInk = isMid ? '#ffe7a3' : '#1a1612';
  const pivotInk = isMid ? '#d69a38' : '#1a1612';
  const hot = isMid ? '#ff8a4a' : '#c83a16';
  const targetCents = Math.max(-50, Math.min(50, cents ?? 0));
  const angle = targetCents / 50 * 55;
  const needleRef = React.useRef(null);
  const aRef = React.useRef(0);
  const vRef = React.useRef(0);
  const kRef = React.useRef(springK);
  const dRef = React.useRef(springD);
  React.useEffect(() => {
    kRef.current = springK;
  }, [springK]);
  React.useEffect(() => {
    dRef.current = springD;
  }, [springD]);
  // Стрелка вращается напрямую через DOM-атрибут (без setState),
  // RAF-цикл останавливается когда пружина затухла — иначе весь SVG
  // пересобирался бы 60 раз в секунду даже в покое.
  React.useEffect(() => {
    let raf;
    const tick = () => {
      const dx = angle - aRef.current;
      vRef.current = (vRef.current + dx * kRef.current) * dRef.current;
      aRef.current += vRef.current;
      if (Math.abs(dx) < 0.01 && Math.abs(vRef.current) < 0.01) {
        aRef.current = angle;
        vRef.current = 0;
        needleRef.current?.setAttribute('transform', `rotate(${angle} 500 480)`);
        return;
      }
      needleRef.current?.setAttribute('transform', `rotate(${aRef.current} 500 480)`);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [angle]);
  const bgTop = isMid ? '#1a3550' : '#f4ead0';
  const bgMid = isMid ? '#1a3550' : '#ead9a8';
  const bgBot = isMid ? '#1a3550' : '#d4bf86';
  const cx = 500,
    cy = 480,
    r = 380;
  const ticks = [];
  for (let v = -50; v <= 50; v += 5) {
    const isMajor = v % 10 === 0;
    const ang = v / 50 * 55;
    const rad = (ang - 90) * Math.PI / 180;
    const len = isMajor ? 24 : 14;
    const w = isMajor ? 2.4 : 1.4;
    const x1 = cx + Math.cos(rad) * r;
    const y1 = cy + Math.sin(rad) * r;
    const x2 = cx + Math.cos(rad) * (r - len);
    const y2 = cy + Math.sin(rad) * (r - len);
    const inHot = v >= 20;
    ticks.push(/*#__PURE__*/React.createElement("line", {
      key: 't' + v,
      x1: x1,
      y1: y1,
      x2: x2,
      y2: y2,
      stroke: inHot ? hot : ink,
      strokeWidth: w,
      opacity: isMid && !inHot ? 0.82 : 1
    }));
    if (isMajor) {
      // крайние ±5 — глубже к центру: в ландшафте slice-кроп срезает бока
      const labelR = Math.abs(v) === 50 ? r - 68 : r - 50;
      const lx = cx + Math.cos(rad) * labelR;
      const ly = cy + Math.sin(rad) * labelR;
      ticks.push(/*#__PURE__*/React.createElement("text", {
        key: 'l' + v,
        x: lx,
        y: ly,
        textAnchor: "middle",
        dominantBaseline: "middle",
        fill: inHot ? hot : ink,
        opacity: isMid && !inHot ? 0.9 : 1,
        fontFamily: "'Helvetica Neue', sans-serif",
        fontWeight: v === 0 ? 700 : 600,
        fontSize: v === 0 ? 44 : 34,
        transform: `rotate(${ang},${lx},${ly})`
      }, v === 0 ? '0' : v > 0 ? '+' + v / 10 : v / 10));
    }
  }
  const arcPath = (rr, fA, tA) => {
    const a1 = (fA - 90) * Math.PI / 180;
    const a2 = (tA - 90) * Math.PI / 180;
    return `M ${cx + Math.cos(a1) * rr} ${cy + Math.sin(a1) * rr} A ${rr} ${rr} 0 0 1 ${cx + Math.cos(a2) * rr} ${cy + Math.sin(a2) * rr}`;
  };

  // Горизонтальный индикатор:
  //  • в нуле — одна сплошная красная линия (locked)
  //  • при расстройстве полосы разъезжаются от центра к краям, становятся голубыми
  const absC = Math.min(50, Math.abs(targetCents));
  const locked = signal && inTune;
  const hasStableRead = signal && readingReady;
  // прогресс расстройки: 0 = в нуле, 1 = край
  const detune = absC / 50;
  // в lock — полосы НЕ смыкаются полностью, оставляем зазор для разряда.
  // Предлоковую ширину ограничиваем 44% (не даём разъехаться до самого
  // центра у нуля) — иначе перед локом полосы прыгают к центру и тут же
  // отскакивают на 42%. Так подход к локу плавный, без «дёрганья».
  const barW = locked ? 42 : hasStableRead ? Math.min(50 - detune * 36, 44) : 14;
  // ширина «коридора» разряда между концами полос (в % от шкалы)
  const sparkGap = locked ? 100 - barW * 2 : 0;
  return /*#__PURE__*/React.createElement("div", {
    className: "m-vu"
  }, /*#__PURE__*/React.createElement("div", {
    className: `m-hbar ${locked ? 'locked' : ''}`
  }, /*#__PURE__*/React.createElement("div", {
    className: "m-hbar-track"
  }), /*#__PURE__*/React.createElement("div", {
    className: "m-hbar-left",
    style: {
      width: `${barW}%`
    }
  }), /*#__PURE__*/React.createElement("div", {
    className: "m-hbar-right",
    style: {
      width: `${barW}%`
    }
  }), /*#__PURE__*/React.createElement("div", {
    className: "m-hbar-spark-glow",
    style: {
      width: `${Math.max(sparkGap * 1.4, 18)}%`
    }
  }), /*#__PURE__*/React.createElement("div", {
    className: "m-hbar-terminal left"
  }), /*#__PURE__*/React.createElement("div", {
    className: "m-hbar-terminal right"
  }), /*#__PURE__*/React.createElement("div", {
    className: "m-hbar-spark",
    style: {
      width: `${sparkGap}%`
    }
  }, /*#__PURE__*/React.createElement("svg", {
    viewBox: "0 0 100 60",
    preserveAspectRatio: "none"
  }, /*#__PURE__*/React.createElement("path", {
    className: "m-hbar-bolt-glow",
    d: "M 0 30 L 12 18 L 22 38 L 32 14 L 44 42 L 56 16 L 68 40 L 78 20 L 90 38 L 100 30"
  }), /*#__PURE__*/React.createElement("path", {
    className: "m-hbar-bolt",
    d: "M 0 30 L 12 18 L 22 38 L 32 14 L 44 42 L 56 16 L 68 40 L 78 20 L 90 38 L 100 30"
  }), /*#__PURE__*/React.createElement("path", {
    className: "m-hbar-bolt-branch",
    d: "M 22 38 L 28 50 L 33 46"
  }), /*#__PURE__*/React.createElement("path", {
    className: "m-hbar-bolt-branch",
    d: "M 44 42 L 48 54 L 52 50"
  }), /*#__PURE__*/React.createElement("path", {
    className: "m-hbar-bolt-branch",
    d: "M 32 14 L 36 4  L 40 8"
  }), /*#__PURE__*/React.createElement("path", {
    className: "m-hbar-bolt-branch",
    d: "M 68 40 L 72 52 L 76 48"
  }), /*#__PURE__*/React.createElement("path", {
    className: "m-hbar-bolt-branch",
    d: "M 56 16 L 60 6  L 64 10"
  }), /*#__PURE__*/React.createElement("path", {
    className: "m-hbar-bolt-branch",
    d: "M 78 20 L 82 8  L 86 12"
  }))), /*#__PURE__*/React.createElement("div", {
    className: "m-hbar-lock"
  }), /*#__PURE__*/React.createElement("div", {
    className: "m-hbar-center"
  })), /*#__PURE__*/React.createElement("div", {
    className: "m-vu-lamp",
    style: {
      opacity: lampOn ? isMid ? 0 : 1 : 0.1,
      background: `radial-gradient(ellipse at 50% 0%, ${lampColor}cc 0%, ${lampColor}55 25%, transparent 60%)`
    }
  }), /*#__PURE__*/React.createElement("div", {
    className: "m-vu-glare"
  }), /*#__PURE__*/React.createElement("svg", {
    viewBox: "0 0 1000 560",
    className: "m-vu-svg",
    preserveAspectRatio: "xMidYMid slice"
  }, /*#__PURE__*/React.createElement("defs", null, /*#__PURE__*/React.createElement("linearGradient", {
    id: "mScaleBg",
    x1: "0",
    y1: "0",
    x2: "0",
    y2: "1"
  }, /*#__PURE__*/React.createElement("stop", {
    offset: "0%",
    stopColor: bgTop
  }), /*#__PURE__*/React.createElement("stop", {
    offset: "50%",
    stopColor: bgMid
  }), /*#__PURE__*/React.createElement("stop", {
    offset: "100%",
    stopColor: bgBot
  })), /*#__PURE__*/React.createElement("radialGradient", {
    id: "mLampGlow",
    cx: "50%",
    cy: "0%",
    r: "70%"
  }, /*#__PURE__*/React.createElement("stop", {
    offset: "0%",
    stopColor: lampColor,
    stopOpacity: "0.45"
  }), /*#__PURE__*/React.createElement("stop", {
    offset: "40%",
    stopColor: lampColor,
    stopOpacity: "0.15"
  }), /*#__PURE__*/React.createElement("stop", {
    offset: "100%",
    stopColor: lampColor,
    stopOpacity: "0"
  }))), /*#__PURE__*/React.createElement("rect", {
    width: "1000",
    height: "560",
    fill: "url(#mScaleBg)"
  }), lampOn && !isMid && /*#__PURE__*/React.createElement("rect", {
    width: "1000",
    height: "560",
    fill: "url(#mLampGlow)"
  }), /*#__PURE__*/React.createElement("path", {
    d: arcPath(r, -55, 55),
    fill: "none",
    stroke: ink,
    strokeWidth: "1.5"
  }), /*#__PURE__*/React.createElement("path", {
    d: arcPath(r + 5, 20, 55),
    fill: "none",
    stroke: hot,
    strokeWidth: "6"
  }), ticks, /*#__PURE__*/React.createElement("text", {
    x: cx,
    y: cy - 50,
    textAnchor: "middle",
    fontFamily: "'Helvetica Neue', sans-serif",
    fontSize: "14",
    letterSpacing: "3",
    fill: ink,
    opacity: "0.7"
  }, "CENTS \xB7 \xD710"), /*#__PURE__*/React.createElement("text", {
    x: cx - 250,
    y: cy - 8,
    textAnchor: "start",
    fontFamily: "'Times New Roman', serif",
    fontStyle: "italic",
    fontSize: "58",
    fill: ink
  }, "GR-100"), /*#__PURE__*/React.createElement("g", {
    ref: needleRef,
    transform: `rotate(${aRef.current} ${cx} ${cy})`
  }, /*#__PURE__*/React.createElement("line", {
    x1: cx,
    y1: cy,
    x2: cx,
    y2: cy + 50,
    stroke: needleInk,
    strokeWidth: "5",
    strokeLinecap: "round"
  }), /*#__PURE__*/React.createElement("circle", {
    cx: cx,
    cy: cy + 50,
    r: "9",
    fill: needleInk
  }), /*#__PURE__*/React.createElement("line", {
    x1: cx,
    y1: cy,
    x2: cx,
    y2: cy - r + 18,
    stroke: needleInk,
    strokeWidth: "4",
    strokeLinecap: "round"
  }), /*#__PURE__*/React.createElement("polygon", {
    points: `${cx - 5.5},${cy - r + 30} ${cx + 5.5},${cy - r + 30} ${cx},${cy - r + 10}`,
    fill: needleInk
  })), /*#__PURE__*/React.createElement("circle", {
    cx: cx,
    cy: cy,
    r: "18",
    fill: pivotInk
  }), /*#__PURE__*/React.createElement("circle", {
    cx: cx,
    cy: cy,
    r: "4",
    fill: "#0a0807"
  })), /*#__PURE__*/React.createElement("div", {
    className: "m-vu-bezel"
  }));
}

// ─── Mobile shell ───────────────────────────────────────────────────
function MobileTuner({
  initialTheme = 'cream',
  initialActive = 0,
  initialCents = -8,
  signal = true,
  inTune = false,
  readingReady = false,
  onEngageMic = null,
  micRunning = false,
  inputFreq = null,
  autoIdx = 0,
  onSettingsChange = null,
  onTuningTargetChange = null,
  micError = false,
  micErrorDetail = ''
}) {
  const saved = React.useRef(mLoadSettings()).current;
  const [theme, setTheme] = React.useState(saved.theme === 'midnight' || saved.theme === 'cream' ? saved.theme : initialTheme);
  const [activeIdx, setActiveIdx] = React.useState(initialActive);
  const [mode, setMode] = React.useState('AUTO');
  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const [promoOpen, setPromoOpen] = React.useState(false);
  const [needleSpeed, setNeedleSpeed] = React.useState(typeof saved.needleSpeed === 'number' ? mClamp(saved.needleSpeed, 0, 1) : 0.5);
  const [sensitivity, setSensitivity] = React.useState(typeof saved.sensitivity === 'number' ? mClamp(saved.sensitivity, 0, 1) : 0.95);
  const [refA, setRefA] = React.useState([432, 440, 442].includes(saved.refA) ? saved.refA : 440);
  React.useEffect(() => {
    mSaveSettings({
      theme,
      needleSpeed,
      sensitivity,
      refA
    });
  }, [theme, needleSpeed, sensitivity, refA]);
  React.useEffect(() => {
    if (mode === 'AUTO' && signal) setActiveIdx(autoIdx);
  }, [autoIdx, mode, signal]);
  React.useEffect(() => {
    onSettingsChange?.({
      needleSpeed,
      sensitivity,
      refA
    });
  }, [needleSpeed, sensitivity, refA]);
  React.useEffect(() => {
    onTuningTargetChange?.({
      mode,
      activeIdx,
      refA
    });
  }, [mode, activeIdx, refA]);
  const lampColor = theme === 'midnight' ? '#a4d8ff' : '#ffb24a';
  const s = M_STRINGS[activeIdx];
  const cents = initialCents;
  const readoutLocked = signal && inTune;
  const targetFreq = s.freq * mRefScale(refA);
  const freq = signal && inputFreq ? inputFreq : targetFreq * Math.pow(2, cents / 1200);
  const blockLogoNativeMenu = e => {
    e.preventDefault();
    e.stopPropagation();
  };
  return /*#__PURE__*/React.createElement("div", {
    className: `m-shell theme-${theme}`
  }, /*#__PURE__*/React.createElement("div", {
    className: "m-safe-top"
  }), /*#__PURE__*/React.createElement("div", {
    className: "m-top"
  }, /*#__PURE__*/React.createElement("div", {
    className: "m-top-logo",
    onClick: () => setTheme(t => t === 'midnight' ? 'cream' : 'midnight')
  }, /*#__PURE__*/React.createElement("svg", {
    viewBox: "0 0 32 32",
    width: "20",
    height: "20",
    fill: "none"
  }, (() => {
    const cx = 16,
      cy = 16,
      turns = 3.25,
      steps = 240,
      maxR = 12,
      start = -Math.PI / 2;
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const th = start + t * turns * 2 * Math.PI;
      const r = t * maxR;
      const x = cx + Math.cos(th) * r;
      const y = cy + Math.sin(th) * r;
      pts.push((i === 0 ? 'M' : 'L') + x.toFixed(2) + ' ' + y.toFixed(2));
    }
    return /*#__PURE__*/React.createElement("path", {
      d: pts.join(' '),
      stroke: theme === 'midnight' ? '#2a1a08' : '#2a241a',
      strokeWidth: "2.4",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      fill: "none"
    });
  })())), /*#__PURE__*/React.createElement("div", {
    className: "m-top-lamps"
  }, /*#__PURE__*/React.createElement("div", {
    className: "m-mini-lamp"
  }, /*#__PURE__*/React.createElement("div", {
    className: "m-mini-dot",
    style: {
      background: '#ff5a1f',
      boxShadow: '0 0 6px rgba(255,90,30,0.7), inset 0 0 3px rgba(255,255,255,0.3)'
    }
  }), /*#__PURE__*/React.createElement("div", {
    className: "m-mini-label"
  }, "PWR")), /*#__PURE__*/React.createElement("div", {
    className: "m-mini-lamp"
  }, /*#__PURE__*/React.createElement("div", {
    className: "m-mini-dot",
    style: {
      background: signal ? '#3ad17a' : '#1a1612',
      boxShadow: signal ? '0 0 6px rgba(58,209,122,0.7), inset 0 0 3px rgba(255,255,255,0.3)' : 'inset 0 1px 2px rgba(0,0,0,0.6)'
    }
  }), /*#__PURE__*/React.createElement("div", {
    className: "m-mini-label"
  }, "SIG")), /*#__PURE__*/React.createElement("div", {
    className: "m-mini-lamp"
  }, /*#__PURE__*/React.createElement("div", {
    className: "m-mini-dot",
    style: {
      background: inTune ? '#3ad17a' : '#1a1612',
      boxShadow: inTune ? '0 0 8px rgba(58,209,122,0.9), inset 0 0 3px rgba(255,255,255,0.4)' : 'inset 0 1px 2px rgba(0,0,0,0.6)'
    }
  }), /*#__PURE__*/React.createElement("div", {
    className: "m-mini-label"
  }, "LCK"))), /*#__PURE__*/React.createElement("div", {
    className: "m-ref-pill",
    onClick: () => setSettingsOpen(true)
  }, /*#__PURE__*/React.createElement("div", {
    className: "m-ref-pill-label"
  }, "REF \xB7 A"), /*#__PURE__*/React.createElement("div", {
    className: "m-ref-pill-val"
  }, refA, " Hz"))), /*#__PURE__*/React.createElement(MobileVU, {
    cents: cents,
    theme: theme,
    lampColor: lampColor,
    lampOn: true,
    inTune: inTune,
    signal: signal,
    readingReady: readingReady,
    springK: 0.02 + needleSpeed * 0.16,
    springD: 0.94 - needleSpeed * 0.12
  }), /*#__PURE__*/React.createElement("div", {
    className: "m-readout"
  }, /*#__PURE__*/React.createElement("div", {
    className: "m-readout-cell note"
  }, /*#__PURE__*/React.createElement("div", {
    className: "m-readout-label"
  }, "NOTE"), /*#__PURE__*/React.createElement("div", {
    className: "m-readout-note"
  }, s.note, /*#__PURE__*/React.createElement("span", {
    className: "oct"
  }, s.octave))), /*#__PURE__*/React.createElement("div", {
    className: "m-readout-cell"
  }, /*#__PURE__*/React.createElement("div", {
    className: "m-readout-label"
  }, "FREQ \xB7 Hz"), /*#__PURE__*/React.createElement("div", {
    className: "m-readout-mono"
  }, freq.toFixed(2))), /*#__PURE__*/React.createElement("div", {
    className: `m-readout-cell cents ${readoutLocked ? 'locked' : ''}`
  }, /*#__PURE__*/React.createElement("div", {
    className: "m-readout-label"
  }, "CENTS"), /*#__PURE__*/React.createElement("div", {
    className: "m-readout-mono"
  }, cents > 0 ? '+' : cents < 0 ? '−' : '', Math.abs(cents), /*#__PURE__*/React.createElement("span", null, "\xA2")))), /*#__PURE__*/React.createElement("div", {
    className: "m-strings-section"
  }, /*#__PURE__*/React.createElement("div", {
    className: "m-strings-head"
  }, /*#__PURE__*/React.createElement("div", {
    className: "m-mode-row"
  }, /*#__PURE__*/React.createElement("button", {
    className: `m-mode-btn ${mode === 'AUTO' ? 'on' : ''}`,
    onClick: () => setMode('AUTO')
  }, "AUTO"), /*#__PURE__*/React.createElement("button", {
    className: `m-mode-btn ${mode === 'MANUAL' ? 'on' : ''}`,
    onClick: () => setMode('MANUAL')
  }, "MANUAL")), /*#__PURE__*/React.createElement("div", {
    className: "m-tuning-label"
  }, "STD \xB7 E A D G B E")), /*#__PURE__*/React.createElement("div", {
    className: "m-strings-row"
  }, M_STRINGS.map((str, i) => {
    const isActive = i === activeIdx && (mode === 'MANUAL' || signal);
    return /*#__PURE__*/React.createElement("button", {
      key: i,
      className: "m-string-btn",
      onClick: () => {
        setActiveIdx(i);
        setMode('MANUAL');
      }
    }, /*#__PURE__*/React.createElement("div", {
      className: "m-lamp-cap"
    }, /*#__PURE__*/React.createElement("div", {
      className: "m-lamp",
      style: {
        opacity: isActive ? 1 : 0.1,
        background: isActive ? `radial-gradient(circle at 50% 40%, #fff 0%, ${lampColor} 35%, ${lampColor}88 65%, transparent 100%)` : `radial-gradient(circle at 50% 40%, ${lampColor}66 0%, ${lampColor}22 60%, transparent 100%)`,
        boxShadow: isActive ? `0 0 16px 3px ${lampColor}cc, 0 0 32px 8px ${lampColor}55` : 'none'
      }
    }), isActive && inTune && /*#__PURE__*/React.createElement("div", {
      className: "m-lamp-tune"
    })), /*#__PURE__*/React.createElement("div", {
      className: "m-string-plate"
    }, /*#__PURE__*/React.createElement("div", {
      className: "m-string-num"
    }, str.name), /*#__PURE__*/React.createElement("div", {
      className: "m-string-note"
    }, str.note, /*#__PURE__*/React.createElement("span", {
      className: "oct"
    }, str.octave))));
  }))), /*#__PURE__*/React.createElement("div", {
    className: "m-marquee",
    "aria-label": "GEN RUBIT DESIGN"
  }, /*#__PURE__*/React.createElement("div", {
    className: "m-marquee-track"
  }, Array.from({
    length: 8
  }).map((_, i) => /*#__PURE__*/React.createElement("span", {
    key: i
  }, 'GEN\u00a0RUBIT\u00a0DESIGN'.split('').map((ch, j) => /*#__PURE__*/React.createElement("span", {
    key: j,
    className: "m-g-ch",
    style: {
      animationDelay: `${(i * 13 + j * 7) % 50 * 0.13}s`,
      animationDuration: `${3 + (i * 3 + j) % 7 * 0.4}s`
    }
  }, ch === ' ' ? '\u00a0' : ch)), /*#__PURE__*/React.createElement("span", {
    className: "m-g-ch sep"
  }, "\xA0\xB7\xA0"))))), /*#__PURE__*/React.createElement("div", {
    className: "m-dock"
  }, /*#__PURE__*/React.createElement("button", {
    className: "m-icon-btn m-logo-btn",
    title: "Gen Rubit",
    "aria-label": "Open Gen Rubit",
    onClick: () => setPromoOpen(true),
    onContextMenu: blockLogoNativeMenu
  }), /*#__PURE__*/React.createElement("button", {
    className: `m-mic-btn ${micRunning ? 'running' : ''} ${!micRunning && micError ? 'error' : ''}`,
    onClick: onEngageMic
  }, /*#__PURE__*/React.createElement("span", {
    className: "m-mic-dot"
  }), micRunning ? 'STOP MIC' : micError ? 'MIC BLOCKED' : 'ENGAGE MIC'), /*#__PURE__*/React.createElement("button", {
    className: "m-icon-btn",
    title: "Settings",
    onClick: () => setSettingsOpen(true)
  }, /*#__PURE__*/React.createElement("svg", {
    viewBox: "0 0 24 24",
    width: "22",
    height: "22",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.8",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, /*#__PURE__*/React.createElement("circle", {
    cx: "12",
    cy: "12",
    r: "3"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
  })))), !micRunning && micError && micErrorDetail && /*#__PURE__*/React.createElement("div", {
    className: "m-mic-error-detail"
  }, micErrorDetail), /*#__PURE__*/React.createElement("div", {
    className: "m-safe-bottom"
  }), settingsOpen && /*#__PURE__*/React.createElement("div", {
    className: "m-settings-overlay",
    onClick: () => setSettingsOpen(false)
  }, /*#__PURE__*/React.createElement("div", {
    className: "m-settings-sheet",
    onClick: e => e.stopPropagation()
  }, /*#__PURE__*/React.createElement("div", {
    className: "m-settings-handle"
  }), /*#__PURE__*/React.createElement("div", {
    className: "m-settings-title"
  }, "SETTINGS"), /*#__PURE__*/React.createElement("div", {
    className: "m-settings-row"
  }, /*#__PURE__*/React.createElement("div", {
    className: "m-settings-label"
  }, "NEEDLE RESPONSE"), /*#__PURE__*/React.createElement("div", {
    className: "m-settings-slider-row"
  }, /*#__PURE__*/React.createElement("span", {
    className: "m-settings-hint"
  }, "SMOOTH"), /*#__PURE__*/React.createElement("input", {
    className: "m-settings-slider",
    type: "range",
    min: "0",
    max: "1",
    step: "0.05",
    value: needleSpeed,
    onChange: e => setNeedleSpeed(+e.target.value)
  }), /*#__PURE__*/React.createElement("span", {
    className: "m-settings-hint"
  }, "FAST"))), /*#__PURE__*/React.createElement("div", {
    className: "m-settings-row"
  }, /*#__PURE__*/React.createElement("div", {
    className: "m-settings-label"
  }, "SENSITIVITY"), /*#__PURE__*/React.createElement("div", {
    className: "m-settings-slider-row"
  }, /*#__PURE__*/React.createElement("span", {
    className: "m-settings-hint"
  }, "LOW"), /*#__PURE__*/React.createElement("input", {
    className: "m-settings-slider",
    type: "range",
    min: "0",
    max: "1",
    step: "0.05",
    value: sensitivity,
    onChange: e => setSensitivity(+e.target.value)
  }), /*#__PURE__*/React.createElement("span", {
    className: "m-settings-hint"
  }, "HIGH"))), /*#__PURE__*/React.createElement("div", {
    className: "m-settings-row"
  }, /*#__PURE__*/React.createElement("div", {
    className: "m-settings-label"
  }, "REF \xB7 A"), /*#__PURE__*/React.createElement("div", {
    className: "m-settings-pills"
  }, [432, 440, 442].map(hz => /*#__PURE__*/React.createElement("button", {
    key: hz,
    className: `m-settings-pill ${refA === hz ? 'on' : ''}`,
    onClick: () => setRefA(hz)
  }, hz, " Hz")))), /*#__PURE__*/React.createElement("a", {
    className: "m-settings-privacy",
    href: "https://genfreemix.github.io/privacy.html",
    target: "_blank",
    rel: "noopener noreferrer"
  }, "PRIVACY POLICY"), /*#__PURE__*/React.createElement("button", {
    className: "m-settings-close",
    onClick: () => setSettingsOpen(false)
  }, "CLOSE"))), promoOpen && /*#__PURE__*/React.createElement("div", {
    className: "m-promo-overlay",
    onClick: () => setPromoOpen(false)
  }, /*#__PURE__*/React.createElement("div", {
    className: "m-promo-sheet",
    onClick: e => e.stopPropagation()
  }, /*#__PURE__*/React.createElement("div", {
    className: "m-settings-handle"
  }), /*#__PURE__*/React.createElement("div", {
    className: "m-promo-head"
  }, /*#__PURE__*/React.createElement("div", {
    className: "m-promo-mark"
  }), /*#__PURE__*/React.createElement("span", {
    className: "m-promo-waves",
    "aria-hidden": "true"
  }, /*#__PURE__*/React.createElement("i", null), /*#__PURE__*/React.createElement("i", null), /*#__PURE__*/React.createElement("i", null)), /*#__PURE__*/React.createElement("div", {
    className: "m-promo-title"
  }, "GEN RUBIT APPS")), /*#__PURE__*/React.createElement("a", {
    className: "m-promo-feature",
    href: "https://www.rustore.ru/catalog/app/ru.genrubit.vinyldoku",
    target: "_blank",
    rel: "noopener noreferrer"
  }, /*#__PURE__*/React.createElement("span", {
    className: "m-promo-icon",
    "aria-hidden": "true"
  }, /*#__PURE__*/React.createElement("img", {
    className: "m-promo-disc",
    src: "assets/vd-disc.png",
    alt: "",
    width: "1254",
    height: "1254"
  }), /*#__PURE__*/React.createElement("img", {
    className: "m-promo-foreground",
    src: "assets/vd-foreground.png",
    alt: "",
    width: "1254",
    height: "1254"
  })), /*#__PURE__*/React.createElement("div", {
    className: "m-promo-details"
  }, /*#__PURE__*/React.createElement("div", {
    className: "m-promo-product"
  }, "Vinyl Doku"), /*#__PURE__*/React.createElement("div", {
    className: "m-promo-description"
  }, "\u0420\u0435\u0448\u0430\u0439\u0442\u0435 \u0433\u043E\u043B\u043E\u0432\u043E\u043B\u043E\u043C\u043A\u0438 \u0441 \u0431\u043B\u043E\u043A\u0430\u043C\u0438, \u043E\u0442\u043A\u0440\u044B\u0432\u0430\u0439\u0442\u0435 \u043E\u0431\u043B\u043E\u0436\u043A\u0438 \u0430\u043B\u044C\u0431\u043E\u043C\u043E\u0432 \u0438 \u0443\u0437\u043D\u0430\u0432\u0430\u0439\u0442\u0435 \u0438\u0445 \u0438\u0441\u0442\u043E\u0440\u0438\u0438."), /*#__PURE__*/React.createElement("div", {
    className: "m-promo-copy"
  }, "\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u0432 RuStore \u2197"))), /*#__PURE__*/React.createElement("button", {
    className: "m-settings-close",
    onClick: () => setPromoOpen(false)
  }, "CLOSE"))));
}

// ─── Pitch detection (McLeod Pitch Method) ──────────────────────────
// Подготовка общих данных МПМ: окно Ханна, RMS и лениво считаемая
// NSDF — её переиспользуют оба детектора (общий и таргетный),
// чтобы тяжёлая автокорреляция считалась один раз на буфер.
function mPrepareNsdf(buf, sampleRate) {
  const N = buf.length;
  let mean = 0;
  for (let i = 0; i < N; i++) mean += buf[i];
  mean /= N;
  let rms = 0;
  const x = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1));
    const v = (buf[i] - mean) * w;
    x[i] = v;
    rms += v * v;
  }
  rms = Math.sqrt(rms / N);

  // Диапазон поиска: только гитарные частоты 70–420 Гц
  const tauMin = Math.floor(sampleRate / 430);
  const tauMax = Math.min(Math.ceil(sampleRate / 65), N - 2);
  let nsdf = null;
  return {
    rms,
    tauMin,
    tauMax,
    sampleRate,
    get nsdf() {
      if (!nsdf) {
        // Префиксные суммы квадратов для быстрого вычисления m'(τ)
        const prefix = new Float64Array(N + 1);
        for (let i = 0; i < N; i++) prefix[i + 1] = prefix[i] + x[i] * x[i];
        const totalSq = prefix[N];

        // NSDF(τ) = 2·r(τ) / m'(τ) — нормализованная функция (МПМ)
        nsdf = new Float32Array(tauMax - tauMin + 1);
        for (let tau = tauMin; tau <= tauMax; tau++) {
          let r = 0;
          const len = N - tau;
          for (let j = 0; j < len; j++) r += x[j] * x[j + tau];
          const m = prefix[len] + totalSq - prefix[tau];
          nsdf[tau - tauMin] = m > 1e-10 ? 2 * r / m : 0;
        }
      }
      return nsdf;
    }
  };
}
function detectPitch(prep, rmsThreshold, {
  preferEarly = true,
  minPeak = 0.48
} = {}) {
  if (prep.rms < rmsThreshold) return null;
  const {
    nsdf,
    tauMin,
    sampleRate,
    rms
  } = prep;

  // Находим все локальные максимумы
  let peakMax = 0;
  const peaks = [];
  for (let i = 1; i < nsdf.length - 1; i++) {
    if (nsdf[i] > nsdf[i - 1] && nsdf[i] >= nsdf[i + 1]) {
      if (nsdf[i] > peakMax) peakMax = nsdf[i];
      peaks.push(i);
    }
  }
  if (peaks.length === 0 || peakMax < minPeak) return null;
  let T0 = -1;
  if (preferEarly) {
    // Берём ранний устойчивый пик: на низких струнах фундаментал часто слабее обертонов.
    for (const p of peaks) {
      if (nsdf[p] >= 0.62 * peakMax && nsdf[p] >= 0.36) {
        T0 = p;
        break;
      }
    }
  } else {
    for (const p of peaks) {
      if (nsdf[p] >= peakMax) {
        T0 = p;
        break;
      }
    }
  }
  if (T0 < 1 || T0 >= nsdf.length - 1) return null;
  const tau = T0 + tauMin;
  const clarity = nsdf[T0];

  // Параболическая интерполяция для точности до доли сэмпла
  const idx = tau - tauMin;
  const y1 = nsdf[idx - 1],
    y2 = nsdf[idx],
    y3 = nsdf[idx + 1];
  const a = (y1 + y3 - 2 * y2) / 2;
  const b = (y3 - y1) / 2;
  let tFine = tau;
  if (Math.abs(a) > 1e-12) tFine -= b / (2 * a);
  const freq = sampleRate / tFine;
  if (!Number.isFinite(freq) || freq < 65 || freq > 430) return null;
  return {
    freq,
    clarity,
    rms
  };
}
function detectPitchForTarget(prep, rmsThreshold, targetFreq, {
  maxHarmonic = 4,
  centsRange = 140
} = {}) {
  if (prep.rms < rmsThreshold) return null;
  const {
    nsdf,
    tauMin,
    tauMax,
    sampleRate,
    rms
  } = prep;
  let best = null;
  for (let harmonic = 1; harmonic <= maxHarmonic; harmonic++) {
    const expected = targetFreq * harmonic;
    const minFreq = expected / Math.pow(2, centsRange / 1200);
    const maxFreq = expected * Math.pow(2, centsRange / 1200);
    const fromTau = Math.max(tauMin + 1, Math.floor(sampleRate / maxFreq));
    const toTau = Math.min(tauMax - 1, Math.ceil(sampleRate / minFreq));
    let peakIdx = -1;
    let peakVal = 0;
    for (let tau = fromTau; tau <= toTau; tau++) {
      const i = tau - tauMin;
      const v = nsdf[i];
      const isPeak = v >= nsdf[i - 1] && v >= nsdf[i + 1];
      if (isPeak && v > peakVal) {
        peakVal = v;
        peakIdx = i;
      }
    }
    if (peakIdx < 1 || peakVal < 0.26) continue;
    const y1 = nsdf[peakIdx - 1],
      y2 = nsdf[peakIdx],
      y3 = nsdf[peakIdx + 1];
    const a = (y1 + y3 - 2 * y2) / 2;
    const b = (y3 - y1) / 2;
    let tauFine = peakIdx + tauMin;
    if (Math.abs(a) > 1e-12) tauFine -= b / (2 * a);
    const heardFreq = sampleRate / tauFine;
    const correctedFreq = heardFreq / harmonic;
    const cents = 1200 * Math.log2(correctedFreq / targetFreq);
    if (!Number.isFinite(cents) || Math.abs(cents) > centsRange) continue;
    const score = Math.abs(cents) - peakVal * 22 + (harmonic - 1) * 6;
    if (!best || score < best.score) {
      best = {
        freq: correctedFreq,
        heardFreq,
        cents,
        clarity: peakVal,
        rms,
        harmonic,
        score
      };
    }
  }
  return best;
}

// ─── Калибровка шума ─────────────────────────────────────────────────
// NF_MARGIN — во сколько раз сигнал должен превышать уровень шума, чтобы
//             считаться струной (иначе — фон, игнорируем). Этот же порог
//             ловит глушение струны: rms упал ниже → мгновенный сброс.
const NF_MARGIN = 2.2;

// ─── TunerApp — обёртка с аудио-движком ─────────────────────────────
function TunerApp() {
  const [micRunning, setMicRunning] = React.useState(false);
  const [micError, setMicError] = React.useState(false);
  const [micErrorDetail, setMicErrorDetail] = React.useState('');
  const [cents, setCents] = React.useState(0);
  const [inputFreq, setInputFreq] = React.useState(null);
  const [signal, setSignal] = React.useState(false);
  const [inTune, setInTune] = React.useState(false);
  const [lockReady, setLockReady] = React.useState(false);
  const [readingReady, setReadingReady] = React.useState(false);
  const [autoIdx, setAutoIdx] = React.useState(0);
  const audioRef = React.useRef(null);
  const startingRef = React.useRef(false);
  const lockRef = React.useRef({
    holdUntil: 0,
    engaged: false,
    outCount: 0
  });
  const stableRef = React.useRef({
    history: [],
    candidate: 0,
    votes: 0,
    silenceCount: 0,
    smoothCents: 0,
    lastTrebleAt: 0,
    pendingIdx: -1,
    pendingCount: 0
  });
  // Плавающий уровень тишины помещения (быстро вниз, медленно вверх) —
  // база для адаптивного порога и детекта глушения струны.
  const envRef = React.useRef({
    noiseFloor: 0
  });
  const paramsRef = React.useRef({
    rmsThreshold: 0.0007,
    emaAlpha: 0.31,
    refA: 440,
    mode: 'AUTO',
    activeIdx: 0
  });
  function releaseAudioHandle(handle) {
    if (!handle) return;
    if (handle.stopped) {
      clearTimeout(handle.timerId);
      return;
    }
    handle.stopped = true;
    if (handle.timerId) {
      clearTimeout(handle.timerId);
      handle.timerId = null;
    }
    [handle.source, handle.inputGain, handle.analyser].forEach(node => {
      try {
        node?.disconnect?.();
      } catch (_) {}
    });
    try {
      handle.stream?.getTracks?.().forEach(track => track.stop());
    } catch (_) {}
    try {
      if (handle.actx && handle.actx.state !== 'closed') {
        const closePromise = handle.actx.close();
        closePromise?.catch?.(() => {});
      }
    } catch (_) {}
  }
  function stopMic({
    resetState = true
  } = {}) {
    const handle = audioRef.current;
    audioRef.current = null;
    releaseAudioHandle(handle);
    startingRef.current = false;
    stableRef.current.history = [];
    stableRef.current.silenceCount = 0;
    stableRef.current.votes = 0;
    stableRef.current.smoothCents = 0;
    lockRef.current.holdUntil = 0;
    lockRef.current.engaged = false;
    envRef.current.noiseFloor = 0;
    if (!resetState) return;
    setMicRunning(false);
    setSignal(false);
    setInTune(false);
    setLockReady(false);
    setReadingReady(false);
    setInputFreq(null);
    setCents(0);
  }
  React.useEffect(() => {
    const stopOnPageHide = () => stopMic();
    const stopOnHidden = () => {
      if (document.hidden) stopMic();
    };
    window.addEventListener('pagehide', stopOnPageHide);
    document.addEventListener('visibilitychange', stopOnHidden);
    return () => {
      window.removeEventListener('pagehide', stopOnPageHide);
      document.removeEventListener('visibilitychange', stopOnHidden);
      stopMic({
        resetState: false
      });
    };
  }, []);
  function handleSettingsChange({
    needleSpeed,
    sensitivity,
    refA
  }) {
    // широкий диапазон, чтобы слайдер был реально заметен:
    // SMOOTH ≈ 0.06 (вязкая стрелка), FAST ≈ 0.56 (почти сырой замер)
    paramsRef.current.emaAlpha = 0.06 + needleSpeed * 0.5;
    paramsRef.current.rmsThreshold = 0.008 - sensitivity * 0.0077;
    paramsRef.current.refA = refA;
  }
  function handleTuningTargetChange({
    mode,
    activeIdx,
    refA
  }) {
    if (paramsRef.current.mode !== mode || paramsRef.current.activeIdx !== activeIdx || paramsRef.current.refA !== refA) {
      stableRef.current.history = [];
      stableRef.current.candidate = activeIdx;
      stableRef.current.votes = 0;
      stableRef.current.smoothCents = cents;
      lockRef.current.holdUntil = 0;
      lockRef.current.engaged = false;
      setInTune(false);
      setLockReady(false);
      setReadingReady(false);
    }
    paramsRef.current.mode = mode;
    paramsRef.current.activeIdx = activeIdx;
    paramsRef.current.refA = refA;
  }
  function tick(analyser, sampleRate) {
    const handle = audioRef.current;
    if (!handle || handle.stopped || document.hidden) return;
    const buf = handle.buf;
    analyser.getFloatTimeDomainData(buf);
    const prepLong = mPrepareNsdf(buf, sampleRate);
    const shortStart = Math.max(0, buf.length - 4096);
    const prepShort = mPrepareNsdf(buf.subarray(shortStart), sampleRate);

    // ── Калибровка уровня шума ────────────────────────────────────────
    // Плавающий noiseFloor быстро опускается к тишине и медленно растёт,
    // отслеживая реальный фон помещения. Эффективный порог берём как
    // максимум из пользовательской чувствительности и (шум × запас) —
    // так фон отсекается, а к явному звуку струны чувствительность
    // остаётся высокой. Этот же порог служит детектором глушения струны.
    const env = envRef.current;
    const frameRms = prepLong.rms;
    const transientRms = prepShort.rms; // короткое окно — отзывчивее на затухание
    if (env.noiseFloor === 0 || frameRms < env.noiseFloor) env.noiseFloor = frameRms;else env.noiseFloor += (frameRms - env.noiseFloor) * 0.0006;
    const floorGate = Math.max(paramsRef.current.rmsThreshold, env.noiseFloor * NF_MARGIN);
    const pitchLong = detectPitch(prepLong, floorGate, {
      preferEarly: true,
      minPeak: 0.48
    });
    const heldIdx = paramsRef.current.mode === 'MANUAL' ? paramsRef.current.activeIdx : stableRef.current.candidate;
    const trebleTail = heldIdx >= 4 || Date.now() - stableRef.current.lastTrebleAt < 900;
    const pitchShort = detectPitch(prepShort, floorGate * (trebleTail ? 0.48 : 0.85), {
      preferEarly: false,
      minPeak: trebleTail ? 0.28 : 0.42
    });
    const refScale = mRefScale(paramsRef.current.refA);
    const manualTargetIdx = paramsRef.current.activeIdx;
    const manualTargetFreq = M_STRINGS[manualTargetIdx].freq * refScale;
    const manualLong = paramsRef.current.mode === 'MANUAL' ? detectPitchForTarget(prepLong, floorGate * 0.72, manualTargetFreq, {
      maxHarmonic: manualTargetIdx >= 4 ? 1 : 4,
      centsRange: manualTargetIdx >= 4 ? 110 : 150
    }) : null;
    const manualShort = paramsRef.current.mode === 'MANUAL' ? detectPitchForTarget(prepShort, floorGate * (manualTargetIdx >= 4 ? 0.42 : 0.7), manualTargetFreq, {
      maxHarmonic: manualTargetIdx >= 4 ? 1 : 4,
      centsRange: manualTargetIdx >= 4 ? 95 : 140
    }) : null;
    const manualPitch = manualShort || manualLong;
    let pitch = pitchLong || pitchShort;
    const manualTrebleGate = paramsRef.current.mode === 'MANUAL' && manualTargetIdx >= 4;
    if (manualPitch) {
      pitch = {
        freq: manualPitch.heardFreq || manualPitch.freq,
        clarity: manualPitch.clarity,
        rms: manualPitch.rms
      };
    } else if (manualTrebleGate) {
      pitch = null;
    }
    if (!pitch) {
      // Кадр без чёткого питча. Различаем два случая:
      //  • громкость ниже порога → струну ЗАГЛУШИЛИ → мгновенный сброс в Idle
      //  • громкость есть, но кадр «шумный» → струна ещё звучит → держим статус
      const muted = transientRms < floorGate;
      if (muted) {
        stableRef.current.silenceCount = Math.min(stableRef.current.silenceCount + 1, 20);
        // сброс через 2 кадра (~110 мс) — ощущается мгновенно, но переживает
        // одиночный провал; при глушении ладонью rms падает сразу
        if (stableRef.current.silenceCount >= 2) {
          stableRef.current.history = [];
          stableRef.current.votes = 0;
          stableRef.current.smoothCents = 0;
          lockRef.current.engaged = false;
          lockRef.current.outCount = 0;
          lockRef.current.holdUntil = 0;
          setInTune(false);
          setLockReady(false);
          setReadingReady(false);
          setSignal(false);
          setInputFreq(null);
          setCents(0);
        }
      }
      // если звук ещё есть (не muted) — ничего не трогаем, ждём чистый кадр
    } else {
      stableRef.current.silenceCount = 0;
      setSignal(true);
      let autoMatch = mNearestStringMatch(pitch.freq, refScale);
      if (heldIdx >= 4 && pitchShort) {
        const heldFreq = M_STRINGS[heldIdx].freq * refScale;
        const heldShort = mCorrectedPitchForString(pitchShort.freq, heldFreq, 1);
        if (Math.abs(heldShort.cents) <= 85) {
          pitch = pitchShort;
          autoMatch = {
            idx: heldIdx,
            ...heldShort
          };
        }
      } else if (pitchShort) {
        const shortMatch = mNearestStringMatch(pitchShort.freq, refScale);
        if (shortMatch.idx >= 4 && shortMatch.score + 8 < autoMatch.score) {
          pitch = pitchShort;
          autoMatch = shortMatch;
        }
      }
      const bestIdx = autoMatch.idx;
      const targetIdx = paramsRef.current.mode === 'MANUAL' ? paramsRef.current.activeIdx : bestIdx;
      if (targetIdx >= 4) stableRef.current.lastTrebleAt = Date.now();
      const targetFreq = M_STRINGS[targetIdx].freq * refScale;
      // Тонкие струны — 1-я E (idx5), 2-я B (idx4), 3-я G (idx3): у них слабый
      // фундаментал и сильные обертоны, поэтому им нужен гармоникочувствительный
      // замер и усиленное усреднение.
      const isThin = targetIdx >= 3;
      let targetMatch;
      if (paramsRef.current.mode === 'MANUAL') {
        targetMatch = manualPitch ? {
          freq: manualPitch.freq,
          cents: manualPitch.cents,
          harmonic: manualPitch.harmonic,
          score: manualPitch.score
        } : mCorrectedPitchForString(pitch.freq, targetFreq, targetIdx >= 4 ? 1 : 4);
      } else {
        // AUTO: центы уточняем тем же гармоникочувствительным поиском, что и
        // MANUAL — он привязывается к фундаменталу выбранной струны и не
        // «прыгает» по обертонам, как обобщённая ближайшая нота.
        const maxH = targetIdx >= 4 ? 2 : 4;
        const range = isThin ? 120 : 150;
        const refined = detectPitchForTarget(prepShort, floorGate * 0.6, targetFreq, {
          maxHarmonic: maxH,
          centsRange: range
        }) || detectPitchForTarget(prepLong, floorGate * 0.8, targetFreq, {
          maxHarmonic: maxH,
          centsRange: range
        });
        targetMatch = refined ? {
          freq: refined.freq,
          cents: refined.cents,
          harmonic: refined.harmonic,
          score: refined.score
        } : autoMatch;
      }
      setInputFreq(targetMatch.freq);

      // Смена струны — только после 2 подряд кадров с новым кандидатом:
      // одиночный шумовой кадр не стирает накопленную историю и лок
      if (targetIdx !== stableRef.current.candidate) {
        if (targetIdx === stableRef.current.pendingIdx) {
          stableRef.current.pendingCount += 1;
        } else {
          stableRef.current.pendingIdx = targetIdx;
          stableRef.current.pendingCount = 1;
        }
        if (stableRef.current.pendingCount < 2) {
          handle.timerId = setTimeout(() => {
            const current = audioRef.current;
            if (current && !current.stopped && !document.hidden) tick(current.analyser, sampleRate);
          }, 55);
          return;
        }
        stableRef.current.pendingIdx = -1;
        stableRef.current.pendingCount = 0;
        stableRef.current.history = [];
        stableRef.current.candidate = targetIdx;
        stableRef.current.votes = 1;
        lockRef.current.holdUntil = 0;
        lockRef.current.engaged = false;
        setInTune(false);
        setLockReady(false);
        setReadingReady(false);
      } else {
        stableRef.current.pendingIdx = -1;
        stableRef.current.pendingCount = 0;
        stableRef.current.votes = Math.min(stableRef.current.votes + 1, 10);
      }

      // Накапливаем замеры
      const rawC = targetMatch.cents;
      if (targetIdx >= 4 && Math.abs(rawC) > 90) {
        handle.timerId = setTimeout(() => {
          const current = audioRef.current;
          if (current && !current.stopped && !document.hidden) tick(current.analyser, sampleRate);
        }, 55);
        return;
      }
      const h = stableRef.current.history;
      // Отсев выбросов: замер, резко отличный от медианы недавних, — обертонная
      // ошибка. На тонких струнах фильтруем жёстче (у них таких выбросов больше).
      if (isThin && h.length >= 4) {
        const baseline = mMedian(h.slice(-5));
        const outlierGap = 34;
        if (Math.abs(rawC - baseline) > outlierGap && pitch.clarity < 0.9) {
          handle.timerId = setTimeout(() => {
            const current = audioRef.current;
            if (current && !current.stopped && !document.hidden) tick(current.analyser, sampleRate);
          }, 55);
          return;
        }
      }
      h.push(rawC);
      // Тонкие струны копят более длинную историю → медиана устойчивее
      const maxHistory = isThin ? 11 : 7;
      if (h.length > maxHistory) h.shift();

      // Обновляем стрелку ТОЛЬКО когда последние замеры сходятся (узкий разброс).
      // Во время атаки струны держим старое значение — как реальный тюнер.
      if (h.length >= (isThin ? 5 : 3)) {
        const recent = h.slice(isThin ? -7 : -5);
        const span = Math.max(...recent) - Math.min(...recent);
        const spanLimit = isThin ? 16 : 18;
        if (span <= spanLimit || pitch.clarity > 0.86) {
          const measured = mClamp(mMedian(recent), -50, 50);
          // Демпфирование стрелки/полос: тонкие струны сглаживаем сильнее (0.5),
          // чтобы убрать дёрганья; в локе — ещё плавнее (шум не раскачивает c).
          const thinFactor = isThin ? 0.5 : 1;
          const alpha = paramsRef.current.emaAlpha * thinFactor * (lockRef.current.engaged ? 0.6 : 1);
          stableRef.current.smoothCents += (measured - stableRef.current.smoothCents) * alpha;
          const c = Math.round(mClamp(stableRef.current.smoothCents, -50, 50));
          if (paramsRef.current.mode === 'AUTO' && stableRef.current.votes >= 5) setAutoIdx(bestIdx);
          // Для лока берём лучшую clarity из всех детекторов: на струнах с
          // сильной 2-й гармоникой (соль!) ранний пик NSDF бывает слабым,
          // хотя нота определена стабильно. Запасной путь — длинная серия
          // стабильных замеров (узкий разброс) тоже даёт лок.
          const lockClarity = Math.max(pitch.clarity || 0, pitchLong ? pitchLong.clarity : 0, pitchShort ? pitchShort.clarity : 0);
          const steadyEnough = stableRef.current.votes >= 5 && span <= 6;
          // Вход в лок — по реальному замеру (медиане), а не по сглаженному c:
          // EMA доезжает до нуля с запаздыванием, и лок зря ждал её.
          const inZone = Math.abs(c) <= 3 || Math.abs(measured) <= 2.5;
          if (inZone && (lockClarity > 0.58 || steadyEnough)) {
            lockRef.current.outCount = 0;
            if (stableRef.current.votes >= 3 && h.length >= 4) {
              if (!lockRef.current.engaged) stableRef.current.smoothCents = measured;
              setInTune(true);
              setLockReady(true);
              lockRef.current.holdUntil = Date.now() + 1500;
              lockRef.current.engaged = true;
            }
          }
          // Пока струна звучит и держит строй — лок активен, стрелка и ридаут
          // стоят ровно на 0. Сброс лока — в ветке тишины выше: как только
          // громкость падает ниже порога (струну заглушили), мгновенно Idle.
          setCents(lockRef.current.engaged ? 0 : c);
          setReadingReady(true);
        }
      }
    }
    handle.timerId = setTimeout(() => {
      const current = audioRef.current;
      if (current && !current.stopped && !document.hidden) tick(current.analyser, sampleRate);
    }, 55);
  }
  async function startMic() {
    if (micRunning || startingRef.current || audioRef.current) return;
    startingRef.current = true;
    setMicError(false);
    setMicErrorDetail('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      startingRef.current = false;
      setMicError(true);
      setMicErrorDetail('mediaDevices API unavailable (browser/webview not supported)');
      return;
    }
    let handle = null;
    try {
      const actx = new (window.AudioContext || window.webkitAudioContext)();
      handle = {
        actx,
        stream: null,
        source: null,
        analyser: null,
        inputGain: null,
        timerId: null,
        stopped: false
      };
      audioRef.current = handle;
      // getUserMedia must be called synchronously within the user gesture —
      // start the promise before any await to satisfy mobile browser policy
      const streamPromise = navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false
        },
        video: false
      });
      await actx.resume();
      const stream = await streamPromise;
      handle.stream = stream;
      if (handle.stopped || audioRef.current !== handle) {
        releaseAudioHandle(handle);
        startingRef.current = false;
        return;
      }
      const analyser = actx.createAnalyser();
      const inputGain = actx.createGain();
      const source = actx.createMediaStreamSource(stream);
      handle.source = source;
      handle.analyser = analyser;
      handle.inputGain = inputGain;
      // усиление входа: 4.8 — компенсирует более тихий сигнал системного
      // WebView (Capacitor) против прежнего Chrome; шум отсекается плавающим
      // noiseFloor, так что рост усиления не поднимает ложные срабатывания
      inputGain.gain.value = 4.8;
      analyser.fftSize = 8192;
      analyser.smoothingTimeConstant = 0;
      handle.buf = new Float32Array(analyser.fftSize);
      source.connect(inputGain).connect(analyser);
      setMicRunning(true);
      startingRef.current = false;
      tick(analyser, actx.sampleRate);
    } catch (e) {
      if (audioRef.current === handle) audioRef.current = null;
      releaseAudioHandle(handle);
      startingRef.current = false;
      console.error(e);
      setMicError(true);
      setMicErrorDetail(e && e.name ? `${e.name}: ${e.message || ''}` : String(e));
    }
  }
  return /*#__PURE__*/React.createElement(MobileTuner, {
    initialCents: cents,
    signal: signal,
    inTune: inTune && lockReady,
    readingReady: readingReady,
    micRunning: micRunning,
    micError: micError,
    micErrorDetail: micErrorDetail,
    inputFreq: inputFreq,
    autoIdx: autoIdx,
    onEngageMic: micRunning ? stopMic : startMic,
    onSettingsChange: handleSettingsChange,
    onTuningTargetChange: handleTuningTargetChange
  });
}
ReactDOM.createRoot(document.getElementById('m-root')).render(/*#__PURE__*/React.createElement(TunerApp, null));
