(function () {
  var rungs = Array.prototype.slice.call(document.querySelectorAll(".rung"));
  var now = document.getElementById("now-rung");
  var floor = document.getElementById("floor");

  var animByName = {
    "Wall push-up": "wall-push",
    "Incline push-up": "incline-push",
    "Bodyweight squat": "squat",
    "Knee plank": "knee-plank",
    "Glute bridge": "bridge",
    "Knee push-up": "knee-push",
    "Plank": "plank",
    "Push-up": "push",
    "Hollow hold": "hollow",
    "Bench dip": "dip",
    "Inverted row": "row",
    "Pike push-up": "pike",
    "Planche lean": "lean",
    "Pseudo push-up": "pseudo",
    "Frog stand": "frog",
    "Tuck planche": "tuck",
    "Wall handstand": "handstand",
    "Advanced tuck planche": "adv-tuck",
    "L-sit": "lsit",
    "Pull-up": "pull",
    "Straddle planche": "straddle",
    "Handstand push-up": "hspu",
    "Planche": "planche",
    "Planche push-up": "planche-push"
  };

  function setNow(rung) {
    if (!now || !rung) return;
    now.textContent = "Rung " + rung.getAttribute("data-rung") + " · " + rung.getAttribute("data-name");
  }

  function addDemo(rung) {
    var body = rung.querySelector(".body");
    if (!body || body.querySelector(".demo")) return;
    var name = rung.getAttribute("data-name");
    var kind = animByName[name] || "plank";
    var demo = document.createElement("div");
    demo.className = "demo anim-" + kind;
    demo.setAttribute("aria-hidden", "true");
    demo.innerHTML =
      '<span class="prop prop-wall"></span>' +
      '<span class="prop prop-box"></span>' +
      '<span class="prop prop-bar"></span>' +
      '<span class="prop prop-floor"></span>' +
      '<span class="person">' +
        '<i class="head"></i>' +
        '<i class="torso"></i>' +
        '<i class="arm arm-l"></i>' +
        '<i class="arm arm-r"></i>' +
        '<i class="leg leg-l"></i>' +
        '<i class="leg leg-r"></i>' +
      "</span>";
    body.insertBefore(demo, body.firstChild);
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
})();
