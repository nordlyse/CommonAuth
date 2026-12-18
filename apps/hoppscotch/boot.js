(function () {
  var prefix = "/hoppscotch";
  var path = location.pathname;
  if (path === prefix || path.indexOf(prefix + "/") === 0) {
    var next = path.substring(prefix.length) || "/";
    history.replaceState(history.state, "", next + location.search + location.hash);
  }

  var localeChoice = "commonauth-hoppscotch-locale";
  try {
    // Drop the earlier forced English choice so the browser language can apply.
    if (localStorage.getItem(localeChoice) === "en") {
      var stored = localStorage.getItem("persistence.v1:locale");
      var forced = false;
      if (stored) {
        try {
          var parsed = JSON.parse(stored);
          forced = parsed && parsed.json && parsed.json.data === "en";
        } catch (error) {
          forced = stored === "en" || stored === "\"en\"";
        }
      } else {
        forced = true;
      }
      if (forced) {
        localStorage.removeItem("persistence.v1:locale");
      }
      localStorage.removeItem(localeChoice);
    }
  } catch (error) {
    // Language storage can be blocked; Hoppscotch then follows the browser language.
  }

  if (!navigator.serviceWorker) {
    return;
  }
  navigator.serviceWorker.register = function () {
    return Promise.reject(new Error("portal keeps the service worker"));
  };
  if (window.ServiceWorkerRegistration) {
    ServiceWorkerRegistration.prototype.unregister = function () {
      return Promise.resolve(false);
    };
  }
})();
