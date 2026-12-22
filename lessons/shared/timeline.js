// Turns lesson.json plus recorded clips into timed cues. Shared by every lesson.
export function buildCues(script, recorded = {}) {
  let at = 0;
  return script.lines.map((line, i) => {
    // Ignore a clip recorded from older wording: silence beats saying something else.
    const clip = recorded[line.id]?.text === line.text ? recorded[line.id] : null;
    const newChapter = script.lines[i + 1]?.chapter !== line.chapter;
    const hold = line.hold ?? 0; // extra seconds of silence, such as time to scan a code
    const seconds = hold + (clip ? clip.seconds + (newChapter ? 1.3 : 0.7) : Math.max(4, (line.text.split(/\s+/).length / script.wordsPerMinute) * 60 + 1.2));
    const cue = { ...line, start: at, seconds, clip };
    at += seconds;
    return cue;
  });
}
export function cueIndex(cues, time) {
  const i = cues.findIndex((c) => time < c.start + c.seconds);
  return i < 0 ? cues.length - 1 : i;
}
