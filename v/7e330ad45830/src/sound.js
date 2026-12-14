// The soft chime played when a guided step's timer reaches 0:00 (session-view.js decides when, and whether the
// student has it switched on). Two quiet sine notes that fade out, made in the browser, so there is no sound file.
// Browsers only allow sound after the student has pressed something, so primeSound() runs on Start timer.

export const chimeLog = { played: 0 }; // counts chimes, so the tests can check one played without listening

let audio = null;

/** Creates (or wakes) the audio output while a press is being handled, so a chime later is allowed to play. */
export function primeSound() {
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") audio.resume();
  } catch {
    audio = null; // no Web Audio here: the chime is simply skipped
  }
}

function note(frequency, startsIn, length) {
  const start = audio.currentTime + startsIn;
  const tone = audio.createOscillator();
  const volume = audio.createGain();
  tone.type = "sine";
  tone.frequency.value = frequency;
  volume.gain.setValueAtTime(0.0001, start);
  volume.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
  volume.gain.exponentialRampToValueAtTime(0.0001, start + length);
  tone.connect(volume).connect(audio.destination);
  tone.start(start);
  tone.stop(start + length + 0.05);
}

/** Plays the chime: a soft high note and a lower one (E6 then A5). */
export function playChime() {
  chimeLog.played += 1;
  primeSound();
  if (!audio) return;
  note(1318.5, 0, 0.9);
  note(880, 0.18, 1.2);
}
