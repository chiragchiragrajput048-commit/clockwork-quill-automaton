import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import './style.css';
import { setupStudioEnvironment } from './materials/studioEnvironment';
import { createMaterialSuite, InkStyle } from './materials/pbrMaterials';
import { buildAutomaton } from './automaton/buildAutomaton';
import {
  CalligraphyPlan,
  compileCalligraphyPlan,
  sampleCalligraphyAtTime,
} from './calligraphy/calligraphyEngine';
import { ClockworkAudio } from './audio/clockworkAudio';
import { evaluateCinemaShot } from './cinema/cinemaDirector';
import { CinemaClipRecorder, RecordedClipResult } from './cinema/clipRecorder';

type MachineMode =
  | 'idle'
  | 'dispersing'
  | 'assembling'
  | 'writing'
  | 'handcrank'
  | 'cinema_finale';

interface CameraPreset {
  pos: THREE.Vector3;
  target: THREE.Vector3;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const CAMERA_PRESETS: Record<string, CameraPreset> = {
  hero: {
    pos: new THREE.Vector3(-9.15, 6.05, 13.75),
    target: new THREE.Vector3(0.12, 2.82, -0.05),
  },
  platen: {
    pos: new THREE.Vector3(-2.15, 3.65, 5.5),
    target: new THREE.Vector3(0.15, 1.42, 1.55),
  },
  gears: {
    pos: new THREE.Vector3(-2.8, 4.45, 6.7),
    target: new THREE.Vector3(0.15, 4.1, -0.65),
  },
  crank: {
    pos: new THREE.Vector3(4.8, 6.2, 4.45),
    target: new THREE.Vector3(1.85, 5.05, -0.95),
  },
  side: {
    pos: new THREE.Vector3(8.8, 3.45, 4.15),
    target: new THREE.Vector3(0.15, 2.35, 0.35),
  },
};

function getAspectScale(aspect: number): number {
  if (aspect >= 1.1) return 1;
  return THREE.MathUtils.clamp(1.12 / Math.max(0.42, aspect), 1, 2.35);
}

function getResponsivePreset(preset: CameraPreset, aspect: number): CameraPreset {
  const scale = getAspectScale(aspect);
  if (scale <= 1.001) return { pos: preset.pos.clone(), target: preset.target.clone() };
  const offset = preset.pos.clone().sub(preset.target).multiplyScalar(scale);
  const target = preset.target.clone();
  target.y -= (scale - 1) * 0.25;
  return { pos: target.clone().add(offset), target };
}

function formatDurationMMSS(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function bootstrap(): void {
  const canvas = document.getElementById('scene-canvas') as HTMLCanvasElement;

  // 1. Renderer
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  // 2. Scene & Studio Lighting
  const scene = new THREE.Scene();
  setupStudioEnvironment(scene, renderer);

  // 3. Camera & OrbitControls
  const initialAspect = window.innerWidth / Math.max(1, window.innerHeight);
  const camera = new THREE.PerspectiveCamera(33, initialAspect, 0.1, 120);
  const initPose = getResponsivePreset(CAMERA_PRESETS.hero, initialAspect);
  camera.position.copy(initPose.pos);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.055;
  controls.target.copy(initPose.target);
  controls.minDistance = 3.2;
  controls.maxDistance = 42;
  controls.maxPolarAngle = Math.PI * 0.49;

  // 4. Multisampled Post-Processing Pipeline
  const renderTarget = new THREE.WebGLRenderTarget(
    window.innerWidth,
    window.innerHeight,
    {
      samples: 4,
      type: THREE.HalfFloatType,
    }
  );
  const composer = new EffectComposer(renderer, renderTarget);
  composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  composer.setSize(window.innerWidth, window.innerHeight);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.14,
    0.45,
    0.88
  );
  composer.addPass(bloomPass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  // 5. Build Materials & Complete Mechanical Automaton
  const initialName = 'chirag';
  const materials = createMaterialSuite(initialName);
  const automaton = buildAutomaton(materials);
  scene.add(automaton.root);

  const audio = new ClockworkAudio();
  const clipRecorder = new CinemaClipRecorder();

  // 6. UI References
  const nameInput = document.getElementById('name-input') as HTMLInputElement;
  const writeForm = document.getElementById('write-form') as HTMLFormElement;
  const btnWriteNow = document.getElementById('btn-write-now') as HTMLButtonElement;
  const btnInstallApp = document.getElementById('btn-install-app') as HTMLButtonElement;
  const btnHandCrank = document.getElementById('btn-handcrank') as HTMLButtonElement;
  const btnRecordClip = document.getElementById('btn-record-clip') as HTMLButtonElement;
  const recordClipLabel = document.getElementById('record-clip-label')!;
  const btnSound = document.getElementById('btn-sound') as HTMLButtonElement;
  const soundLabel = document.getElementById('sound-label')!;
  const btnSnapshot = document.getElementById('btn-snapshot') as HTMLButtonElement;
  const btnPanelToggle = document.getElementById('btn-panel-toggle') as HTMLButtonElement;
  const inspectorDrawer = document.getElementById('inspector-drawer')!;
  const explodeSlider = document.getElementById('explode-slider') as HTMLInputElement;
  const explodeVal = document.getElementById('explode-val')!;
  const btnExplode = document.getElementById('btn-explode') as HTMLButtonElement;
  const btnAssembleOnly = document.getElementById('btn-assemble-only') as HTMLButtonElement;
  const inkSelect = document.getElementById('ink-select') as HTMLSelectElement;
  const speedSelect = document.getElementById('speed-select') as HTMLSelectElement;
  const chkAutoAssemble = document.getElementById('chk-auto-assemble') as HTMLInputElement;
  const chkAutoWrite = document.getElementById('chk-auto-write') as HTMLInputElement;

  const statusDot = document.getElementById('status-dot')!;
  const statusLabel = document.getElementById('status-label')!;
  const assemblyBanner = document.getElementById('assembly-banner')!;
  const assemblyPhaseTag = document.getElementById('assembly-phase-tag')!;
  const assemblyPartName = document.getElementById('assembly-part-name')!;
  const assemblyPct = document.getElementById('assembly-pct')!;
  const assemblyProgressFill = document.getElementById('assembly-progress-fill')!;

  const crankDialWidget = document.getElementById('crank-dial-widget')!;
  const crankWheel = document.getElementById('crank-wheel')!;
  const crankArmVisual = document.getElementById('crank-arm-visual')!;
  const crankProgressArc = document.getElementById('crank-progress-arc') as unknown as SVGCircleElement;
  const crankPctCenter = document.getElementById('crank-pct-center')!;
  const crankDialHint = document.getElementById('crank-dial-hint')!;
  const btnCrankReset = document.getElementById('btn-crank-reset') as HTMLButtonElement;

  const cinemaRecBadge = document.getElementById('cinema-rec-badge')!;
  const recTimeEl = document.getElementById('rec-time')!;
  const recShotEl = document.getElementById('rec-shot')!;
  const btnStopClip = document.getElementById('btn-stop-clip') as HTMLButtonElement;

  const clipModal = document.getElementById('clip-modal')!;
  const clipMeta = document.getElementById('clip-meta')!;
  const clipPreviewVideo = document.getElementById('clip-preview-video') as HTMLVideoElement;
  const btnDownloadClip = document.getElementById('btn-download-clip') as HTMLButtonElement;
  const btnRecordAgain = document.getElementById('btn-record-again') as HTMLButtonElement;
  const btnCloseClip = document.getElementById('btn-close-clip') as HTMLButtonElement;

  const teleParts = document.getElementById('tele-parts')!;
  const teleRpm = document.getElementById('tele-rpm')!;
  const teleQuill = document.getElementById('tele-quill')!;
  const teleProgress = document.getElementById('tele-progress')!;

  const partTooltip = document.getElementById('part-tooltip')!;
  const tooltipStage = document.getElementById('tooltip-stage')!;
  const tooltipName = document.getElementById('tooltip-name')!;
  const tooltipSpec = document.getElementById('tooltip-spec')!;

  // 7. State Machine Variables
  let mode: MachineMode = 'assembling';
  let assemblyProgress = 0; // 0 = exploded, 1 = assembled
  let prevLockedCount = 0;
  let pendingWriteAfterAssembly = true;
  let speedMultiplier = 1.0;

  let handCrankMode = false;
  let crankVelocityPulse = 0;
  let cinemaActive = false;
  let cinemaFinaleElapsed = 0;
  let latestClipResult: RecordedClipResult | null = null;

  let currentPlan: CalligraphyPlan = compileCalligraphyPlan(initialName);
  let writeElapsed = 0;
  let prevDrawnU: number | null = null;
  let prevDrawnV: number | null = null;
  let currentPaperU = 0.2;
  let currentPaperV = 0.5;
  let currentPenDown = 0;

  // Smooth Camera Lerp State
  let camAnimActive = false;
  const camTargetPos = new THREE.Vector3();
  const camTargetLook = new THREE.Vector3();

  const totalParts = automaton.registry.parts.length;
  teleParts.textContent = `0 / ${totalParts}`;

  function updateStatusUI(label: string, dotClass: '' | 'assembling' | 'writing'): void {
    statusLabel.textContent = label;
    statusDot.className = 'brand-dot' + (dotClass ? ` ${dotClass}` : '');
  }

  function syncCrankDialUI(): void {
    const crankDeg = -33 + (automaton.getCrankAngle() * 180) / Math.PI;
    crankArmVisual.style.transform = `rotate(${crankDeg.toFixed(1)}deg)`;
    const pct = Math.min(100, Math.round((writeElapsed / currentPlan.totalDuration) * 100));
    crankPctCenter.textContent = `${pct}%`;
    const circum = 326.7;
    crankProgressArc.style.strokeDashoffset = String(circum * (1 - pct / 100));
    teleProgress.textContent = `${pct}%`;
  }

  function prepareFreshPaper(name: string): string {
    const cleanName = name.trim() || 'chirag';
    materials.nameplate.setName(cleanName);
    materials.parchment.clear();
    currentPlan = compileCalligraphyPlan(cleanName);
    writeElapsed = 0;
    prevDrawnU = null;
    prevDrawnV = null;
    const startSample = sampleCalligraphyAtTime(currentPlan, 0);
    currentPaperU = startSample.u;
    currentPaperV = startSample.v;
    currentPenDown = 0;
    syncCrankDialUI();
    return cleanName;
  }

  function setHandCrankMode(on: boolean, resetPaperIfDone = true): void {
    handCrankMode = on;
    btnHandCrank.classList.toggle('active', on);
    crankDialWidget.classList.toggle('hidden', !on);
    automaton.setCrankHalo(on ? 0.5 : 0);

    if (on) {
      if (cinemaActive) {
        clipRecorder.cancel();
        cinemaActive = false;
        cinemaRecBadge.classList.add('hidden');
        btnRecordClip.classList.remove('recording');
        recordClipLabel.textContent = 'Auto Video Clip';
      }
      if (assemblyProgress < 0.999) {
        assemblyProgress = 1;
        automaton.registry.applyAssemblyState(1, true);
        explodeSlider.value = '100';
        explodeVal.textContent = '100% Assembled';
        teleParts.textContent = `${totalParts} / ${totalParts}`;
        assemblyBanner.classList.add('hidden');
      }
      if (resetPaperIfDone && writeElapsed >= currentPlan.totalDuration) {
        prepareFreshPaper(nameInput.value);
      }
      mode = 'handcrank';
      pendingWriteAfterAssembly = false;
      crankDialHint.textContent = 'Drag clockwise ↻ or turn 3D ivory handle';
      updateStatusUI(`Hand-Crank Ready — Wind to write "${currentPlan.text}"`, 'writing');
      syncCrankDialUI();
    } else if (mode === 'handcrank') {
      mode = 'idle';
      audio.silenceQuill();
      updateStatusUI('Assembled — Ready to Write', '');
    }
  }

  function startWritingSequence(name: string, assembleFirst: boolean): void {
    if (handCrankMode && !cinemaActive) {
      setHandCrankMode(false, false);
    }
    const cleanName = prepareFreshPaper(name);

    if (assembleFirst || assemblyProgress < 0.99) {
      pendingWriteAfterAssembly = true;
      if (assemblyProgress > 0.25) {
        mode = 'dispersing';
        updateStatusUI(`Disassembling for "${cleanName}"...`, 'assembling');
      } else {
        mode = 'assembling';
        updateStatusUI(`Assembling ${totalParts} parts for "${cleanName}"...`, 'assembling');
      }
      assemblyBanner.classList.remove('hidden');
    } else {
      assemblyProgress = 1;
      automaton.registry.applyAssemblyState(1, true);
      mode = 'writing';
      pendingWriteAfterAssembly = false;
      assemblyBanner.classList.add('hidden');
      updateStatusUI(`Inscribing "${cleanName}"...`, 'writing');
    }
  }

  /** Advances calligraphy writing & every gear directly from manual crank radians */
  function applyManualCrankDelta(dTheta: number, isNewGesture = false): void {
    if (assemblyProgress < 0.999) return;
    if (!handCrankMode) {
      setHandCrankMode(true, false);
    }
    if (writeElapsed >= currentPlan.totalDuration) {
      if (!isNewGesture) {
        crankDialHint.textContent = 'Completed! Click Reset or drag again to rewrite';
        audio.silenceQuill();
        return;
      }
      prepareFreshPaper(nameInput.value);
    }

    const clamped = THREE.MathUtils.clamp(dTheta, -0.55, 0.55);
    if (clamped < -0.001) {
      // Tactile ratchet pawl feedback when rotated counter-clockwise
      crankDialHint.textContent = 'Ratchet engaged — turn clockwise ↻';
      audio.updateManualCrank(clamped * 0.35, false);
      return;
    }
    if (clamped <= 0.0005) return;

    crankDialHint.textContent = 'Winding mainspring & inscribing...';
    const secondsPerRad = 1.45 / (Math.PI * 2);
    const advanceSec = clamped * secondsPerRad;
    const subSteps = Math.max(1, Math.ceil(advanceSec / 0.01));
    const stepDt = advanceSec / subSteps;

    for (let s = 0; s < subSteps; s++) {
      writeElapsed = Math.min(currentPlan.totalDuration, writeElapsed + stepDt);
      const sample = sampleCalligraphyAtTime(currentPlan, writeElapsed);
      currentPaperU = sample.u;
      currentPaperV = sample.v;
      currentPenDown = writeElapsed < currentPlan.totalDuration && sample.penDown ? 1 : 0;

      if (currentPenDown > 0.5) {
        const canvasU = 0.5 + (sample.u - 0.5) * 0.84;
        const canvasV = 0.5 + (sample.v - 0.5) * 0.72;
        if (prevDrawnU !== null && prevDrawnV !== null) {
          materials.parchment.drawSegment(
            prevDrawnU,
            prevDrawnV,
            canvasU,
            canvasV,
            sample.pressure
          );
        } else {
          materials.parchment.drawSegment(
            canvasU,
            canvasV,
            canvasU + 0.0004,
            canvasV + 0.0004,
            sample.pressure
          );
        }
        prevDrawnU = canvasU;
        prevDrawnV = canvasV;
      } else {
        prevDrawnU = null;
        prevDrawnV = null;
      }
    }

    crankVelocityPulse = Math.min(2.0, Math.abs(clamped) * 18);
    automaton.updateKinematics({
      dt: 1 / 60,
      targetPaperU: currentPaperU,
      targetPaperV: currentPaperV,
      penDownAmount: currentPenDown,
      wheelDeltaAngle: clamped / 2.4,
      activityLevel: crankVelocityPulse,
    });
    audio.updateManualCrank(clamped, currentPenDown > 0.5);
    syncCrankDialUI();

    const pct = Math.min(100, Math.round((writeElapsed / currentPlan.totalDuration) * 100));
    teleQuill.textContent = currentPenDown > 0.5 ? 'Inscribing' : 'Lifted';
    teleRpm.textContent = ((clamped * 24) / (Math.PI * 2)).toFixed(1);

    if (writeElapsed >= currentPlan.totalDuration) {
      audio.silenceQuill();
      crankDialHint.textContent = 'Completed! Click Reset or drag again to rewrite';
      updateStatusUI(`Completed "${currentPlan.text}" by hand!`, '');
      teleQuill.textContent = 'Resting';
    } else {
      updateStatusUI(`Hand-cranking "${currentPlan.text}" (${pct}%)`, 'writing');
    }
  }

  function triggerClipDownload(result: RecordedClipResult, name: string): void {
    const safeName = (name.trim() || 'chirag').replace(/[^a-zA-Z0-9_-]+/g, '-');
    const a = document.createElement('a');
    a.href = result.url;
    a.download = `clockwork-automaton-${safeName}.${result.extension}`;
    a.click();
  }

  async function finishCinemaRecording(): Promise<void> {
    if (!cinemaActive) return;
    cinemaActive = false;
    cinemaRecBadge.classList.add('hidden');
    assemblyBanner.classList.remove('cinema-shifted');
    btnRecordClip.classList.remove('recording');
    recordClipLabel.textContent = 'Auto Video Clip';
    controls.enabled = true;

    const result = await clipRecorder.stop();
    if (!result) {
      updateStatusUI(`Completed "${currentPlan.text}"`, '');
      return;
    }

    if (latestClipResult) {
      URL.revokeObjectURL(latestClipResult.url);
    }
    latestClipResult = result;
    const sizeMB = (result.blob.size / (1024 * 1024)).toFixed(2);
    clipMeta.textContent = `${result.durationSec.toFixed(1)}s · ${sizeMB} MB · 60fps ${result.extension.toUpperCase()} (Multi-Angle)`;
    clipPreviewVideo.src = result.url;
    clipModal.classList.remove('hidden');
    triggerClipDownload(result, nameInput.value);
    updateStatusUI(`Saved ${result.extension.toUpperCase()} clip for "${currentPlan.text}"`, '');
  }

  function startCinemaRecording(): void {
    if (cinemaActive) {
      void finishCinemaRecording();
      return;
    }
    if (handCrankMode) setHandCrankMode(false, false);
    inspectorDrawer.classList.add('collapsed');
    btnPanelToggle.classList.remove('active');
    partTooltip.classList.add('hidden');
    clipModal.classList.add('hidden');
    camAnimActive = false;

    const started = clipRecorder.start(canvas, audio.getAudioStream());
    if (!started) {
      updateStatusUI('Video recording unsupported in this browser', '');
      return;
    }

    cinemaActive = true;
    cinemaFinaleElapsed = 0;
    btnRecordClip.classList.add('recording');
    recordClipLabel.textContent = 'Recording...';
    cinemaRecBadge.classList.remove('hidden');
    assemblyBanner.classList.add('cinema-shifted');
    controls.enabled = false;

    startWritingSequence(nameInput.value, true);
  }

  // Initial load: start exploded at 0 and auto-assemble + write "chirag"!
  automaton.registry.applyAssemblyState(0, true);
  updateStatusUI(`Assembling ${totalParts} horological parts...`, 'assembling');
  assemblyBanner.classList.remove('hidden');

  // 8. UI Event Listeners
  writeForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (handCrankMode) {
      prepareFreshPaper(nameInput.value);
      updateStatusUI(`Hand-Crank Ready — Wind to write "${currentPlan.text}"`, 'writing');
      return;
    }
    startWritingSequence(nameInput.value, chkAutoAssemble.checked);
  });

