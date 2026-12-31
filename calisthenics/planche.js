(function (root) {
  function visible(point) {
    return point && (point.visibility == null || point.visibility > 0.3);
  }

  function mid(a, b) {
    return {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      z: ((a.z || 0) + (b.z || 0)) / 2
    };
  }

  function pairMid(landmarks, left, right) {
    var a = landmarks[left];
    var b = landmarks[right];
    if (visible(a) && visible(b)) return mid(a, b);
    if (visible(a)) return a;
    if (visible(b)) return b;
    return null;
  }

  function bodyShape(landmarks) {
    if (!landmarks) return null;
    var shoulders = pairMid(landmarks, 11, 12);
    var hips = pairMid(landmarks, 23, 24);
    if (!shoulders || !hips) return null;
    return {
      shoulders: shoulders,
      hips: hips,
      wrists: pairMid(landmarks, 15, 16),
      knees: pairMid(landmarks, 25, 26),
      ankles: pairMid(landmarks, 27, 28)
    };
  }

  function inFrame(landmarks) {
    return !!bodyShape(landmarks);
  }

  function holdingHandstand(landmarks) {
    var body = bodyShape(landmarks);
    if (!body || !body.wrists) return false;
    var feet = body.ankles || body.knees;
    if (!feet) return false;
    return feet.y < body.shoulders.y - 0.1 &&
      body.wrists.y > body.shoulders.y + 0.03 &&
      body.hips.y < body.shoulders.y + 0.04;
  }

  function holdingPlanche(landmarks) {
    var body = bodyShape(landmarks);
    if (!body || !body.wrists || !body.ankles) return false;
    if (holdingHandstand(landmarks)) return false;
    var handsDown = body.wrists.y > body.shoulders.y + 0.03;
    var feetUp = body.ankles.y < body.wrists.y - 0.08;
    var horizontal = Math.abs(body.shoulders.y - body.hips.y) < 0.16;
    var feetNotOverhead = body.ankles.y > body.shoulders.y - 0.08;
    return handsDown && feetUp && horizontal && feetNotOverhead;
  }

  root.FloorClimbPlanche = {
    inFrame: inFrame,
    holding: holdingPlanche
  };

  if (typeof document === "undefined") return;

  var overlay = document.getElementById("planche-game");
  var openBtn = document.getElementById("planche-open");
  var closeBtn = document.getElementById("planche-close");
  var startBtn = document.getElementById("planche-start");
  var againBtn = document.getElementById("planche-again");
  var retryBtn = document.getElementById("planche-retry");
  var video = document.getElementById("planche-video");
  var canvas = document.getElementById("planche-canvas");
  var botVideo = document.getElementById("planche-bot-video");
  var statusEl = document.getElementById("planche-status");
  var clockEl = document.getElementById("planche-clock");
  var youEl = document.getElementById("planche-you");
  var botEl = document.getElementById("planche-bot");
  var botLabelEl = document.getElementById("planche-bot-label");
  var paceEl = document.getElementById("planche-pace");
  var diffWrap = document.getElementById("planche-diffs");
  var resultEl = document.getElementById("planche-result");
  if (!overlay || !openBtn || !video || !canvas) return;

  var ctx = canvas.getContext("2d");
  var stream = null;
  var landmarker = null;
  var loading = null;
  var running = false;
  var raf = 0;
  var lastStamp = -1;
  var phase = "setup";
  var countdownLeft = 0;
  var countdownTimer = 0;
  var roundEnds = 0;
  var holdStarted = 0;
  var holdMs = 0;
  var bestMs = 0;
  var lastHoldAt = 0;
  var holdingNow = false;
  var botSeconds = 0;
  var inFrameNow = false;
  var lastCue = "";
  var difficulties = [
    { id: "beginner", label: "Beginner", hold: 2 },
    { id: "easy", label: "Easy", hold: 3 },
    { id: "medium", label: "Medium", hold: 5 },
    { id: "hard", label: "Hard", hold: 8 },
    { id: "master", label: "Master", hold: 12 }
  ];
  var difficulty = difficulties[0];

  var MEDIAPIPE = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21";
  var MODEL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

  function setStatus(text) {
    if (statusEl) statusEl.textContent = text;
  }

  function shownSeconds(ms) {
    return (Math.max(0, ms) / 1000).toFixed(1);
  }

  function setScore() {
    if (youEl) youEl.textContent = shownSeconds(Math.max(bestMs, holdMs));
    if (botEl) botEl.textContent = String(botSeconds);
  }

  function paceText(diff) {
    return diff.label + " bot: holds the planche for " + diff.hold + " seconds.";
  }

  function paintDifficulty() {
    if (botLabelEl) botLabelEl.textContent = difficulty.label;
    if (paceEl) paceEl.textContent = paceText(difficulty);
    if (!diffWrap) return;
    Array.prototype.forEach.call(diffWrap.querySelectorAll(".minigame-diff"), function (btn) {
      var on = btn.getAttribute("data-diff") === difficulty.id;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  function setDifficultyLocked(locked) {
    if (!diffWrap) return;
    Array.prototype.forEach.call(diffWrap.querySelectorAll(".minigame-diff"), function (btn) {
      btn.disabled = locked;
    });
  }

  function chooseDifficulty(id) {
    if (phase === "countdown" || phase === "play") return;
    var next = difficulties.filter(function (item) { return item.id === id; })[0];
    if (!next) return;
    difficulty = next;
    paintDifficulty();
  }

  function formatClock(ms) {
    var total = Math.max(0, Math.ceil(ms / 1000));
    var mins = Math.floor(total / 60);
    var secs = total % 60;
    return mins + ":" + (secs < 10 ? "0" : "") + secs;
  }

  function drawPose(landmarks) {
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    if (!landmarks) return;
    var pairs = [
      [11, 13], [13, 15], [12, 14], [14, 16],
      [11, 12], [11, 23], [12, 24], [23, 24],
      [23, 25], [25, 27], [24, 26], [26, 28]
    ];
    ctx.save();
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
    ctx.strokeStyle = "#89b0d1";
    ctx.lineWidth = Math.max(3, w / 180);
    pairs.forEach(function (pair) {
      var a = landmarks[pair[0]];
      var b = landmarks[pair[1]];
      if (!visible(a) || !visible(b)) return;
      ctx.beginPath();
      ctx.moveTo(a.x * w, a.y * h);
      ctx.lineTo(b.x * w, b.y * h);
      ctx.stroke();
    });
    ctx.fillStyle = "#f2d36b";
    [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28].forEach(function (idx) {
      var point = landmarks[idx];
      if (!visible(point)) return;
      ctx.beginPath();
      ctx.arc(point.x * w, point.y * h, Math.max(4, w / 140), 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  function cue(text) {
    if (text === lastCue) return;
    lastCue = text;
    setStatus(text);
  }

  function playBot(on) {
    if (!botVideo) return;
    if (on) {
      botVideo.playbackRate = 1;
      var play = botVideo.play();
      if (play && play.catch) play.catch(function () {});
    } else {
      botVideo.pause();
    }
  }

  function readHold(landmarks) {
    if (!inFrame(landmarks)) {
      inFrameNow = false;
      if (phase === "setup" || phase === "ready" || phase === "play") {
        cue("Step back so the camera can see you.");
      }
      return;
    }
    inFrameNow = true;
    var holding = holdingPlanche(landmarks);

    if (phase === "setup" || phase === "ready") {
      if (startBtn) startBtn.disabled = false;
      cue(holding ? "Planche seen. Press Start when you are ready." : "In frame. Press Start, then lean into a planche.");
      phase = "ready";
      return;
    }

    if (phase !== "play") return;

    var now = Date.now();
    if (holding) {
      lastHoldAt = now;
      if (!holdingNow) {
        holdingNow = true;
        holdStarted = now;
        holdMs = 0;
      } else {
        holdMs = now - holdStarted;
      }
      if (holdMs > bestMs) bestMs = holdMs;
      setScore();
      cue("Holding. " + shownSeconds(holdMs) + " seconds.");
      return;
    }

    if (holdingNow && now - lastHoldAt < 350) return;

    if (holdingNow) {
      holdingNow = false;
      if (holdMs > bestMs) bestMs = holdMs;
      holdMs = 0;
      setScore();
      finishRound();
      return;
    }

    cue("Lean forward, lift the feet, and hold. The clock starts when the camera sees a planche.");
  }

  function resizeCanvas() {
    var width = video.videoWidth || 640;
    var height = video.videoHeight || 480;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
  }

  function loop() {
    if (!running) return;
    raf = window.requestAnimationFrame(loop);
    if (!landmarker || video.readyState < 2) return;
    resizeCanvas();
    var stamp = Math.round(performance.now());
    if (stamp <= lastStamp) stamp = lastStamp + 1;
    lastStamp = stamp;
    var result;
    try {
      result = landmarker.detectForVideo(video, stamp);
    } catch (err) {
      cue("The hold counter hit a camera error. Close and try again.");
      return;
    }
    var landmarks = result && result.landmarks && result.landmarks[0];
    drawPose(landmarks);
    if (landmarks) readHold(landmarks);
    else {
      inFrameNow = false;
      if (phase === "setup" || phase === "ready" || phase === "play") {
        cue("Step back so the camera can see you.");
      }
    }
    if (phase === "play") {
      var left = roundEnds - Date.now();
      if (clockEl) clockEl.textContent = formatClock(left);
      var elapsed = Math.floor((60000 - Math.max(0, left)) / 1000);
      var nextBot = Math.min(difficulty.hold, elapsed);
      if (nextBot !== botSeconds) {
        botSeconds = nextBot;
        setScore();
      }
      if (botSeconds >= difficulty.hold) playBot(false);
      if (left <= 0) finishRound();
    }
  }

  function stopRoundTimers() {
    if (countdownTimer) {
      window.clearInterval(countdownTimer);
      countdownTimer = 0;
    }
  }

  function finishRound() {
    if (phase !== "play") return;
    phase = "done";
    stopRoundTimers();
    playBot(false);
    if (clockEl) clockEl.textContent = "0:00";
    botSeconds = difficulty.hold;
    if (holdMs > bestMs) bestMs = holdMs;
    setScore();
    var youSeconds = Number(shownSeconds(bestMs));
    var line;
    if (youSeconds > difficulty.hold) line = "You win against " + difficulty.label + ". " + shownSeconds(bestMs) + " seconds.";
    else if (youSeconds < difficulty.hold) line = difficulty.label + " bot wins. You held " + shownSeconds(bestMs) + " seconds.";
    else line = "Tie with " + difficulty.label + ". " + shownSeconds(bestMs) + " seconds each.";
    if (resultEl) {
      resultEl.hidden = false;
      resultEl.textContent = line;
    }
    setStatus(line);
    if (startBtn) startBtn.hidden = true;
    if (againBtn) againBtn.hidden = false;
    setDifficultyLocked(false);
  }

  function beginPlay() {
    phase = "play";
    holdStarted = 0;
    holdMs = 0;
    bestMs = 0;
    lastHoldAt = 0;
    holdingNow = false;
    botSeconds = 0;
    setScore();
    if (resultEl) resultEl.hidden = true;
    if (clockEl) clockEl.textContent = "1:00";
    roundEnds = Date.now() + 60000;
    if (botVideo) botVideo.currentTime = 0;
    playBot(true);
    cue("Go. Lean into a planche and hold. Come down when you finish.");
  }

  function startCountdown() {
    if (phase !== "ready" && phase !== "done") return;
    if (!inFrameNow) {
      cue("Get in frame first.");
      return;
    }
    phase = "countdown";
    countdownLeft = 3;
    if (startBtn) startBtn.disabled = true;
    if (againBtn) againBtn.hidden = true;
    setDifficultyLocked(true);
    if (resultEl) resultEl.hidden = true;
    cue(String(countdownLeft));
    countdownTimer = window.setInterval(function () {
      countdownLeft -= 1;
      if (countdownLeft > 0) {
        cue(String(countdownLeft));
        return;
      }
      window.clearInterval(countdownTimer);
      countdownTimer = 0;
      beginPlay();
    }, 1000);
  }

  function resetRoundUi() {
    phase = "setup";
    holdMs = 0;
    bestMs = 0;
    botSeconds = 0;
    holdingNow = false;
    setScore();
    if (clockEl) clockEl.textContent = "1:00";
    if (resultEl) resultEl.hidden = true;
    if (startBtn) {
      startBtn.hidden = false;
      startBtn.disabled = true;
    }
    if (againBtn) againBtn.hidden = true;
    if (retryBtn) retryBtn.hidden = true;
    setDifficultyLocked(false);
    paintDifficulty();
    lastCue = "";
    playBot(false);
    if (botVideo) botVideo.currentTime = 0;
  }

  function cameraError(err) {
    var name = err && err.name;
    if (name === "NotAllowedError" || name === "PermissionDeniedError") {
      return "Camera permission was denied. Allow the camera, then try again.";
    }
    if (name === "NotFoundError" || name === "OverconstrainedError") {
      return "No camera was found on this device.";
    }
    return err && err.message ? err.message : "Could not start the camera.";
  }

  async function createLandmarker(vision, fileset, delegate) {
    return vision.PoseLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: MODEL, delegate: delegate },
      runningMode: "VIDEO",
      numPoses: 1
    });
  }

  async function loadLandmarker() {
    if (landmarker) return landmarker;
    if (loading) return loading;
    loading = (async function () {
      var vision = await import(MEDIAPIPE + "/vision_bundle.mjs");
      var fileset = await vision.FilesetResolver.forVisionTasks(MEDIAPIPE + "/wasm");
      var created = null;
      var delegates = ["GPU", "CPU"];
      var lastError = null;
      for (var i = 0; i < delegates.length; i += 1) {
        try {
          created = await createLandmarker(vision, fileset, delegates[i]);
          created.detectForVideo(video, 1);
          break;
        } catch (err) {
          lastError = err;
          if (created && created.close) created.close();
          created = null;
          if (i === delegates.length - 1) throw lastError;
        }
      }
      landmarker = created;
      lastStamp = 1;
      return landmarker;
    })();
    try {
      return await loading;
    } finally {
      loading = null;
    }
  }

  async function startCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error("This browser cannot open the camera.");
    }
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: "user", width: { ideal: 960 }, height: { ideal: 720 } }
    });
    video.srcObject = stream;
    await video.play();
  }

  function stopCamera() {
    running = false;
    if (raf) window.cancelAnimationFrame(raf);
    raf = 0;
    if (stream) {
      stream.getTracks().forEach(function (track) { track.stop(); });
      stream = null;
    }
    video.srcObject = null;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  function closeOtherGames() {
    ["minigame", "pullup", "handstand-game"].forEach(function (id) {
      var other = document.getElementById(id);
      var otherClose = document.getElementById(id === "minigame" ? "minigame-close" : id === "pullup" ? "pullup-close" : "handstand-close");
      if (other && !other.hidden && otherClose) otherClose.click();
    });
  }

  async function openGame() {
    closeOtherGames();
    overlay.hidden = false;
    document.body.classList.add("minigame-open");
    resetRoundUi();
    setStatus("Starting camera…");
    try {
      await startCamera();
      setStatus("Loading the hold counter…");
      await loadLandmarker();
      running = true;
      loop();
      setStatus("Get in frame from the side. Lean forward and lift the feet.");
    } catch (err) {
      if (stream) setStatus("Could not load the hold counter. Check the network, then try again.");
      else setStatus(cameraError(err));
      if (retryBtn) retryBtn.hidden = false;
    }
    if (closeBtn) closeBtn.focus();
  }

  function closeGame() {
    stopRoundTimers();
    stopCamera();
    playBot(false);
    overlay.hidden = true;
    document.body.classList.remove("minigame-open");
    resetRoundUi();
    if (openBtn) openBtn.focus();
  }

  openBtn.addEventListener("click", function () {
    openGame();
  });
  if (closeBtn) closeBtn.addEventListener("click", closeGame);
  if (startBtn) startBtn.addEventListener("click", startCountdown);
  if (againBtn) {
    againBtn.addEventListener("click", function () {
      resetRoundUi();
      phase = inFrameNow ? "ready" : "setup";
      if (startBtn) startBtn.disabled = !inFrameNow;
      cue(inFrameNow ? "In frame. Press Start when you are ready." : "Get in frame.");
    });
  }
  if (retryBtn) {
    retryBtn.addEventListener("click", function () {
      stopCamera();
      openGame();
    });
  }
  if (diffWrap) {
    diffWrap.addEventListener("click", function (event) {
      var btn = event.target.closest(".minigame-diff");
      if (!btn || btn.disabled) return;
      chooseDifficulty(btn.getAttribute("data-diff"));
    });
  }
  paintDifficulty();
  overlay.addEventListener("click", function (event) {
    if (event.target === overlay) closeGame();
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && !overlay.hidden) closeGame();
  });
})(typeof window !== "undefined" ? window : globalThis);
