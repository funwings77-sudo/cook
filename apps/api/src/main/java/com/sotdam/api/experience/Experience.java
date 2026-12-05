package com.sotdam.api.experience;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "experiences")
@Getter
@Setter
public class Experience {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long hostId;
    private String title;
    private String coverUrl;
    private String region;
    private long priceKrw;
    private int totalMinutes;
    private boolean adultOnly;
    private String summary;
    private boolean active = true;

    @Entity
    @Table(name = "experience_slots")
    @Getter
    @Setter
    public static class Slot {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long experienceId;
        private Instant startsAt;
        private int capacity;
        private int booked;
    }

    @Entity
    @Table(name = "bookings")
    @Getter
    @Setter
    public static class Booking {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long userId;
        private Long experienceId;
        private Long slotId;
        private int people;
        private long amount;
        private long commission;
        private long hostNet;
        private String status;
        private Instant createdAt = Instant.now();
        private String ym;
        private String paymentOrderNo;
        private Instant canceledAt;
    }
}
