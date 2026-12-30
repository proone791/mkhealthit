(function () {
  var rungs = Array.prototype.slice.call(document.querySelectorAll(".rung"));
  var now = document.getElementById("now-rung");
  var floor = document.getElementById("floor");
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var players = [];

  var demoByName = {
    "Wall push-up": { frames: ["wall-push-up-1.webp", "wall-push-up-2.webp"], ms: 1100 },
    "Incline push-up": { frames: ["incline-push-up-1.webp", "incline-push-up-2.webp"], ms: 1100 },
    "Bodyweight squat": { frames: ["bodyweight-squat-1.webp", "bodyweight-squat-2.webp"], ms: 1150 },
    "Knee plank": { frames: ["knee-plank-1.webp"], ms: 0 },
    "Glute bridge": { frames: ["glute-bridge-1.webp", "glute-bridge-2.webp"], ms: 1150 },
    "Knee push-up": { frames: ["knee-push-up-1.webp", "knee-push-up-2.webp"], ms: 1100 },
    "Plank": { frames: ["plank-1.webp"], ms: 0 },
    "Push-up": { frames: ["push-up-1.webp", "push-up-2.webp"], ms: 1100 },
    "Hollow hold": { frames: ["hollow-body-hold-1.webp"], ms: 0 },
    "Bench dip": { frames: ["bench-dip-1.webp", "bench-dip-2.webp"], ms: 1150 },
    "Inverted row": { frames: ["table-inverted-row-1.webp", "table-inverted-row-2.webp"], ms: 1150 },
    "Pike push-up": { frames: ["pike-push-up-1.webp", "pike-push-up-2.webp"], ms: 1150 },
    "Planche lean": { frames: ["planche-lean-1.webp"], ms: 0 },
    "Pseudo push-up": { frames: ["pseudo-push-up-1.webp", "pseudo-push-up-2.webp"], ms: 1200 },
    "Frog stand": { frames: ["frog-stand-1.webp"], ms: 0 },
    "Tuck planche": { frames: ["tuck-planche-1.webp"], ms: 0 },
    "Wall handstand": { frames: ["wall-handstand-hold-1.webp"], ms: 0 },
    "Advanced tuck planche": { frames: ["adv-tuck-planche-1.webp"], ms: 0 },
    "L-sit": { frames: ["l-sit-1.webp"], ms: 0 },
    "Pull-up": { frames: ["pull-up-1.webp", "pull-up-2.webp"], ms: 1150 },
    "Straddle planche": { frames: ["straddle-planche-1.webp"], ms: 0 },
    "Handstand push-up": { frames: ["handstand-push-up-1.webp", "handstand-push-up-2.webp"], ms: 1150 },
    "Planche": { frames: ["planche-1.webp"], ms: 0 },
    "Planche push-up": { frames: ["planche-push-up-1.webp", "planche-push-up-2.webp"], ms: 1200 }
  };

  function setNow(rung) {
    if (!now || !rung) return;
    now.textContent = "Rung " + rung.getAttribute("data-rung") + " · " + rung.getAttribute("data-name");
  }

  function addDemo(rung) {
    var body = rung.querySelector(".body");
    if (!body || body.querySelector(".demo")) return;
    var spec = demoByName[rung.getAttribute("data-name")];
    if (!spec) return;
    var demo = document.createElement("div");
    demo.className = "demo" + (spec.frames.length === 1 ? " hold" : "");
    demo.setAttribute("aria-hidden", "true");
    spec.frames.forEach(function (file, index) {
      var img = document.createElement("img");
      img.src = "/calisthenics/demos/" + file;
      img.alt = "";
      img.className = index === 0 ? "frame-a" : "frame-b";
      demo.appendChild(img);
    });
    body.insertBefore(demo, body.firstChild);
    players.push({ rung: rung, demo: demo, spec: spec, showingB: false, last: 0 });
  }

  function tick(nowMs) {
    if (!reduceMotion && !document.hidden) {
      players.forEach(function (player) {
        if (!player.rung.open || player.spec.frames.length < 2) return;
        if (nowMs - player.last < player.spec.ms) return;
        player.showingB = !player.showingB;
        player.demo.classList.toggle("is-b", player.showingB);
        player.last = nowMs;
      });
    }
    window.requestAnimationFrame(tick);
  }

  rungs.forEach(function (rung) {
    addDemo(rung);
    rung.addEventListener("toggle", function () {
      if (!rung.open) return;
      rungs.forEach(function (other) {
        if (other !== rung) other.open = false;
      });
      setNow(rung);
    });
  });

  function goToFloor() {
    if (!floor) return;
    floor.open = true;
    setNow(floor);
    var head = document.querySelector(".climb-head");
    var offset = head ? head.getBoundingClientRect().height + 8 : 8;
    var top = floor.getBoundingClientRect().top + window.scrollY - offset;
    window.scrollTo(0, Math.max(0, top));
  }

  if (document.readyState === "complete") {
    goToFloor();
  } else {
    window.addEventListener("load", goToFloor);
  }

  window.requestAnimationFrame(tick);
})();
