"use strict";

const REFERENCE_PHRASES = [
  {
    id: "legal_votes_v1",
    title: "Legal votes",
    text: "If you count the legal votes, I easily win.",
    tempo: "Clear setup, then stronger finish on easily win",
    audioSrc: "assets/trump-references/legal_votes_v1.wav",
  },
  {
    id: "blue_wave_v1",
    title: "Blue wave",
    text: "There was no blue wave that they predicted.",
    tempo: "Short, clipped delivery with emphasis on no blue wave",
    audioSrc: "assets/trump-references/blue_wave_v1.wav",
  },
  {
    id: "republican_woman_v1",
    title: "Republican woman",
    text: "This was also the year of the Republican woman, more Republican women were elected to Congress than ever before.",
    tempo: "Measured statement, carrying through the full Congress line",
    audioSrc: "assets/trump-references/republican_woman_v1.wav",
  },
  {
    id: "counted_votes_v1",
    title: "Counted votes",
    text: "We want every legal vote counted and I want every legal vote counted.",
    tempo: "Steady and direct, with repeated emphasis on counted",
    audioSrc: "assets/trump-references/counted_votes_v1.wav",
  },
];

const SCORE_DEFINITIONS = [
  {
    key: "acoustic_similarity",
    label: "Acoustic similarity to reference",
    tooltip: "Compares the combined pitch, rhythm, energy, timing, and pause features from your recording against the selected Trump reference profile before any score cap is applied.",
  },
  {
    key: "confidence_score",
    label: "Confidence for this comparison",
    tooltip: "Estimates whether your recording had enough usable sound, speech-like pitch, and clean audio to compare it reliably with the Trump reference phrase.",
  },
  {
    key: "pitch_similarity",
    label: "Pitch/prosody compared to reference",
    tooltip: "Compares your average pitch, pitch variation, and pitch contour against the selected Trump reference phrase profile.",
  },
  {
    key: "rhythm_similarity",
    label: "Rhythm compared to reference",
    tooltip: "Compares your speaking rate and energy-peak rhythm pattern against the rhythm expected for the Trump reference phrase.",
  },
  {
    key: "energy_similarity",
    label: "Energy compared to reference",
    tooltip: "Compares your loudness, loudness variation, and energy shape over time against the selected reference phrase profile.",
  },
  {
    key: "timing_similarity",
    label: "Timing compared to reference",
    tooltip: "Compares your phrase duration, speech duration, and speech timing pattern against the selected Trump reference phrase.",
  },
  {
    key: "pause_similarity",
    label: "Pause pattern compared to reference",
    tooltip: "Compares the amount and distribution of pauses in your recording against the pause pattern expected for the reference phrase.",
  },
  {
    key: "content_gate_score",
    label: "Phrase/content match",
    tooltip: "Checks whether your duration, speaking rate, pauses, and timing roughly match the selected Trump phrase. It does not transcribe or verify exact words.",
  },
];

const state = {
  selectedPhrase: REFERENCE_PHRASES[0],
  referenceProfiles: new Map(),
  referenceAudioBlobs: new Map(),
  selectedReferenceProfile: null,
  stream: null,
  recorder: null,
  chunks: [],
  audioBlob: null,
  audioUrl: null,
  startedAt: 0,
  timerId: null,
  meterId: null,
  meterAnalyser: null,
  meterData: null,
  meterContext: null,
};

const els = {
  phraseSelect: document.querySelector("#phrase-select"),
  referenceText: document.querySelector("#reference-text"),
  referenceNote: document.querySelector("#reference-note"),
  referenceAudioStatus: document.querySelector("#reference-audio-status"),
  playReferenceButton: document.querySelector("#play-reference-button"),
  referenceAudio: document.querySelector("#reference-audio"),
  recordButton: document.querySelector("#record-button"),
  playButton: document.querySelector("#play-button"),
  scoreButton: document.querySelector("#score-button"),
  testReferenceButton: document.querySelector("#test-reference-button"),
  previewAudio: document.querySelector("#preview-audio"),
  statusPill: document.querySelector("#status-pill"),
  timer: document.querySelector("#timer"),
  meterBar: document.querySelector("#meter-bar"),
  waveform: document.querySelector("#waveform"),
  overallScore: document.querySelector("#overall-score"),
  scoreGrid: document.querySelector("#score-grid"),
  gateMessage: document.querySelector("#gate-message"),
  recordingHelp: document.querySelector("#recording-help"),
  selfTestStatus: document.querySelector("#self-test-status"),
};

