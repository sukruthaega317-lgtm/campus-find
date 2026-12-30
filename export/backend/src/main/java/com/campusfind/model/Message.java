package com.campusfind.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "messages")
public class Message {
  @Id
  @Column(length = 64)
  public String id;

  @Column(name = "item_id", nullable = false, length = 64)
  public String itemId;

  @Column(name = "sender_id", nullable = false, length = 64)
  public String senderId;

  @Column(name = "recipient_id", nullable = false, length = 64)
  public String recipientId;

  @Column(nullable = false, length = 120)
  public String subject;

  @Column(nullable = false, columnDefinition = "TEXT")
  public String body;

  @Column(name = "is_read", nullable = false)
  public boolean read = false;

  @Column(name = "created_at", nullable = false)
  public Instant createdAt = Instant.now();
}
