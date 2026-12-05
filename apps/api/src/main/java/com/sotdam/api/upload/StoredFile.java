package com.sotdam.api.upload;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "stored_files")
@Getter
@Setter
public class StoredFile {
    @Id
    private String id;
    private Long ownerId;
    private String purpose;
    private String storageKey;
    private String contentType;
    private long bytes;
    private Instant createdAt = Instant.now();
}
