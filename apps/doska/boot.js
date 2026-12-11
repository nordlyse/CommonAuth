(function () {
  var prefix = "/doska";

  if (navigator.serviceWorker) {
    navigator.serviceWorker.register = function () {
      return Promise.reject(new Error("portal keeps the service worker"));
    };
    if (window.ServiceWorkerRegistration) {
      ServiceWorkerRegistration.prototype.unregister = function () {
        return Promise.resolve(false);
      };
    }
  }

  function owned(path) {
    return path === prefix || path.indexOf(prefix + "/") === 0;
  }

  function appPath(path) {
    return path === "/api" || path.indexOf("/api/") === 0
      || path === "/mcp" || path.indexOf("/mcp/") === 0
      || path.indexOf("/.well-known/") === 0
      || path === "/assets" || path.indexOf("/assets/") === 0
      || path === "/sw.js"
      || path === "/manifest.webmanifest"
      || path === "/favicon.ico"
      || path === "/pwa-192.png"
      || path === "/pwa-512.png"
      || path === "/maskable-512.png"
      || path === "/apple-touch-icon.png"
      || path === "/favicon.svg";
  }

  function mapPath(path) {
    if (!path || owned(path)) {
      return path;
    }
    if (appPath(path)) {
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
        var copy = {
          method: input.method,
          headers: input.headers,
          credentials: input.credentials,
          cache: input.cache,
          redirect: input.redirect,
          referrer: input.referrer,
          integrity: input.integrity,
          keepalive: input.keepalive,
          signal: input.signal,
          mode: input.mode
        };
        if (input.method !== "GET" && input.method !== "HEAD" && input.body) {
          return input.arrayBuffer().then(function (body) {
            copy.body = body;
            return originalFetch.call(window, next, copy);
          });
        }
        return originalFetch.call(this, next, copy);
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

  var path = location.pathname;
  if (owned(path) && path.indexOf(prefix + "/api") !== 0 && path.indexOf(prefix + "/mcp") !== 0 && path.indexOf(prefix + "/.well-known") !== 0) {
    var rest = path.substring(prefix.length) || "/";
    history.replaceState(history.state, "", rest + location.search + location.hash);
  }
})();
