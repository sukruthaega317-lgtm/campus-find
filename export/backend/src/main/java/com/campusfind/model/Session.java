package com.campusfind.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "sessions")
public class Session {
  @Id
  @Column(length = 128)
  public String token;

  @Column(name = "user_id", nullable = false, length = 64)
  public String userId;

  @Column(nullable = false, length = 16)
  public String role;

  @Column(name = "expires_at", nullable = false)
  public Instant expiresAt;

  @Column(name = "created_at", nullable = false)
  public Instant createdAt = Instant.now();
}
