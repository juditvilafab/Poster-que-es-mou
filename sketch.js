// Pòster audioreactiu amb p5.js + p5.sound — Canvas explícit + reacció clara al so

let mic, amp, fft;
let audioOK = false;

let nivel = 0;           // amplitud suavit (0–~0.3)
let boost = 0;           // 0–60 px per exagerar la reacció
const AMP_SMOOTH = 0.15;

// FFT
const FFT_SMOOTH = 0.8;
const FFT_BINS = 1024;
let bassE = 0, midE = 0, trebE = 0;

// Control
let simulate = false;    // prem 'S' per demo sense micro
let orbitPhase = 0;      // acumulador d’angle per satèl·lits

function setup() {
  // 🟦 Canvas explícit i parent al div#poster
  const c = createCanvas(windowWidth, 520);
  c.parent('poster');

  noStroke();
  textAlign(CENTER, CENTER);
  textSize(18);
  colorMode(HSB, 360, 100, 100, 100);

  // Desbloqueig de l'audio context en qualsevol gest
  const resume = async () => {
    try {
      const ctx = getAudioContext();
      if (ctx && ctx.state !== 'running') await ctx.resume();
    } catch (e) { console.warn('Resume AudioContext:', e); }
  };
  window.addEventListener('click', resume, { passive: true });
  window.addEventListener('touchstart', resume, { passive: true });

  // Fons inicial
  background(0, 0, 95);
}

async function startAudio() {
  if (audioOK) return;
  try {
    await userStartAudio();
    const ctx = getAudioContext();
    if (ctx.state !== 'running') await ctx.resume();

    // Sol·licitud explícita de permisos (alguns Chrome ho requereixen)
    await navigator.mediaDevices.getUserMedia({ audio: true });

    mic = new p5.AudioIn();
    await new Promise((res, rej) => mic.start(res, rej));

    amp = new p5.Amplitude();
    amp.setInput(mic);

    fft = new p5.FFT(FFT_SMOOTH, FFT_BINS);
    fft.setInput(mic);

    audioOK = true;
    console.log('Mic/FFT OK | ctx:', ctx.state);
  } catch (e) {
    console.warn('No s’ha pogut activar el micro:', e.name || e, e);
    background(0,0,95);
    fill(0, 80, 80);
    text(`Error micro: ${e.name || e}\n(HTTPS, permisos, dispositiu?)\nPrem S per SIM`, width/2, height/2);
  }
}

function draw() {
  // 1) Lectura d’àudio
  let rawLevel;
  if (simulate) {
    rawLevel = 0.13 + 0.13 * Math.sin(frameCount * 0.05);
    bassE = 200 + 55 * Math.sin(frameCount * 0.05);
    midE  = 150 + 80 * Math.sin(frameCount * 0.035 + 1.1);
    trebE = 120 + 110 * Math.sin(frameCount * 0.06 + 2.0);
  } else {
    rawLevel = amp ? amp.getLevel() : 0;
    if (fft) {
      bassE = fft.getEnergy('bass');
      midE  = fft.getEnergy('mid');
      trebE = fft.getEnergy('treble');
    }
  }

  // 2) Amplitud suavit i map a boost visible
  nivel = lerp(nivel, rawLevel, AMP_SMOOTH);
  boost = constrain(map(nivel, 0, 0.3, 0, 60), 0, 60);

  // 3) Paràmetres derivats (reacció molt clara)
  //    - Baixos → puls de fons i diàmetre
  //    - Mitjos → velocitat d’òrbita i gruix d’anell
  //    - Aguts → to del color
  const hueBase = map(trebE || 0, 0, 255, 200, 300);          // blau → violeta
  const sat     = map(midE  || 0, 0, 255, 60, 95);
  const bri     = 70 + map(nivel, 0, 0.3, 0, 25);
  const velo    = constrain(map(nivel, 0, 0.3, 24, 8) - map(bassE||0, 0, 255, 0, 6), 6, 26);
  const orbitSpeed = map(midE || 0, 0, 255, 0.012, 0.09);
  const ringStroke = 1.5 + map(midE || 0, 0, 255, 0, 7);
  const bassKick = map(bassE || 0, 0, 255, 0, 24);

  // 4) Fons amb “velo” i un puls radial pels baixos
  background(0, 0, 95, velo);
  push();
  noStroke();
  fill(hueBase, sat, bri, 10);
  circle(width/2, height/2, 500 + bassKick * 3);
  pop();

  // Si no hi ha audio i no simulació, mostra ajuda
  if (!audioOK && !simulate) {
    fill(0, 0, 20);
    text("Clica 'Activar micro' o la pantalla. Prem S per SIM si cal.", width/2, height/2);
    return;
  }

  // 5) ELEMENTS PRINCIPALS — visibles i reactius
  const cx = width * 0.5;
  const cy = height * 0.5;

  // Capa 1: halos de fons
  noStroke();
  fill(hueBase, sat, bri, 14); circle(cx, cy, 380 + boost);
  fill(hueBase, sat, bri, 18); circle(cx, cy, 280 + boost * 0.8);

  // Capa 2: cercle central (mida = amplitud + baixos)
  const diam = constrain(120 + boost * 1.6 + bassKick, 30, 420);
  fill(hueBase, sat, bri, 85); circle(cx, cy, diam);

  // Capa 3: anell exterior (gruix = mitjos)
  noFill();
  stroke(hueBase, sat, bri, 70);
  strokeWeight(ringStroke);
  const ringR = (diam * 0.65) + boost * 0.4;
  circle(cx, cy, ringR * 2);

  // Capa 4: satèl·lits en òrbita (velocitat = mitjos, tremolor = baixos)
  orbitPhase += orbitSpeed;
  drawSatellites(cx, cy, 9, 70 + boost, 22, orbitPhase, bassE, hueBase, sat, bri);

  // Capa 5: espurnes (quantitat = baixos)
  drawSparks(cx, cy, bassE, hueBase);

  // HUD: dades per comprovar reacció
  drawHUD(nivel, boost, bassE, midE, trebE, orbitSpeed);
}

