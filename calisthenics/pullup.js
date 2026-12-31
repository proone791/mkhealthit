(function (root) {
  var kinds = [
    { id: "pull-up", label: "Pull-up", points: 1 },
    { id: "chest-to-bar", label: "Chest-to-bar pull-up", points: 2 },
    { id: "muscle-up", label: "Muscle-up", points: 3 }
  ];

  function kindById(id) {
    return kinds.filter(function (item) { return item.id === id; })[0] || kinds[0];
  }

  function visible(point) {
    return point && (point.visibility == null || point.visibility > 0.3);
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

  function angle3(a, b, c) {
    var abx = a.x - b.x;
    var aby = a.y - b.y;
    var abz = (a.z || 0) - (b.z || 0);
    var cbx = c.x - b.x;
    var cby = c.y - b.y;
    var cbz = (c.z || 0) - (b.z || 0);
    var mag = Math.hypot(abx, aby, abz) * Math.hypot(cbx, cby, cbz);
    if (!mag) return 180;
    var cosine = Math.min(1, Math.max(-1, (abx * cbx + aby * cby + abz * cbz) / mag));
    return Math.acos(cosine) * 180 / Math.PI;
  }

  function armBend(image, world, shoulder, elbow, wrist) {
    if (!image || !visible(image[shoulder]) || !visible(image[elbow]) || !visible(image[wrist])) {
      return null;
    }
    if (world && world[shoulder] && world[elbow] && world[wrist]) {
      return angle3(world[shoulder], world[elbow], world[wrist]);
    }
    return angle(image[shoulder], image[elbow], image[wrist]);
  }

  function bestArmAngle(image, world) {
    var left = armBend(image, world, 11, 13, 15);
    var right = armBend(image, world, 12, 14, 16);
    if (left == null && right == null) return null;
    if (left == null) return right;
    if (right == null) return left;
    return (left + right) / 2;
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
      nose: visible(landmarks[0]) ? landmarks[0] : null,
      shoulders: shoulders,
      hips: hips,
      wrists: pairMid(landmarks, 15, 16),
      elbows: pairMid(landmarks, 13, 14)
    };
  }

  function hanging(landmarks) {
    var body = bodyShape(landmarks);
    if (!body || !body.wrists) return false;
    return body.wrists.y < body.shoulders.y - 0.03;
  }

  function chinClears(body) {
    if (!body || !body.wrists) return false;
    if (body.nose && body.nose.y <= body.wrists.y + 0.03) return true;
    return body.shoulders.y <= body.wrists.y + 0.1;
  }

  function classifyPullup(landmarks) {
    var body = bodyShape(landmarks);
    if (!body || !body.wrists) return kinds[0];

    var pressedOver = body.wrists.y >= body.shoulders.y - 0.015 && body.shoulders.y < body.hips.y - 0.08;
    if (pressedOver) return kindById("muscle-up");

    if (body.nose && body.nose.y < body.wrists.y - 0.03) return kindById("chest-to-bar");
    if (body.shoulders.y <= body.wrists.y + 0.05) return kindById("chest-to-bar");
    return kinds[0];
  }

  function voteKind(ids) {
    if (!ids || !ids.length) return kinds[0];
    var counts = {};
    var best = kinds[0];
    var bestCount = 0;
    ids.forEach(function (id) {
      counts[id] = (counts[id] || 0) + 1;
      var item = kindById(id);
      if (counts[id] > bestCount || (counts[id] === bestCount && item.points > best.points)) {
        best = item;
        bestCount = counts[id];
      }
    });
    return best;
  }

  root.FloorClimbPullup = {
    kinds: kinds,
    classify: classifyPullup,
    vote: voteKind,
    armAngle: bestArmAngle,
    hanging: hanging
  };

  if (typeof document === "undefined") return;

  var overlay = document.getElementById("pullup");
  var openBtn = document.getElementById("pullup-open");
  var closeBtn = document.getElementById("pullup-close");
  var startBtn = document.getElementById("pullup-start");
  var againBtn = document.getElementById("pullup-again");
  var retryBtn = document.getElementById("pullup-retry");
  var video = document.getElementById("pullup-video");
  var botVideo = document.getElementById("pullup-bot-video");
  var canvas = document.getElementById("pullup-canvas");
  var statusEl = document.getElementById("pullup-status");
  var clockEl = document.getElementById("pullup-clock");
  var youEl = document.getElementById("pullup-you");
  var botEl = document.getElementById("pullup-bot");
  var botLabelEl = document.getElementById("pullup-bot-label");
  var paceEl = document.getElementById("pullup-pace");
  var kindPaceEl = document.getElementById("pullup-kind-pace");
  var diffWrap = document.getElementById("pullup-diffs");
  var resultEl = document.getElementById("pullup-result");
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
  var youPoints = 0;
  var botReps = 0;
  var botTarget = 0;
  var botPointsEach = 1;
  var repPhase = "hang";
  var pullFrames = 0;
  var hangFrames = 0;
  var inFrame = false;
  var lastCue = "";
  var seenKind = kinds[0];
  var repVotes = [];
  var difficulties = [
    { id: "beginner", label: "Beginner", interval: 8000 },
    { id: "easy", label: "Easy", interval: 5500 },
    { id: "medium", label: "Medium", interval: 3500 },
    { id: "hard", label: "Hard", interval: 2200 },
    { id: "master", label: "Master", interval: 1400 }
  ];
  var difficulty = difficulties[0];

  var MEDIAPIPE = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21";
  var MODEL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

  function setStatus(text) {
    if (statusEl) statusEl.textContent = text;
  }

  function setScore() {
    if (youEl) youEl.textContent = String(youPoints);
    if (botEl) botEl.textContent = String(botReps * botPointsEach);
  }

  function paceText(diff) {
    var seconds = diff.interval / 1000;
    var shown = seconds % 1 === 0 ? String(seconds) : seconds.toFixed(1);
    return diff.label + " bot: one pull-up every " + shown + " seconds.";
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

  function paintKind() {
    if (!kindPaceEl) return;
    kindPaceEl.textContent = "Camera sees: " + seenKind.label + " · " + seenKind.points + ". Pull-up 1 · Chest-to-bar 2 · Muscle-up 3. The bot does regular pull-ups worth 1.";
  }

  function noteKind(landmarks) {
    seenKind = classifyPullup(landmarks);
    paintKind();
    if (phase === "play" && (repPhase === "pull" || pullFrames > 0)) {
      repVotes.push(seenKind.id);
    }
  }

  function chooseDifficulty(id) {
    if (phase === "countdown" || phase === "play") return;
    var next = difficulties.filter(function (item) { return item.id === id; })[0];
    if (!next) return;
    difficulty = next;
    paintDifficulty();
  }

  function botScoreFor(elapsed) {
    return Math.min(botTarget, Math.floor(elapsed / difficulty.interval));
  }

  function playBot(on) {
    if (!botVideo) return;
    if (on) {
      botVideo.playbackRate = Math.max(0.6, 4000 / difficulty.interval);
      var play = botVideo.play();
      if (play && play.catch) play.catch(function () {});
    } else {
      botVideo.pause();
    }
  }

  function formatClock(ms) {
    var total = Math.max(0, Math.ceil(ms / 1000));
    var mins = Math.floor(total / 60);
    var secs = total % 60;
    return mins + ":" + (secs < 10 ? "0" : "") + secs;
  }

  function poseReady(landmarks, world) {
    return bestArmAngle(landmarks, world) != null;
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

  function readPullup(landmarks, world) {
    if (!poseReady(landmarks, world)) {
      inFrame = false;
      if (phase === "setup" || phase === "ready" || phase === "play") {
        cue("Hang with your arms in frame.");
      }
      return;
    }
    var avg = bestArmAngle(landmarks, world);
    var body = bodyShape(landmarks);
    var isHanging = hanging(landmarks);

    if (phase === "setup" || phase === "ready") {
      if (!isHanging) {
        inFrame = false;
        if (startBtn) startBtn.disabled = true;
        cue("Hang with your arms overhead.");
        return;
      }
      inFrame = true;
      noteKind(landmarks);
      if (startBtn) startBtn.disabled = false;
      cue("In frame. Camera sees " + seenKind.label.toLowerCase() + ". Press Start when you are ready.");
      phase = "ready";
      return;
    }

    inFrame = true;
    noteKind(landmarks);

    if (phase !== "play") return;

    var pulled = avg < 115 && (chinClears(body) || !isHanging);
    var hung = avg > 140 && isHanging;

    if (pulled) {
      pullFrames += 1;
      hangFrames = 0;
      if (pullFrames >= 2 && repPhase === "hang") {
        repPhase = "pull";
        cue("Down to a hang.");
      } else if (repPhase === "hang") {
        cue("Pull.");
      }
    } else if (hung) {
      hangFrames += 1;
      pullFrames = 0;
      if (hangFrames >= 2 && repPhase === "pull") {
        var scored = voteKind(repVotes);
        youReps += 1;
        youPoints += scored.points;
        setScore();
        repPhase = "hang";
        repVotes = [];
        cue("Good " + scored.label.toLowerCase() + ". +" + scored.points);
      } else if (repPhase === "hang") {
        cue("Pull until the chin clears, then hang.");
      }
    } else {
      pullFrames = 0;
      hangFrames = 0;
      if (repPhase === "pull") cue("Half rep. Hang all the way down.");
      else cue("Half rep. Pull the chin over.");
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
    var world = result && result.worldLandmarks && result.worldLandmarks[0];
    drawPose(landmarks);
    if (landmarks) readPullup(landmarks, world);
    else {
      inFrame = false;
      if (phase === "setup" || phase === "ready" || phase === "play") {
        cue("Step back so the camera can see you.");
      }
    }
    if (phase === "play") {
      var left = roundEnds - Date.now();
      if (clockEl) clockEl.textContent = formatClock(left);
      var elapsed = 60000 - Math.max(0, left);
      var nextBot = botScoreFor(elapsed);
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
    playBot(false);
    if (clockEl) clockEl.textContent = "0:00";
    botReps = botTarget;
    setScore();
    var botPoints = botReps * botPointsEach;
    var line;
    if (youPoints > botPoints) line = "You win against " + difficulty.label + ". " + youPoints + " points.";
    else if (youPoints < botPoints) line = difficulty.label + " bot wins. You scored " + youPoints + " points.";
    else line = "Tie with " + difficulty.label + ". " + youPoints + " points each.";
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
    youReps = 0;
    youPoints = 0;
    botReps = 0;
    botTarget = Math.floor(60000 / difficulty.interval);
    repPhase = "hang";
    pullFrames = 0;
    hangFrames = 0;
    repVotes = [];
    setScore();
    if (resultEl) resultEl.hidden = true;
    if (clockEl) clockEl.textContent = "1:00";
    roundEnds = Date.now() + 60000;
    if (botVideo) botVideo.currentTime = 0;
    playBot(true);
    cue("Go. Full pull-ups only. The camera scores the kind it sees.");
  }

  function startCountdown() {
    if (phase !== "ready" && phase !== "done") return;
    if (!inFrame) {
      cue("Hang in frame first.");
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
    youReps = 0;
    youPoints = 0;
    botReps = 0;
    seenKind = kinds[0];
    repVotes = [];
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
    paintKind();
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

  async function openGame() {
    ["minigame", "handstand-game", "planche-game"].forEach(function (id) {
      var other = document.getElementById(id);
      var closeId = id === "minigame" ? "minigame-close" : id === "handstand-game" ? "handstand-close" : "planche-close";
      var otherClose = document.getElementById(closeId);
      if (other && !other.hidden && otherClose) otherClose.click();
    });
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
      setStatus("Hang with your arms in frame. Chin height helps the camera tell the pull-up kind.");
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
      phase = inFrame ? "ready" : "setup";
      if (startBtn) startBtn.disabled = !inFrame;
      cue(inFrame ? "In frame. Press Start when you are ready." : "Hang with your arms in frame.");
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
  paintKind();
  overlay.addEventListener("click", function (event) {
    if (event.target === overlay) closeGame();
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && !overlay.hidden) closeGame();
  });
})(typeof window !== "undefined" ? window : globalThis);
