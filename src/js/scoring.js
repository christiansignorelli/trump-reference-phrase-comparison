(function () {
  "use strict";

  const clamp = (value, min = 0, max = 100) => Math.min(max, Math.max(min, value));
  const round = (value) => Math.round(clamp(Number.isFinite(value) ? value : 0));
  const mean = (values) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0);

  function distanceScore(actual, expected, tolerance, floor = 0) {
    if (!Number.isFinite(actual) || !Number.isFinite(expected)) return floor;
    const safeTolerance = Math.max(tolerance, 0.0001);
    const score = 100 * Math.exp(-Math.abs(actual - expected) / safeTolerance);
    return clamp(score, floor, 100);
  }

  function contourScore(actual = [], expected = [], tolerance = 0.25) {
    const length = Math.min(actual.length, expected.length);
    if (!length) return 0;

    let totalDifference = 0;
    for (let index = 0; index < length; index += 1) {
      totalDifference += Math.abs((actual[index] ?? 0) - (expected[index] ?? 0));
    }

    const differenceScore = clamp(100 - (totalDifference / length / tolerance) * 45);
    const correlation = correlationScore(actual.slice(0, length), expected.slice(0, length));
    return clamp(differenceScore * 0.65 + correlation * 0.35);
  }

  function correlationScore(actual, expected) {
    const actualMean = mean(actual);
    const expectedMean = mean(expected);
    let numerator = 0;
    let actualEnergy = 0;
    let expectedEnergy = 0;

    for (let index = 0; index < actual.length; index += 1) {
      const a = actual[index] - actualMean;
      const b = expected[index] - expectedMean;
      numerator += a * b;
      actualEnergy += a * a;
      expectedEnergy += b * b;
    }

    const denominator = Math.sqrt(actualEnergy * expectedEnergy);
    if (!denominator) return 55;
    return clamp(((numerator / denominator) + 1) * 50);
  }

  function weightedAverage(parts) {
    const totalWeight = parts.reduce((sum, part) => sum + part.weight, 0);
    if (!totalWeight) return 0;
    return parts.reduce((sum, part) => sum + part.value * part.weight, 0) / totalWeight;
  }

  function scoreAgainstProfile(features, profile) {
    const pitchSimilarity = weightedAverage([
      { value: distanceScore(features.pitch.meanHz, profile.pitch.meanHz, profile.pitch.meanToleranceHz, 12), weight: 0.38 },
      { value: distanceScore(features.pitch.stdHz, profile.pitch.stdHz, profile.pitch.stdToleranceHz, 12), weight: 0.24 },
      { value: contourScore(features.pitch.contour, profile.pitch.contour, 0.22), weight: 0.38 },
    ]);

    const rhythmSimilarity = weightedAverage([
      { value: distanceScore(features.rhythm.syllableRate, profile.rhythm.syllableRate, profile.rhythm.syllableRateTolerance, 8), weight: 0.38 },
      { value: distanceScore(features.rhythm.peakCount, profile.rhythm.peakCount, profile.rhythm.peakCountTolerance, 8), weight: 0.22 },
      { value: contourScore(features.rhythm.pattern, profile.rhythm.pattern, 0.28), weight: 0.4 },
    ]);

    const energySimilarity = weightedAverage([
      { value: distanceScore(features.energy.mean, profile.energy.mean, profile.energy.meanTolerance, 8), weight: 0.3 },
      { value: distanceScore(features.energy.std, profile.energy.std, profile.energy.stdTolerance, 8), weight: 0.25 },
      { value: contourScore(features.energy.contour, profile.energy.contour, 0.3), weight: 0.45 },
    ]);

    const timingSimilarity = weightedAverage([
      { value: distanceScore(features.timing.durationSec, profile.timing.durationSec, profile.timing.durationToleranceSec, 5), weight: 0.34 },
      { value: distanceScore(features.timing.speechDurationSec, profile.timing.speechDurationSec, profile.timing.speechDurationToleranceSec, 5), weight: 0.26 },
      { value: contourScore(features.timing.speechMask, profile.timing.speechMask, 0.35), weight: 0.4 },
    ]);

    const pauseSimilarity = weightedAverage([
      { value: distanceScore(features.pauses.pauseRatio, profile.pauses.pauseRatio, profile.pauses.pauseRatioTolerance, 5), weight: 0.36 },
      { value: distanceScore(features.pauses.pauseCount, profile.pauses.pauseCount, profile.pauses.pauseCountTolerance, 5), weight: 0.24 },
      { value: contourScore(features.pauses.pauseMask, profile.pauses.pauseMask, 0.4), weight: 0.4 },
    ]);

    const acousticSimilarity = weightedAverage([
      { value: pitchSimilarity, weight: 0.24 },
      { value: rhythmSimilarity, weight: 0.24 },
      { value: energySimilarity, weight: 0.18 },
      { value: timingSimilarity, weight: 0.22 },
      { value: pauseSimilarity, weight: 0.12 },
    ]);

    const confidenceScore = calculateConfidence(features, profile);
    const gateScore = weightedAverage([
      { value: timingSimilarity, weight: 0.44 },
      { value: rhythmSimilarity, weight: 0.32 },
      { value: pauseSimilarity, weight: 0.24 },
    ]);
    const contentGatePassed = gateScore >= (profile.contentGate?.minimumScore ?? 58);
    const gateCap = profile.contentGate?.failedCap ?? 62;
    const confidenceCap = confidenceScore < 42 ? 48 : 100;
    const gatedScore = contentGatePassed ? acousticSimilarity : Math.min(acousticSimilarity, gateCap);
    const overallSimilarity = Math.min(gatedScore * (0.68 + confidenceScore / 100 * 0.32), confidenceCap);

    return {
      scoring_model: "static_browser_acoustic_mvp_v1",
      overall_similarity: round(overallSimilarity),
      acoustic_similarity: round(acousticSimilarity),
      confidence_score: round(confidenceScore),
      pitch_similarity: round(pitchSimilarity),
      rhythm_similarity: round(rhythmSimilarity),
      energy_similarity: round(energySimilarity),
      timing_similarity: round(timingSimilarity),
      pause_similarity: round(pauseSimilarity),
      content_gate: {
        passed: contentGatePassed,
        score: round(gateScore),
        failed_cap: gateCap,
        reason: contentGatePassed
          ? "Duration, speaking rate, pauses, and timing roughly match the selected reference phrase."
          : "Duration, speaking rate, pauses, or timing do not closely match the selected reference phrase, so the final score is capped.",
      },
    };
  }

  function calculateConfidence(features, profile) {
    const expectedDuration = profile?.timing?.durationSec ?? 3.5;
    const durationTolerance = Math.max(1.15, expectedDuration * 0.72);
    const expectedVoicedRatio = profile?.pitch?.voicedRatio ?? 0.25;
    const voicedTolerance = Math.max(0.16, expectedVoicedRatio * 0.75);
    const expectedEnergy = profile?.energy?.mean ?? 0.04;
    const energyTolerance = Math.max(0.025, expectedEnergy * 0.9);
    const usableDuration = distanceScore(features.timing.durationSec, expectedDuration, durationTolerance, 0);
    const speechCoverage = clamp(features.timing.speechDurationSec / Math.max(features.timing.durationSec, 0.001) * 125);
    const voicedCoverage = Math.max(
      clamp(features.pitch.voicedRatio * 145),
      distanceScore(features.pitch.voicedRatio, expectedVoicedRatio, voicedTolerance, 20)
    );
    const energyHealth = Math.max(
      clamp(features.energy.mean * 190),
      distanceScore(features.energy.mean, expectedEnergy, energyTolerance, 25)
    );
    const clippingPenalty = clamp((features.quality.clippingRatio ?? 0) * 260);
    const tooQuietPenalty = features.energy.mean < Math.min(0.025, expectedEnergy * 0.55) ? 18 : 0;

    return clamp(
      weightedAverage([
        { value: usableDuration, weight: 0.18 },
        { value: speechCoverage, weight: 0.28 },
        { value: voicedCoverage, weight: 0.28 },
        { value: energyHealth, weight: 0.26 },
      ]) - clippingPenalty - tooQuietPenalty
    );
  }

  window.VoiceScoring = {
    ...(window.VoiceScoring || {}),
    scoreAgainstProfile,
  };
})();
