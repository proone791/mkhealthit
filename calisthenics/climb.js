(function () {
  var rungs = Array.prototype.slice.call(document.querySelectorAll(".rung"));
  var now = document.getElementById("now-rung");
  var floor = document.getElementById("floor");
  var statsCount = document.getElementById("stats-count");
  var resetBtn = document.getElementById("reset-stats");
  var taskbarInner = document.getElementById("taskbar-inner");
  var tada = document.getElementById("tada");
  var tadaMsg = document.getElementById("tada-msg");
  var tadaClose = document.getElementById("tada-close");
  var confetti = document.getElementById("confetti");
  var confettiTimer = 0;
  var confettiColors = ["#89b0d1", "#a9c6de", "#f2d36b", "#e07a5f", "#7dcea0", "#f4f7fa"];
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var players = [];
  var storeKey = "floor-climb-complete";
  var groups = [
    { id: "handstand", label: "Handstand" },
    { id: "planche", label: "Planche" },
    { id: "muscle-up", label: "Muscle-up" }
  ];

  var demoByName = {
    "Wall push-up": { video: "wall-push-up.mp4", poster: "wall-push-up-1.webp" },
    "Incline push-up": { video: "incline-push-up.mp4", poster: "incline-push-up-1.webp" },
    "Bodyweight squat": { video: "bodyweight-squat.mp4", poster: "bodyweight-squat-1.webp" },
    "Knee plank": { frames: ["knee-plank-1.webp"] },
    "Glute bridge": { video: "glute-bridge.mp4", poster: "glute-bridge-1.webp" },
    "Knee push-up": { video: "knee-push-up.mp4", poster: "knee-push-up-1.webp" },
    "Plank": { frames: ["plank-1.webp"] },
    "Push-up": { video: "push-up.mp4", poster: "push-up-1.webp" },
    "Hollow hold": { frames: ["hollow-body-hold-1.webp"] },
    "Bench dip": { video: "bench-dip.mp4", poster: "bench-dip-1.webp" },
    "Inverted row": { video: "table-inverted-row.mp4", poster: "table-inverted-row-1.webp" },
    "Pike hold": { frames: ["pike-push-up-1.webp"] },
    "Pike push-up": { video: "pike-push-up.mp4", poster: "pike-push-up-1.webp" },
    "Dead hang": { frames: ["dead-hang-1.webp"] },
    "Active hang": { frames: ["dead-hang-1.webp"] },
    "Flexed-arm hang": { frames: ["pull-up-2.webp"] },
    "Straight bar dip": { video: "straight-bar-dip.mp4", poster: "straight-bar-dip-1.webp" },
    "Chest-to-bar pull-up": { video: "chest-to-bar-pull-up.mp4", poster: "chest-to-bar-pull-up-1.webp" },
    "Muscle-up": { video: "muscle-up.mp4", poster: "muscle-up-1.webp" },
    "Planche lean": { frames: ["planche-lean-1.webp"] },
    "Pseudo push-up": { video: "pseudo-push-up.mp4", poster: "pseudo-push-up-1.webp" },
    "Frog stand": { frames: ["frog-stand-1.webp"] },
    "Crow pose": { frames: ["crow-pose-1.webp"] },
    "Tuck planche": { frames: ["tuck-planche-1.webp"] },
    "Wall handstand": { frames: ["wall-handstand-hold-1.webp"] },
    "Handstand": { frames: ["handstand-1.webp"] },
    "Advanced tuck planche": { frames: ["adv-tuck-planche-1.webp"] },
    "L-sit": { frames: ["l-sit-1.webp"] },
    "Pull-up": { video: "pull-up.mp4", poster: "pull-up-1.webp" },
    "Straddle planche": { frames: ["straddle-planche-1.webp"] },
    "Handstand push-up": { video: "handstand-push-up.mp4", poster: "handstand-push-up-1.webp" },
    "Planche": { frames: ["planche-1.webp"] },
    "Planche push-up": { video: "planche-push-up.mp4", poster: "planche-push-up-1.webp" }
  };

  function rungKey(rung) {
    return rung.getAttribute("data-path") + ":" + rung.getAttribute("data-rung") + ":" + rung.getAttribute("data-name");
  }

  function loadDone() {
    try {
      var raw = window.localStorage.getItem(storeKey);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      return [];
    }
  }

  function saveDone(done) {
    window.localStorage.setItem(storeKey, JSON.stringify(done));
  }

  var done = loadDone();

  function isDone(rung) {
    return done.indexOf(rungKey(rung)) !== -1;
  }

  function setNow(rung) {
    if (!now || !rung) return;
    var path = rung.getAttribute("data-path");
    var name = rung.getAttribute("data-name");
    if (path === "handstand") now.textContent = "Handstand · " + name;
    else if (path === "planche") now.textContent = "Planche · " + name;
    else if (path === "muscle-up") now.textContent = "Muscle-up · " + name;
    else now.textContent = name;
  }

  function headerOffset() {
    var head = document.querySelector(".climb-head");
    return head ? head.getBoundingClientRect().height + 8 : 8;
  }

  function scrollToEl(el) {
    if (!el) return;
    var top = el.getBoundingClientRect().top + window.scrollY - headerOffset();
    window.scrollTo(0, Math.max(0, top));
  }

  function setActiveGroup(path) {
    Array.prototype.forEach.call(document.querySelectorAll(".task-group"), function (group) {
      group.classList.toggle("active", group.getAttribute("data-goal") === path);
    });
  }

  function showColumn(path) {
    Array.prototype.forEach.call(document.querySelectorAll(".goal-col"), function (col) {
      var match = col.getAttribute("data-goal") === path;
      col.classList.toggle("active", match);
      col.hidden = !match;
    });
    rungs.forEach(function (rung) {
      if (rung.getAttribute("data-path") !== path) rung.open = false;
    });
    setActiveGroup(path);
  }

  function floorRung(path) {
    if (path === "planche") return floor;
    return rungs.filter(function (rung) {
      return rung.getAttribute("data-path") === path && rung.getAttribute("data-rung") === "1";
    })[0];
  }

  function goToColumn(path, rung) {
    var col = document.getElementById("col-" + path);
    showColumn(path);
    if (rung) {
      rungs.forEach(function (other) {
        other.open = other === rung;
      });
      setNow(rung);
      rung.scrollIntoView({ block: "nearest", inline: "nearest" });
    } else {
      var start = floorRung(path);
      if (start) setNow(start);
      scrollToEl(col);
    }
    syncVideos();
  }

  function addDemo(rung) {
    var body = rung.querySelector(".body");
    if (!body || body.querySelector(".demo")) return;
    var spec = demoByName[rung.getAttribute("data-name")];
    if (!spec) return;
    var demo = document.createElement("div");
    demo.className = "demo" + (spec.video ? "" : " hold");
    demo.setAttribute("aria-hidden", "true");
    if (spec.video) {
      var video = document.createElement("video");
      video.src = "/calisthenics/demos/" + spec.video + "?v=planche-lean-forward";
      video.poster = "/calisthenics/demos/" + spec.poster + "?v=planche-lean-forward";
      video.muted = true;
      video.defaultMuted = true;
      video.loop = true;
      video.playsInline = true;
      video.setAttribute("playsinline", "");
      video.setAttribute("muted", "");
      video.preload = "metadata";
      demo.appendChild(video);
    } else {
      spec.frames.forEach(function (file) {
        var img = document.createElement("img");
        img.src = "/calisthenics/demos/" + file + "?v=planche-lean-forward";
        img.alt = "";
        demo.appendChild(img);
      });
    }
    body.insertBefore(demo, body.firstChild);
    players.push({ rung: rung, demo: demo, spec: spec });
  }

  function addComplete(rung) {
    var body = rung.querySelector(".body");
    if (!body || body.querySelector(".complete-btn")) return;
    var row = document.createElement("p");
    row.className = "complete-row";
    var btn = document.createElement("button");
    btn.className = "complete-btn";
    btn.type = "button";
    btn.addEventListener("click", function (event) {
      event.preventDefault();
      event.stopPropagation();
      toggleComplete(rung);
    });
    row.appendChild(btn);
    body.appendChild(row);
  }

  function paintComplete(rung) {
    var complete = isDone(rung);
    rung.classList.toggle("done", complete);
    var btn = rung.querySelector(".complete-btn");
    if (btn) {
      btn.setAttribute("aria-pressed", complete ? "true" : "false");
      btn.textContent = complete ? "Completed" : "Complete";
    }
  }

  function paintStats() {
    if (statsCount) statsCount.textContent = done.length + " out of " + rungs.length + " complete";
    rungs.forEach(paintComplete);
  }

  function isPeak(rung) {
    var tag = rung.querySelector(".tag");
    return !!(tag && tag.textContent.trim() === "Peak");
  }

  function hideConfetti() {
    if (confettiTimer) {
      window.clearTimeout(confettiTimer);
      confettiTimer = 0;
    }
    if (!confetti) return;
    confetti.innerHTML = "";
    confetti.hidden = true;
  }

  function popConfetti(origin) {
    if (!confetti || reduceMotion) return;
    hideConfetti();
    var rect = origin && origin.getBoundingClientRect ? origin.getBoundingClientRect() : null;
    var startX = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
    var startY = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
    confetti.hidden = false;
    for (var i = 0; i < 56; i += 1) {
      var piece = document.createElement("span");
      var angle = (Math.PI * 2 * i) / 56 + (Math.random() - 0.5) * 0.5;
      var distance = 90 + Math.random() * 220;
      piece.className = "confetti-piece";
      piece.style.left = startX + "px";
      piece.style.top = startY + "px";
      piece.style.background = confettiColors[i % confettiColors.length];
      piece.style.setProperty("--dx", Math.cos(angle) * distance + "px");
      piece.style.setProperty("--dy", Math.sin(angle) * distance + 80 + Math.random() * 140 + "px");
      piece.style.setProperty("--rot", Math.round((Math.random() - 0.5) * 720) + "deg");
      piece.style.animationDelay = Math.random() * 0.12 + "s";
      confetti.appendChild(piece);
    }
    confettiTimer = window.setTimeout(hideConfetti, 1600);
  }

  function showTada(rung) {
    if (!tada || !tadaMsg) return;
    tadaMsg.textContent = "congrats!! you have completed " + rung.getAttribute("data-name") + " exercise";
    tada.hidden = false;
    if (tadaClose) tadaClose.focus();
  }

  function hideTada() {
    if (tada) tada.hidden = true;
  }

  function toggleComplete(rung) {
    var key = rungKey(rung);
    var idx = done.indexOf(key);
    if (idx === -1) {
      done.push(key);
      saveDone(done);
      paintStats();
      popConfetti(rung.querySelector(".complete-btn"));
      if (isPeak(rung)) showTada(rung);
    } else {
      done.splice(idx, 1);
      saveDone(done);
      paintStats();
    }
  }

  function resetStats() {
    done = [];
    saveDone(done);
    paintStats();
    hideTada();
    hideConfetti();
  }

  function syncVideos() {
    players.forEach(function (player) {
      var video = player.demo.querySelector("video");
      if (!video) return;
      if (!reduceMotion && player.rung.open && !document.hidden) {
        var play = video.play();
        if (play && play.catch) play.catch(function () {});
      } else {
        video.pause();
      }
    });
  }

  function buildTaskbar() {
    if (!taskbarInner) return;
    groups.forEach(function (group) {
      var wrap = document.createElement("div");
      wrap.className = "task-group";
      wrap.setAttribute("data-goal", group.id);

      var jump = document.createElement("button");
      jump.className = "task-group-btn";
      jump.type = "button";
      jump.textContent = group.label;
      jump.addEventListener("click", function () {
        goToColumn(group.id);
      });
      wrap.appendChild(jump);
      taskbarInner.appendChild(wrap);
    });
  }

  rungs.forEach(function (rung) {
    addDemo(rung);
    addComplete(rung);
    rung.addEventListener("toggle", function () {
      if (rung.open) {
        rungs.forEach(function (other) {
          if (other !== rung) other.open = false;
        });
        setNow(rung);
        showColumn(rung.getAttribute("data-path"));
        rung.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
      syncVideos();
    });
  });

  document.addEventListener("visibilitychange", syncVideos);

  if (resetBtn) {
    resetBtn.addEventListener("click", function () {
      resetStats();
    });
  }

  if (tadaClose) tadaClose.addEventListener("click", hideTada);
  if (tada) {
    tada.addEventListener("click", function (event) {
      if (event.target === tada) hideTada();
    });
  }
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") hideTada();
  });

  buildTaskbar();
  paintStats();

  function goToFloor() {
    if (!floor) return;
    floor.open = true;
    setNow(floor);
    showColumn("planche");
    floor.scrollIntoView({ block: "nearest", inline: "nearest" });
    syncVideos();
  }

  var skip = document.querySelector(".skip");
  if (skip) {
    skip.addEventListener("click", function (event) {
      event.preventDefault();
      goToFloor();
    });
  }

  if (document.readyState === "complete") {
    goToFloor();
  } else {
    window.addEventListener("load", goToFloor);
  }
})();
