package com.sotdam.api.experience;

import com.sotdam.api.security.CurrentUser;
import java.util.List;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/experiences")
public class ExperienceController {
    private final ExperienceService service;

    public ExperienceController(ExperienceService service) { this.service = service; }

    @GetMapping
    public List<ExperienceService.ExperienceView> list() { return service.list(CurrentUser.idOptional().orElse(null)); }

    @GetMapping("/{id}")
    public ExperienceService.ExperienceView get(@PathVariable long id) { return service.get(id, CurrentUser.idOptional().orElse(null)); }

    public record BookBody(long slotId, int people) {}

    @PostMapping("/{id}/bookings")
    public ExperienceService.BookingResult book(@PathVariable long id, @RequestBody BookBody b) {
        return service.book(CurrentUser.id(), id, b.slotId(), b.people());
    }
}
