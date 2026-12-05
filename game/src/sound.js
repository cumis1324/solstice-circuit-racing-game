// Sound, all of it synthesized with WebAudio: a low engine note that follows the player's
// speed, and short beeps for the countdown, the green light, a completed lap and the finish.
// Nothing loads, nothing is sampled. Browsers only allow audio after a gesture, so the
// engine starts on the first confirm press and everything here quietly does nothing until
// then (and forever, where audio is unavailable).

export function createSound() {
  let context = null;
  let engine = null;
  let engineGain = null;

  function ensure() {
    if (context !== null) return context !== undefined;
    try {
      context = new window.AudioContext();
      engine = context.createOscillator();
      engineGain = context.createGain();
      engine.type = 'sawtooth';
      engine.frequency.value = 55;
      engineGain.gain.value = 0;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engine.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(context.destination);
      engine.start();
    } catch {
      context = undefined;
    }
    return context !== undefined;
  }

  function beep(freq, seconds, delay = 0, gain = 0.12) {
    if (!ensure()) return;
    const at = context.currentTime + delay;
    const osc = context.createOscillator();
    const amp = context.createGain();
    osc.type = 'square';
    osc.frequency.value = freq;
    amp.gain.setValueAtTime(gain, at);
    amp.gain.exponentialRampToValueAtTime(0.001, at + seconds);
    osc.connect(amp);
    amp.connect(context.destination);
    osc.start(at);
    osc.stop(at + seconds);
  }

  return {
    /** Call from a user gesture: unlocks audio and starts the engine note. */
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume();
    },
    count() { beep(440, 0.14); },
    go() { beep(880, 0.4, 0, 0.16); },
    lap() { beep(660, 0.1); beep(990, 0.18, 0.1); },
    finish() { beep(523, 0.14); beep(659, 0.14, 0.14); beep(784, 0.14, 0.28); beep(1046, 0.42, 0.42, 0.16); },
    /** Follow the player's car: pitch and volume from speed, silent unless racing. */
    engine(speedRatio, racing) {
      if (context === null || context === undefined || engine === null) return;
      const target = racing ? 0.028 + speedRatio * 0.02 : 0;
      engine.frequency.setTargetAtTime(52 + speedRatio * 118, context.currentTime, 0.08);
      engineGain.gain.setTargetAtTime(target, context.currentTime, 0.12);
    },
  };
}
