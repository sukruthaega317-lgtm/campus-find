package com.campusfind.model;

import java.time.Instant;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "messages")
public class Message {
  @Id
  public String id;

  @Indexed
  public String itemId;

  public String senderId;

  @Indexed
  public String recipientId;

  public String subject;

  public String body;

  public boolean read = false;

  public Instant createdAt = Instant.now();
}
