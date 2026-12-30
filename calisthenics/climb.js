(function () {
  var rungs = Array.prototype.slice.call(document.querySelectorAll(".rung"));
  var now = document.getElementById("now-rung");
  var floor = document.getElementById("floor");
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var players = [];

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
    "Advanced tuck planche": { frames: ["adv-tuck-planche-1.webp"] },
    "L-sit": { frames: ["l-sit-1.webp"] },
    "Pull-up": { video: "pull-up.mp4", poster: "pull-up-1.webp" },
    "Straddle planche": { frames: ["straddle-planche-1.webp"] },
    "Handstand push-up": { video: "handstand-push-up.mp4", poster: "handstand-push-up-1.webp" },
    "Planche": { frames: ["planche-1.webp"] },
    "Planche push-up": { video: "planche-push-up.mp4", poster: "planche-push-up-1.webp" }
  };

  function setNow(rung) {
    if (!now || !rung) return;
    var path = rung.getAttribute("data-path");
    var rungNo = rung.getAttribute("data-rung");
    var name = rung.getAttribute("data-name");
    if (path === "handstand") now.textContent = "Handstand " + rungNo + " · " + name;
    else if (path === "planche") now.textContent = "Planche " + rungNo + " · " + name;
    else if (path === "muscle-up") now.textContent = "Muscle-up " + rungNo + " · " + name;
    else now.textContent = "Rung " + rungNo + " · " + name;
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
      video.src = "/calisthenics/demos/" + spec.video;
      video.poster = "/calisthenics/demos/" + spec.poster;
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
        img.src = "/calisthenics/demos/" + file;
        img.alt = "";
        demo.appendChild(img);
      });
    }
    body.insertBefore(demo, body.firstChild);
    players.push({ rung: rung, demo: demo, spec: spec });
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

  rungs.forEach(function (rung) {
    addDemo(rung);
    rung.addEventListener("toggle", function () {
      if (rung.open) {
        rungs.forEach(function (other) {
          if (other !== rung) other.open = false;
        });
        setNow(rung);
      }
      syncVideos();
    });
  });

  document.addEventListener("visibilitychange", syncVideos);

  function goToFloor() {
    if (!floor) return;
    floor.open = true;
    setNow(floor);
    var head = document.querySelector(".climb-head");
    var offset = head ? head.getBoundingClientRect().height + 8 : 8;
    var top = floor.getBoundingClientRect().top + window.scrollY - offset;
    window.scrollTo(0, Math.max(0, top));
    syncVideos();
  }

  if (document.readyState === "complete") {
    goToFloor();
  } else {
    window.addEventListener("load", goToFloor);
  }
})();
