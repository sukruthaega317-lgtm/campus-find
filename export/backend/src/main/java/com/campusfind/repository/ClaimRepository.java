package com.campusfind.repository;

import com.campusfind.model.Claim;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ClaimRepository extends JpaRepository<Claim, String> {
  List<Claim> findByItemIdOrderByCreatedAtDesc(String itemId);
  List<Claim> findAllByOrderByCreatedAtDesc();
  void deleteByItemId(String itemId);
}
