(function () {
  var localeChoice = "commonauth-librechat-locale";
  try {
    if (!localStorage.getItem(localeChoice)) {
      localStorage.setItem("lang", JSON.stringify("en"));
      localStorage.setItem(localeChoice, "en");
    }
  } catch (error) {
    // Language storage can be blocked; the proxy still asks for English.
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