  btnWriteNow.addEventListener('click', () => {
    startWritingSequence(nameInput.value, false);
  });

  btnHandCrank.addEventListener('click', () => {
    setHandCrankMode(!handCrankMode, true);
  });

  btnCrankReset.addEventListener('click', () => {
    prepareFreshPaper(nameInput.value);
    crankDialHint.textContent = 'Drag clockwise ↻ or turn 3D ivory handle';
    updateStatusUI(`Hand-Crank Ready — Wind to write "${currentPlan.text}"`, 'writing');
  });

  btnRecordClip.addEventListener('click', () => {
    startCinemaRecording();
  });

  btnStopClip.addEventListener('click', () => {
    void finishCinemaRecording();
  });

  btnDownloadClip.addEventListener('click', () => {
    if (latestClipResult) {
      triggerClipDownload(latestClipResult, nameInput.value);
    }
  });

  btnRecordAgain.addEventListener('click', () => {
    clipModal.classList.add('hidden');
    startCinemaRecording();
  });

  btnCloseClip.addEventListener('click', () => {
    clipModal.classList.add('hidden');
    clipPreviewVideo.pause();
  });

  // Live brass nameplate update & auto-run shortly after typing stops
  let autoTypeTimer: number | null = null;
  nameInput.addEventListener('input', () => {
    const val = nameInput.value.trim() || 'chirag';
    materials.nameplate.setName(val);
    if (autoTypeTimer !== null) window.clearTimeout(autoTypeTimer);
    if (handCrankMode) {
      prepareFreshPaper(val);
      updateStatusUI(`Hand-Crank Ready — Wind to write "${val}"`, 'writing');
      return;
    }
    if (chkAutoWrite.checked && !cinemaActive) {
      autoTypeTimer = window.setTimeout(() => {
        if (nameInput.value.trim().length > 0 && !handCrankMode && !cinemaActive) {
          startWritingSequence(nameInput.value, chkAutoAssemble.checked);
        }
      }, 950);
    }
  });

