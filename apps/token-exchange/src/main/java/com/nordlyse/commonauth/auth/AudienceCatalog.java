package com.nordlyse.commonauth.auth;

import java.util.List;
import java.util.Optional;

import org.springframework.stereotype.Component;

@Component
public class AudienceCatalog {

    private final List<Audience> audiences = List.of(
            new Audience("sharkord", "Sharkord", "/sharkord/", "http://sharkord:4991"),
            new Audience("crm", "CRM", "/crm/", "http://crm:3001"),
            new Audience("clearflask", "ClearFlask", "/clearflask/", "http://clearflask-server:8080"),
            new Audience("alexandrie", "Alexandrie", "/alexandrie/", "http://alexandrie-backend:8201"),
            new Audience("mentingo", "Mentingo", "/mentingo/", "http://mentingo-api:3000"),
            new Audience("meerkat", "Meerkat", "/meerkat/", "http://meerkat:8080"),
            new Audience("videocall", "Videocall", "/videocall/", "http://videocall-ui:80"),
            new Audience("glitchtip", "GlitchTip", "/glitchtip/", "http://glitchtip:8000"),
            new Audience("4gaboards", "4ga Boards", "/4gaboards/", "http://boards:1337"),
            new Audience("doska", "Doska", "/doska/", "http://doska:3000"),
            new Audience("poznote", "Poznote", "/poznote/", "http://poznote:80"),
            new Audience("atomiccrm", "Atomic CRM", "/atomiccrm/", "http://atomiccrm-web:80"),
            new Audience("hoppscotch", "Hoppscotch", "/hoppscotch/", "http://hoppscotch:80"),
            new Audience("librechat", "LibreChat", "/librechat/", "http://librechat:3080"),
            new Audience("crumbs", "Crumbs", "/crumbs/", "http://crumbs:3000"),
            new Audience("solidinvoice", "SolidInvoice", "/solidinvoice/", "http://solidinvoice-gate:8080/solidinvoice"),
            new Audience("graphite", "Graphite", "/graphite/", "http://graphite:8080/graphite"),
            new Audience("mdbook", "mdBook", "/mdbook/", "http://mdbook:8080/mdbook")
    );

    public List<Audience> all() {
        return audiences;
    }

    public Optional<Audience> find(String id) {
        return audiences.stream().filter(audience -> audience.id().equals(id)).findFirst();
    }

    public Optional<Audience> findByRequestPath(String uri) {
        String path = uri == null ? "" : uri;
        int query = path.indexOf('?');
        if (query >= 0) {
            path = path.substring(0, query);
        }
        if (path.startsWith("/crm-api") || path.startsWith("/crm")) {
            return find("crm");
        }
        if (path.startsWith("/mentingo-api") || path.startsWith("/mentingo")) {
            return find("mentingo");
        }
        if (path.startsWith("/alexandrie-api") || path.startsWith("/alexandrie")) {
            return find("alexandrie");
        }
        if (path.startsWith("/clearflask")) {
            return find("clearflask");
        }
        if (path.startsWith("/sharkord")) {
            return find("sharkord");
        }
        if (path.startsWith("/meerkat")) {
            return find("meerkat");
        }
        if (path.startsWith("/videocall")) {
            return find("videocall");
        }
        if (path.startsWith("/glitchtip")) {
            return find("glitchtip");
        }
        if (path.startsWith("/4gaboards")) {
            return find("4gaboards");
        }
        if (path.startsWith("/doska")) {
            return find("doska");
        }
        if (path.startsWith("/poznote")) {
            return find("poznote");
        }
        if (path.startsWith("/atomiccrm")) {
            return find("atomiccrm");
        }
        if (path.startsWith("/hoppscotch")) {
            return find("hoppscotch");
        }
        if (path.startsWith("/librechat")) {
            return find("librechat");
        }
        if (path.startsWith("/crumbs")) {
            return find("crumbs");
        }
        if (path.equals("/solidinvoice") || path.startsWith("/solidinvoice/")) {
            return find("solidinvoice");
        }
        if (path.equals("/graphite") || path.startsWith("/graphite/")) {
            return find("graphite");
        }
        if (path.equals("/mdbook") || path.startsWith("/mdbook/")) {
            return find("mdbook");
        }
        return Optional.empty();
    }
}
