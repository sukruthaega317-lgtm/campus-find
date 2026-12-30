package com.campusfind.model;

import java.time.Instant;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "sessions")
public class Session {
  @Id
  public String token;

  @Indexed
  public String userId;

  public String role;

  @Indexed
  public Instant expiresAt;

  public Instant createdAt = Instant.now();
}
