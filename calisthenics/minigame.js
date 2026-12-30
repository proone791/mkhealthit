(function () {
  var overlay = document.getElementById("minigame");
  var openBtn = document.getElementById("minigame-open");
  var closeBtn = document.getElementById("minigame-close");
  var startBtn = document.getElementById("minigame-start");
  var againBtn = document.getElementById("minigame-again");
  var retryBtn = document.getElementById("minigame-retry");
  var video = document.getElementById("minigame-video");
  var canvas = document.getElementById("minigame-canvas");
  var statusEl = document.getElementById("minigame-status");
  var clockEl = document.getElementById("minigame-clock");
  var youEl = document.getElementById("minigame-you");
  var botEl = document.getElementById("minigame-bot");
  var resultEl = document.getElementById("minigame-result");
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
  var roundTimer = 0;
  var roundEnds = 0;
  var youReps = 0;
  var botReps = 0;
  var botTarget = 0;
  var repPhase = "up";
  var downFrames = 0;
  var upFrames = 0;
  var inFrame = false;
  var lastCue = "";

  var MEDIAPIPE = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21";
  var MODEL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

  function setStatus(text) {
    if (statusEl) statusEl.textContent = text;
  }

  function setScore() {
    if (youEl) youEl.textContent = String(youReps);
    if (botEl) botEl.textContent = String(botReps);
  }

  function formatClock(ms) {
    var total = Math.max(0, Math.ceil(ms / 1000));
    var mins = Math.floor(total / 60);
    var secs = total % 60;
    return mins + ":" + (secs < 10 ? "0" : "") + secs;
  }

  function visible(point) {
    return point && (point.visibility == null || point.visibility > 0.45);
  }

  function angle(a, b, c) {
    var abx = a.x - b.x;
    var aby = a.y - b.y;
    var cbx = c.x - b.x;
    var cby = c.y - b.y;
    var mag = Math.hypot(abx, aby) * Math.hypot(cbx, cby);
    if (!mag) return 180;
    var cosine = Math.min(1, Math.max(-1, (abx * cbx + aby * cby) / mag));
    return Math.acos(cosine) * 180 / Math.PI;
  }

  function armAngle(landmarks, shoulder, elbow, wrist) {
    if (!visible(landmarks[shoulder]) || !visible(landmarks[elbow]) || !visible(landmarks[wrist])) {
      return null;
    }
    return angle(landmarks[shoulder], landmarks[elbow], landmarks[wrist]);
  }

  function poseReady(landmarks) {
    var needed = [11, 12, 13, 14, 15, 16, 23, 24];
    for (var i = 0; i < needed.length; i += 1) {
      if (!visible(landmarks[needed[i]])) return false;
    }
    return true;
  }

  function drawPose(landmarks) {
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    if (!landmarks) return;
    var pairs = [
      [11, 13], [13, 15], [12, 14], [14, 16],
      [11, 12], [11, 23], [12, 24], [23, 24]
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
    [11, 12, 13, 14, 15, 16, 23, 24].forEach(function (idx) {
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

  function readPushup(landmarks) {
    if (!poseReady(landmarks)) {
      inFrame = false;
      if (phase === "setup" || phase === "ready") {
        cue("Get your arms, shoulders, and hips in frame.");
      }
      return;
    }
    inFrame = true;
    var left = armAngle(landmarks, 11, 13, 15);
    var right = armAngle(landmarks, 12, 14, 16);
    if (left == null || right == null) return;
    var avg = (left + right) / 2;

    if (phase === "setup" || phase === "ready") {
      if (startBtn) startBtn.disabled = false;
      cue("In frame. Press Start when you are ready.");
      phase = "ready";
      return;
    }

    if (phase !== "play") return;

    if (avg < 100) {
      downFrames += 1;
      upFrames = 0;
      if (downFrames >= 2 && repPhase === "up") {
        repPhase = "down";
        cue("Up.");
      } else if (repPhase === "up") {
        cue("Lower.");
      }
    } else if (avg > 155) {
      upFrames += 1;
      downFrames = 0;
      if (upFrames >= 2 && repPhase === "down") {
        youReps += 1;
        setScore();
        repPhase = "up";
        cue("Good rep.");
      } else if (repPhase === "up") {
        cue("Down, then all the way up.");
      }
    } else {
      downFrames = 0;
      upFrames = 0;
      if (repPhase === "down") cue("Half rep. Lock your arms.");
      else cue("Half rep. Lower your chest.");
    }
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
      cue("The rep counter hit a camera error. Close and try again.");
      return;
    }
    var landmarks = result && result.landmarks && result.landmarks[0];
    drawPose(landmarks);
    if (landmarks) readPushup(landmarks);
    else {
      inFrame = false;
      if (phase === "setup" || phase === "ready") {
        cue("Step back so the camera can see you.");
      }
    }
    if (phase === "play") {
      var left = roundEnds - Date.now();
      if (clockEl) clockEl.textContent = formatClock(left);
      var elapsed = 60000 - Math.max(0, left);
      var nextBot = Math.min(botTarget, Math.floor((elapsed / 60000) * botTarget));
      if (nextBot !== botReps) {
        botReps = nextBot;
        setScore();
      }
      if (left <= 0) finishRound();
    }
  }

  function stopRoundTimers() {
    if (countdownTimer) {
      window.clearInterval(countdownTimer);
      countdownTimer = 0;
    }
    if (roundTimer) {
      window.clearInterval(roundTimer);
      roundTimer = 0;
    }
  }

  function finishRound() {
    if (phase !== "play") return;
    phase = "done";
    stopRoundTimers();
    if (clockEl) clockEl.textContent = "0:00";
    botReps = botTarget;
    setScore();
    var line;
    if (youReps > botReps) line = "You win. " + youReps + " push-ups.";
    else if (youReps < botReps) line = "Bot wins. You did " + youReps + " push-ups.";
    else line = "Tie. " + youReps + " push-ups each.";
    if (resultEl) {
      resultEl.hidden = false;
      resultEl.textContent = line;
    }
    setStatus(line);
    if (startBtn) startBtn.hidden = true;
    if (againBtn) againBtn.hidden = false;
  }

  function beginPlay() {
    phase = "play";
    youReps = 0;
    botReps = 0;
    botTarget = 8 + Math.floor(Math.random() * 8);
    repPhase = "up";
    downFrames = 0;
    upFrames = 0;
    setScore();
    if (resultEl) resultEl.hidden = true;
    if (clockEl) clockEl.textContent = "1:00";
    roundEnds = Date.now() + 60000;
    cue("Go. Full push-ups only.");
  }

  function startCountdown() {
    if (phase !== "ready" && phase !== "done") return;
    if (!inFrame) {
      cue("Get in frame first.");
      return;
    }
    phase = "countdown";
    countdownLeft = 3;
    if (startBtn) startBtn.disabled = true;
    if (againBtn) againBtn.hidden = true;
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
    youReps = 0;
    botReps = 0;
    setScore();
    if (clockEl) clockEl.textContent = "1:00";
    if (resultEl) resultEl.hidden = true;
    if (startBtn) {
      startBtn.hidden = false;
      startBtn.disabled = true;
    }
    if (againBtn) againBtn.hidden = true;
    if (retryBtn) retryBtn.hidden = true;
    lastCue = "";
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

  async function openGame() {
    overlay.hidden = false;
    document.body.classList.add("minigame-open");
    resetRoundUi();
    setStatus("Starting camera…");
    try {
      await startCamera();
      setStatus("Loading the rep counter…");
      await loadLandmarker();
      running = true;
      loop();
      setStatus("Get your arms, shoulders, and hips in frame.");
    } catch (err) {
      if (stream) setStatus("Could not load the rep counter. Check the network, then try again.");
      else setStatus(cameraError(err));
      if (retryBtn) retryBtn.hidden = false;
    }
    if (closeBtn) closeBtn.focus();
  }

  function closeGame() {
    stopRoundTimers();
    stopCamera();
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
      phase = inFrame ? "ready" : "setup";
      if (startBtn) startBtn.disabled = !inFrame;
      cue(inFrame ? "In frame. Press Start when you are ready." : "Get your arms, shoulders, and hips in frame.");
    });
  }
  if (retryBtn) {
    retryBtn.addEventListener("click", function () {
      stopCamera();
      openGame();
    });
  }
  overlay.addEventListener("click", function (event) {
    if (event.target === overlay) closeGame();
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && !overlay.hidden) closeGame();
  });
})();
