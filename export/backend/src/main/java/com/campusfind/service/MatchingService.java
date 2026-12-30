package com.campusfind.service;

import com.campusfind.model.Item;
import java.time.temporal.ChronoUnit;
import java.util.*;
import org.springframework.stereotype.Service;

@Service
public class MatchingService {

  private static final Set<String> STOP_WORDS = Set.of(
      "the", "and", "for", "with", "from", "near", "lost", "found", "item",
      "my", "in", "on", "at", "of", "to", "or", "by", "is", "left", "missing"
  );

  public record MatchResult(String matchedItemId, int score, List<String> reasons) {}

  private Set<String> tokenize(String text) {
    if (text == null || text.isBlank()) return Set.of();
    String[] parts = text.toLowerCase().replaceAll("[^a-z0-9\\s]", " ").split("\\s+");
    Set<String> tokens = new HashSet<>();
    for (String p : parts) {
      if (p.length() >= 3 && !STOP_WORDS.contains(p)) {
        tokens.add(p);
      }
    }
    return tokens;
  }

  public Optional<MatchResult> evaluatePair(Item lost, Item found) {
    if (!"lost".equals(lost.type) || !"found".equals(found.type)) return Optional.empty();
    if ("Returned".equals(lost.status) || "Returned".equals(found.status)) return Optional.empty();

    int score = 0;
    List<String> reasons = new ArrayList<>();

    if (lost.category.equalsIgnoreCase(found.category)) {
      score += 40;
      reasons.add("Same category (" + lost.category + ")");
    }

    Set<String> lostTitle = tokenize(lost.title);
    Set<String> foundTitle = tokenize(found.title);
    List<String> sharedTitle = lostTitle.stream().filter(foundTitle::contains).toList();

    if (!sharedTitle.isEmpty()) {
      score += Math.min(35, sharedTitle.size() * 18);
      reasons.add("Matching item keywords (" + String.join(", ", sharedTitle.subList(0, Math.min(3, sharedTitle.size()))) + ")");
    } else {
      Set<String> lostDesc = tokenize(lost.description);
      Set<String> foundDesc = tokenize(found.description);
      List<String> sharedDesc = lostDesc.stream().filter(foundDesc::contains).toList();
      if (!sharedDesc.isEmpty()) {
        score += Math.min(20, sharedDesc.size() * 7);
        reasons.add("Similar description details");
      }
    }

    String lostLoc = lost.location.toLowerCase().trim();
    String foundLoc = found.location.toLowerCase().trim();
    if (lostLoc.equals(foundLoc) || lostLoc.contains(foundLoc) || foundLoc.contains(lostLoc)) {
      score += 20;
      reasons.add("Same campus area (" + lost.location + ")");
    }

    if (lost.eventDate != null && found.eventDate != null) {
      long days = Math.abs(ChronoUnit.DAYS.between(lost.eventDate, found.eventDate));
      if (days <= 7) {
        score += 5;
        reasons.add("Reported within " + (days == 0 ? "the same day" : days + " days"));
      }
    }

    if (score < 45) return Optional.empty();
    return Optional.of(new MatchResult(found.id, Math.min(98, score), reasons));
  }

  public Map<String, List<MatchResult>> computeAll(List<Item> items) {
    Map<String, List<MatchResult>> map = new HashMap<>();
    List<Item> lostItems = items.stream()
        .filter(i -> "lost".equals(i.type) && !"Returned".equals(i.status)).toList();
    List<Item> foundItems = items.stream()
        .filter(i -> "found".equals(i.type) && !"Returned".equals(i.status)).toList();

    for (Item lost : lostItems) {
      for (Item found : foundItems) {
        Optional<MatchResult> res = evaluatePair(lost, found);
        if (res.isEmpty()) continue;
        MatchResult mr = res.get();
        map.computeIfAbsent(lost.id, k -> new ArrayList<>())
            .add(new MatchResult(found.id, mr.score(), mr.reasons()));
        map.computeIfAbsent(found.id, k -> new ArrayList<>())
            .add(new MatchResult(lost.id, mr.score(), mr.reasons()));
      }
    }

    for (List<MatchResult> list : map.values()) {
      list.sort(Comparator.comparingInt(MatchResult::score).reversed());
    }
    return map;
  }
}
