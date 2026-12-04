(() => {
  const visuals = document.getElementById('audio-visuals');
  const canvas = document.getElementById('audio-visuals-canvas');
  const context = canvas && canvas.getContext('2d', {alpha: true});
  if (!visuals || !canvas || !context) return;

  const activeSources = new Set();
  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
  let width = 0;
  let height = 0;
  let session = null;
  let animationFrame = 0;
  let activePlaybackSource = null;

  const setActivePlaybackSource = source => {
    if (activePlaybackSource && activePlaybackSource.classList) {
      activePlaybackSource.classList.remove('audio-visuals-active');
    }
    activePlaybackSource = source || null;
    if (activePlaybackSource && activePlaybackSource.classList) {
      activePlaybackSource.classList.add('audio-visuals-active');
    }
  };

  const resizeCanvas = () => {
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.25);
    width = visuals.clientWidth || window.innerWidth;
    height = visuals.clientHeight || window.innerHeight;
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  };

  const seededRandom = seed => () => {
    seed += 0x6D2B79F5;
    let value = seed;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };

  const newSeed = () => {
    if (window.crypto && window.crypto.getRandomValues) {
      try {
        return window.crypto.getRandomValues(new Uint32Array(1))[0] || 1;
      } catch (_) {
        // Fall back to Math.random if secure randomness is unavailable.
      }
    }
    return Math.floor(Math.random() * 4294967295) || 1;
  };

  const randomBetween = (random, min, max) => min + random() * (max - min);
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  const rgbToHsl = (red, green, blue) => {
    const r = red / 255;
    const g = green / 255;
    const b = blue / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const difference = max - min;
    const lightness = (max + min) / 2;
    let hue = 0;
    let saturation = 0;

    if (difference !== 0) {
      saturation = difference / (1 - Math.abs(2 * lightness - 1));
      if (max === r) hue = ((g - b) / difference) % 6;
      else if (max === g) hue = (b - r) / difference + 2;
      else hue = (r - g) / difference + 4;
      hue *= 60;
      if (hue < 0) hue += 360;
    }

    return {hue, saturation: saturation * 100, lightness: lightness * 100};
  };

  const randomColor = (random, imageColors) => {
    if (imageColors.length && random() < 0.56) {
      const sampled = {...imageColors[Math.floor(random() * imageColors.length)]};
      if (sampled.saturation < 14 && sampled.lightness > 8 && sampled.lightness < 92) {
        sampled.saturation = randomBetween(random, 25, 85);
        sampled.hue = randomBetween(random, 0, 360);
      }
      return sampled;
    }

    const choice = random();
    if (choice < 0.14) return {hue: randomBetween(random, 0, 360), saturation: 0, lightness: 0};
    if (choice < 0.28) return {hue: randomBetween(random, 0, 360), saturation: 0, lightness: 100};
    return {
      hue: randomBetween(random, 0, 360),
      saturation: randomBetween(random, 0, 100),
      lightness: randomBetween(random, 4, 96)
    };
  };

  const colorAtTime = (color, hueRate, time) => {
    const hue = ((color.hue + hueRate * time) % 360 + 360) % 360;
    return "hsl(" + hue.toFixed(1) + ", " + color.saturation.toFixed(1) + "%, " +
      color.lightness.toFixed(1) + "%)";
  };

  const sampleImageColors = random => {
    const images = Array.from(document.querySelectorAll("img"))
      .filter(image => !image.matches(".logo, .kofi") && image.complete && image.naturalWidth > 0);

    for (let i = images.length - 1; i > 0; i -= 1) {
      const swapIndex = Math.floor(random() * (i + 1));
      [images[i], images[swapIndex]] = [images[swapIndex], images[i]];
    }

    const sampleCanvas = document.createElement("canvas");
    const sampleContext = sampleCanvas.getContext("2d", {willReadFrequently: true});
    if (!sampleContext) return [];

    const colors = [];
    for (const image of images) {
      if (colors.length >= 12) break;
      try {
        sampleCanvas.width = 12;
        sampleCanvas.height = 12;
        sampleContext.drawImage(image, 0, 0, 12, 12);
        const pixels = sampleContext.getImageData(0, 0, 12, 12).data;
        for (let sample = 0; sample < 3; sample += 1) {
          const offset = Math.floor(random() * 144) * 4;
          if (pixels[offset + 3] < 96) continue;
          colors.push(rgbToHsl(pixels[offset], pixels[offset + 1], pixels[offset + 2]));
        }
      } catch (_) {
        // Skip cross-origin images that cannot be sampled.
      }
    }
    return colors;
  };

  const makePatch = (random, imageColors) => {
    const formRoll = random();
    let kind;
    let sides;
    if (formRoll < 0.24) {
      kind = "circle";
      sides = 32;
    } else if (formRoll < 0.53) {
      kind = "soft";
      sides = 11 + Math.floor(random() * 11);
    } else {
      kind = "polygon";
      sides = 3 + Math.floor(random() * 6);
    }

    const vertices = [];
    const phase = randomBetween(random, 0, Math.PI * 2);
    for (let index = 0; index < sides; index += 1) {
      const angle = phase + index * Math.PI * 2 / sides;
      const pointRadius = kind === "circle" ? 0.98 + random() * 0.04 : randomBetween(random, 0.58, 1.32);
      vertices.push([Math.cos(angle) * pointRadius, Math.sin(angle) * pointRadius]);
    }

    let sizeFactor;
    const sizeRoll = random();
    if (sizeRoll < 0.1) sizeFactor = randomBetween(random, 0.34, 0.52);
    else if (sizeRoll < 0.34) sizeFactor = randomBetween(random, 0.17, 0.34);
    else sizeFactor = randomBetween(random, 0.045, 0.19);

    const path = typeof Path2D === "undefined" ? null : new Path2D();
    if (path && kind === "circle") {
      path.arc(0, 0, 1, 0, Math.PI * 2);
    } else if (path) {
      path.moveTo(vertices[0][0], vertices[0][1]);
      for (let index = 1; index < vertices.length; index += 1) path.lineTo(vertices[index][0], vertices[index][1]);
      path.closePath();
    }

    const radial = randomBetween(random, 0.12, 0.85);
    const angular = randomBetween(random, -0.8, 0.8);
    return {
      radial,
      angular,
      scale: randomBetween(random, 0.5, 1.2),
      rotation: randomBetween(random, 0, Math.PI * 2),
      sizeFactor,
      kind,
      vertices,
      path,
      color: randomColor(random, imageColors),
      hueRate: (random() < 0.5 ? -1 : 1) * randomBetween(random, 3, 5),
      nextWalk: 0,
      moveStart: 0,
      moveDuration: 1,
      fromRadial: radial,
      fromAngular: angular,
      fromScale: 1,
      fromRotation: 0,
      toRadial: radial,
      toAngular: angular,
      toScale: 1,
      toRotation: 0
    };
  };

  const makeCrossingPatch = (random, imageColors) => {
    const patch = makePatch(random, imageColors);
    patch.radial = randomBetween(random, 0.14, 0.88);
    patch.angular = randomBetween(random, -1.12, 1.12);
    patch.sizeFactor = randomBetween(random, 0.24, 0.44);
    patch.scale = randomBetween(random, 0.72, 1.28);
    return patch;
  };

  const updatePatchWalk = (patch, time, random) => {
    if (time >= patch.nextWalk) {
      patch.fromRadial = patch.radial;
      patch.fromAngular = patch.angular;
      patch.fromScale = patch.scale;
      patch.fromRotation = patch.rotation;
      patch.toRadial = clamp(patch.radial + randomBetween(random, -0.28, 0.28), 0.08, 0.9);
      patch.toAngular = clamp(patch.angular + randomBetween(random, -0.5, 0.5), -0.84, 0.84);
      patch.toScale = randomBetween(random, 0.32, 1.85);
      patch.toRotation = patch.rotation + randomBetween(random, -1.4, 1.4);
      patch.moveStart = time;
      patch.moveDuration = randomBetween(random, 3.5, 9);
      patch.nextWalk = time + patch.moveDuration;
    }

    const progress = clamp((time - patch.moveStart) / patch.moveDuration, 0, 1);
    const eased = progress * progress * (3 - 2 * progress);
    patch.radial = patch.fromRadial + (patch.toRadial - patch.fromRadial) * eased;
    patch.angular = patch.fromAngular + (patch.toAngular - patch.fromAngular) * eased;
    patch.scale = patch.fromScale + (patch.toScale - patch.fromScale) * eased;
    patch.rotation = patch.fromRotation + (patch.toRotation - patch.fromRotation) * eased;
  };

  function fillPolygon(points, color) {
    if (points.length < 3) return;
    context.beginPath();
    context.moveTo(points[0][0], points[0][1]);
    for (let index = 1; index < points.length; index += 1) {
      context.lineTo(points[index][0], points[index][1]);
    }
    context.closePath();
    context.fillStyle = color;
    context.fill();
  }

  function drawPatch(patch, time, radius, halfAngle, crossing, hueRateScale) {
    const x = patch.radial * radius;
    const y = patch.angular * Math.tan(halfAngle) * x;
    const facetWidth = Math.tan(halfAngle) * x * 0.88;
    const size = crossing
      ? Math.min(radius * patch.sizeFactor * patch.scale, radius * 0.44)
      : Math.min(radius * patch.sizeFactor, facetWidth) * patch.scale;

    context.save();
    context.translate(x, y);
    context.rotate(patch.rotation);
    context.scale(size, size);
    context.fillStyle = colorAtTime(patch.color, patch.hueRate * hueRateScale, time);
    if (patch.path) context.fill(patch.path);
    else fillPolygon(patch.vertices, context.fillStyle);
    context.restore();
  }

  const mirrorSequence = [3, 5, 6, 8, 10, 12, 10, 8, 6, 5];

  const advanceMirrorRotation = (session, time) => {
    const rotation = session.mirrorRotation;
    while (time >= rotation.start + rotation.duration) {
      rotation.angle += rotation.speed * rotation.duration;
      rotation.start += rotation.duration;
      rotation.duration = randomBetween(session.random, 24, 54);
      rotation.speed = session.random() < 0.38
        ? 0
        : (session.random() < 0.5 ? -1 : 1) * randomBetween(session.random, 0.004, 0.018);
    }
    const progress = clamp((time - rotation.start) / rotation.duration, 0, 1);
    const eased = progress * progress * (3 - 2 * progress);
    return rotation.angle + rotation.speed * rotation.duration * eased;
  };

  const mirrorModeAtTime = (session, time) => {
    while (time >= session.mirrorMode.start + session.mirrorMode.duration + session.mirrorMode.hold) {
      session.mirrorIndex = (session.mirrorIndex + 1) % mirrorSequence.length;
      const from = session.mirrorMode.to;
      const to = mirrorSequence[(session.mirrorIndex + 1) % mirrorSequence.length];
      const start = session.mirrorMode.start + session.mirrorMode.duration + session.mirrorMode.hold;
      session.mirrorMode = {
        from,
        to,
        start,
        duration: randomBetween(session.random, 12, 22),
        hold: randomBetween(session.random, 2, 5)
      };
    }

    const mode = session.mirrorMode;
    const progress = clamp((time - mode.start) / mode.duration, 0, 1);
    const eased = progress * progress * (3 - 2 * progress);
    if (progress >= 1) return [{mirrors: mode.to, alpha: 1}];
    return [
      {mirrors: mode.from, alpha: 1 - eased},
      {mirrors: mode.to, alpha: eased}
    ];
  };

  const bleedProgressAtTime = (session, time) => {
    const cycle = session.bleedCycle;
    while (time >= cycle.start + cycle.duration + cycle.transition * 2 + cycle.rest) {
      cycle.start += cycle.duration + cycle.transition * 2 + cycle.rest;
      cycle.duration = randomBetween(session.random, 60, 180);
      cycle.transition = randomBetween(session.random, 30, 40);
      cycle.rest = (cycle.duration + cycle.transition * 2) * randomBetween(session.random, 3.5, 4.5);
    }

    const fadeInEnd = cycle.start + cycle.transition;
    const holdEnd = fadeInEnd + cycle.duration;
    const fadeOutEnd = holdEnd + cycle.transition;
    const ease = value => value * value * (3 - 2 * value);
    if (time < cycle.start || time >= fadeOutEnd) return 0;
    if (time < fadeInEnd) return ease(clamp((time - cycle.start) / cycle.transition, 0, 1));
    if (time < holdEnd) return 1;
    return 1 - ease(clamp((time - holdEnd) / cycle.transition, 0, 1));
  };

  function drawMirrorPattern(session, time, mirrors, alpha, options) {
    const sectors = mirrors * 2;
    const halfAngle = Math.PI / sectors;
    const radius = session.radius;
    const rotation = advanceMirrorRotation(session, time);
    const patches = options && options.patches ? options.patches : session.patches;
    const crossing = Boolean(options && options.crossing);
    const hueRateScale = options && options.hueRateScale !== undefined ? options.hueRateScale : 1;

    context.save();
    context.globalAlpha *= alpha * (options && options.opacity !== undefined ? options.opacity : 1);
    context.translate(width / 2, height / 2);
    for (let mirror = 0; mirror < sectors; mirror += 1) {
      context.save();
      context.rotate(rotation + mirror * Math.PI * 2 / sectors);
      if (mirror % 2) context.scale(1, -1);

      if (!crossing) {
        const seamOverlap = Math.min(2 / Math.max(radius, 1), halfAngle * 0.08);
        const clipHalfAngle = halfAngle + seamOverlap;
        const clipRadius = radius + 2;
        context.beginPath();
        context.moveTo(0, 0);
        context.lineTo(Math.cos(-clipHalfAngle) * clipRadius, Math.sin(-clipHalfAngle) * clipRadius);
        context.arc(0, 0, clipRadius, -clipHalfAngle, clipHalfAngle);
        context.closePath();
        context.clip();
      }

      for (const patch of patches) drawPatch(patch, time, radius, halfAngle, crossing, hueRateScale);
      context.restore();
    }
    context.restore();
  }

  function render(timestamp) {
    if (!session) return;
    animationFrame = 0;
    if (timestamp - session.lastFrameAt < 1000 / 30) {
      animationFrame = window.requestAnimationFrame(render);
      return;
    }
    session.lastFrameAt = timestamp;
    const time = (timestamp - session.startedAt) / 1000;

    context.clearRect(0, 0, width, height);
    for (const patch of session.patches) updatePatchWalk(patch, time, session.random);
    for (const patch of session.crossingPatches) updatePatchWalk(patch, time, session.random);
    context.save();
    context.globalCompositeOperation = "source-over";
    const modes = mirrorModeAtTime(session, time);
    const bleedProgress = bleedProgressAtTime(session, time);
    const hueRateScale = 1 - bleedProgress * 0.95;
    for (const mode of modes) {
      drawMirrorPattern(session, time, mode.mirrors, mode.alpha, {hueRateScale});
      if (bleedProgress > 0) {
        drawMirrorPattern(session, time, mode.mirrors, mode.alpha, {
          patches: session.crossingPatches,
          crossing: true,
          opacity: 0.24 * bleedProgress,
          hueRateScale
        });
      }
    }
    context.restore();

    if (!reducedMotion || !reducedMotion.matches) animationFrame = window.requestAnimationFrame(render);
  }

  const beginSession = () => {
    const seed = newSeed();
    const random = seededRandom(seed);
    const imageColors = sampleImageColors(random);
    const mirrors = [3, 5, 6][Math.floor(random() * 3)];
    const mirrorIndex = mirrorSequence.indexOf(mirrors);
    const nextIndex = (mirrorIndex + 1) % mirrorSequence.length;
    const patches = Array.from(
      {length: 32 + Math.floor(random() * 33)},
      () => makePatch(random, imageColors)
    );
    const crossingPatches = Array.from(
      {length: 8 + Math.floor(random() * 7)},
      () => makeCrossingPatch(random, imageColors)
    );
    const initialBleedDuration = randomBetween(random, 60, 180);
    const initialBleedTransition = randomBetween(random, 30, 40);
    const initialBleedActiveDuration = initialBleedDuration + initialBleedTransition * 2;

    visuals.style.backgroundColor = "transparent";
    canvas.style.mixBlendMode = "normal";
    canvas.style.filter = "none";
    session = {
      seed,
      random,
      startedAt: performance.now(),
      lastFrameAt: 0,
      radius: Math.hypot(width, height) * 0.75,
      patches,
      crossingPatches,
      bleedCycle: {
        start: randomBetween(random, 50, 95),
        duration: initialBleedDuration,
        transition: initialBleedTransition,
        rest: initialBleedActiveDuration * randomBetween(random, 3.5, 4.5)
      },
      mirrorIndex,
      mirrorMode: {
        from: mirrors,
        to: mirrorSequence[nextIndex],
        start: 0,
        duration: randomBetween(random, 12, 22),
        hold: randomBetween(random, 2, 5)
      },
      mirrorRotation: {
        angle: randomBetween(random, 0, Math.PI * 2),
        start: 0,
        duration: randomBetween(random, 24, 54),
        speed: random() < 0.38
          ? 0
          : (random() < 0.5 ? -1 : 1) * randomBetween(random, 0.004, 0.018)
      }
    };

    visuals.classList.add("is-playing");
    document.body.classList.add("audio-visuals-playing");
    if (reducedMotion && reducedMotion.matches) render(performance.now());
    else animationFrame = window.requestAnimationFrame(render);
  };

  const endSession = () => {
    session = null;
    setActivePlaybackSource(null);
    if (animationFrame) window.cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    visuals.classList.remove('is-playing');
    document.body.classList.remove('audio-visuals-playing');
    context.clearRect(0, 0, width, height);
  };

  const setPlaying = (source, playing) => {
    if (!source) return;
    const wasPlaying = activeSources.size > 0;
    if (playing) {
      activeSources.delete(source);
      activeSources.add(source);
      setActivePlaybackSource(source);
    } else {
      activeSources.delete(source);
      if (activePlaybackSource === source) {
        setActivePlaybackSource(Array.from(activeSources).pop() || null);
      }
    }
    const isPlaying = activeSources.size > 0;
    if (!wasPlaying && isPlaying) beginSession();
    else if (wasPlaying && !isPlaying) endSession();
  };

  const syncMediaElement = media => {
    setPlaying(media, !media.paused && !media.ended && !media.muted && media.volume > 0);
  };

  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(resizeCanvas).observe(visuals);
  }

  document.addEventListener('play', event => {
    if (event.target instanceof HTMLMediaElement) syncMediaElement(event.target);
  }, true);

  ['pause', 'ended', 'emptied'].forEach(type => {
    document.addEventListener(type, event => {
      if (event.target instanceof HTMLMediaElement) setPlaying(event.target, false);
    }, true);
  });

  document.addEventListener('volumechange', event => {
    if (event.target instanceof HTMLMediaElement) syncMediaElement(event.target);
  }, true);

  window.addEventListener('site:audio-playback', event => {
    const {source, playing} = event.detail || {};
    setPlaying(source, Boolean(playing));
  });

  if (reducedMotion) {
    reducedMotion.addEventListener('change', () => {
      if (!session) return;
      if (reducedMotion.matches) {
        if (animationFrame) window.cancelAnimationFrame(animationFrame);
        animationFrame = 0;
        render(performance.now());
      } else if (!animationFrame) {
        animationFrame = window.requestAnimationFrame(render);
      }
    });
  }
})();
