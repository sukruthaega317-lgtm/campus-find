package com.campusfind.model;

import java.time.Instant;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "claims")
public class Claim {
  @Id
  public String id;

  @Indexed
  public String itemId;

  public String claimantId;

  public String verificationDetails;

  public String status = "pending"; // pending, approved, rejected

  public String adminNote = "";

  public Instant createdAt = Instant.now();

  public Instant updatedAt = Instant.now();
}