  btnSound.addEventListener('click', () => {
    const next = !audio.isEnabled();
    audio.setEnabled(next);
    btnSound.classList.toggle('active', next);
    soundLabel.textContent = next ? 'Audio On' : 'Audio Off';
  });

  btnSnapshot.addEventListener('click', () => {
    composer.render();
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `clockwork-automaton-${(nameInput.value.trim() || 'chirag').replace(/\s+/g, '-')}.png`;
    a.click();
  });

  btnPanelToggle.addEventListener('click', () => {
    inspectorDrawer.classList.toggle('collapsed');
    btnPanelToggle.classList.toggle(
      'active',
      !inspectorDrawer.classList.contains('collapsed')
    );
  });

  explodeSlider.addEventListener('input', () => {
    if (handCrankMode) setHandCrankMode(false, false);
    mode = 'idle';
    pendingWriteAfterAssembly = false;
    audio.silenceQuill();
    assemblyBanner.classList.add('hidden');
    const pct = Number(explodeSlider.value);
    assemblyProgress = pct / 100;
    const { lockedCount } = automaton.registry.applyAssemblyState(assemblyProgress, true);
    explodeVal.textContent = `${pct}% Assembled`;
    teleParts.textContent = `${lockedCount} / ${totalParts}`;
    updateStatusUI(
      pct === 100 ? 'Assembled — Ready to Write' : `Exploded Inspection (${pct}%)`,
      ''
    );
  });

