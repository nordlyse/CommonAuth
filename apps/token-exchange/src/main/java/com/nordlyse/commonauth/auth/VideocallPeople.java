package com.nordlyse.commonauth.auth;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
public class VideocallPeople {

    private static final Logger log = LoggerFactory.getLogger(VideocallPeople.class);
    private static final long ONLINE_MS = 20_000;
    private static final long CALL_MS = 3 * 60_000;
    private static final long DIRECTORY_MS = 30_000;

    private final AuthSettings settings;
    private final ObjectMapper mapper;
    private final RestClient http;
    private final Map<String, Seen> seen = new HashMap<>();
    private final List<Call> calls = new ArrayList<>();
    private List<Person> directory = List.of();
    private long directoryAt;
    private String adminToken = "";
    private long adminTokenUntil;

    public VideocallPeople(AuthSettings settings, ObjectMapper mapper, RestClient http) {
        this.settings = settings;
        this.mapper = mapper;
        this.http = http;
    }

    public synchronized List<PersonView> list(String viewerEmail) {
        refreshDirectory();
        long now = System.currentTimeMillis();
        String viewer = normalize(viewerEmail);
        List<PersonView> people = new ArrayList<>();
        for (Person person : directory) {
            if (person.email().equals(viewer)) {
                continue;
            }
            Seen mark = seen.get(person.email());
            String status = "offline";
            if (mark != null && now - mark.at() <= ONLINE_MS) {
                status = mark.meetingId().isBlank() ? "online" : "in-call";
            }
            people.add(new PersonView(person.email(), person.name(), status));
        }
        people.sort(Comparator.comparing(PersonView::name, String.CASE_INSENSITIVE_ORDER));
        return people;
    }

    public synchronized List<CallView> callsFor(String email) {
        long now = System.currentTimeMillis();
        calls.removeIf(call -> now - call.at() > CALL_MS);
        String viewer = normalize(email);
        List<CallView> open = new ArrayList<>();
        for (Call call : calls) {
            if (call.toEmail().equals(viewer)) {
                open.add(new CallView(call.meetingId(), call.fromEmail(), call.fromName()));
            }
        }
        return open;
    }

    public synchronized void markHere(String email, String meetingId) {
        String key = normalize(email);
        if (key.isBlank()) {
            return;
        }
        String meeting = meetingId == null ? "" : meetingId.trim();
        if (!meeting.isBlank() && !meetingIdOk(meeting)) {
            meeting = "";
        }
        seen.put(key, new Seen(meeting, System.currentTimeMillis()));
    }

    public synchronized boolean addCall(String fromEmail, String fromName, String toEmail, String meetingId) {
        refreshDirectory();
        String from = normalize(fromEmail);
        String to = normalize(toEmail);
        if (from.isBlank() || to.isBlank() || from.equals(to) || !meetingIdOk(meetingId)) {
            return false;
        }
        boolean known = false;
        for (Person person : directory) {
            if (person.email().equals(to)) {
                known = true;
            }
        }
        if (!known) {
            return false;
        }
        calls.removeIf(call -> call.fromEmail().equals(from) && call.toEmail().equals(to));
        String name = fromName == null || fromName.isBlank() ? from : fromName;
        calls.add(new Call(meetingId, from, name, to, System.currentTimeMillis()));
        return true;
    }

    private void refreshDirectory() {
        long now = System.currentTimeMillis();
        if (!directory.isEmpty() && now - directoryAt < DIRECTORY_MS) {
            return;
        }
        try {
            String token = adminAccessToken(now);
            String body = http.get()
                    .uri(settings.adminRealmUrl() + "/users?max=200")
                    .header("Authorization", "Bearer " + token)
                    .retrieve()
                    .body(String.class);
            List<Person> next = new ArrayList<>();
            for (JsonNode user : mapper.readTree(body == null ? "[]" : body)) {
                String email = normalize(user.path("email").asText(""));
                if (email.isBlank()) {
                    continue;
                }
                String name = (user.path("firstName").asText("") + " " + user.path("lastName").asText("")).trim();
                if (name.isBlank()) {
                    name = user.path("username").asText(email);
                }
                next.add(new Person(email, name));
            }
            directory = List.copyOf(next);
            directoryAt = now;
        } catch (Exception ex) {
            log.warn("Videocall directory was not read: {}", ex.getMessage());
            directoryAt = now;
        }
    }

    private String adminAccessToken(long now) throws Exception {
        if (!adminToken.isBlank() && now < adminTokenUntil) {
            return adminToken;
        }
        String form = "grant_type=password&client_id=admin-cli&username="
                + encode(settings.adminUser())
                + "&password="
                + encode(settings.adminPassword());
        String body = http.post()
                .uri(settings.adminTokenUrl())
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .body(form)
                .retrieve()
                .body(String.class);
        adminToken = mapper.readTree(body == null ? "{}" : body).path("access_token").asText("");
        if (adminToken.isBlank()) {
            throw new IllegalStateException("Admin sign-in returned no access token");
        }
        adminTokenUntil = now + 50_000;
        return adminToken;
    }

    private static boolean meetingIdOk(String meetingId) {
        return meetingId != null && meetingId.matches("[A-Za-z0-9_]{1,40}");
    }

    private static String normalize(String value) {
        return value == null ? "" : value.trim().toLowerCase();
    }

    private static String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }

    public record PersonView(String email, String name, String status) {
    }

    public record CallView(String meetingId, String fromEmail, String fromName) {
    }

    private record Person(String email, String name) {
    }

    private record Seen(String meetingId, long at) {
    }

    private record Call(String meetingId, String fromEmail, String fromName, String toEmail, long at) {
    }
}
