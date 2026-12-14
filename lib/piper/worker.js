// Gera a voz neural fora da tela principal, para o app não travar.
import * as Piper from './piper-tts-web.js';
let ses = null;
self.onmessage = async (e) => {
  const { id, type, text, voiceId, wasmPaths } = e.data;
  try {
    if (type === 'stored') {
      self.postMessage({ id, ok: true, list: await Piper.stored() });
    } else if (type === 'init') {
      if (!ses) ses = await Piper.TtsSession.create({
        voiceId, wasmPaths,
        progress: (p) => p && self.postMessage({ id, progress: { loaded: p.loaded, total: p.total } }),
      });
      self.postMessage({ id, ok: true });
    } else if (type === 'predict') {
      if (!ses) throw new Error('voz não iniciada');
      const blob = await ses.predict(text);
      self.postMessage({ id, ok: true, blob });
    }
  } catch (err) {
    if (type === 'init') { Piper.TtsSession._instance = null; ses = null; }
    self.postMessage({ id, error: String((err && err.message) || err) });
  }
};
