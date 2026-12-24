'use strict';

function setupMedia({ audio, voice, text }, $) {
  const music = $('#musicPlayer');
  const message = $('#voicePlayer');
  const toggle = $('#player');
  const voiceLabel = $('#voiceLabel');
  let restoreMusic = false;
  let previousVolume = 1;
  let fading;
  let voiceAttempt = 0;
  let active = false;

  function playerState(playing) {
    toggle.querySelector('span').textContent = playing ? text.pause : text.play;
    toggle.querySelector('use').setAttribute('href', playing ? '#pause' : '#wave');
  }
  function audioError() {
    playerState(false);
    $('#failure').hidden = false;
  }
  function play() {
    $('#failure').hidden = true;
    if (music.error) music.load();
    music.play().catch(error => {
      if (error.name !== 'AbortError') audioError();
    });
  }
  function pause() {
    restoreMusic = false;
    music.pause();
  }
  music.src = audio;
  music.addEventListener('error', audioError);
  music.addEventListener('play', () => playerState(true));
  music.addEventListener('pause', () => playerState(false));
  music.addEventListener('playing', () => { $('#failure').hidden = true; });

  function setVolume(track, level) {
    try {
      track.volume = level;
      return Math.abs(track.volume - level) < .001;
    } catch {
      return false;
    }
  }

  function stopVoice(resume, rewind) {
    ++voiceAttempt;
    active = false;
    cancelAnimationFrame(fading);
    const shouldPlay = resume && restoreMusic;
    restoreMusic = false;
    message.pause();
    if (rewind && message.readyState) message.currentTime = 0;
    setVolume(message, 1);
    if (fading !== undefined) setVolume(music, previousVolume);
    fading = undefined;
    voiceLabel.textContent = message.ended ? text.voiceReplay :
      message.currentTime > 0 ? text.voiceResume : text.listen;
    if (shouldPlay && music.paused) play();
  }

  function enableMusic() {
    if (active) stopVoice(false, true);
    play();
  }
  $('#retry').onclick = enableMusic;
  toggle.onclick = () => music.paused ? enableMusic() : pause();

  // Keep the mobile play() gesture. On devices with fixed volume, pause first.
  function fadeMusic() {
    previousVolume = music.volume;
    if (!setVolume(message, .05) || !setVolume(music, previousVolume * .95)) {
      music.pause();
      setVolume(message, 1);
      return;
    }
    const start = performance.now();
    function fade(now) {
      const t = Math.max(0, Math.min(1, (now - start) / 400));
      setVolume(music, previousVolume * .95 * (1 - t));
      setVolume(message, .05 + .95 * t);
      if (t < 1) fading = requestAnimationFrame(fade);
      else music.pause();
    }
    fading = requestAnimationFrame(fade);
  }

  function voiceError() {
    if (!active) return;
    stopVoice(true, true);
    $('#voiceStatus').textContent = text.voiceError;
    voiceLabel.textContent = text.retry;
  }
  function startVoice() {
    const attempt = ++voiceAttempt;
    active = true;
    $('#voiceStatus').textContent = '';
    if (!message.hasAttribute('src') || message.error) message.src = voice.src;
    if (message.ended) message.currentTime = 0;
    restoreMusic = !music.paused;
    if (restoreMusic) fadeMusic();
    voiceLabel.textContent = text.voicePause;
    message.play().catch(() => {
      if (voiceAttempt === attempt) voiceError();
    });
  }
  if (voice.enabled && voice.src) {
    $('#voiceBlock').hidden = false;
    $('#voiceToggle').onclick = () => active ? stopVoice(true, false) : startVoice();
    message.addEventListener('ended', () => {
      if (active && message.ended) stopVoice(true, false);
    });
    message.addEventListener('error', voiceError);
    message.addEventListener('pause', () => {
      if (active && message.paused && !message.ended) stopVoice(true, false);
    });
    if (voice.transcript.trim()) {
      $('#transcript').textContent = voice.transcript;
      const read = $('#readVoice');
      read.hidden = false;
      read.onclick = () => {
        const open = $('#transcript').hidden;
        $('#transcript').hidden = !open;
        read.setAttribute('aria-expanded', String(open));
        read.textContent = open ? text.collapse : text.transcript;
      };
    }
  }

  function leaveFinal() {
    if (!voice.enabled) return;
    stopVoice(true, true);
    $('#voiceStatus').textContent = '';
    $('#transcript').hidden = true;
    $('#readVoice').setAttribute('aria-expanded', 'false');
    $('#readVoice').textContent = text.transcript;
  }
  return { play, pause, leaveFinal };
}
