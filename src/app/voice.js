// Saying a few words out loud, for Called shot: whoever is aiming is looking
// at the target, not at the phone.
//
// This uses the browser's own speech (speechSynthesis). Nothing is sent
// anywhere and no sound file is needed, so it works without a connection if
// the phone has a voice installed, which phones do.
//
// UNVERIFIED on the iPhone: whether Safari and the home-screen app speak at
// all here, and whether a call still comes out once the screen has not been
// touched for a while. Browsers only let a page start speaking from a tap, so
// prime() has to be called from the tap that starts the session; whether that
// is enough on the iPhone has not been tried. If nothing can be said, the call
// is still shown on screen and the game carries on.

/**
 * @param {{ speechSynthesis?: SpeechSynthesis, SpeechSynthesisUtterance?: typeof SpeechSynthesisUtterance }} [host]
 * @returns {{ supported: boolean, prime(): void, say(text: string): void, stop(): void }}
 */
export function createVoice(host = globalThis) {
  const synth = host.speechSynthesis;
  const Utterance = host.SpeechSynthesisUtterance;
  const supported = Boolean(synth && Utterance);

  const speak = (text, volume) => {
    if (!supported) return;
    try {
      // Drop anything still being said: only the newest call matters.
      synth.cancel();
      const utterance = new Utterance(text);
      utterance.volume = volume;
      utterance.rate = 1.05;
      synth.speak(utterance);
    } catch {
      // Speech is a convenience. A browser that refuses it must not stop a session.
    }
  };

  return {
    supported,
    /** Call from a tap: a silent word, so that later calls are allowed to be heard. */
    prime() {
      speak(' ', 0);
    },
    say(text) {
      speak(text, 1);
    },
    stop() {
      if (!supported) return;
      try {
        synth.cancel();
      } catch {
        // nothing to stop
      }
    },
  };
}