  btnExplode.addEventListener('click', () => {
    if (handCrankMode) setHandCrankMode(false, false);
    mode = 'dispersing';
    pendingWriteAfterAssembly = false;
    audio.silenceQuill();
    assemblyBanner.classList.add('hidden');
    updateStatusUI('Dispersing parts for inspection...', 'assembling');
  });

  btnAssembleOnly.addEventListener('click', () => {
    pendingWriteAfterAssembly = false;
    mode = 'assembling';
    assemblyBanner.classList.remove('hidden');
    updateStatusUI(`Assembling ${totalParts} parts...`, 'assembling');
  });

  inkSelect.addEventListener('change', () => {
    materials.parchment.setInkStyle(inkSelect.value as InkStyle);
  });

  speedSelect.addEventListener('change', () => {
    speedMultiplier = Number(speedSelect.value) || 1.0;
  });

  document.querySelectorAll<HTMLButtonElement>('.cam-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.cam ?? 'hero';
      const preset = CAMERA_PRESETS[key];
      if (!preset) return;
      document.querySelectorAll('.cam-pill').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const posed = getResponsivePreset(preset, camera.aspect);
      camTargetPos.copy(posed.pos);
      camTargetLook.copy(posed.target);
      camAnimActive = true;
    });
  });

  // PWA Service Worker & Native Install Prompt (Desktop & Mobile)
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
  let deferredInstallPrompt: BeforeInstallPromptEvent | null = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e as BeforeInstallPromptEvent;
    btnInstallApp.classList.remove('hidden');
  });
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    btnInstallApp.classList.add('hidden');
  });
  btnInstallApp.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    await deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    btnInstallApp.classList.add('hidden');
  });

  controls.addEventListener('start', () => {
    camAnimActive = false;
  });

  // 9. On-Screen Brass Crank Dial Rotary Pointer + Keyboard Control
  let isDraggingDial = false;
  let lastDialAngle = 0;
  let dialGestureFresh = false;

  function getDialAngle(clientX: number, clientY: number): number {
    const rect = crankWheel.getBoundingClientRect();
    return Math.atan2(clientY - (rect.top + rect.height / 2), clientX - (rect.left + rect.width / 2));
  }

  crankWheel.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    crankWheel.setPointerCapture(ev.pointerId);
    isDraggingDial = true;
    dialGestureFresh = true;
    lastDialAngle = getDialAngle(ev.clientX, ev.clientY);
  });

  crankWheel.addEventListener('pointermove', (ev) => {
    if (!isDraggingDial) return;
    const cur = getDialAngle(ev.clientX, ev.clientY);
    const delta = Math.atan2(Math.sin(cur - lastDialAngle), Math.cos(cur - lastDialAngle));
    lastDialAngle = cur;
    applyManualCrankDelta(delta, dialGestureFresh);
    if (delta > 0.001) dialGestureFresh = false;
  });

  const endDialDrag = () => {
    if (isDraggingDial) {
      isDraggingDial = false;
      audio.silenceQuill();
    }
  };
  crankWheel.addEventListener('pointerup', endDialDrag);
  crankWheel.addEventListener('pointercancel', endDialDrag);

  crankWheel.addEventListener('keydown', (ev) => {
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowUp') {
      ev.preventDefault();
      applyManualCrankDelta(0.24, false);
    }
  });

  // 10. Direct 3D Ivory Crank Grab + Part Hover Inspection
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2(-99, -99);
  const tmpCrankProj = new THREE.Vector3();
  let lastMouseX = 0;
  let lastMouseY = 0;
  let pointerHovering = false;
  let isDragging3DCrank = false;
  let crank3DGestureFresh = false;
  let last3DCrankAngle = 0;

  function get3DCrankScreenCenter(): { x: number; y: number } {
    automaton.getCrankPivotWorldPos(tmpCrankProj).project(camera);
    return {
      x: (tmpCrankProj.x * 0.5 + 0.5) * window.innerWidth,
      y: (-tmpCrankProj.y * 0.5 + 0.5) * window.innerHeight,
    };
  }

  canvas.addEventListener(
    'pointerdown',
    (ev) => {
      if (cinemaActive || assemblyProgress < 0.999) return;
      pointer.x = (ev.clientX / window.innerWidth) * 2 - 1;
      pointer.y = -(ev.clientY / window.innerHeight) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const crankHits = raycaster.intersectObjects(
        [automaton.crankHitTarget, automaton.crankArm],
        true
      );
      if (crankHits.length > 0) {
        ev.stopPropagation();
        isDragging3DCrank = true;
        crank3DGestureFresh = true;
        controls.enabled = false;
        camAnimActive = false;
        canvas.style.cursor = 'grabbing';
        automaton.setCrankHalo(0.85);
        canvas.setPointerCapture(ev.pointerId);
        const center = get3DCrankScreenCenter();
        last3DCrankAngle = Math.atan2(ev.clientY - center.y, ev.clientX - center.x);
        if (!handCrankMode) setHandCrankMode(true, true);
      }
    },
    { capture: true }
  );

  canvas.addEventListener('pointermove', (ev) => {
    lastMouseX = ev.clientX;
    lastMouseY = ev.clientY;
    pointer.x = (ev.clientX / window.innerWidth) * 2 - 1;
    pointer.y = -(ev.clientY / window.innerHeight) * 2 + 1;
    pointerHovering = true;

    if (isDragging3DCrank) {
      const center = get3DCrankScreenCenter();
      const cur = Math.atan2(ev.clientY - center.y, ev.clientX - center.x);
      const delta = Math.atan2(Math.sin(cur - last3DCrankAngle), Math.cos(cur - last3DCrankAngle));
      last3DCrankAngle = cur;
      applyManualCrankDelta(delta, crank3DGestureFresh);
      if (delta > 0.001) crank3DGestureFresh = false;
    }
  });

  const end3DCrankDrag = () => {
    if (isDragging3DCrank) {
      isDragging3DCrank = false;
      controls.enabled = true;
      canvas.style.cursor = 'grab';
      automaton.setCrankHalo(handCrankMode ? 0.5 : 0);
      audio.silenceQuill();
    }
  };
  canvas.addEventListener('pointerup', end3DCrankDrag);
  canvas.addEventListener('pointercancel', end3DCrankDrag);

  canvas.addEventListener('pointerleave', () => {
    pointerHovering = false;
    partTooltip.classList.add('hidden');
  });

  // 11. Resize Handler
  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer.setSize(w, h);
  });

  // 12. Main 60fps Animation Loop
  let prevTime = performance.now();
  let hoverCheckTimer = 0;

  function animate(now: number): void {
    requestAnimationFrame(animate);
    const dt = Math.max(0, Math.min(0.05, (now - prevTime) / 1000));
    prevTime = now;

    // Automated Multi-Angle Cinema Camera OR smooth preset glide
    if (cinemaActive) {
      const cinemaPhase =
        mode === 'dispersing'
          ? 'dispersing'
          : mode === 'assembling'
            ? 'assembling'
            : mode === 'cinema_finale'
              ? 'finale'
              : 'writing';
      const phaseProgress =
        cinemaPhase === 'assembling'
          ? assemblyProgress
          : cinemaPhase === 'writing'
            ? Math.min(1, writeElapsed / currentPlan.totalDuration)
            : 1;

      const shot = evaluateCinemaShot(cinemaPhase, phaseProgress);
      const responsiveShot = getResponsivePreset(
        { pos: shot.position, target: shot.target },
        camera.aspect
      );
      const camLerp = Math.min(1, dt * 4.5);
      camera.position.lerp(responsiveShot.pos, camLerp);
      controls.target.lerp(responsiveShot.target, camLerp);
      recTimeEl.textContent = formatDurationMMSS(clipRecorder.getElapsedSeconds());
      recShotEl.textContent = `Shot ${shot.shotNumber}/${shot.totalShots} · ${shot.shotLabel}`;
    } else if (camAnimActive) {
      const k = Math.min(1, dt * 5.2);
      camera.position.lerp(camTargetPos, k);
      controls.target.lerp(camTargetLook, k);
      if (
        camera.position.distanceTo(camTargetPos) < 0.02 &&
        controls.target.distanceTo(camTargetLook) < 0.02
      ) {
        camAnimActive = false;
      }
    }
    controls.update();

    let wheelSpeed = 0;

    if (mode === 'dispersing') {
      assemblyProgress = Math.max(0, assemblyProgress - dt * 1.65 * speedMultiplier);
      const { lockedCount } = automaton.registry.applyAssemblyState(assemblyProgress, true);
      explodeSlider.value = String(Math.round(assemblyProgress * 100));
      explodeVal.textContent = `${Math.round(assemblyProgress * 100)}% Assembled`;
      teleParts.textContent = `${lockedCount} / ${totalParts}`;

      if (assemblyProgress <= 0.001) {
        assemblyProgress = 0;
        prevLockedCount = 0;
        if (pendingWriteAfterAssembly) {
          mode = 'assembling';
          updateStatusUI(
            `Assembling ${totalParts} parts for "${currentPlan.text}"...`,
            'assembling'
          );
        } else {
          mode = 'idle';
          updateStatusUI('Exploded Technical View', '');
        }
      }
    } else if (mode === 'assembling') {
      assemblyProgress = Math.min(1, assemblyProgress + dt * 0.33 * speedMultiplier);
      const { lockedCount, activePart } = automaton.registry.applyAssemblyState(
        assemblyProgress,
        true
      );

      if (lockedCount > prevLockedCount) {
        audio.playPartLock(0.85 + (lockedCount / totalParts) * 0.45);
        prevLockedCount = lockedCount;
      }

      const pct = Math.round(assemblyProgress * 100);
      explodeSlider.value = String(pct);
      explodeVal.textContent = `${pct}% Assembled`;
      teleParts.textContent = `${lockedCount} / ${totalParts}`;

      if (activePart) {
        assemblyPhaseTag.textContent = `PHASE ${activePart.phase} / 6 — ${activePart.phaseName.toUpperCase()}`;
        assemblyPartName.textContent = activePart.name;
      } else if (pct >= 99) {
        assemblyPhaseTag.textContent = 'ASSEMBLY COMPLETE';
        assemblyPartName.textContent = 'All Horological Mechanisms Locked';
      }
      assemblyPct.textContent = `${pct}%`;
      assemblyProgressFill.style.width = `${pct}%`;

      if (assemblyProgress >= 0.999) {
        assemblyProgress = 1;
        automaton.registry.applyAssemblyState(1, true);
        if (pendingWriteAfterAssembly) {
          mode = 'writing';
          pendingWriteAfterAssembly = false;
          setTimeout(() => {
            if (mode !== 'assembling') assemblyBanner.classList.add('hidden');
          }, 550);
          updateStatusUI(`Inscribing "${currentPlan.text}"...`, 'writing');
        } else {
          mode = 'idle';
          setTimeout(() => assemblyBanner.classList.add('hidden'), 650);
          updateStatusUI('Assembled — Ready to Write', '');
        }
      }
    } else if (mode === 'writing') {
      const subSteps = 6;
      const stepDt = (dt * speedMultiplier) / subSteps;
      wheelSpeed = 0.72 * speedMultiplier;

      for (let s = 0; s < subSteps; s++) {
        writeElapsed += stepDt;
        const sample = sampleCalligraphyAtTime(currentPlan, writeElapsed);
        currentPaperU = sample.u;
        currentPaperV = sample.v;
        currentPenDown = sample.penDown ? 1 : 0;

        if (sample.penDown) {
          const canvasU = 0.5 + (sample.u - 0.5) * 0.84;
          const canvasV = 0.5 + (sample.v - 0.5) * 0.72;
          if (prevDrawnU !== null && prevDrawnV !== null) {
            materials.parchment.drawSegment(
              prevDrawnU,
              prevDrawnV,
              canvasU,
              canvasV,
              sample.pressure
            );
          } else {
            materials.parchment.drawSegment(
              canvasU,
              canvasV,
              canvasU + 0.0004,
              canvasV + 0.0004,
              sample.pressure
            );
          }
          prevDrawnU = canvasU;
          prevDrawnV = canvasV;
        } else {
          prevDrawnU = null;
          prevDrawnV = null;
        }
      }

      automaton.updateKinematics({
        dt,
        targetPaperU: currentPaperU,
        targetPaperV: currentPaperV,
        penDownAmount: currentPenDown,
        wheelDeltaAngle: wheelSpeed * dt,
        activityLevel: Math.abs(wheelSpeed),
      });
      audio.updateRunning(dt, wheelSpeed, currentPenDown > 0.5);

      const pct = Math.min(100, Math.round((writeElapsed / currentPlan.totalDuration) * 100));
      teleProgress.textContent = `${pct}%`;
      teleQuill.textContent = currentPenDown > 0.5 ? 'Inscribing' : 'Lifted';
      teleRpm.textContent = ((wheelSpeed * 60) / (Math.PI * 2)).toFixed(1);

      if (writeElapsed >= currentPlan.totalDuration) {
        audio.silenceQuill();
        teleQuill.textContent = 'Resting';
        teleRpm.textContent = '0.0';
        teleProgress.textContent = '100%';
        if (cinemaActive) {
          mode = 'cinema_finale';
          cinemaFinaleElapsed = 0;
          updateStatusUI(`Cinema Finale — "${currentPlan.text}"`, '');
        } else {
          mode = 'idle';
          updateStatusUI(`Completed "${currentPlan.text}"`, '');
        }
      }
    } else if (mode === 'cinema_finale') {
      cinemaFinaleElapsed += dt;
      automaton.updateKinematics({
        dt,
        targetPaperU: currentPaperU,
        targetPaperV: currentPaperV,
        penDownAmount: 0,
        wheelDeltaAngle: 0,
        activityLevel: 0,
      });
      if (cinemaFinaleElapsed >= 1.35) {
        mode = 'idle';
        void finishCinemaRecording();
      }
    } else if (mode === 'handcrank') {
      crankVelocityPulse = Math.max(0, crankVelocityPulse - dt * 5);
      automaton.updateKinematics({
        dt,
        targetPaperU: currentPaperU,
        targetPaperV: currentPaperV,
        penDownAmount: currentPenDown,
        wheelDeltaAngle: 0,
        activityLevel: crankVelocityPulse,
      });
      if (crankVelocityPulse < 0.05) {
        teleRpm.textContent = '0.0';
      }
    } else {
      if (assemblyProgress >= 0.999) {
        automaton.updateKinematics({
          dt,
          targetPaperU: currentPaperU,
          targetPaperV: currentPaperV,
          penDownAmount: 0,
          wheelDeltaAngle: 0,
          activityLevel: 0,
        });
      }
      teleRpm.textContent = '0.0';
      teleQuill.textContent = assemblyProgress >= 0.999 ? 'Ready' : 'Inspecting';
    }

    // Raycast hover inspection (plus crank grab hover cue)
    hoverCheckTimer += dt;
    if (pointerHovering && !isDragging3DCrank && !cinemaActive && hoverCheckTimer > 0.065) {
      hoverCheckTimer = 0;
      raycaster.setFromCamera(pointer, camera);

      let showedCrankTip = false;
      if (assemblyProgress >= 0.999) {
        const crankHover = raycaster.intersectObjects(
          [automaton.crankHitTarget, automaton.crankArm],
          true
        );
        if (crankHover.length > 0) {
          canvas.style.cursor = 'grab';
          automaton.setCrankHalo(0.65);
          tooltipStage.textContent = 'Interactive Winding Crank';
          tooltipName.textContent = 'Ivory Hand Crank';
          tooltipSpec.textContent = 'Click & drag clockwise ↻ to hand-wind gears & write!';
          partTooltip.style.left = `${Math.min(window.innerWidth - 260, lastMouseX + 16)}px`;
          partTooltip.style.top = `${Math.min(window.innerHeight - 100, lastMouseY + 16)}px`;
          partTooltip.classList.remove('hidden');
          showedCrankTip = true;
        } else {
          canvas.style.cursor = 'grab';
          automaton.setCrankHalo(handCrankMode ? 0.45 : 0);
        }
      }

      if (!showedCrankTip) {
        const hits = raycaster.intersectObjects(automaton.root.children, true);
        const part = hits.length > 0 ? automaton.registry.findPartForObject(hits[0].object) : null;
        if (part) {
          tooltipStage.textContent = `Phase ${part.phase} · ${part.phaseName}`;
          tooltipName.textContent = part.name;
          tooltipSpec.textContent = part.spec;
          partTooltip.style.left = `${Math.min(window.innerWidth - 260, lastMouseX + 16)}px`;
          partTooltip.style.top = `${Math.min(window.innerHeight - 100, lastMouseY + 16)}px`;
          partTooltip.classList.remove('hidden');
        } else {
          partTooltip.classList.add('hidden');
        }
      }
    }

    composer.render();
  }

  requestAnimationFrame(animate);
}

bootstrap();