init();

function init() {
  renderPhraseOptions();
  renderSelectedPhrase();
  loadSelectedReferenceProfile();
  renderEmptyScores();
  drawEmptyWaveform();

  els.phraseSelect.addEventListener("change", () => {
    state.selectedPhrase = REFERENCE_PHRASES.find((phrase) => phrase.id === els.phraseSelect.value) ?? REFERENCE_PHRASES[0];
    renderSelectedPhrase();
    loadSelectedReferenceProfile();
    resetScores();
  });

  els.playReferenceButton.addEventListener("click", () => {
    if (!state.selectedPhrase.audioSrc) return;
    els.referenceAudio.currentTime = 0;
    els.referenceAudio.play();
  });

  els.recordButton.addEventListener("click", () => {
    if (state.recorder?.state === "recording") {
      stopRecording();
    } else {
      startRecording();
    }
  });

  els.playButton.addEventListener("click", () => {
    if (!state.audioUrl) return;
    els.previewAudio.hidden = false;
    els.previewAudio.currentTime = 0;
    els.previewAudio.play();
  });

  els.scoreButton.addEventListener("click", scoreRecording);
  els.testReferenceButton.addEventListener("click", useReferenceAsTestRecording);
}

function renderPhraseOptions() {
  els.phraseSelect.innerHTML = REFERENCE_PHRASES.map(
    (phrase) => `<option value="${phrase.id}">${phrase.title}</option>`
  ).join("");
}

function renderSelectedPhrase() {
  els.phraseSelect.value = state.selectedPhrase.id;
  els.referenceText.textContent = state.selectedPhrase.text;
  els.referenceNote.textContent = `Reference clip: ${state.selectedPhrase.title}. ${state.selectedPhrase.tempo}. Say the exact phrase above.`;
  els.referenceAudio.src = state.selectedPhrase.audioSrc;
  els.referenceAudio.load();
  els.referenceAudioStatus.textContent = "Loading Trump reference audio...";
  els.selfTestStatus.textContent = "Reference self-check will appear after the clip loads.";
  els.playReferenceButton.disabled = true;
  els.testReferenceButton.disabled = true;
}

async function loadSelectedReferenceProfile() {
  const phrase = state.selectedPhrase;
  state.selectedReferenceProfile = null;
  els.scoreButton.disabled = !state.audioBlob;

  if (state.referenceProfiles.has(phrase.id)) {
    state.selectedReferenceProfile = state.referenceProfiles.get(phrase.id);
    renderReferenceReadyStatus(state.selectedReferenceProfile);
    els.playReferenceButton.disabled = false;
    els.testReferenceButton.disabled = false;
    els.scoreButton.disabled = !state.audioBlob;
    return;
  }

  try {
    const response = await fetch(phrase.audioSrc);
    if (!response.ok) throw new Error("Reference audio request failed.");
    const audioBlob = await response.blob();
    const referenceFeatures = await extractFeaturesFromBlob(audioBlob);
    const profile = profileFromReferenceFeatures(referenceFeatures);
    profile.selfCheck = window.VoiceScoring.scoreAgainstProfile(referenceFeatures, profile);
    state.referenceAudioBlobs.set(phrase.id, audioBlob);
    state.referenceProfiles.set(phrase.id, profile);
    state.selectedReferenceProfile = profile;
    renderReferenceReadyStatus(profile);
    els.playReferenceButton.disabled = false;
    els.testReferenceButton.disabled = false;
    els.scoreButton.disabled = !state.audioBlob;
  } catch (error) {
    els.referenceAudioStatus.textContent = "Reference audio could not be loaded. Try running the project from a local static server.";
    els.selfTestStatus.textContent = "Reference self-check could not run because the clip did not load.";
    els.playReferenceButton.disabled = true;
    els.testReferenceButton.disabled = true;
    els.scoreButton.disabled = true;
  }
}

