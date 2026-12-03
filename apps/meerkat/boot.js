(function () {
  var prefix = "/meerkat";

  if (navigator.serviceWorker && window.ServiceWorkerRegistration) {
    ServiceWorkerRegistration.prototype.unregister = function () {
      return Promise.resolve(false);
    };
  }

  function owned(path) {
    return path === prefix || path.indexOf(prefix + "/") === 0;
  }

  function mapPath(path) {
    if (!path || owned(path)) {
      return path;
    }
    if (path.indexOf("/api/") === 0 || path.indexOf("/static/") === 0 || path.indexOf("/carddav") === 0 || path.indexOf("/meerkat-crm") === 0 || path === "/manifest.json" || path === "/favicon.ico" || path === "/login" || path === "/register") {
      return prefix + path;
    }
    return path;
  }

  function mapUrl(url) {
    if (typeof url !== "string" || url === "") {
      return url;
    }
    var abs;
    try {
      abs = new URL(url, location.href);
    } catch (error) {
      return url;
    }
    if (abs.origin !== location.origin) {
      return url;
    }
    var next = mapPath(abs.pathname);
    if (next === abs.pathname) {
      return url;
    }
    abs.pathname = next;
    if (url.indexOf("http://") === 0 || url.indexOf("https://") === 0) {
      return abs.toString();
    }
    return abs.pathname + abs.search + abs.hash;
  }

  var originalFetch = window.fetch;
  window.fetch = function (input, init) {
    if (typeof input === "string") {
      return originalFetch.call(this, mapUrl(input), init);
    }
    if (window.Request && input instanceof Request) {
      var next = mapUrl(input.url);
      if (next !== input.url) {
        input = new Request(next, input);
      }
    }
    return originalFetch.call(this, input, init);
  };

  var originalOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function () {
    var args = Array.prototype.slice.call(arguments);
    if (typeof args[1] === "string") {
      args[1] = mapUrl(args[1]);
    }
    return originalOpen.apply(this, args);
  };

  function retarget(node) {
    if (!node || node.nodeType !== 1) {
      return;
    }
    ["src", "href"].forEach(function (name) {
      var value = node.getAttribute(name);
      if (!value || value.indexOf("#") === 0) {
        return;
      }
      var next = mapUrl(value);
      if (next !== value) {
        node.setAttribute(name, next);
      }
    });
  }

  function scan(node) {
    if (!node || node.nodeType !== 1) {
      return;
    }
    retarget(node);
    var list = node.querySelectorAll("[src],[href]");
    for (var i = 0; i < list.length; i++) {
      retarget(list[i]);
    }
  }

  new MutationObserver(function (records) {
    for (var i = 0; i < records.length; i++) {
      var record = records[i];
      if (record.type === "attributes") {
        retarget(record.target);
      }
      var nodes = record.addedNodes;
      for (var j = 0; j < nodes.length; j++) {
        scan(nodes[j]);
      }
    }
  }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["src", "href"] });

  if (window.navigation && window.navigation.addEventListener) {
    window.navigation.addEventListener("navigate", function (event) {
      if (!event.destination || event.destination.sameDocument) {
        return;
      }
      var next = new URL(event.destination.url);
      if (next.origin !== location.origin) {
        return;
      }
      var path = mapPath(next.pathname);
      if (path === next.pathname) {
        return;
      }
      next.pathname = path;
      event.intercept({
        handler: function () {
          location.assign(next.toString());
        }
      });
    });
  }

  var path = location.pathname;
  if (owned(path) && path.indexOf(prefix + "/api") !== 0 && path.indexOf(prefix + "/carddav") !== 0 && path.indexOf(prefix + "/health") !== 0) {
    var rest = path.substring(prefix.length) || "/";
    history.replaceState(history.state, "", rest + location.search + location.hash);
  }
})();
