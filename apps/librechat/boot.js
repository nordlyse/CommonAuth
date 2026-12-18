(function () {
  var localeChoice = "commonauth-librechat-locale";
  try {
    // Drop the earlier forced English choice so the browser language can apply.
    if (localStorage.getItem(localeChoice) === "en") {
      var stored = localStorage.getItem("lang");
      if (!stored || stored === "en" || stored === "\"en\"") {
        localStorage.removeItem("lang");
        document.cookie = "lang=; Max-Age=0; path=/";
        document.cookie = "lang=; Max-Age=0; path=/librechat";
        document.cookie = "lang=; Max-Age=0; path=/librechat/";
      }
      localStorage.removeItem(localeChoice);
    }
  } catch (error) {
    // Language storage can be blocked; LibreChat then follows the browser language.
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
