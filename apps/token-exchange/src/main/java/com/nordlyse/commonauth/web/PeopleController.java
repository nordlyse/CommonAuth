package com.nordlyse.commonauth.web;

import java.util.Map;

import com.nordlyse.commonauth.auth.LoginSession;
import com.nordlyse.commonauth.auth.SessionStore;
import com.nordlyse.commonauth.auth.VideocallPeople;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class PeopleController {

    private final SessionStore sessions;
    private final VideocallPeople people;

    public PeopleController(SessionStore sessions, VideocallPeople people) {
        this.sessions = sessions;
        this.people = people;
    }

    @GetMapping("/exchange/people")
    public ResponseEntity<Map<String, Object>> list(HttpServletRequest request) {
        LoginSession session = session(request);
        if (session == null) {
            return ResponseEntity.status(401).build();
        }
        return ResponseEntity.ok(Map.of(
                "people", people.list(session.email()),
                "calls", people.callsFor(session.email())));
    }

    @PostMapping("/exchange/people/here")
    public ResponseEntity<Void> here(@RequestBody(required = false) HereBody body, HttpServletRequest request) {
        LoginSession session = session(request);
        if (session == null) {
            return ResponseEntity.status(401).build();
        }
        String meetingId = body == null ? "" : body.meetingId();
        people.markHere(session.email(), meetingId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/exchange/people/calls")
    public ResponseEntity<Void> call(@RequestBody CallBody body, HttpServletRequest request) {
        LoginSession session = session(request);
        if (session == null) {
            return ResponseEntity.status(401).build();
        }
        if (body == null || !people.addCall(session.email(), session.displayName(), body.email(), body.meetingId())) {
            return ResponseEntity.badRequest().build();
        }
        return ResponseEntity.noContent().build();
    }

    private LoginSession session(HttpServletRequest request) {
        return sessions.find(CookieSupport.read(request, CookieSupport.SESSION));
    }

    public record HereBody(String meetingId) {
    }

    public record CallBody(String email, String meetingId) {
    }
}
