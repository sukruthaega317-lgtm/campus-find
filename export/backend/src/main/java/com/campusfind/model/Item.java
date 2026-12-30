package com.campusfind.model;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(name = "items")
public class Item {
  @Id
  @Column(length = 64)
  public String id;

  @Column(name = "reporter_id", nullable = false, length = 64)
  public String reporterId;

  @Column(nullable = false, length = 16)
  public String type; // "lost" or "found"

  @Column(nullable = false, length = 120)
  public String title;

  @Column(nullable = false, length = 40)
  public String category;

  @Column(nullable = false, columnDefinition = "TEXT")
  public String description;

  @Column(nullable = false, length = 100)
  public String location;

  @Column(name = "event_date", nullable = false)
  public LocalDate eventDate;

  @Column(name = "image_path", length = 255)
  public String imagePath = "";

  @Column(nullable = false, length = 32)
  public String status; // Lost, Found, Possible Match, Returned

  @Column(name = "created_at", nullable = false)
  public Instant createdAt = Instant.now();

  @Column(name = "updated_at", nullable = false)
  public Instant updatedAt = Instant.now();
}
