package com.campusfind.repository;

import com.campusfind.model.Message;
import java.util.List;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface MessageRepository extends MongoRepository<Message, String> {
  List<Message> findByItemIdOrderByCreatedAtAsc(String itemId);
  List<Message> findAllByOrderByCreatedAtAsc();
  long countByRecipientIdAndReadFalse(String recipientId);
  void deleteByItemId(String itemId);
}
