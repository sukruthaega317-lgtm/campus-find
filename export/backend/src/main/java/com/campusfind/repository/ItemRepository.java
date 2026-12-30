package com.campusfind.repository;

import com.campusfind.model.Item;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ItemRepository extends JpaRepository<Item, String> {
  List<Item> findByReporterIdOrderByCreatedAtDesc(String reporterId);
  List<Item> findAllByOrderByCreatedAtDesc();
}