function renderReferenceReadyStatus(profile) {
  const selfCheckScore = profile.selfCheck?.overall_similarity;
  const selfCheckText = Number.isFinite(selfCheckScore) ? ` Self-check: ${selfCheckScore}/100.` : "";
  els.referenceAudioStatus.textContent = `Trump reference audio loaded. The acoustic profile is ready.${selfCheckText}`;
  els.selfTestStatus.textContent = Number.isFinite(selfCheckScore)
    ? `Reference compared against itself scores ${selfCheckScore}/100.`
    : "Reference self-check is ready.";
}

async function startRecording() {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    setStatus("Recording unsupported");
    els.recordingHelp.textContent = "This browser does not expose microphone recording through MediaRecorder.";
    return;
  }

  try {
    state.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });

    state.chunks = [];
    state.recorder = new MediaRecorder(state.stream);
    state.recorder.addEventListener("dataavailable", (event) => {
      if (event.data.size > 0) state.chunks.push(event.data);
    });
    state.recorder.addEventListener("stop", handleRecordingStop);
    state.recorder.start();

    state.startedAt = Date.now();
    state.timerId = window.setInterval(updateTimer, 200);
    startInputMeter(state.stream);
    setStatus("Recording", true);
    els.recordButton.textContent = "Stop recording";
    els.recordButton.classList.add("recording");
    els.playButton.disabled = true;
    els.scoreButton.disabled = true;
    resetScores();
  } catch (error) {
    setStatus("Mic unavailable");
    els.recordingHelp.textContent = "Microphone permission is needed to run the demo in the browser.";
  }
}

function stopRecording() {
  if (state.recorder?.state === "recording") state.recorder.stop();
}

function handleRecordingStop() {
  stopInputMeter();
  stopStream();
  window.clearInterval(state.timerId);

  state.audioBlob = new Blob(state.chunks, { type: state.recorder.mimeType || "audio/webm" });
  if (state.audioUrl) URL.revokeObjectURL(state.audioUrl);
  state.audioUrl = URL.createObjectURL(state.audioBlob);
  els.previewAudio.src = state.audioUrl;
  els.playButton.disabled = false;
  els.scoreButton.disabled = !state.selectedReferenceProfile;
  els.recordButton.textContent = "Record again";
  els.recordButton.classList.remove("recording");
  setStatus("Captured");
  els.recordingHelp.textContent = "Recording captured. Play it back or compare it against the selected Trump reference phrase.";
  drawBlobWaveform(state.audioBlob);
}

async function scoreRecording() {
  if (!state.audioBlob) return;
  if (!state.selectedReferenceProfile) {
    els.gateMessage.textContent = "The selected Trump reference audio is still loading. Try comparing again in a moment.";
    return;
  }
  setStatus("Scoring");
  els.scoreButton.disabled = true;

  try {
    const features = await extractFeaturesFromBlob(state.audioBlob);
    const result = window.VoiceScoring.scoreAgainstProfile(features, state.selectedReferenceProfile);
    renderScores(result);
    setStatus("Scored");
  } catch (error) {
    setStatus("Scoring failed");
    els.gateMessage.textContent = "The recording could not be decoded. Try recording again in this browser.";
  } finally {
    els.scoreButton.disabled = false;
  }
}

async function useReferenceAsTestRecording() {
  if (!state.selectedReferenceProfile) return;

  setStatus("Loading test");
  els.testReferenceButton.disabled = true;
  els.scoreButton.disabled = true;

  try {
    const blob = await getSelectedReferenceBlob();
    state.audioBlob = blob;
    if (state.audioUrl) URL.revokeObjectURL(state.audioUrl);
    state.audioUrl = URL.createObjectURL(blob);
    els.previewAudio.src = state.audioUrl;
    els.previewAudio.hidden = false;
    els.playButton.disabled = false;
    els.scoreButton.disabled = false;
    els.recordButton.textContent = "Record again";
    els.recordButton.classList.remove("recording");
    els.recordingHelp.textContent = "Trump reference clip loaded as the test recording. It should score high against itself.";
    drawBlobWaveform(blob);
    await scoreRecording();
  } catch (error) {
    setStatus("Test failed");
    els.gateMessage.textContent = "The Trump reference test clip could not be loaded. Try running the project from a local static server.";
  } finally {
    els.testReferenceButton.disabled = !state.selectedReferenceProfile;
  }
}

