(function () {
  var prefix = "/crumbs";
  var blocked = [
    "/auth",
    "/logout",
    "/session",
    "/exchange",
    "/sharkord",
    "/clearflask",
    "/alexandrie",
    "/crm",
    "/mentingo",
    "/meerkat",
    "/videocall",
    "/glitchtip",
    "/4gaboards",
    "/doska",
    "/poznote",
    "/atomiccrm",
    "/hoppscotch",
    "/librechat",
    "/crumbs",
    "/solidinvoice",
    "/graphite",
    "/mdbook",
    "/prefix-scope.js"
  ];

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

  function blockedPath(path) {
    for (var i = 0; i < blocked.length; i++) {
      var item = blocked[i];
      if (path === item || path.indexOf(item + "/") === 0) {
        return true;
      }
    }
    return false;
  }

  function owned(path) {
    return path === prefix || path.indexOf(prefix + "/") === 0;
  }

  function mapPath(path) {
    if (!path || path.charAt(0) !== "/" || owned(path) || blockedPath(path)) {
      return path;
    }
    return prefix + path;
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
})();
