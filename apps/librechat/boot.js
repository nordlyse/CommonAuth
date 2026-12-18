(function () {
  var prefix = "/librechat";
  var path = location.pathname;
  if (path === prefix || path.indexOf(prefix + "/") === 0) {
    if (path.indexOf(prefix + "/oauth/") !== 0) {
      var next = path.substring(prefix.length) || "/";
      history.replaceState(history.state, "", next + location.search + location.hash);
    }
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
