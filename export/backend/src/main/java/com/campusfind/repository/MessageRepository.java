package com.campusfind.repository;

import com.campusfind.model.Message;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MessageRepository extends JpaRepository<Message, String> {
  List<Message> findByItemIdOrderByCreatedAtAsc(String itemId);
  List<Message> findAllByOrderByCreatedAtAsc();
  long countByRecipientIdAndReadFalse(String recipientId);
  void deleteByItemId(String itemId);
}
