package com.campusfind.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "claims")
public class Claim {
  @Id
  @Column(length = 64)
  public String id;

  @Column(name = "item_id", nullable = false, length = 64)
  public String itemId;

  @Column(name = "claimant_id", nullable = false, length = 64)
  public String claimantId;

  @Column(name = "verification_details", nullable = false, columnDefinition = "TEXT")
  public String verificationDetails;

  @Column(nullable = false, length = 16)
  public String status = "pending"; // pending, approved, rejected

  @Column(name = "admin_note", length = 400)
  public String adminNote = "";

  @Column(name = "created_at", nullable = false)
  public Instant createdAt = Instant.now();

  @Column(name = "updated_at", nullable = false)
  public Instant updatedAt = Instant.now();
}