async function getSelectedReferenceBlob() {
  const phrase = state.selectedPhrase;
  if (state.referenceAudioBlobs.has(phrase.id)) return state.referenceAudioBlobs.get(phrase.id);

  const response = await fetch(phrase.audioSrc);
  if (!response.ok) throw new Error("Reference audio request failed.");
  const blob = await response.blob();
  state.referenceAudioBlobs.set(phrase.id, blob);
  return blob;
}

async function extractFeaturesFromBlob(blob) {
  const arrayBuffer = await blob.arrayBuffer();
  const audioContext = new AudioContext();
  const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
  const samples = mixToMono(audioBuffer);
  const sampleRate = audioBuffer.sampleRate;
  await audioContext.close();

  const frameSize = Math.round(sampleRate * 0.04);
  const hopSize = Math.round(sampleRate * 0.02);
  const frames = frameSignal(samples, frameSize, hopSize);
  const rmsValues = frames.map(rms);
  const maxRms = Math.max(...rmsValues, 0.0001);
  const threshold = Math.max(0.018, percentile(rmsValues, 35) * 1.35);
  const speechMask = rmsValues.map((value) => (value > threshold ? 1 : 0));
  const pitchValues = frames.map((frame, index) => speechMask[index] ? estimatePitch(frame, sampleRate) : 0);
  const voicedPitch = pitchValues.filter((value) => value > 0);
  const normalizedEnergy = rmsValues.map((value) => Math.min(1, value / maxRms));
  const pauseMask = speechMask.map((value) => value ? 0 : 1);
  const peakCount = countEnergyPeaks(normalizedEnergy, speechMask);
  const durationSec = samples.length / sampleRate;
  const speechDurationSec = speechMask.reduce((sum, value) => sum + value, 0) * hopSize / sampleRate;
  const pauseCount = countPauseRuns(pauseMask, hopSize / sampleRate);

  // These browser-only features are approximations. They are useful for a transparent MVP,
  // but they are not a replacement for a calibrated speech or speaker verification model.
  return {
    pitch: {
      meanHz: mean(voicedPitch),
      stdHz: standardDeviation(voicedPitch),
      voicedRatio: voicedPitch.length / Math.max(frames.length, 1),
      contour: contourFromValues(pitchValues, 12, true),
    },
    rhythm: {
      syllableRate: peakCount / Math.max(speechDurationSec, 0.001),
      peakCount,
      pattern: contourFromValues(normalizedEnergy.map((value, index) => speechMask[index] ? value : 0), 12, false),
    },
    energy: {
      mean: mean(rmsValues),
      std: standardDeviation(rmsValues),
      contour: contourFromValues(normalizedEnergy, 12, false),
    },
    timing: {
      durationSec,
      speechDurationSec,
      speechMask: contourFromValues(speechMask, 12, false),
    },
    pauses: {
      pauseRatio: 1 - speechDurationSec / Math.max(durationSec, 0.001),
      pauseCount,
      pauseMask: contourFromValues(pauseMask, 12, false),
    },
    quality: {
      clippingRatio: samples.filter((sample) => Math.abs(sample) > 0.98).length / Math.max(samples.length, 1),
    },
  };
}

function profileFromReferenceFeatures(features) {
  return {
    pitch: {
      meanHz: features.pitch.meanHz,
      meanToleranceHz: Math.max(70, features.pitch.meanHz * 0.45),
      stdHz: features.pitch.stdHz,
      stdToleranceHz: Math.max(28, features.pitch.stdHz * 0.8),
      voicedRatio: features.pitch.voicedRatio,
      contour: features.pitch.contour,
    },
    rhythm: {
      syllableRate: features.rhythm.syllableRate,
      syllableRateTolerance: Math.max(1.1, features.rhythm.syllableRate * 0.38),
      peakCount: features.rhythm.peakCount,
      peakCountTolerance: Math.max(3, features.rhythm.peakCount * 0.38),
      pattern: features.rhythm.pattern,
    },
    energy: {
      mean: features.energy.mean,
      meanTolerance: Math.max(0.06, features.energy.mean * 0.75),
      std: features.energy.std,
      stdTolerance: Math.max(0.045, features.energy.std * 0.85),
      contour: features.energy.contour,
    },
    timing: {
      durationSec: features.timing.durationSec,
      durationToleranceSec: Math.max(0.45, features.timing.durationSec * 0.28),
      speechDurationSec: features.timing.speechDurationSec,
      speechDurationToleranceSec: Math.max(0.4, features.timing.speechDurationSec * 0.3),
      speechMask: features.timing.speechMask,
    },
    pauses: {
      pauseRatio: features.pauses.pauseRatio,
      pauseRatioTolerance: Math.max(0.12, features.pauses.pauseRatio * 0.8),
      pauseCount: features.pauses.pauseCount,
      pauseCountTolerance: Math.max(1.5, features.pauses.pauseCount * 0.8),
      pauseMask: features.pauses.pauseMask,
    },
    contentGate: { minimumScore: 58, failedCap: 62 },
  };
}

