package com.campusfind.repository;

import com.campusfind.model.Student;
import java.util.Optional;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface StudentRepository extends MongoRepository<Student, String> {
  Optional<Student> findByEmailIgnoreCase(String email);
  Optional<Student> findByStudentIdIgnoreCase(String studentId);
  boolean existsByEmailIgnoreCase(String email);
  boolean existsByStudentIdIgnoreCase(String studentId);
}
