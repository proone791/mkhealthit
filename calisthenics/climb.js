(function () {
  var rungs = Array.prototype.slice.call(document.querySelectorAll(".rung"));
  var now = document.getElementById("now-rung");
  var floor = document.getElementById("floor");

  function setNow(rung) {
    if (!now || !rung) return;
    now.textContent = "Rung " + rung.getAttribute("data-rung") + " · " + rung.getAttribute("data-name");
  }

  rungs.forEach(function (rung) {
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