function mixToMono(audioBuffer) {
  const output = new Float32Array(audioBuffer.length);
  for (let channel = 0; channel < audioBuffer.numberOfChannels; channel += 1) {
    const channelData = audioBuffer.getChannelData(channel);
    for (let index = 0; index < channelData.length; index += 1) {
      output[index] += channelData[index] / audioBuffer.numberOfChannels;
    }
  }
  return output;
}

function frameSignal(samples, frameSize, hopSize) {
  const frames = [];
  for (let start = 0; start + frameSize <= samples.length; start += hopSize) {
    frames.push(samples.slice(start, start + frameSize));
  }
  return frames.length ? frames : [samples];
}

function rms(frame) {
  if (!frame.length) return 0;
  let sum = 0;
  for (const sample of frame) sum += sample * sample;
  return Math.sqrt(sum / frame.length);
}

function estimatePitch(frame, sampleRate) {
  const minHz = 75;
  const maxHz = 380;
  const minLag = Math.floor(sampleRate / maxHz);
  const maxLag = Math.floor(sampleRate / minHz);
  let bestLag = 0;
  let bestCorrelation = 0;
  let frameEnergy = 0;

  for (const sample of frame) frameEnergy += sample * sample;
  if (frameEnergy < 0.00008) return 0;

  for (let lag = minLag; lag <= maxLag; lag += 1) {
    let correlation = 0;
    for (let index = 0; index < frame.length - lag; index += 1) {
      correlation += frame[index] * frame[index + lag];
    }
    const normalized = correlation / frameEnergy;
    if (normalized > bestCorrelation) {
      bestCorrelation = normalized;
      bestLag = lag;
    }
  }

  return bestCorrelation > 0.28 && bestLag ? sampleRate / bestLag : 0;
}

function countEnergyPeaks(values, speechMask) {
  let count = 0;
  for (let index = 1; index < values.length - 1; index += 1) {
    const isPeak = values[index] > values[index - 1] && values[index] >= values[index + 1];
    if (speechMask[index] && isPeak && values[index] > 0.34) count += 1;
  }
  return count;
}

function countPauseRuns(pauseMask, secondsPerFrame) {
  let count = 0;
  let runLength = 0;
  for (const value of pauseMask) {
    if (value) {
      runLength += 1;
      continue;
    }
    if (runLength * secondsPerFrame >= 0.18) count += 1;
    runLength = 0;
  }
  if (runLength * secondsPerFrame >= 0.18) count += 1;
  return count;
}

function contourFromValues(values, bins, ignoreZeros) {
  if (!values.length) return Array.from({ length: bins }, () => 0);
  const output = [];
  const binSize = values.length / bins;
  const usableValues = ignoreZeros ? values.filter((value) => value > 0) : values;
  const min = Math.min(...usableValues, 0);
  const max = Math.max(...usableValues, 0.0001);

  for (let bin = 0; bin < bins; bin += 1) {
    const start = Math.floor(bin * binSize);
    const end = Math.max(start + 1, Math.floor((bin + 1) * binSize));
    const slice = values.slice(start, end).filter((value) => !ignoreZeros || value > 0);
    const value = slice.length ? mean(slice) : 0;
    output.push(max > min ? (value - min) / (max - min) : 0);
  }
  return output.map((value) => Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0);
}

function renderEmptyScores() {
  els.scoreGrid.innerHTML = SCORE_DEFINITIONS.map((score) => scoreCardMarkup(score, null)).join("");
}

function resetScores() {
  els.overallScore.textContent = "--";
  renderEmptyScores();
  els.gateMessage.textContent = "Record yourself saying the selected Trump reference phrase, then compare your take to the reference.";
}

