package com.campusfind.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "students")
public class Student {
  @Id
  @Column(length = 64)
  public String id;

  @Column(name = "student_id", nullable = false, unique = true, length = 32)
  public String studentId;

  @Column(name = "full_name", nullable = false, length = 100)
  public String fullName;

  @Column(nullable = false, unique = true, length = 120)
  public String email;

  @Column(nullable = false, length = 80)
  public String department = "General Studies";

  @Column(name = "password_hash", nullable = false, length = 255)
  public String passwordHash;

  @Column(nullable = false, length = 16)
  public String role = "student";

  @Column(nullable = false)
  public boolean active = true;

  @Column(name = "created_at", nullable = false)
  public Instant createdAt = Instant.now();
}
