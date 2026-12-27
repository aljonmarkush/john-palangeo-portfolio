/* State classes live here so the page still opens cleanly if main.js stalls or fails */
(function () {
  var d = document.documentElement;
  var done = false;
  var safetyTimer = null;

  function finish() {
    if (done) return;
    done = true;
    if (safetyTimer) {
      clearTimeout(safetyTimer);
      safetyTimer = null;
    }
    d.classList.remove("loading");
    d.classList.add("ready");
  }

  /* Restore saved theme early to prevent flash of wrong palette */
  try {
    if (localStorage.getItem("jp-theme") === "light") {
      d.setAttribute("data-theme", "light");
    }
  } catch (e) {}

  d.classList.add("js", "loading");
  window.__done = finish;

  var mq = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  if (mq && mq.matches) {
    finish();
    return;
  }

  /* Fallback in case main.js or an external asset stalls */
  safetyTimer = setTimeout(finish, 6500);

  /* Ensure bfcache restores never stay stuck on the loader */
  window.addEventListener("pageshow", function (e) {
    if (e.persisted) finish();
  });
})();