function renderScores(result) {
  els.overallScore.textContent = `${result.overall_similarity}`;
  els.scoreGrid.innerHTML = SCORE_DEFINITIONS.map((score) => scoreCardMarkup(score, getScoreValue(score, result))).join("");
  els.gateMessage.textContent = result.content_gate.reason;
}

function getScoreValue(score, result) {
  if (score.key === "content_gate_score") return result.content_gate?.score;
  return result[score.key];
}

function scoreCardMarkup(score, value) {
  const displayValue = Number.isFinite(value) ? value : "--";
  const width = Number.isFinite(value) ? `${value}%` : "0%";
  return `
    <article class="score-card">
      <div class="score-title">
        <span>${score.label}</span>
        <button class="info-button" type="button" aria-label="${score.label} explanation" data-tooltip="${score.tooltip}">i</button>
      </div>
      <div class="score-value"><strong>${displayValue}</strong><span>/ 100</span></div>
      <div class="bar-track" aria-hidden="true"><span class="bar-fill" style="--score-width: ${width}"></span></div>
    </article>
  `;
}

function setStatus(text, isRecording = false) {
  els.statusPill.textContent = text;
  els.statusPill.classList.toggle("recording", isRecording);
}

function updateTimer() {
  const elapsed = Math.floor((Date.now() - state.startedAt) / 1000);
  els.timer.textContent = formatTime(elapsed);
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${minutes}:${String(remainder).padStart(2, "0")}`;
}

function startInputMeter(stream) {
  state.meterContext = new AudioContext();
  const source = state.meterContext.createMediaStreamSource(stream);
  state.meterAnalyser = state.meterContext.createAnalyser();
  state.meterAnalyser.fftSize = 512;
  state.meterData = new Uint8Array(state.meterAnalyser.fftSize);
  source.connect(state.meterAnalyser);

  const tick = () => {
    state.meterAnalyser.getByteTimeDomainData(state.meterData);
    let sum = 0;
    for (const value of state.meterData) {
      const centered = (value - 128) / 128;
      sum += centered * centered;
    }
    const level = Math.sqrt(sum / state.meterData.length);
    els.meterBar.style.transform = `scaleX(${Math.max(0.02, Math.min(1, level * 5))})`;
    state.meterId = requestAnimationFrame(tick);
  };
  tick();
}

function stopInputMeter() {
  cancelAnimationFrame(state.meterId);
  els.meterBar.style.transform = "scaleX(0.02)";
  state.meterContext?.close();
  state.meterContext = null;
}

function stopStream() {
  state.stream?.getTracks().forEach((track) => track.stop());
  state.stream = null;
}

async function drawBlobWaveform(blob) {
  try {
    const arrayBuffer = await blob.arrayBuffer();
    const audioContext = new AudioContext();
    const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
    drawWaveform(mixToMono(audioBuffer));
    await audioContext.close();
  } catch (error) {
    drawEmptyWaveform();
  }
}

function drawEmptyWaveform() {
  drawWaveform(new Float32Array(0));
}

function drawWaveform(samples) {
  const canvas = els.waveform;
  const context = canvas.getContext("2d");
  const { width, height } = canvas;
  context.clearRect(0, 0, width, height);
  context.fillStyle = "#101828";
  context.fillRect(0, 0, width, height);
  context.strokeStyle = "#8ee7dc";
  context.lineWidth = 3;
  context.beginPath();

  if (!samples.length) {
    context.moveTo(0, height / 2);
    context.lineTo(width, height / 2);
  } else {
    const step = Math.ceil(samples.length / width);
    for (let x = 0; x < width; x += 1) {
      const start = x * step;
      const end = Math.min(start + step, samples.length);
      let min = 1;
      let max = -1;
      for (let index = start; index < end; index += 1) {
        min = Math.min(min, samples[index]);
        max = Math.max(max, samples[index]);
      }
      context.moveTo(x, (1 + min) * height / 2);
      context.lineTo(x, (1 + max) * height / 2);
    }
  }
  context.stroke();
}

function mean(values) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function standardDeviation(values) {
  if (values.length < 2) return 0;
  const average = mean(values);
  return Math.sqrt(mean(values.map((value) => (value - average) ** 2)));
}

function percentile(values, percentage) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.floor((percentage / 100) * (sorted.length - 1));
  return sorted[index] ?? 0;
}
