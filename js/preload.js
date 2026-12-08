/* state classes live here so the page still opens if the main script fails */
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

    d.classList.add("js", "loading");
    window.__done = finish;

    var mq = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    if (mq && mq.matches) {
      finish();
      return;
    }

    /* fallback in case main.js or an external asset stalls */
    safetyTimer = setTimeout(finish, 6500);

    /* if restored from browser bfcache, ensure page isn't stuck in loading */
    window.addEventListener("pageshow", function (e) {
      if (e.persisted) finish();
    });
  })();