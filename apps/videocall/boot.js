(function () {
  var prefix = "/videocall";

  function owned(path) {
    return path === prefix || path.indexOf(prefix + "/") === 0 || path === prefix + "-api" || path.indexOf(prefix + "-api/") === 0 || path === "/exchange" || path.indexOf("/exchange/") === 0;
  }

  function mapPath(path) {
    if (!path || owned(path)) {
      return path;
    }
    if (path.charAt(0) === "/") {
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

  if (window.Worker) {
    var OriginalWorker = window.Worker;
    window.Worker = function (url, options) {
      if (typeof url === "string") {
        url = mapUrl(url);
      }
      return new OriginalWorker(url, options);
    };
  }

  function retarget(node) {
    if (!node || node.nodeType !== 1) {
      return;
    }
    ["src", "href"].forEach(function (name) {
      var value = node.getAttribute(name);
      if (!value || value.indexOf("#") === 0 || value.indexOf("data:") === 0) {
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
  if ((path === prefix || path.indexOf(prefix + "/") === 0) && path.indexOf(prefix + "-api") !== 0) {
    var rest = path.substring(prefix.length) || "/";
    history.replaceState(history.state, "", rest + location.search + location.hash);
  }

  var style = document.createElement("style");
  style.textContent = "#videocall-people{position:fixed;top:72px;right:16px;z-index:10000;width:240px;background:#fff;border:1px solid #e5e7eb;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.08);font:14px/1.3 system-ui,sans-serif;color:#111}#videocall-people h2{margin:0;padding:12px 14px 4px;font-size:14px}#videocall-people p{margin:0;padding:0 14px 10px;color:#6b7280;font-size:12px}#videocall-people ul{list-style:none;margin:0;padding:0 6px 8px}#videocall-people li{display:flex;gap:8px;align-items:center;padding:8px;border-radius:8px;cursor:pointer}#videocall-people li:hover{background:#f3f4f6}#videocall-people i{width:8px;height:8px;border-radius:50%;background:#9ca3af;display:block}#videocall-people li[data-status=online] i{background:#16a34a}#videocall-people li[data-status=in-call] i{background:#d97706}#videocall-people .note{color:#b91c1c}#videocall-call{position:fixed;top:16px;left:50%;transform:translateX(-50%);z-index:10001;background:#111;color:#fff;border-radius:999px;padding:8px 8px 8px 16px;display:flex;gap:12px;align-items:center;font:14px system-ui,sans-serif}#videocall-call button{border:0;background:#2563eb;color:#fff;border-radius:999px;padding:6px 12px;cursor:pointer}";
  document.documentElement.appendChild(style);

  var panel = document.createElement("aside");
  panel.id = "videocall-people";
  panel.innerHTML = "<h2>People</h2><p>Double-click a person to call.</p><ul></ul>";
  document.documentElement.appendChild(panel);
  var list = panel.querySelector("ul");
  var note = document.createElement("p");
  note.className = "note";
  panel.appendChild(note);
  var banner = document.createElement("div");
  banner.id = "videocall-call";
  banner.hidden = true;
  document.documentElement.appendChild(banner);

  function meetingOnPage() {
    var match = location.pathname.match(/^\/meeting\/([A-Za-z0-9_]{1,40})/);
    return match ? match[1] : "";
  }

  function statusWord(status) {
    if (status === "online") {
      return "Online";
    }
    if (status === "in-call") {
      return "In a call";
    }
    return "Offline";
  }

  function paint(payload) {
    var people = payload && payload.people ? payload.people : [];
    list.textContent = "";
    people.forEach(function (person) {
      var item = document.createElement("li");
      item.dataset.status = person.status || "offline";
      item.title = statusWord(person.status);
      var dot = document.createElement("i");
      var label = document.createElement("span");
      label.textContent = person.name || person.email;
      item.appendChild(dot);
      item.appendChild(label);
      item.addEventListener("dblclick", function () {
        startCall(person);
      });
      list.appendChild(item);
    });
    var calls = payload && payload.calls ? payload.calls : [];
    var incoming = null;
    for (var i = 0; i < calls.length; i++) {
      if (calls[i].meetingId && calls[i].meetingId !== meetingOnPage()) {
        incoming = calls[i];
      }
    }
    if (!incoming) {
      banner.hidden = true;
      banner.textContent = "";
      return;
    }
    banner.hidden = false;
    banner.textContent = "";
    var text = document.createElement("span");
    text.textContent = (incoming.fromName || incoming.fromEmail) + " is calling";
    var join = document.createElement("button");
    join.type = "button";
    join.textContent = "Join";
    join.addEventListener("click", function () {
      location.assign(prefix + "/meeting/" + incoming.meetingId);
    });
    banner.appendChild(text);
    banner.appendChild(join);
  }

  var calling = false;

  function startCall(person) {
    if (calling || !person || !person.email) {
      return;
    }
    calling = true;
    note.textContent = "";
    var meetingId = "c" + Date.now().toString(36);
    originalFetch("/videocall-api/api/v1/meetings", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        meeting_id: meetingId,
        attendees: [person.email],
        waiting_room_enabled: false
      })
    }).then(function (response) {
      if (!response.ok) {
        throw new Error("meeting");
      }
      return originalFetch("/exchange/people/calls", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: person.email, meetingId: meetingId })
      });
    }).then(function (response) {
      if (!response.ok && response.status !== 204) {
        throw new Error("call");
      }
      location.assign(prefix + "/meeting/" + meetingId);
    }).catch(function () {
      calling = false;
      note.textContent = "The call did not start.";
    });
  }

  function pulse() {
    originalFetch("/exchange/people/here", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ meetingId: meetingOnPage() })
    }).then(function () {
      return originalFetch("/exchange/people", { credentials: "include" });
    }).then(function (response) {
      if (!response.ok) {
        return null;
      }
      return response.json();
    }).then(function (payload) {
      if (payload) {
        paint(payload);
      }
    }).catch(function () {});
  }

  pulse();
  setInterval(pulse, 8000);
})();
