package com.campusfind.model;

import java.time.Instant;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "students")
public class Student {
  @Id
  public String id;

  @Indexed(unique = true)
  public String studentId;

  public String fullName;

  @Indexed(unique = true)
  public String email;

  public String department = "General Studies";

  public String passwordHash;

  public String role = "student";

  public boolean active = true;

  public Instant createdAt = Instant.now();
}