function drawSatellites(cx, cy, count, baseRadius, satSize, phase, bass, hueBase, sat, bri) {
  push();
  noStroke();
  const shake = map(bass || 0, 0, 255, 0, 8);
  for (let i = 0; i < count; i++) {
    const angle = phase + (TWO_PI * i) / count;
    const r = baseRadius + 16 * Math.sin(phase + i * 0.7) + boost * 0.25;
    const x = cx + r * Math.cos(angle) + random(-shake, shake);
    const y = cy + r * Math.sin(angle * 1.02) + random(-shake, shake);
    const s = constrain(satSize + boost * 0.18 + 4 * Math.sin(phase * 1.4 + i), 6, 44);

    fill(hueBase, 90, 95, 78); circle(x, y, s);
    fill(hueBase, 90, 95, 18); circle(x, y, s * 2.1);
  }
  pop();
}

function drawSparks(cx, cy, bass, hueBase) {
  const bursts = floor(map(bass || 0, 0, 255, 0, 12));
  for (let i = 0; i < bursts; i++) {
    const a = random(TWO_PI);
    const d = random(40, 220) + boost * random(0.2, 0.9);
    const x = cx + d * Math.cos(a);
    const y = cy + d * Math.sin(a);
    const sz = random(2, 6) + boost * 0.04;
    noStroke();
    fill(hueBase, 80, 100, 35);
    circle(x, y, sz);
  }
}

function drawHUD(nivel, boost, b, m, t, speed) {
  push();
  noStroke();
  fill(0, 0, 20, 60);
  rect(12, height - 74, 290, 66, 8);
  fill(0, 0, 100);
  textSize(12);
  textAlign(LEFT, CENTER);
  text(`nivel: ${nivel.toFixed(3)} | boost: ${boost.toFixed(1)}${simulate ? " (SIM)" : ""}`, 20, height - 56);
  text(`bass: ${Math.round(b)} | mid: ${Math.round(m)} | treb: ${Math.round(t)} | speed: ${speed.toFixed(3)}`, 20, height - 36);
  pop();
}

function mousePressed() {
  const ctx = getAudioContext();
  if (ctx && ctx.state !== 'running') ctx.resume();
  if (!audioOK && !simulate) startAudio();
}

function keyPressed() {
  if (key === 's' || key === 'S') {
    simulate = !simulate;
    if (simulate) audioOK = false;
  }
}

function windowResized() {
  resizeCanvas(windowWidth, 520);
}
