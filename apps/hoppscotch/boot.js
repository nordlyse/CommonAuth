(function () {
  var prefix = "/hoppscotch";
  var path = location.pathname;
  if (path === prefix || path.indexOf(prefix + "/") === 0) {
    var next = path.substring(prefix.length) || "/";
    history.replaceState(history.state, "", next + location.search + location.hash);
  }

  var localeChoice = "commonauth-hoppscotch-locale";
  if (!localStorage.getItem(localeChoice)) {
    var stamp = new Date().toISOString();
    localStorage.setItem("persistence.v1:locale", JSON.stringify({
      json: {
        schemaVersion: 1,
        metadata: {
          createdAt: stamp,
          updatedAt: stamp,
          namespace: "persistence.v1"
        },
        data: "en"
      }
    }));
    localStorage.setItem(localeChoice, "en");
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
