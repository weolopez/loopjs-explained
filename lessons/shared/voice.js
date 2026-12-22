// Plays one recorded clip per lesson line and keeps the lesson clock locked to it.
export class Voice {
  constructor(lesson, base) {
    this.lesson = lesson;
    this.on = true;
    this.current = null;
    this.clips = lesson.cues.map((cue) => {
      if (!cue.clip) return null;
      const a = new Audio(`${base}${cue.clip.file}?v=${cue.clip.seconds}`);
      a.preload = "auto";
      return a;
    });
  }

  stop() {
    this.current?.pause();
    this.current = null;
  }

  /** Advance the lesson clock by one frame and return the new time. */
  advance(time, dt, rate) {
    const next = time + dt * rate;
    if (!this.on) { this.stop(); return next; }
    const index = this.lesson.indexAt(next), cue = this.lesson.cues[index], clip = this.clips[index];
    const offset = next - cue.start;
    if (!clip || clip.error || offset >= cue.clip.seconds - 0.05) {
      if (this.current !== clip) this.stop();
      return next; // a pause between lines, or a line without a clip
    }
    if (this.current !== clip) {
      this.stop();
      this.current = clip;
      clip.currentTime = offset;
      clip.play().catch((e) => { if (e.name === "NotAllowedError") this.blocked?.(); });
    }
    clip.playbackRate = rate;
    // The audio is the clock while a clip plays, so visuals wait if it is still loading.
    return cue.start + Math.max(clip.currentTime, clip.ended ? offset : 0);
  }
}
