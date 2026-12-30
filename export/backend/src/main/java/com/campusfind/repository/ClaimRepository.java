package com.campusfind.repository;

import com.campusfind.model.Claim;
import java.util.List;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface ClaimRepository extends MongoRepository<Claim, String> {
  List<Claim> findByItemIdOrderByCreatedAtDesc(String itemId);
  List<Claim> findAllByOrderByCreatedAtDesc();
  void deleteByItemId(String itemId);
}
