package com.campusfind.model;

import java.time.Instant;
import java.time.LocalDate;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "items")
public class Item {
  @Id
  public String id;

  @Indexed
  public String reporterId;

  public String type; // "lost" or "found"

  public String title;

  public String category;

  public String description;

  public String location;

  public LocalDate eventDate;

  public String imagePath = "";

  public String status; // Lost, Found, Possible Match, Returned

  @Indexed
  public Instant createdAt = Instant.now();

  public Instant updatedAt = Instant.now();
}
