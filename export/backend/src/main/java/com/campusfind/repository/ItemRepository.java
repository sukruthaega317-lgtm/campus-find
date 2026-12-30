package com.campusfind.repository;

import com.campusfind.model.Item;
import java.util.List;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface ItemRepository extends MongoRepository<Item, String> {
  List<Item> findByReporterIdOrderByCreatedAtDesc(String reporterId);
  List<Item> findAllByOrderByCreatedAtDesc();
}
