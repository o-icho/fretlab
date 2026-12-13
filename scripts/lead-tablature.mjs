import * as at from "@coderline/alphatab";
import { parseFragment } from "parse5";

// Only editorial GP5 files. Render offline so the client never needs alphaTab,
// a synth, or a second transport. The result is a continuous strip of SVGs.
function notationOnly(svg) {
  function check(node) {
    if (node.nodeName === "#text") return;
    if (!["svg", "path", "g", "rect", "text", "circle"].includes(node.nodeName)) throw Error("Élément de tablature inattendu.");
    for (const { name, value } of node.attrs) {
      if (!/^(xmlns|version|width|height|class|d|transform|style|text-anchor|x|y|fill|stroke|stroke-width|cx|cy|r)$/.test(name) ||
          /url\s*\(|[\\@{}]/i.test(value)) throw Error("Attribut de tablature inattendu : " + name);
    }
    node.childNodes.forEach(check);
  }
  parseFragment(svg).childNodes.forEach(check);
  return svg;
}

export function renderLead(bytes, durationMs, offsetMs = 0) {
  if (!Number.isInteger(offsetMs)) throw Error("Décalage de tablature invalide.");
  const settings = new at.Settings();
  at.Logger.logLevel = at.LogLevel.Error;
  settings.core.enableLazyLoading = false;
  settings.display.staveProfile = at.StaveProfile.Tab;
  settings.display.layoutMode = at.LayoutMode.Horizontal;
  settings.display.barCountPerPartial = 4;
  settings.display.stretchForce = 1.4;
  settings.display.padding = [14, 12, 14, 12];
  // The numerous tiny tempo changes synchronize the recording. Keep their
  // timing, but don't print a new metronome marking above every measure.
  for (const element of ["EffectTempo", "EffectDynamics", "TrackNames", "EffectText"]) {
    settings.notation.elements.set(at.NotationElement[element], false);
  }
  settings.notation.rhythmMode = at.TabRhythmMode.ShowWithBeams;
  const ink = settings.display.resources;
  ink.mainGlyphColor = at.model.Color.fromJson("#000000");
  ink.secondaryGlyphColor = ink.mainGlyphColor;
  ink.staffLineColor = at.model.Color.fromJson("#555555");
  ink.barNumberColor = ink.mainGlyphColor;
  ink.barSeparatorColor = ink.mainGlyphColor;
  ink.tablatureFont.weight = at.model.FontWeight.Bold;
  ink.tablatureFont.size = 17;
  ink.engravingSettings.tabLineSpacing = 18;
  ink.engravingSettings.beatContentPadding = 7;
  const score = at.importer.ScoreLoader.loadScoreFromBytes(bytes, settings);
  const staff = score.tracks[0]?.staves[0];
  if (staff?.tuning.length !== 6 || !staff.bars.some(b => b.voices[0].beats.some(beat => beat.notes.length))) {
    throw Error("Piste lead à six cordes attendue.");
  }
  const renderer = new at.rendering.ScoreRenderer(settings);
  const strips = [];
  renderer.width = 1000;
  renderer.partialRenderFinished.on(({ x, width, height, renderResult }) => {
    strips.push({ x, width, height, svg: notationOnly(renderResult) });
  });
  try {
    renderer.renderScore(score, [0]);
    const bounds = renderer.boundsLookup;
    if (!strips.length || !bounds) throw Error("Rendu Guitar Pro impossible.");
    // The exported scores are through-composed, with tempo changes at bar lines.
    let bpm = score.tempo, time = offsetMs;
    const bars = staff.bars.map(({ masterBar: bar, voices }) => {
      if (bar.isRepeatStart || bar.repeatCount > 0 || bar.tempoAutomations.some(a => a.ratioPosition !== 0)) {
        throw Error("Déplier les reprises et placer les tempos en début de mesure.");
      }
      bpm = bar.tempoAutomations.at(-1)?.value ?? bpm;
      const msPerTick = 60000 / (960 * bpm);
      const start = Math.max(0, Math.round(time));
      const beats = voices[0].beats.map(beat => ({
        ms: Math.max(0, Math.round(time + beat.playbackStart * msPerTick)),
        x: bounds.findBeat(beat).onNotesX,
      }));
      const { x, w } = bounds.findBeat(voices[0].beats[0]).barBounds.masterBarBounds.realBounds;
      time += bar.calculateDuration() * msPerTick;
      if (!Number.isFinite(x + w + time) || !beats.length || beats.some(b => !Number.isFinite(b.x))) throw Error("Mesure invalide.");
      return { start, x, width: w, beats };
    });
    if (bars.at(-1).start >= durationMs || Math.abs(time - durationMs) > 1200) throw Error("Durée de la tablature incompatible avec le backing.");
    return { strips, bars, end: Math.round(time) };
  } finally { renderer.destroy(); }
}
